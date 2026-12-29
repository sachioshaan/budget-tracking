-- Auto-categorization rules: when a merchant or statement text contains `pattern`, use `category_id`.

create table public.category_rules (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  pattern text not null check (length(btrim(pattern)) between 2 and 80),
  pattern_key text generated always as (lower(btrim(pattern))) stored,
  category_id uuid not null references public.categories(id) on delete cascade,
  priority int not null default 0,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  unique (household_id, pattern_key)
);
create index on public.category_rules (household_id);

alter table public.category_rules enable row level security;
create policy category_rules_all on public.category_rules for all to authenticated
  using (is_household_member(household_id)) with check (is_household_member(household_id));
