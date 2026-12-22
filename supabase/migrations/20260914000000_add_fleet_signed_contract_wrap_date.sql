alter table public.fleet_signed_contracts
  add column if not exists wraped_at timestamptz;

do $$
begin
  if not exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename = 'fleet_signed_contracts'
      and policyname = 'fleet_owners_select_signed_contracts'
  ) then
    create policy fleet_owners_select_signed_contracts
      on public.fleet_signed_contracts for select to authenticated
      using (fleet_id = (select auth.uid()));
  end if;
  if not exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename = 'fleet_signed_contracts'
      and policyname = 'fleet_owners_update_signed_contracts'
  ) then
    create policy fleet_owners_update_signed_contracts
      on public.fleet_signed_contracts for update to authenticated
      using (fleet_id = (select auth.uid()))
      with check (fleet_id = (select auth.uid()));
  end if;
  if not exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename = 'fleet_signed_contracts'
      and policyname = 'fleet_owners_delete_signed_contracts'
  ) then
    create policy fleet_owners_delete_signed_contracts
      on public.fleet_signed_contracts for delete to authenticated
      using (fleet_id = (select auth.uid()));
  end if;
end
$$;
