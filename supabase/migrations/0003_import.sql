-- Statement import: batches (so an import can be undone) and an atomic commit function.

create table public.import_batches (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  created_by uuid references auth.users(id),
  created_at timestamptz not null default now(),
  file_name text,
  bank text,
  period text,
  summary jsonb
);
create index on public.import_batches (household_id, created_at desc);

alter table public.transactions
  add column import_batch_id uuid references public.import_batches(id) on delete cascade;
create index on public.transactions (import_batch_id) where import_batch_id is not null;

alter table public.import_batches enable row level security;
create policy import_batches_read on public.import_batches for select to authenticated
  using (is_household_member(household_id));
create policy import_batches_delete on public.import_batches for delete to authenticated
  using (is_household_member(household_id));
create policy import_batches_insert on public.import_batches for insert to authenticated
  with check (is_household_member(household_id));

-- Flattens the payload into one row per statement line, with a stable de-duplication hash.
-- The hash covers account, bank reference, date, amount, the statement's own text, and the
-- position among identical lines, so two identical purchases on one day stay distinct and a
-- re-import produces the same hashes.
create function public.import_rows(p jsonb) returns table (
  sec int, ord int, key text, account_id uuid, d date, amount bigint, raw text, merchant text,
  kind text, category_id uuid, ext text, pair_key text, cp_account uuid, hash text
) language sql immutable as $$
  with r as (
    select s.ord::int as sec, r.ord::int as ord,
           r.value->>'key' as key,
           (s.value->>'account_id')::uuid as account_id,
           (r.value->>'date')::date as d,
           (r.value->>'amount')::bigint as amount,
           coalesce(r.value->>'raw', '') as raw,
           nullif(r.value->>'merchant', '') as merchant,
           r.value->>'kind' as kind,
           nullif(r.value->>'category_id', '')::uuid as category_id,
           nullif(r.value->>'external_id', '') as ext,
           nullif(r.value->>'pair_key', '') as pair_key,
           nullif(r.value->>'counterpart_account_id', '')::uuid as cp_account
    from jsonb_array_elements(p->'sections') with ordinality as s(value, ord),
         jsonb_array_elements(s.value->'rows') with ordinality as r(value, ord)
  )
  select r.sec, r.ord, r.key, r.account_id, r.d, r.amount, r.raw, r.merchant, r.kind, r.category_id,
         r.ext, r.pair_key, r.cp_account,
         encode(sha256(convert_to(
           r.account_id::text || '|' || coalesce(r.ext, '') || '|' || r.d::text || '|' || r.amount::text || '|' ||
           lower(regexp_replace(r.raw, '\s+', ' ', 'g')) || '|' ||
           (row_number() over (
              partition by r.account_id, r.ext, r.d, r.amount, lower(regexp_replace(r.raw, '\s+', ' ', 'g'))
              order by r.sec, r.ord) - 1)::text,
           'utf8')), 'hex') as hash
  from r;
$$;

create function public.import_commit(p jsonb) returns jsonb
language plpgsql set search_path = public as $$
declare
  hid uuid := (p->>'household_id')::uuid;
  batch uuid := gen_random_uuid();
  r record;
  p_key text; p_account uuid; p_d date; p_amount bigint; p_raw text; p_merchant text; p_hash text;
  e record;
  res jsonb := '{}'::jsonb;        -- key -> {status, tx, kind}
  done text[] := '{}';
  claimed uuid[] := '{}';
  tid uuid;
  tx uuid;
  n_new int := 0; n_dup int := 0; n_adopt int := 0; n_pair int := 0; n_conv int := 0; n_cp int := 0;
begin
  if auth.uid() is null or not is_household_member(hid) then
    raise exception 'not allowed';
  end if;
  if jsonb_array_length(coalesce(p->'sections', '[]'::jsonb)) = 0 then
    raise exception 'nothing to import';
  end if;

  -- Every account must belong to this household and be visible to the user.
  if exists (
    select 1 from import_rows(p) x
    where not exists (select 1 from accounts a where a.id = x.account_id and a.household_id = hid)
       or (x.cp_account is not null and not exists
           (select 1 from accounts a where a.id = x.cp_account and a.household_id = hid))
  ) then
    raise exception 'unknown account in import';
  end if;
  if exists (select 1 from import_rows(p) x where x.kind not in ('income', 'expense', 'transfer')
             or (x.kind = 'income' and x.amount <= 0) or (x.kind = 'expense' and x.amount >= 0) or x.amount = 0) then
    raise exception 'row type does not match its amount';
  end if;
  if exists (select 1 from import_rows(p) x where x.kind = 'transfer' and x.pair_key is null and x.cp_account is null) then
    raise exception 'every transfer needs a counterpart account';
  end if;

  insert into import_batches (id, household_id, created_by, file_name, bank, period)
  values (batch, hid, auth.uid(), p->>'file_name', p->>'bank', p->>'period');

  -- Pass 1: skip lines already imported, and adopt manual entries that match a line.
  for r in select * from import_rows(p) order by sec, ord loop
    select t.id into tx from transactions t where t.account_id = r.account_id and t.import_hash = r.hash;
    if found then
      res := res || jsonb_build_object(r.key, jsonb_build_object('status', 'dup', 'tx', tx));
      n_dup := n_dup + 1;
      continue;
    end if;
    select t.id, t.transfer_id into e from transactions t
     where t.account_id = r.account_id and t.import_hash is null and t.amount = r.amount and t.kind = r.kind
       and t.occurred_on between r.d - 3 and r.d + 3 and t.id <> all (claimed)
     order by abs(t.occurred_on - r.d), t.created_at limit 1;
    if found then
      update transactions set import_hash = r.hash where id = e.id;
      claimed := claimed || e.id;
      res := res || jsonb_build_object(r.key, jsonb_build_object('status', 'adopted', 'tx', e.id));
      n_adopt := n_adopt + 1;
    end if;
  end loop;

  -- Pass 2: income and expense lines.
  for r in select * from import_rows(p) order by sec, ord loop
    if r.kind = 'transfer' or res ? r.key then continue; end if;
    insert into transactions (household_id, account_id, occurred_on, amount, kind, category_id, merchant, notes,
                              import_hash, import_batch_id, created_by)
    values (hid, r.account_id, r.d, r.amount, r.kind, r.category_id, r.merchant, nullif(r.raw, ''),
            r.hash, batch, auth.uid());
    n_new := n_new + 1;
  end loop;

  -- Pass 3: transfers.
  for r in select * from import_rows(p) where kind = 'transfer' order by sec, ord loop
    if res ? r.key or r.key = any (done) then continue; end if;

    p_key := null; p_account := null; p_d := null; p_amount := null; p_raw := null; p_merchant := null; p_hash := null;
    if r.pair_key is not null then
      select x.key, x.account_id, x.d, x.amount, x.raw, x.merchant, x.hash
        into p_key, p_account, p_d, p_amount, p_raw, p_merchant, p_hash
        from import_rows(p) x where x.pair_key = r.pair_key and x.key <> r.key limit 1;
    end if;

    -- (a) Both sides are new lines in this import: link them.
    if p_key is not null and not (res ? p_key) and p_account <> r.account_id and p_amount = -r.amount then
      tid := gen_random_uuid();
      insert into transactions (household_id, account_id, occurred_on, amount, kind, transfer_id, merchant, notes,
                                import_hash, import_batch_id, created_by)
      values (hid, r.account_id, r.d, r.amount, 'transfer', tid, r.merchant, nullif(r.raw, ''), r.hash, batch, auth.uid()),
             (hid, p_account, p_d, p_amount, 'transfer', tid, p_merchant, nullif(p_raw, ''), p_hash, batch, auth.uid());
      done := done || r.key || p_key;
      n_pair := n_pair + 1; n_new := n_new + 2;
      continue;
    end if;

    -- (b) The other side was already recorded (imported earlier or adopted): join its transfer.
    if p_key is not null and (res ? p_key) then
      select t.transfer_id into tid from transactions t
       where t.id = (res->p_key->>'tx')::uuid and t.kind = 'transfer';
      if tid is not null then
        insert into transactions (household_id, account_id, occurred_on, amount, kind, transfer_id, merchant, notes,
                                  import_hash, import_batch_id, created_by)
        values (hid, r.account_id, r.d, r.amount, 'transfer', tid, r.merchant, nullif(r.raw, ''), r.hash, batch, auth.uid());
        done := done || r.key; n_new := n_new + 1;
        continue;
      end if;
    end if;

    -- (c) No partner line: use the chosen counterpart account.
    if r.cp_account is null then
      raise exception 'transfer "%" has no counterpart account', r.raw;
    end if;
    tid := gen_random_uuid();
    insert into transactions (household_id, account_id, occurred_on, amount, kind, transfer_id, merchant, notes,
                              import_hash, import_batch_id, created_by)
    values (hid, r.account_id, r.d, r.amount, 'transfer', tid, r.merchant, nullif(r.raw, ''), r.hash, batch, auth.uid());
    n_new := n_new + 1;

    -- Prefer turning a matching manual entry in the counterpart account into the other side.
    select t.id into e from transactions t
     where t.account_id = r.cp_account and t.import_hash is null and t.transfer_id is null
       and t.kind in ('income', 'expense') and t.amount = -r.amount
       and t.occurred_on between r.d - 3 and r.d + 3 and t.id <> all (claimed)
     order by abs(t.occurred_on - r.d), t.created_at limit 1;
    if found then
      update transactions set kind = 'transfer', category_id = null, transfer_id = tid where id = e.id;
      claimed := claimed || e.id;
      n_conv := n_conv + 1;
    else
      insert into transactions (household_id, account_id, occurred_on, amount, kind, transfer_id, notes,
                                import_batch_id, created_by)
      values (hid, r.cp_account, r.d, -r.amount, 'transfer', tid, 'Other side of ' || coalesce(nullif(r.raw, ''), 'transfer'),
              batch, auth.uid());
      n_cp := n_cp + 1;
    end if;
    done := done || r.key;
  end loop;

  -- Remember account numbers so the next statement maps automatically.
  update accounts a set external_ref = s.value->>'account_ref'
    from jsonb_array_elements(p->'sections') s
   where a.id = (s.value->>'account_id')::uuid and a.external_ref is null
     and nullif(s.value->>'account_ref', '') is not null;

  res := jsonb_build_object('batch_id', batch, 'inserted', n_new, 'duplicates', n_dup, 'adopted', n_adopt,
                            'linked_pairs', n_pair, 'converted', n_conv, 'counterparts_created', n_cp);
  update import_batches set summary = res where id = batch;
  return res;
end $$;

revoke all on function public.import_commit(jsonb) from public, anon;
grant execute on function public.import_commit(jsonb) to authenticated;
