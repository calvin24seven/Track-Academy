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
    nullif(payload->>'guardian_name','') is null or nullif(payload->>'guardian_email','') is null or
    nullif(payload->>'guardian_phone','') is null or nullif(payload->>'guardian_relationship','') is null) then raise exception 'guardian consent and contact required'; end if;
  if age >=18 and payload->>'submitted_by'<>'adult_athlete' then raise exception 'invalid applicant'; end if;
  if age <16 and payload->>'submitted_by'<>'guardian' then raise exception 'guardian must submit'; end if;
  if payload->>'urn_answer'='yes' and nullif(payload->>'ea_registered_name','') is null then raise exception 'EA registered name required'; end if;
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
