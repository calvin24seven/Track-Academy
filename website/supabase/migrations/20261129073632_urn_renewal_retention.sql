alter table urn.applications drop constraint applications_issued_urn_key;
create index urn_app_issued_urn_idx on urn.applications(issued_urn) where issued_urn is not null;
alter table urn.applications alter column first_name drop not null;
alter table urn.applications alter column last_name drop not null;
alter table urn.applications alter column date_of_birth drop not null;

create function public.urn_resolve_duplicate(id uuid, decision text) returns void
language plpgsql security definer set search_path='' as $$
declare actor text := urn.require_staff(); a urn.applications;
begin
  if decision not in ('same_athlete','not_duplicate') then raise exception 'invalid decision'; end if;
  select * into a from urn.applications where applications.id=$1 for update;
  if not found or a.status in ('completed','withdrawn') or not ('possible_duplicate'=any(a.flags)) then raise exception 'no unresolved duplicate'; end if;
  if decision='same_athlete' and a.athlete_id is null then raise exception 'no athlete record linked'; end if;
  update urn.applications set flags=array_remove(flags,'possible_duplicate'),updated_at=now() where applications.id=$1;
  insert into urn.access_log(staff_email,action,application_ids,detail) values(actor,'update',array[$1],jsonb_build_object('duplicate_decision',decision));
end $$;
revoke all on function public.urn_resolve_duplicate(uuid,text) from public, anon;
grant execute on function public.urn_resolve_duplicate(uuid,text) to authenticated;

create or replace function urn.retention_run() returns void language plpgsql security definer set search_path='' as $$
begin
  update urn.applications set status='withdrawn',withdrawn_at=now(),purge_after=now(),updated_at=now()
    where status in ('new','awaiting_information') and created_at<now()-interval '12 months';
  delete from urn.notes where application_id in (select id from urn.applications where purge_after<=now() and minimised_at is null);
  update urn.status_history set note=null where application_id in (select id from urn.applications where purge_after<=now() and minimised_at is null);
  update urn.applications set submitted_by=null,urn_answer=null,other_club=null,existing_urn=null,
    ea_registered_name=null,ea_registered_dob=null,club_name=null,title=null,first_name=null,last_name=null,date_of_birth=null,
    sex_at_birth=null,athletic_status=null,postcode=null,house=null,address_line1=null,address_line2=null,address_line3=null,town=null,
    phone=null,email=null,guardian_name=null,guardian_relationship=null,guardian_phone=null,guardian_email=null,
    young_phone=null,young_email=null,minimised_at=now(),updated_at=now()
    where purge_after<=now() and minimised_at is null;
  delete from urn.alert_queue where created_at<now()-interval '90 days';
  delete from public.email_log where left(kind,4)='urn_' and created_at<now()-interval '90 days';
  delete from urn.consents where at<now()-interval '6 years';
  delete from urn.status_history where at<now()-interval '6 years';
  delete from urn.access_log where at<now()-interval '6 years';
  delete from urn.rate_limits where window_start<now()-interval '24 hours';
  update urn.athletes set retention_review_at=now() where retain_until<now() and retention_review_at is null;
end $$;
create or replace function public.urn_submit(payload jsonb, consents jsonb, ip_hash text, idem_key uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
declare a urn.applications; dob date; age int; category text; fee int; ref text; f text[] := '{}'; existing uuid; ath uuid; i int := 0;
begin
  if auth.role() <> 'service_role' then raise exception 'service role required' using errcode='42501'; end if;
  if idem_key is null or ip_hash !~ '^[a-f0-9]{64}$' then raise exception 'invalid request'; end if;
  select * into a from urn.applications where applications.idem_key=urn_submit.idem_key;
  if found then return jsonb_build_object('reference',a.reference,'fee_pence',a.fee_pence,'age_category',a.age_category); end if;
  insert into urn.rate_limits(ip_hash,window_start,count) values(urn_submit.ip_hash,date_trunc('hour',now()),1)
    on conflict on constraint rate_limits_pkey do update set count=urn.rate_limits.count+1;
  if (select count from urn.rate_limits r where r.ip_hash=urn_submit.ip_hash and r.window_start=date_trunc('hour',now()))>5 then
    raise exception 'rate limit exceeded' using errcode='P0001';
  end if;
  if length(payload::text)>18000 or jsonb_typeof(payload)<>'object' or jsonb_typeof(consents)<>'object' then raise exception 'invalid payload'; end if;
  dob := (payload->>'date_of_birth')::date;
  age := date_part('year',age(current_date,dob));
  if age < 4 or age > 100 then raise exception 'invalid age'; end if;
  select r.age_category into category from urn.age_rules r where age between r.min_age and r.max_age limit 1;
  select s.fee_pence into fee from urn.fee_schedule s where s.age_category=category and current_date between s.valid_from and s.valid_to limit 1;
  if fee is null then raise exception 'fee schedule missing'; end if;
  if nullif(trim(payload->>'first_name'),'') is null or nullif(trim(payload->>'last_name'),'') is null or
     nullif(trim(payload->>'email'),'') is null or nullif(trim(payload->>'phone'),'') is null or
     nullif(trim(payload->>'postcode'),'') is null or nullif(trim(payload->>'house'),'') is null or
     nullif(trim(payload->>'address_line1'),'') is null or nullif(trim(payload->>'town'),'') is null or
     nullif(trim(payload->>'title'),'') is null or nullif(trim(payload->>'athletic_status'),'') is null or
     nullif(trim(payload->>'sex_at_birth'),'') is null then raise exception 'required field missing'; end if;
  if (consents->'privacy_ack'->>'accepted')::boolean is distinct from true or
     nullif(consents->'privacy_ack'->>'wording','') is null or nullif(consents->'privacy_ack'->>'version','') is null then raise exception 'privacy acknowledgement required'; end if;
  if age < 18 and ((consents->'guardian_consent'->>'accepted')::boolean is distinct from true or
    nullif(consents->'guardian_consent'->>'wording','') is null or nullif(consents->'guardian_consent'->>'version','') is null or
    nullif(payload->>'guardian_name','') is null or nullif(payload->>'guardian_email','') is null or
    nullif(payload->>'guardian_phone','') is null or nullif(payload->>'guardian_relationship','') is null) then raise exception 'guardian consent and contact required'; end if;
  if age >=18 and payload->>'submitted_by'<>'adult_athlete' then raise exception 'invalid applicant'; end if;
  if age <16 and payload->>'submitted_by'<>'guardian' then raise exception 'guardian must submit'; end if;
  if payload->>'urn_answer'='yes' and (nullif(payload->>'ea_registered_name','') is null or nullif(payload->>'ea_registered_dob','') is null) then raise exception 'EA registered name and DOB required'; end if;
  if payload->>'other_club' in ('first_claim','second_claim') and nullif(payload->>'club_name','') is null then raise exception 'club name required'; end if;
  if not exists(select 1 from urn.options where kind='title' and value=payload->>'title' and active)
    or not exists(select 1 from urn.options where kind='sex_at_birth' and value=payload->>'sex_at_birth' and active)
    or not exists(select 1 from urn.options where kind='athletic_status' and value=payload->>'athletic_status' and active) then raise exception 'invalid option'; end if;
  if payload->>'other_club'='first_claim' then f:=array_append(f,'change_of_club'); end if;
  if payload->>'other_club'='second_claim' then f:=array_append(f,'second_claim'); end if;
  if payload->>'urn_answer'='unsure' then f:=array_append(f,'urn_unsure'); end if;
  if payload->>'urn_answer'='yes' and payload->>'other_club'='no' then f:=array_append(f,'renewal'); end if;
  select x.id into existing from urn.applications x where x.minimised_at is null and
    ((lower(x.first_name)=lower(payload->>'first_name') and lower(x.last_name)=lower(payload->>'last_name') and x.date_of_birth=dob)
     or (x.existing_urn is not null and x.existing_urn=payload->>'existing_urn')
     or (lower(x.email)=lower(payload->>'email') and x.date_of_birth=dob)) limit 1;
  select x.id into ath from urn.athletes x where
    (lower(x.first_name)=lower(payload->>'first_name') and lower(x.last_name)=lower(payload->>'last_name') and x.date_of_birth=dob)
    or (x.urn is not null and x.urn=payload->>'existing_urn') limit 1;
  if existing is not null or ath is not null then f:=array_append(f,'possible_duplicate'); end if;
  loop
    ref := 'TA-URN-'||upper(substr(replace(gen_random_uuid()::text,'-',''),1,6));
    exit when not exists(select 1 from urn.applications where reference=ref);
    i:=i+1; if i>10 then raise exception 'reference allocation failed'; end if;
  end loop;
  insert into urn.applications(reference,idem_key,status,submitted_by,urn_answer,other_club,existing_urn,ea_registered_name,ea_registered_dob,club_name,
    title,first_name,last_name,date_of_birth,sex_at_birth,athletic_status,age_category,postcode,house,address_line1,address_line2,address_line3,town,
    phone,email,guardian_name,guardian_relationship,guardian_phone,guardian_email,young_phone,young_email,fee_pence,flags,duplicate_of,athlete_id)
  values(ref,idem_key,case when 'change_of_club'=any(f) then 'awaiting_information' else 'new' end,
    payload->>'submitted_by',payload->>'urn_answer',payload->>'other_club',nullif(payload->>'existing_urn',''),payload->>'ea_registered_name',
    nullif(payload->>'ea_registered_dob','')::date,payload->>'club_name',payload->>'title',trim(payload->>'first_name'),trim(payload->>'last_name'),dob,
    payload->>'sex_at_birth',payload->>'athletic_status',category,upper(payload->>'postcode'),payload->>'house',payload->>'address_line1',
    payload->>'address_line2',payload->>'address_line3',payload->>'town',payload->>'phone',lower(payload->>'email'),
    payload->>'guardian_name',payload->>'guardian_relationship',payload->>'guardian_phone',lower(payload->>'guardian_email'),
    payload->>'young_phone',lower(payload->>'young_email'),fee,f,existing,ath) returning * into a;
  insert into urn.consents(application_id,kind,wording,version,ip_hash) values
    (a.id,'privacy_ack',consents->'privacy_ack'->>'wording',consents->'privacy_ack'->>'version',ip_hash);
  if age<18 then insert into urn.consents(application_id,kind,wording,version,ip_hash) values
    (a.id,'guardian_consent',consents->'guardian_consent'->>'wording',consents->'guardian_consent'->>'version',ip_hash); end if;
  insert into urn.status_history(application_id,to_status) values(a.id,a.status);
  insert into urn.alert_queue(application_id,kind,reference,age_category,flags) values(a.id,'staff_alert',ref,category,f);
  insert into urn.alert_queue(application_id,kind,recipient_email,reference) values(a.id,'confirmation',a.email,ref);
  insert into public.website_events(event_name,path) values('form_submitted','/competitions/urn-registration/');
  return jsonb_build_object('reference',ref,'fee_pence',fee,'age_category',category);
end $$;

create or replace function public.urn_list(filters jsonb default '{}', search text default '', page int default 1) returns jsonb
language plpgsql security definer set search_path='' as $$
declare actor text := urn.require_staff(); result jsonb;
begin
  if page<1 or page>10000 or length(search)>120 then raise exception 'invalid pagination'; end if;
  insert into urn.access_log(staff_email,action,detail) values(actor,'list',jsonb_build_object('page',page));
  select jsonb_build_object('rows',coalesce(jsonb_agg(to_jsonb(q)),'[]'::jsonb),
    'counts',(select coalesce(jsonb_object_agg(status,n),'{}'::jsonb) from (select status,count(*) n from urn.applications group by status) c)) into result
  from (select a.id,a.reference,coalesce(a.first_name,x.first_name) first_name,coalesce(a.last_name,x.last_name) last_name,
    a.age_category,a.status,a.flags,a.funding,a.assignee,
    floor(extract(epoch from now()-a.updated_at)/86400)::int as days_in_status
    from urn.applications a left join urn.athletes x on x.id=a.athlete_id
    where (filters->>'status' is null or a.status=filters->>'status')
    and (search='' or a.reference ilike '%'||search||'%' or coalesce(a.first_name,x.first_name) ilike '%'||search||'%'
      or coalesce(a.last_name,x.last_name) ilike '%'||search||'%' or a.postcode ilike '%'||search||'%' or a.issued_urn=search)
    and (filters->>'age_category' is null or a.age_category=filters->>'age_category')
    and (filters->>'funding' is null or a.funding=filters->>'funding')
    and (filters->>'assignee' is null or a.assignee=filters->>'assignee')
    and (filters->>'flag' is null or filters->>'flag'=any(a.flags))
    and (filters->>'from' is null or a.created_at >= (filters->>'from')::date)
    and (filters->>'to' is null or a.created_at < (filters->>'to')::date + interval '1 day')
    order by a.updated_at asc limit 25 offset (page-1)*25) q;
  return result;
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
    if coalesce(data->>'urn','') !~ '^[0-9]{6,12}$' or exists(select 1 from urn.athletes where urn=data->>'urn' and athletes.id is distinct from a.athlete_id) then raise exception 'invalid or duplicate URN'; end if;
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
