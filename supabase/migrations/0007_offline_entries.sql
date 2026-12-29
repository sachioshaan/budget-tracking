-- Entries typed while offline carry an id made on the phone, so syncing twice never duplicates them.
alter table public.transactions add column client_id uuid;
create unique index transactions_client_id_uq on public.transactions (client_id);
