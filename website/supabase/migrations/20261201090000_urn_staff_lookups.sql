-- Staff UI bootstrap: who am I, plus the dropdown lists every URN processor needs.
-- urn_settings_get is admin-only, so processors had no way to load membership types or roles.
create or replace function public.urn_me()
returns jsonb language plpgsql stable security definer set search_path = ''
as $$
declare v_email text := urn.require_staff(); v_role text;
begin
  select s.urn_role into v_role from urn.staff s where s.email = v_email;
  return jsonb_build_object('email', v_email, 'role', v_role);
end $$;

create or replace function public.urn_lookups()
returns jsonb language plpgsql stable security definer set search_path = ''
as $$
declare v_email text := urn.require_staff();
begin
  return jsonb_build_object(
    'membership_types', (select coalesce(jsonb_agg(jsonb_build_object('id', m.id, 'name', m.name, 'cost_pence', m.cost_pence,
        'includes_ea_fee', m.includes_ea_fee) order by m.sort, m.name), '[]'::jsonb) from urn.membership_types m where m.active),
    'roles', (select coalesce(jsonb_agg(r.name order by r.sort, r.name), '[]'::jsonb) from urn.roles r where r.active),
    'staff', (select coalesce(jsonb_agg(s.email order by s.email), '[]'::jsonb) from urn.staff s where s.active),
    'age_categories', (select coalesce(jsonb_agg(a.age_category order by a.min_age), '[]'::jsonb) from urn.age_rules a)
  );
end $$;

revoke all on function public.urn_me() from public, anon;
revoke all on function public.urn_lookups() from public, anon;
grant execute on function public.urn_me() to authenticated;
grant execute on function public.urn_lookups() to authenticated;
