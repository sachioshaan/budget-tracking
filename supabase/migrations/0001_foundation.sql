-- Foundation schema: households, accounts (with pockets), categories,
-- transactions, transfers, tags. All amounts are signed bigint in hundredths
-- of the account currency (IDR 25.000 = 2500000). Negative = money out.


-- ---------------------------------------------------------------- profiles
create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text,
  locale text not null default 'en' check (locale in ('en', 'id')),
  created_at timestamptz not null default now()
);

create function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, display_name)
  values (new.id, coalesce(new.raw_user_meta_data->>'display_name', split_part(new.email, '@', 1)));
  return new;
end $$;

create trigger on_auth_user_created after insert on auth.users
for each row execute function public.handle_new_user();

-- --------------------------------------------------------------- households
create table public.households (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  currency text not null default 'IDR',
  month_start_day smallint not null default 26 check (month_start_day between 1 and 28),
  created_at timestamptz not null default now()
);

create table public.household_members (
  household_id uuid not null references public.households(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null default 'member' check (role in ('owner', 'member')),
  joined_at timestamptz not null default now(),
  primary key (household_id, user_id)
);
create index on public.household_members (user_id);

create table public.household_invites (
  code text primary key default replace(gen_random_uuid()::text, '-', ''),
  household_id uuid not null references public.households(id) on delete cascade,
  created_by uuid not null references auth.users(id),
  expires_at timestamptz not null default now() + interval '7 days',
  used_at timestamptz
);

create function public.is_household_member(hid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from household_members where household_id = hid and user_id = auth.uid()
  );
$$;

-- ----------------------------------------------------------------- accounts
-- A pocket is an account with parent_id set. Net worth counts every leaf once.
create table public.accounts (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  parent_id uuid references public.accounts(id) on delete restrict,
  owner_id uuid references auth.users(id),
  name text not null,
  type text not null check (type in
    ('cash', 'checking', 'savings', 'deposit', 'credit_card', 'ewallet', 'other')),
  currency text not null default 'IDR',
  opening_balance bigint not null default 0,
  opening_date date not null default current_date,
  is_shared boolean not null default true,
  external_ref text,          -- account/card number as printed on statements
  archived boolean not null default false,
  created_at timestamptz not null default now(),
  check (parent_id is distinct from id)
);
create index on public.accounts (household_id);
create index on public.accounts (parent_id);

-- Shared accounts are visible to the household; personal ones only to their owner.
create function public.can_access_account(aid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from accounts a
    where a.id = aid
      and is_household_member(a.household_id)
      and (a.is_shared or a.owner_id = auth.uid())
  );
$$;

-- Time deposits (Krom "Max Deposito", etc.)
create table public.deposits (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references public.accounts(id) on delete cascade,
  name text not null,
  principal bigint not null check (principal > 0),
  interest_rate_pct numeric(5, 2) not null,
  start_date date,
  maturity_date date not null,
  auto_renew boolean not null default false,
  status text not null default 'active' check (status in ('active', 'matured', 'closed'))
);
create index on public.deposits (account_id);

-- --------------------------------------------------------------- categories
create table public.categories (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  parent_id uuid references public.categories(id) on delete set null,
  name text not null,
  kind text not null check (kind in ('income', 'expense')),
  archived boolean not null default false,
  unique (household_id, kind, name)
);
create index on public.categories (household_id);

-- ------------------------------------------------------------- transactions
-- kind:
--   income / expense  need a category
--   transfer          two rows sharing transfer_id, opposite signs, no category
create table public.transactions (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  account_id uuid not null references public.accounts(id) on delete restrict,
  occurred_on date not null,
  amount bigint not null check (amount <> 0),
  kind text not null check (kind in ('income', 'expense', 'transfer')),
  category_id uuid references public.categories(id) on delete set null,
  merchant text,
  notes text,
  transfer_id uuid,
  import_hash text,           -- dedupe key for statement imports
  needs_review boolean not null default false,
  created_by uuid references auth.users(id),
  created_at timestamptz not null default now(),
  check (kind <> 'transfer' or (transfer_id is not null and category_id is null)),
  check (kind = 'transfer' or transfer_id is null),
  check (kind <> 'income' or amount > 0),
  check (kind <> 'expense' or amount < 0)
);
create index on public.transactions (household_id, occurred_on desc);
create index on public.transactions (account_id, occurred_on desc);
create index on public.transactions (transfer_id) where transfer_id is not null;
create unique index transactions_import_hash_uq
  on public.transactions (account_id, import_hash) where import_hash is not null;

create table public.tags (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  name text not null,
  unique (household_id, name)
);

create table public.transaction_tags (
  transaction_id uuid not null references public.transactions(id) on delete cascade,
  tag_id uuid not null references public.tags(id) on delete cascade,
  primary key (transaction_id, tag_id)
);

-- Current balance per account (opening balance + all transactions).
create view public.account_balances with (security_invoker = true) as
select a.id as account_id,
       a.household_id,
       a.opening_balance + coalesce(sum(t.amount), 0) as balance
from public.accounts a
left join public.transactions t on t.account_id = a.id
group by a.id;

-- ---------------------------------------------------------------------- RLS
alter table public.profiles enable row level security;
alter table public.households enable row level security;
alter table public.household_members enable row level security;
alter table public.household_invites enable row level security;
alter table public.accounts enable row level security;
alter table public.deposits enable row level security;
alter table public.categories enable row level security;
alter table public.transactions enable row level security;
alter table public.tags enable row level security;
alter table public.transaction_tags enable row level security;

create policy profiles_read on public.profiles for select to authenticated
  using (id = auth.uid() or exists (
    select 1 from household_members a join household_members b
      on a.household_id = b.household_id
    where a.user_id = auth.uid() and b.user_id = profiles.id));
create policy profiles_update on public.profiles for update to authenticated
  using (id = auth.uid()) with check (id = auth.uid());

create policy households_read on public.households for select to authenticated
  using (is_household_member(id));
create policy households_update on public.households for update to authenticated
  using (is_household_member(id)) with check (is_household_member(id));

create policy members_read on public.household_members for select to authenticated
  using (is_household_member(household_id));

create policy invites_read on public.household_invites for select to authenticated
  using (is_household_member(household_id));

create policy accounts_all on public.accounts for all to authenticated
  using (can_access_account(id))
  with check (is_household_member(household_id)
              and (is_shared or owner_id = auth.uid()));

create policy deposits_all on public.deposits for all to authenticated
  using (can_access_account(account_id)) with check (can_access_account(account_id));

create policy categories_all on public.categories for all to authenticated
  using (is_household_member(household_id)) with check (is_household_member(household_id));

create policy transactions_all on public.transactions for all to authenticated
  using (can_access_account(account_id))
  with check (can_access_account(account_id) and is_household_member(household_id));

create policy tags_all on public.tags for all to authenticated
  using (is_household_member(household_id)) with check (is_household_member(household_id));

create policy transaction_tags_all on public.transaction_tags for all to authenticated
  using (exists (select 1 from transactions t
                 where t.id = transaction_id and can_access_account(t.account_id)))
  with check (exists (select 1 from transactions t
                      where t.id = transaction_id and can_access_account(t.account_id)));

-- ---------------------------------------------------------------- functions
create function public.create_household(p_name text) returns uuid
language plpgsql security definer set search_path = public as $$
declare hid uuid;
begin
  if auth.uid() is null then raise exception 'not authenticated'; end if;
  insert into households (name) values (p_name) returning id into hid;
  insert into household_members (household_id, user_id, role) values (hid, auth.uid(), 'owner');

  insert into categories (household_id, name, kind)
  select hid, n, 'expense' from unnest(array[
    'Groceries', 'Dining', 'Transport', 'Fuel', 'Rent', 'Utilities', 'Internet & Phone',
    'Health & BPJS', 'Shopping', 'Entertainment', 'Subscriptions', 'Travel',
    'Education', 'Gifts & Donations', 'Fees & Tax', 'Other']) as n;
  insert into categories (household_id, name, kind)
  select hid, n, 'income' from unnest(array[
    'Salary', 'Bonus', 'Interest', 'Cashback', 'Refund', 'Gift received', 'Other income']) as n;
  return hid;
end $$;

create function public.create_invite(p_household uuid) returns text
language plpgsql security definer set search_path = public as $$
declare c text;
begin
  if not is_household_member(p_household) then raise exception 'not a member'; end if;
  insert into household_invites (household_id, created_by)
  values (p_household, auth.uid()) returning code into c;
  return c;
end $$;

create function public.join_household(p_code text) returns uuid
language plpgsql security definer set search_path = public as $$
declare inv household_invites;
begin
  if auth.uid() is null then raise exception 'not authenticated'; end if;
  select * into inv from household_invites
   where code = p_code and used_at is null and expires_at > now() for update;
  if not found then raise exception 'invalid or expired invite'; end if;
  insert into household_members (household_id, user_id)
  values (inv.household_id, auth.uid()) on conflict do nothing;
  update household_invites set used_at = now() where code = p_code;
  return inv.household_id;
end $$;

-- Creates both legs of a transfer atomically. p_amount is positive.
create function public.create_transfer(
  p_from uuid, p_to uuid, p_date date, p_amount bigint, p_notes text default null
) returns uuid
language plpgsql set search_path = public as $$
declare hid uuid; tid uuid := gen_random_uuid(); hid_to uuid;
begin
  if p_amount is null or p_amount <= 0 then raise exception 'amount must be positive'; end if;
  if p_from = p_to then raise exception 'accounts must differ'; end if;
  select household_id into hid from accounts where id = p_from;
  select household_id into hid_to from accounts where id = p_to;
  if hid is null or hid_to is null or hid <> hid_to then
    raise exception 'accounts not found or in different households';
  end if;
  insert into transactions (household_id, account_id, occurred_on, amount, kind, transfer_id, notes, created_by)
  values (hid, p_from, p_date, -p_amount, 'transfer', tid, p_notes, auth.uid()),
         (hid, p_to,   p_date,  p_amount, 'transfer', tid, p_notes, auth.uid());
  return tid;
end $$;

-- Deleting one leg of a transfer deletes the other so balances never drift.
create function public.delete_transfer_pair() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if old.kind = 'transfer' and old.transfer_id is not null then
    delete from transactions where transfer_id = old.transfer_id and id <> old.id;
  end if;
  return old;
end $$;
create trigger transfer_delete_pair after delete on public.transactions
for each row when (old.kind = 'transfer') execute function public.delete_transfer_pair();

revoke all on function public.create_household(text), public.create_invite(uuid),
  public.join_household(text), public.create_transfer(uuid, uuid, date, bigint, text)
  from public, anon;
grant execute on function public.create_household(text), public.create_invite(uuid),
  public.join_household(text), public.create_transfer(uuid, uuid, date, bigint, text)
  to authenticated;
