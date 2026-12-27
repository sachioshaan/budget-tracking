-- Recurring transactions (rent, subscriptions, salary, standing transfers) and savings goals.

create table public.recurring_rules (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  name text not null,
  kind text not null check (kind in ('income', 'expense', 'transfer')),
  amount bigint not null check (amount > 0),
  account_id uuid not null references public.accounts(id) on delete cascade,
  to_account_id uuid references public.accounts(id) on delete cascade,
  category_id uuid references public.categories(id) on delete set null,
  merchant text,
  notes text,
  frequency text not null check (frequency in ('weekly', 'monthly', 'yearly')),
  every smallint not null default 1 check (every between 1 and 52),
  start_on date not null,
  ends_on date,
  next_index int not null default 0 check (next_index >= 0),  -- which occurrence is due next
  auto_post boolean not null default false,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  check (kind <> 'transfer' or (to_account_id is not null and to_account_id <> account_id)),
  check (kind = 'transfer' or to_account_id is null),
  check (kind <> 'transfer' or category_id is null),
  check (ends_on is null or ends_on >= start_on)
);
create index on public.recurring_rules (household_id);

alter table public.transactions
  add column recurring_rule_id uuid references public.recurring_rules(id) on delete set null,
  add column recurring_for date;
create unique index transactions_recurring_once
  on public.transactions (recurring_rule_id, recurring_for, account_id) where recurring_rule_id is not null;

create table public.goals (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  name text not null,
  target_amount bigint not null check (target_amount > 0),
  target_date date,
  account_id uuid references public.accounts(id) on delete set null,  -- progress = this account's balance
  saved_amount bigint not null default 0 check (saved_amount >= 0),    -- used when no account is linked
  monthly_plan bigint check (monthly_plan > 0),                        -- what you plan to put in each month
  notes text,
  archived boolean not null default false,
  created_at timestamptz not null default now()
);
create index on public.goals (household_id);

alter table public.recurring_rules enable row level security;
alter table public.goals enable row level security;
create policy recurring_rules_all on public.recurring_rules for all to authenticated
  using (is_household_member(household_id)) with check (is_household_member(household_id));
create policy goals_all on public.goals for all to authenticated
  using (is_household_member(household_id)) with check (is_household_member(household_id));

-- The n-th date of a schedule, always counted from the start date so a 31st never drifts
-- (31 Jan, 28 Feb, 31 Mar). Weekly: every `every` weeks. Yearly: every `every` years.
create function public.recurring_occurrence(p_start date, p_freq text, p_every int, p_n int) returns date
language sql immutable as $$
  select case p_freq
    when 'weekly' then p_start + (7 * p_every * p_n)
    else (
      select (m.first + make_interval(months => m.add))::date
             + (least(m.d, extract(day from (m.first + make_interval(months => m.add + 1) - interval '1 day'))::int) - 1)
      from (select date_trunc('month', p_start)::date as first,
                   extract(day from p_start)::int as d,
                   (case when p_freq = 'yearly' then 12 else 1 end) * p_every * p_n as add) m
    )
  end;
$$;

create function public.recurring_post_one(r public.recurring_rules, d date) returns void
language plpgsql set search_path = public as $$
declare tid uuid := gen_random_uuid();
begin
  if r.kind = 'transfer' then
    insert into transactions (household_id, account_id, occurred_on, amount, kind, transfer_id, merchant, notes,
                              recurring_rule_id, recurring_for, created_by)
    values (r.household_id, r.account_id, d, -r.amount, 'transfer', tid, coalesce(r.merchant, r.name), r.notes, r.id, d, auth.uid()),
           (r.household_id, r.to_account_id, d, r.amount, 'transfer', tid, coalesce(r.merchant, r.name), r.notes, r.id, d, auth.uid());
  else
    insert into transactions (household_id, account_id, occurred_on, amount, kind, category_id, merchant, notes,
                              recurring_rule_id, recurring_for, created_by)
    values (r.household_id, r.account_id, d, case when r.kind = 'expense' then -r.amount else r.amount end,
            r.kind, r.category_id, coalesce(r.merchant, r.name), r.notes, r.id, d, auth.uid());
  end if;
end $$;

-- Posts every due occurrence of the automatic rules up to p_upto. Safe to call repeatedly and
-- from two devices at once: each rule is locked while it is processed.
create function public.post_due_recurring(p_household uuid, p_upto date) returns int
language plpgsql set search_path = public as $$
declare r recurring_rules; d date; n int := 0; guard int;
begin
  if auth.uid() is null or not is_household_member(p_household) then raise exception 'not allowed'; end if;
  for r in select * from recurring_rules where household_id = p_household and active and auto_post
           order by created_at for update skip locked loop
    -- Skip rules that involve a personal account this user cannot see.
    if not can_access_account(r.account_id) or (r.to_account_id is not null and not can_access_account(r.to_account_id)) then
      continue;
    end if;
    guard := 0;
    loop
      d := recurring_occurrence(r.start_on, r.frequency, r.every, r.next_index);
      exit when d > p_upto or (r.ends_on is not null and d > r.ends_on) or guard >= 400;
      perform recurring_post_one(r, d);
      r.next_index := r.next_index + 1; guard := guard + 1; n := n + 1;
    end loop;
    update recurring_rules set next_index = r.next_index where id = r.id;
  end loop;
  return n;
end $$;

-- Confirm or skip the next due occurrence of a manual rule.
create function public.settle_recurring(p_rule uuid, p_action text, p_today date) returns date
language plpgsql set search_path = public as $$
declare r recurring_rules; d date;
begin
  select * into r from recurring_rules where id = p_rule for update;
  if not found or not is_household_member(r.household_id) then raise exception 'not allowed'; end if;
  if p_action not in ('post', 'skip') then raise exception 'unknown action'; end if;
  d := recurring_occurrence(r.start_on, r.frequency, r.every, r.next_index);
  if d > p_today then raise exception 'nothing is due yet'; end if;
  if r.ends_on is not null and d > r.ends_on then raise exception 'this schedule has ended'; end if;
  if p_action = 'post' then perform recurring_post_one(r, d); end if;
  update recurring_rules set next_index = next_index + 1 where id = r.id;
  return d;
end $$;

revoke all on function public.post_due_recurring(uuid, date), public.settle_recurring(uuid, text, date) from public, anon;
grant execute on function public.post_due_recurring(uuid, date), public.settle_recurring(uuid, text, date) to authenticated;
