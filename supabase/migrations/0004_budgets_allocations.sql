-- Budgets (per expense category), per-period amounts for variable budgets,
-- income distribution rules, and a record of each distribution run.

create table public.budgets (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  category_id uuid not null references public.categories(id) on delete restrict,
  type text not null check (type in ('recurring_fixed', 'recurring_variable', 'one_time')),
  amount bigint not null check (amount > 0),   -- hundredths; the template amount for recurring budgets
  starts_on date not null,
  ends_on date,
  notes text,
  created_at timestamptz not null default now(),
  check (ends_on is null or ends_on >= starts_on),
  check (type <> 'one_time' or ends_on is not null)
);
create index on public.budgets (household_id);
-- One open-ended recurring budget per category, so a period never has two competing limits.
create unique index budgets_one_recurring_per_category
  on public.budgets (household_id, category_id)
  where type in ('recurring_fixed', 'recurring_variable') and ends_on is null;

-- A variable budget can have a different amount in a given budget period.
create table public.budget_overrides (
  budget_id uuid not null references public.budgets(id) on delete cascade,
  period_start date not null,
  amount bigint not null check (amount > 0),
  primary key (budget_id, period_start)
);

create table public.allocation_rules (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  name text not null,
  from_account_id uuid not null references public.accounts(id) on delete cascade,
  to_account_id uuid not null references public.accounts(id) on delete cascade,
  kind text not null check (kind in ('fixed', 'percent', 'budget')),
  amount bigint check (amount > 0),
  percent numeric(5, 2) check (percent > 0 and percent <= 100),
  budget_id uuid references public.budgets(id) on delete restrict,
  sort_order int not null default 0,
  created_at timestamptz not null default now(),
  check (from_account_id <> to_account_id),
  check (kind <> 'fixed' or amount is not null),
  check (kind <> 'percent' or percent is not null),
  check (kind <> 'budget' or budget_id is not null)
);
create index on public.allocation_rules (household_id, sort_order);

create table public.allocation_runs (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  income_transaction_id uuid unique references public.transactions(id) on delete set null,
  run_on date not null,
  amount bigint not null,
  created_by uuid references auth.users(id),
  created_at timestamptz not null default now(),
  summary jsonb
);

alter table public.budgets enable row level security;
alter table public.budget_overrides enable row level security;
alter table public.allocation_rules enable row level security;
alter table public.allocation_runs enable row level security;

create policy budgets_all on public.budgets for all to authenticated
  using (is_household_member(household_id)) with check (is_household_member(household_id));
create policy budget_overrides_all on public.budget_overrides for all to authenticated
  using (exists (select 1 from budgets b where b.id = budget_id and is_household_member(b.household_id)))
  with check (exists (select 1 from budgets b where b.id = budget_id and is_household_member(b.household_id)));
create policy allocation_rules_all on public.allocation_rules for all to authenticated
  using (is_household_member(household_id)) with check (is_household_member(household_id));
create policy allocation_runs_read on public.allocation_runs for select to authenticated
  using (is_household_member(household_id));
create policy allocation_runs_insert on public.allocation_runs for insert to authenticated
  with check (is_household_member(household_id));
create policy allocation_runs_delete on public.allocation_runs for delete to authenticated
  using (is_household_member(household_id));

-- Creates every transfer of a distribution and records the run, all or nothing.
-- p_items: [{ "from": uuid, "to": uuid, "amount": bigint, "note": text }]
create function public.run_allocation(
  p_household uuid, p_income uuid, p_date date, p_amount bigint, p_items jsonb
) returns jsonb
language plpgsql set search_path = public as $$
declare
  i jsonb; total bigint := 0; n int := 0;
begin
  if auth.uid() is null or not is_household_member(p_household) then raise exception 'not allowed'; end if;
  if p_income is not null and exists (select 1 from allocation_runs where income_transaction_id = p_income) then
    raise exception 'this income has already been distributed';
  end if;
  if jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then raise exception 'nothing to distribute'; end if;

  for i in select * from jsonb_array_elements(p_items) loop
    total := total + (i->>'amount')::bigint;
  end loop;
  if total > p_amount then raise exception 'the transfers (%) are more than the income (%)', total, p_amount; end if;

  for i in select * from jsonb_array_elements(p_items) loop
    perform create_transfer((i->>'from')::uuid, (i->>'to')::uuid, p_date, (i->>'amount')::bigint, i->>'note');
    n := n + 1;
  end loop;

  insert into allocation_runs (household_id, income_transaction_id, run_on, amount, created_by, summary)
  values (p_household, p_income, p_date, p_amount, auth.uid(), jsonb_build_object('transfers', n, 'total', total));
  return jsonb_build_object('transfers', n, 'total', total, 'left', p_amount - total);
end $$;

revoke all on function public.run_allocation(uuid, uuid, date, bigint, jsonb) from public, anon;
grant execute on function public.run_allocation(uuid, uuid, date, bigint, jsonb) to authenticated;
