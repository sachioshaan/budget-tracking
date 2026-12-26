-- Lets members revoke invites, leave a household, and lets the owner remove members.

create function public.is_household_owner(hid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from household_members
    where household_id = hid and user_id = auth.uid() and role = 'owner'
  );
$$;

create policy invites_delete on public.household_invites for delete to authenticated
  using (is_household_member(household_id));

create policy members_delete on public.household_members for delete to authenticated
  using (
    (user_id = auth.uid() and role = 'member')
    or (user_id <> auth.uid() and is_household_owner(household_id))
  );
