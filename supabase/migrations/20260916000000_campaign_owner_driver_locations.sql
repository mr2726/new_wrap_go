do $$
begin
  if not exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename = 'drivers'
      and policyname = 'campaign_owners_select_linked_drivers'
  ) then
    create policy campaign_owners_select_linked_drivers
      on public.drivers for select to authenticated
      using (
        exists (
          select 1 from public.campaigns c
          where c.id = drivers.contractid and c.ownerid = (select auth.uid())
        )
      );
  end if;
  if not exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename = 'fleet_signed_contracts'
      and policyname = 'campaign_owners_select_linked_signed_contracts'
  ) then
    create policy campaign_owners_select_linked_signed_contracts
      on public.fleet_signed_contracts for select to authenticated
      using (
        exists (
          select 1 from public.campaigns c
          where c.id = fleet_signed_contracts.contract_id and c.ownerid = (select auth.uid())
        )
      );
  end if;
  if not exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename = 'driver_location_updates'
      and policyname = 'campaign_owners_select_driver_locations'
  ) then
    create policy campaign_owners_select_driver_locations
      on public.driver_location_updates for select to authenticated
      using (
        exists (
          select 1 from public.campaigns c
          where c.ownerid = (select auth.uid())
            and (
              exists (
                select 1 from public.drivers d
                where d.contractid = c.id
                  and lower(btrim(d.email)) = lower(btrim(driver_location_updates.driver_email))
              )
              or exists (
                select 1 from public.fleet_signed_contracts s
                where s.contract_id = c.id
                  and lower(btrim(s.driver_email)) = lower(btrim(driver_location_updates.driver_email))
              )
            )
        )
      );
  end if;
end
$$;

grant select on public.driver_location_updates to authenticated;
