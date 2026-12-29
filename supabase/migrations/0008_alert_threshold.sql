-- At what share of a budget you want to be warned (default 80%).
alter table public.households
  add column alert_threshold_pct smallint not null default 80 check (alert_threshold_pct between 1 and 100);
