create or replace function urn.require_staff(required_role text default 'processor') returns text
language plpgsql security definer set search_path = '' as $$
declare v_email text := lower(auth.jwt()->>'email'); actual text;
begin
  if auth.uid() is null or auth.jwt()->>'aal' <> 'aal2' then raise exception 'URN access requires MFA' using errcode='42501'; end if;
  select s.urn_role into actual from urn.staff s join public.ta_staff_accounts a on a.email=s.email
  where s.email=v_email and s.active and a.active;
  if actual is null or (required_role='admin' and actual<>'admin') then raise exception 'URN access denied' using errcode='42501'; end if;
  return v_email;
end $$;
