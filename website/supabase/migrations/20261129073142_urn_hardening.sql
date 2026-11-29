create or replace function public.urn_submit(payload jsonb, consents jsonb, ip_hash text, idem_key uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
declare a urn.applications; dob date; age int; category text; fee int; ref text; f text[] := '{}'; existing uuid; i int := 0;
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
  if existing is not null or exists(select 1 from urn.athletes x where
    (lower(x.first_name)=lower(payload->>'first_name') and lower(x.last_name)=lower(payload->>'last_name') and x.date_of_birth=dob)
    or x.urn=payload->>'existing_urn') then f:=array_append(f,'possible_duplicate'); end if;
  loop
    ref := 'TA-URN-'||upper(substr(replace(gen_random_uuid()::text,'-',''),1,6));
    exit when not exists(select 1 from urn.applications where reference=ref);
    i:=i+1; if i>10 then raise exception 'reference allocation failed'; end if;
  end loop;
  insert into urn.applications(reference,idem_key,status,submitted_by,urn_answer,other_club,existing_urn,ea_registered_name,ea_registered_dob,club_name,
    title,first_name,last_name,date_of_birth,sex_at_birth,athletic_status,age_category,postcode,house,address_line1,address_line2,address_line3,town,
    phone,email,guardian_name,guardian_relationship,guardian_phone,guardian_email,young_phone,young_email,fee_pence,flags,duplicate_of)
  values(ref,idem_key,case when 'change_of_club'=any(f) then 'awaiting_information' else 'new' end,
    payload->>'submitted_by',payload->>'urn_answer',payload->>'other_club',nullif(payload->>'existing_urn',''),payload->>'ea_registered_name',
    nullif(payload->>'ea_registered_dob','')::date,payload->>'club_name',payload->>'title',trim(payload->>'first_name'),trim(payload->>'last_name'),dob,
    payload->>'sex_at_birth',payload->>'athletic_status',category,upper(payload->>'postcode'),payload->>'house',payload->>'address_line1',
    payload->>'address_line2',payload->>'address_line3',payload->>'town',payload->>'phone',lower(payload->>'email'),
    payload->>'guardian_name',payload->>'guardian_relationship',payload->>'guardian_phone',lower(payload->>'guardian_email'),
    payload->>'young_phone',lower(payload->>'young_email'),fee,f,existing) returning * into a;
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
  from (select id,reference,first_name,last_name,age_category,status,flags,funding,assignee,
    floor(extract(epoch from now()-updated_at)/86400)::int as days_in_status
    from urn.applications a where (filters->>'status' is null or a.status=filters->>'status')
    and (search='' or reference ilike '%'||search||'%' or first_name ilike '%'||search||'%' or last_name ilike '%'||search||'%' or postcode ilike '%'||search||'%' or issued_urn=search)
    and (filters->>'age_category' is null or age_category=filters->>'age_category')
    and (filters->>'funding' is null or funding=filters->>'funding')
    and (filters->>'assignee' is null or assignee=filters->>'assignee')
    and (filters->>'flag' is null or filters->>'flag'=any(flags))
    and (filters->>'from' is null or created_at >= (filters->>'from')::date)
    and (filters->>'to' is null or created_at < (filters->>'to')::date + interval '1 day')
    order by updated_at asc limit 25 offset (page-1)*25) q;
  return result;
end $$;

create or replace function public.urn_link_duplicate(id uuid, other_id uuid) returns void language plpgsql security definer set search_path='' as $$
declare actor text := urn.require_staff(); begin
  if id=other_id or not exists(select 1 from urn.applications where applications.id=other_id) then raise exception 'invalid link'; end if;
  update urn.applications set duplicate_of=other_id,flags=array_append(array_remove(flags,'possible_duplicate'),'confirmed_duplicate'),updated_at=now() where applications.id=$1;
  if not found then raise exception 'not found'; end if;
  insert into urn.access_log(staff_email,action,application_ids) values(actor,'update',array[id,other_id]);
  perform public.urn_transition(id,'withdrawn',jsonb_build_object('reason','Duplicate linked to '||other_id::text));
end $$;

create or replace function public.urn_log_copy(id uuid) returns void language plpgsql security definer set search_path='' as $$
declare actor text := urn.require_staff(); session_id text := auth.jwt()->>'session_id'; begin
  if not exists(select 1 from urn.applications where applications.id=$1) then raise exception 'not found'; end if;
  if session_id is null or not exists(select 1 from urn.access_log where staff_email=actor and action='copy'
    and application_ids=array[$1] and detail->>'session_id'=session_id) then
    insert into urn.access_log(staff_email,action,application_ids,detail) values(actor,'copy',array[id],jsonb_build_object('session_id',session_id));
  end if;
end $$;

create or replace function public.urn_staff_list() returns jsonb language plpgsql security definer set search_path='' as $$
declare actor text := urn.require_staff('admin'); result jsonb; begin
  select coalesce(jsonb_agg(jsonb_build_object('email',s.email,'urn_role',s.urn_role,'active',s.active,
    'receives_alerts',s.receives_alerts,'mfa_enrolled',exists(select 1 from auth.users u
      join auth.mfa_factors f on f.user_id=u.id where lower(u.email)=s.email and f.factor_type='totp' and f.status='verified'))),'[]'::jsonb)
    into result from urn.staff s;
  insert into urn.access_log(staff_email,action) values(actor,'access'); return result;
end $$;

create or replace function public.urn_staff_save(email text, role text, active boolean, alerts boolean) returns void language plpgsql security definer set search_path='' as $$
declare actor text := urn.require_staff('admin'); begin
  if email=actor and not active then raise exception 'cannot disable self'; end if;
  insert into urn.staff(email,urn_role,active,receives_alerts) values(lower($1),$2,$3,$4)
    on conflict on constraint staff_pkey do update set urn_role=excluded.urn_role,active=excluded.active,receives_alerts=excluded.receives_alerts;
  if $3 then update public.ta_staff_accounts set active=true where ta_staff_accounts.email=lower($1); end if;
  insert into urn.access_log(staff_email,action,detail) values(actor,'access',jsonb_build_object('target',email,'role',role,'active',active));
end $$;

insert into urn.membership_types(name,cost_pence,includes_ea_fee,sort) values ('Athlete Registration',0,false,1),('U10 Scheme',0,false,2) on conflict(name) do nothing;
insert into urn.roles(name,sort) values ('Athlete',1) on conflict(name) do nothing;
