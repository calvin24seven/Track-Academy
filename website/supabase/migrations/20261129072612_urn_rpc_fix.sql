create or replace function public.urn_get(id uuid) returns jsonb language plpgsql security definer set search_path='' as $$
declare actor text := urn.require_staff(); result jsonb;
begin
  select jsonb_build_object('application',to_jsonb(a)-'idem_key',
    'notes',(select coalesce(jsonb_agg(to_jsonb(n) order by n.at),'[]'::jsonb) from urn.notes n where n.application_id=a.id),
    'history',(select coalesce(jsonb_agg(to_jsonb(h) order by h.at),'[]'::jsonb) from urn.status_history h where h.application_id=a.id)) into result
  from urn.applications a where a.id=$1;
  if result is null then raise exception 'not found'; end if;
  insert into urn.access_log(staff_email,action,application_ids) values(actor,'view',array[id]);
  return result;
end $$;

create or replace function public.urn_update(id uuid, patch jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare actor text := urn.require_staff(); a urn.applications; mt urn.membership_types; role_name text;
begin
  if jsonb_typeof(patch)<>'object' or patch - array['membership_type_id','request_payment','roles','date_of_election','funding','subsidy_pence','approve_funding','assignee'] <> '{}'::jsonb then raise exception 'invalid patch'; end if;
  select * into a from urn.applications where applications.id=urn_update.id for update;
  if not found or a.status in ('completed','withdrawn') then raise exception 'not editable'; end if;
  if patch ? 'membership_type_id' then
    select * into mt from urn.membership_types where membership_types.id=(patch->>'membership_type_id')::uuid and active;
    if not found then raise exception 'invalid membership type'; end if;
    a.membership_type_id:=mt.id; a.membership_cost_pence:=mt.cost_pence;
  end if;
  if patch ? 'roles' then
    if jsonb_typeof(patch->'roles')<>'array' then raise exception 'invalid roles'; end if;
    select coalesce(array_agg(value),'{}') into a.roles from jsonb_array_elements_text(patch->'roles');
    foreach role_name in array a.roles loop
      if not exists(select 1 from urn.roles where name=role_name and active) then raise exception 'invalid role'; end if;
    end loop;
  end if;
  if patch ? 'date_of_election' then a.date_of_election:=(patch->>'date_of_election')::date; end if;
  if patch ? 'request_payment' then a.request_payment:=(patch->>'request_payment')::boolean; end if;
  if patch ? 'assignee' then
    if patch->>'assignee' is not null and not exists(select 1 from urn.staff where email=patch->>'assignee' and active) then raise exception 'invalid assignee'; end if;
    a.assignee:=patch->>'assignee';
  end if;
  if patch ? 'funding' then
    a.funding:=patch->>'funding'; a.subsidy_pence:=nullif(patch->>'subsidy_pence','')::int;
    a.funding_approved_by:=null; a.funding_approved_at:=null;
  end if;
  if patch ? 'approve_funding' and (patch->>'approve_funding')::boolean then
    perform urn.require_staff('admin');
    if a.funding not in ('club_funded','subsidised') then raise exception 'no approval needed'; end if;
    a.funding_approved_by:=actor; a.funding_approved_at:=now();
  end if;
  update urn.applications set membership_type_id=a.membership_type_id,membership_cost_pence=a.membership_cost_pence,
    roles=a.roles,date_of_election=a.date_of_election,request_payment=a.request_payment,assignee=a.assignee,
    funding=a.funding,subsidy_pence=a.subsidy_pence,funding_approved_by=a.funding_approved_by,
    funding_approved_at=a.funding_approved_at,updated_at=now() where applications.id=$1;
  insert into urn.access_log(staff_email,action,application_ids,detail) values(actor,'update',array[id],jsonb_build_object('fields',(select jsonb_agg(key) from jsonb_object_keys(patch) key)));
  return public.urn_get(id);
end $$;

create or replace function public.urn_transition(id uuid, to_status text, data jsonb default '{}') returns jsonb
language plpgsql security definer set search_path='' as $$
declare actor text := urn.require_staff(); a urn.applications; ath uuid; previous text;
begin
  select * into a from urn.applications where applications.id=urn_transition.id for update;
  if not found then raise exception 'not found'; end if;
  previous:=a.status;
  if (previous,to_status) not in (('new','awaiting_information'),('new','ready_to_register'),('awaiting_information','ready_to_register'),
    ('ready_to_register','submitted_to_ea'),('submitted_to_ea','urn_issued'),('urn_issued','completed')) then
    if to_status='withdrawn' and previous not in ('completed','withdrawn') then
      if length(trim(coalesce(data->>'reason','')))<3 then raise exception 'withdrawal reason required'; end if;
    elsif (previous,to_status) in (('awaiting_information','new'),('ready_to_register','awaiting_information'),
      ('submitted_to_ea','ready_to_register'),('urn_issued','submitted_to_ea')) then
      perform urn.require_staff('admin');
      if length(trim(coalesce(data->>'note','')))<3 then raise exception 'rollback note required'; end if;
    else raise exception 'invalid transition'; end if;
  end if;
  if to_status='awaiting_information' and length(trim(coalesce(data->>'note','')))<3 then raise exception 'note required'; end if;
  if to_status='ready_to_register' and (a.membership_type_id is null or cardinality(a.roles)=0 or a.date_of_election is null
    or a.funding='pending' or (a.funding in ('club_funded','subsidised') and a.funding_approved_at is null)
    or 'possible_duplicate'=any(a.flags)) then raise exception 'application is not ready'; end if;
  if to_status='urn_issued' then
    if coalesce(data->>'urn','') !~ '^[0-9]{6,12}$' or exists(select 1 from urn.athletes where urn=data->>'urn') then raise exception 'invalid or duplicate URN'; end if;
    a.issued_urn:=data->>'urn'; a.issued_at:=now(); a.issued_actor:=actor;
  end if;
  if to_status='submitted_to_ea' then a.submitted_at:=now(); a.submitted_actor:=actor; end if;
  if to_status='completed' then
    select x.id into ath from urn.athletes x where (x.urn=a.issued_urn) or (lower(x.first_name)=lower(a.first_name) and lower(x.last_name)=lower(a.last_name) and x.date_of_birth=a.date_of_birth) limit 1;
    if ath is null then insert into urn.athletes(first_name,last_name,date_of_birth,urn,season,membership_type_id,funding,processed_by,processed_at)
      values(a.first_name,a.last_name,a.date_of_birth,a.issued_urn,to_char(current_date,'YYYY'),a.membership_type_id,a.funding,actor,now()) returning athletes.id into ath;
    else update urn.athletes set urn=a.issued_urn,registration_status='active',membership_type_id=a.membership_type_id,
      funding=a.funding,processed_by=actor,processed_at=now() where athletes.id=ath; end if;
    a.athlete_id:=ath; a.completed_at:=now(); a.completed_actor:=actor; a.purge_after:=now()+interval '90 days';
    insert into urn.alert_queue(application_id,kind,recipient_email,reference) values(a.id,'complete',a.email,a.reference);
  end if;
  if to_status='withdrawn' then a.withdrawn_at:=now(); a.withdrawn_actor:=actor; a.purge_after:=now()+interval '90 days'; end if;
  update urn.applications set status=to_status,issued_urn=a.issued_urn,issued_at=a.issued_at,issued_actor=a.issued_actor,
    submitted_at=a.submitted_at,submitted_actor=a.submitted_actor,completed_at=a.completed_at,completed_actor=a.completed_actor,
    withdrawn_at=a.withdrawn_at,withdrawn_actor=a.withdrawn_actor,athlete_id=a.athlete_id,purge_after=a.purge_after,updated_at=now()
    where applications.id=$1;
  insert into urn.status_history(application_id,from_status,to_status,actor,note) values(id,previous,to_status,actor,left(coalesce(data->>'note',data->>'reason'),1000));
  insert into urn.access_log(staff_email,action,application_ids,detail) values(actor,'update',array[id],jsonb_build_object('status',to_status));
  return public.urn_get(id);
end $$;

create or replace function public.urn_link_duplicate(id uuid, other_id uuid) returns void language plpgsql security definer set search_path='' as $$
declare actor text := urn.require_staff(); begin
  if id=other_id or not exists(select 1 from urn.applications where applications.id=other_id) then raise exception 'invalid link'; end if;
  update urn.applications set duplicate_of=other_id,flags=array_append(array_remove(flags,'possible_duplicate'),'confirmed_duplicate'),updated_at=now() where applications.id=$1;
  if not found then raise exception 'not found'; end if;
  insert into urn.access_log(staff_email,action,application_ids) values(actor,'update',array[id,other_id]);
end $$;

create or replace function public.urn_request_info(id uuid, template text) returns void language plpgsql security definer set search_path='' as $$
declare actor text := urn.require_staff(); a urn.applications; begin
  if template not in ('check_detail','change_of_club') then raise exception 'invalid template'; end if;
  select * into a from urn.applications where applications.id=$1;
  if not found or a.email is null then raise exception 'not found'; end if;
  insert into urn.alert_queue(application_id,kind,recipient_email,reference) values(id,'request_info',a.email,a.reference);
  insert into urn.access_log(staff_email,action,application_ids,detail) values(actor,'update',array[id],jsonb_build_object('template',template));
end $$;

create or replace function public.urn_log_copy(id uuid) returns void language plpgsql security definer set search_path='' as $$
declare actor text := urn.require_staff(); begin
  if not exists(select 1 from urn.applications where applications.id=$1) then raise exception 'not found'; end if;
  insert into urn.access_log(staff_email,action,application_ids) values(actor,'copy',array[id]);
end $$;

create or replace function public.urn_athlete_get(id uuid) returns jsonb language plpgsql security definer set search_path='' as $$
declare actor text := urn.require_staff(); result jsonb; begin
  select jsonb_build_object('athlete',to_jsonb(a),'applications',(select coalesce(jsonb_agg(jsonb_build_object('id',id,'reference',reference,'status',status)),'[]'::jsonb) from urn.applications where athlete_id=a.id)) into result from urn.athletes a where a.id=$1;
  if result is null then raise exception 'not found'; end if;
  insert into urn.access_log(staff_email,action) values(actor,'view'); return result;
end $$;
