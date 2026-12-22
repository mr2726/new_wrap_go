alter table public.vehicles
  add column if not exists driver_contract_id bigint;

update public.vehicles v set driver_contract_id = d.contractid
  from public.drivers d
  where v.invite_code::text = d.carid::text
    and lower(btrim(v.signeddriveremail)) = lower(btrim(d.email))
    and d.contractid is not null and v.driver_contract_id is null;

create or replace function public.replace_fleet_vehicle_driver(
  p_vehicle_id text, p_email text, p_invite_code text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v public.vehicles%rowtype;
  old_driver public.drivers%rowtype;
  old_email text;
  target_email text := lower(btrim(p_email));
  effective_code text := upper(btrim(p_invite_code));
  current_contract bigint;
  existing_target public.fleet_signed_contracts.id%type;
begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;
  if target_email is null or target_email = '' or target_email !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$' then
    raise exception 'Invalid driver email';
  end if;
  if effective_code is null or effective_code !~ '^[A-Z0-9]{6}$' then
    raise exception 'Invalid invite code';
  end if;

  select * into v from public.vehicles
    where id::text = p_vehicle_id and fleetownerid = auth.uid() for update;
  if not found then raise exception 'Vehicle not found for this fleet'; end if;

  if lower(btrim(v.signeddriveremail)) = target_email then
    effective_code := coalesce(nullif(v.invite_code, ''), effective_code);
    update public.vehicles set invite_code = effective_code, signeddriveremail = target_email where id = v.id;
    return jsonb_build_object('invite_code', effective_code);
  end if;

  if effective_code = v.invite_code then
    loop
      effective_code := upper(substr(md5(random()::text || clock_timestamp()::text), 1, 6));
      exit when effective_code <> v.invite_code
        and not exists (select 1 from public.vehicles where invite_code = effective_code);
    end loop;
  end if;

  if v.invite_code is not null then
    select * into old_driver from public.drivers
      where carid::text = v.invite_code::text
      order by case when lower(btrim(email)) = lower(btrim(v.signeddriveremail)) then 0 else 1 end,
        created_at desc nulls last
      limit 1;
  end if;
  old_email := coalesce(nullif(lower(btrim(v.signeddriveremail)), ''), nullif(lower(btrim(old_driver.email)), ''));
  current_contract := coalesce(v.driver_contract_id, old_driver.contractid);

  if exists (
    select 1 from public.vehicles where invite_code = effective_code and id <> v.id
  ) then raise exception 'Invite code already belongs to another vehicle'; end if;

  if v.invite_code is not null then
    update public.drivers set carid = null, contractid = null
      where carid::text = v.invite_code::text
        and (email is null or lower(btrim(email)) <> target_email);
  end if;

  if current_contract is not null and old_email is not null and old_email <> target_email then
    select id into existing_target from public.fleet_signed_contracts
      where contract_id = current_contract and fleet_id = auth.uid()
        and lower(btrim(driver_email)) = target_email
      order by signed_at desc nulls last limit 1;
    if found then
      update public.fleet_signed_contracts set status = case when v.wraped_at is not null then 'active' else 'in progress' end
        where id = existing_target;
      delete from public.fleet_signed_contracts
        where contract_id = current_contract and fleet_id = auth.uid()
          and lower(btrim(driver_email)) = old_email and id <> existing_target;
    else
      update public.fleet_signed_contracts set driver_email = target_email
        where id = (
          select id from public.fleet_signed_contracts
            where contract_id = current_contract and fleet_id = auth.uid()
              and lower(btrim(driver_email)) = old_email
            order by signed_at desc nulls last limit 1
        );
      if not found then
        insert into public.fleet_signed_contracts (contract_id, fleet_id, driver_email, signed_at, status)
          values (current_contract, auth.uid(), target_email, now(),
            case when v.wraped_at is not null then 'active' else 'in progress' end);
      end if;
    end if;
  end if;

  update public.vehicles
    set invite_code = effective_code, signeddriveremail = target_email, driver_contract_id = current_contract
    where id = v.id;
  return jsonb_build_object('invite_code', effective_code);
end;
$$;

create or replace function public.sync_fleet_vehicle_driver_contract()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  vehicle_contract bigint;
begin
  if tg_op = 'INSERT' or new.carid is distinct from old.carid or new.email is distinct from old.email then
    if new.carid is not null and new.email is not null then
      select driver_contract_id into vehicle_contract from public.vehicles
        where invite_code::text = new.carid::text
          and lower(btrim(signeddriveremail)) = lower(btrim(new.email))
          and driver_contract_id is not null
        limit 1;
      if found then new.contractid := vehicle_contract; end if;
    end if;
  end if;
  return new;
end;
$$;

create or replace function public.remember_fleet_vehicle_driver_contract()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.carid is not null and new.contractid is not null and new.email is not null then
    update public.vehicles set driver_contract_id = new.contractid
      where invite_code::text = new.carid::text
        and lower(btrim(signeddriveremail)) = lower(btrim(new.email))
        and driver_contract_id is distinct from new.contractid;
  end if;
  return new;
end;
$$;

drop trigger if exists fleet_vehicle_driver_contract_inherit on public.drivers;
create trigger fleet_vehicle_driver_contract_inherit
  before insert or update of carid, email on public.drivers
  for each row execute function public.sync_fleet_vehicle_driver_contract();

drop trigger if exists fleet_vehicle_driver_contract_remember on public.drivers;
create trigger fleet_vehicle_driver_contract_remember
  after insert or update of contractid, carid, email on public.drivers
  for each row execute function public.remember_fleet_vehicle_driver_contract();

revoke all on function public.replace_fleet_vehicle_driver(text, text, text) from public;
grant execute on function public.replace_fleet_vehicle_driver(text, text, text) to authenticated;
