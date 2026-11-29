-- England Athletics URN registrations. Depends on 20261125124546_admin_foundation.sql.
create extension if not exists pg_cron with schema pg_catalog;
create schema urn;
revoke all on schema urn from public, anon, authenticated;

create table urn.staff (
  email text primary key references public.ta_staff_accounts(email),
  urn_role text not null check (urn_role in ('admin','processor')),
  active boolean not null default false,
  receives_alerts boolean not null default false,
  check (not receives_alerts or active)
);
create table urn.age_rules (
  age_category text primary key check (age_category ~ '^U[0-9]{1,2}$|^SENIOR$'),
  min_age int not null check (min_age >= 4), max_age int not null check (max_age <= 100),
  rule text not null check (rule in ('declare_only','must_register')),
  check (min_age <= max_age)
);
create table urn.fee_schedule (
  id uuid primary key default gen_random_uuid(), season text not null check (length(season) between 4 and 20),
  age_category text not null references urn.age_rules(age_category),
  fee_pence int not null check (fee_pence >= 0), valid_from date not null, valid_to date not null,
  check (valid_to >= valid_from), unique (season, age_category, valid_from)
);
create table urn.membership_types (
  id uuid primary key default gen_random_uuid(), name text not null unique check (length(name) between 1 and 120),
  cost_pence int not null default 0 check (cost_pence >= 0), includes_ea_fee boolean not null default false,
  active boolean not null default true, sort int not null default 0
);
create table urn.roles (
  id uuid primary key default gen_random_uuid(), name text not null unique check (length(name) between 1 and 100),
  active boolean not null default true, sort int not null default 0
);
create table urn.options (
  id uuid primary key default gen_random_uuid(), kind text not null check (kind in ('title','sex_at_birth','athletic_status')),
  value text not null check (length(value) between 1 and 100), active boolean not null default true,
  sort int not null default 0, unique (kind,value)
);
create table urn.athletes (
  id uuid primary key default gen_random_uuid(), first_name text not null, last_name text not null,
  date_of_birth date not null, urn text unique check (urn ~ '^[0-9]{6,12}$'),
  registration_status text not null default 'active' check (registration_status in ('active','lapsed','left')),
  season text, membership_type_id uuid references urn.membership_types(id),
  funding text check (funding in ('family','club_funded','subsidised','pending')),
  processed_by text, processed_at timestamptz, left_at timestamptz, retain_until timestamptz,
  created_at timestamptz not null default now()
);
create index urn_athlete_name_dob_idx on urn.athletes (lower(last_name), date_of_birth);
create table urn.applications (
  id uuid primary key default gen_random_uuid(),
  reference text not null unique check (reference ~ '^TA-URN-[A-Z0-9]{4,8}$'),
  idem_key uuid not null unique, status text not null default 'new' check (status in
    ('new','awaiting_information','ready_to_register','submitted_to_ea','urn_issued','completed','withdrawn')),
  submitted_by text not null check (submitted_by in ('adult_athlete','young_athlete','guardian')),
  urn_answer text not null check (urn_answer in ('yes','no','unsure')),
  other_club text not null check (other_club in ('no','first_claim','second_claim')),
  existing_urn text check (existing_urn ~ '^[0-9]{6,12}$'), ea_registered_name text,
  ea_registered_dob date, club_name text check (length(club_name) <= 120),
  title text not null, first_name text not null check (length(first_name) between 1 and 60),
  last_name text not null check (length(last_name) between 1 and 60),
  date_of_birth date not null check (date_of_birth >= date '1926-01-01' and date_of_birth <= current_date),
  sex_at_birth text, athletic_status text not null, age_category text not null,
  postcode text, house text, address_line1 text, address_line2 text, address_line3 text, town text,
  phone text, email text, guardian_name text, guardian_relationship text,
  guardian_phone text, guardian_email text, young_phone text, young_email text,
  membership_type_id uuid references urn.membership_types(id), membership_cost_pence int check (membership_cost_pence >= 0),
  request_payment boolean not null default false, roles text[] not null default '{}', date_of_election date,
  funding text not null default 'pending' check (funding in ('family','club_funded','subsidised','pending')),
  subsidy_pence int check (subsidy_pence >= 0), funding_approved_by text,
  funding_approved_at timestamptz, fee_pence int not null check (fee_pence >= 0),
  issued_urn text check (issued_urn ~ '^[0-9]{6,12}$'),
  flags text[] not null default '{}', duplicate_of uuid references urn.applications(id),
  assignee text references urn.staff(email), athlete_id uuid references urn.athletes(id),
  submitted_at timestamptz, submitted_actor text, issued_at timestamptz, issued_actor text,
  completed_at timestamptz, completed_actor text, withdrawn_at timestamptz, withdrawn_actor text,
  purge_after timestamptz, minimised_at timestamptz,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  check (other_club = 'no' or club_name is not null),
  check (funding <> 'subsidised' or subsidy_pence is not null)
);
create index urn_app_status_created_idx on urn.applications(status, created_at);
create index urn_app_name_dob_idx on urn.applications(lower(last_name), date_of_birth);
create index urn_app_email_dob_idx on urn.applications(lower(email), date_of_birth);
create index urn_app_existing_urn_idx on urn.applications(existing_urn) where existing_urn is not null;
create index urn_app_issued_urn_idx on urn.applications(issued_urn) where issued_urn is not null;
create table urn.consents (
  id uuid primary key default gen_random_uuid(), application_id uuid not null references urn.applications(id) on delete cascade,
  kind text not null check (kind in ('privacy_ack','guardian_consent')),
  wording text not null check (length(wording) between 1 and 1000), version text not null,
  at timestamptz not null default now(), ip_hash text not null check (ip_hash ~ '^[a-f0-9]{64}$')
);
create table urn.notes (
  id uuid primary key default gen_random_uuid(), application_id uuid not null references urn.applications(id) on delete cascade,
  author text not null, body text not null check (length(body) between 1 and 4000), at timestamptz not null default now()
);
create table urn.status_history (
  id uuid primary key default gen_random_uuid(), application_id uuid not null references urn.applications(id) on delete cascade,
  from_status text, to_status text not null, actor text, at timestamptz not null default now(), note text
);
create table urn.access_log (
  id bigint generated always as identity primary key, staff_email text not null,
  action text not null check (action in ('list','view','update','export','copy','settings','access')),
  application_ids uuid[] not null default '{}', detail jsonb not null default '{}', at timestamptz not null default now()
);
create index urn_access_log_at_idx on urn.access_log(at desc);
create table urn.alert_queue (
  id uuid primary key default gen_random_uuid(), application_id uuid references urn.applications(id),
  kind text not null check (kind in ('staff_alert','confirmation','request_info','complete','stale_digest')),
  recipient_email text, reference text not null, age_category text, flags text[] not null default '{}',
  created_at timestamptz not null default now(), claimed_at timestamptz, sent_at timestamptz,
  attempts int not null default 0, last_error text
);
create index urn_alert_unsent_idx on urn.alert_queue(created_at) where sent_at is null;
create table urn.rate_limits (
  ip_hash text not null check (ip_hash ~ '^[a-f0-9]{64}$'), window_start timestamptz not null,
  count int not null check (count > 0), primary key (ip_hash,window_start)
);

-- No direct table access, including for service_role: service writes through RPCs.
revoke all on all tables in schema urn from public, anon, authenticated;
revoke all on all sequences in schema urn from public, anon, authenticated;
alter default privileges in schema urn revoke all on tables from public, anon, authenticated;
alter default privileges in schema urn revoke all on functions from public, anon, authenticated;
do $$ declare t text; begin
  for t in select tablename from pg_tables where schemaname='urn' loop
    execute format('alter table urn.%I enable row level security', t);
  end loop;
end $$;

insert into urn.age_rules values
 ('U10',4,9,'declare_only'),('U12',10,11,'must_register'),('U13',12,12,'must_register'),
 ('U15',13,14,'must_register'),('U17',15,16,'must_register'),('U20',17,19,'must_register'),('SENIOR',20,100,'must_register');
insert into urn.fee_schedule(season,age_category,fee_pence,valid_from,valid_to)
select '2026/27', age_category, 2300, date '2026-04-01', date '2027-03-31' from urn.age_rules;
insert into urn.fee_schedule(season,age_category,fee_pence,valid_from,valid_to)
select '2027/28', age_category, 2400, date '2027-04-01', date '2028-03-31' from urn.age_rules;
insert into urn.options(kind,value,sort) values
 ('title','Mr',1),('title','Mrs',2),('title','Miss',3),('title','Ms',4),('title','Mx',5),
 ('sex_at_birth','Male',1),('sex_at_birth','Female',2),
 ('athletic_status','Not a current athlete',1),('athletic_status','First Claim',2),('athletic_status','Second Claim',3);

create function urn.require_staff(required_role text default 'processor') returns text
language plpgsql security definer set search_path = '' as $$
declare v_email text := lower(auth.jwt()->>'email'); actual text;
begin
  if auth.uid() is null or auth.jwt()->>'aal' <> 'aal2' then raise exception 'URN access requires MFA' using errcode='42501'; end if;
  select s.urn_role into actual from urn.staff s join public.ta_staff_accounts a on a.email=s.email
  where s.email=v_email and s.active and a.active;
  if actual is null or (required_role='admin' and actual<>'admin') then raise exception 'URN access denied' using errcode='42501'; end if;
  return v_email;
end $$;
revoke all on function urn.require_staff(text) from public, anon, authenticated;

create function public.urn_public_config() returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
  return jsonb_build_object(
    'options',(select coalesce(jsonb_agg(jsonb_build_object('kind',kind,'value',value) order by kind,sort),'[]'::jsonb) from urn.options where active),
    'fees',(select coalesce(jsonb_agg(jsonb_build_object('age_category',age_category,'fee_pence',fee_pence,'valid_from',valid_from,'valid_to',valid_to)),'[]'::jsonb) from urn.fee_schedule where valid_to >= current_date),
    'age_rules',(select coalesce(jsonb_agg(jsonb_build_object('age_category',age_category,'min_age',min_age,'max_age',max_age,'rule',rule)),'[]'::jsonb) from urn.age_rules));
end $$;

create function public.urn_submit(payload jsonb, consents jsonb, ip_hash text, idem_key uuid) returns jsonb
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

create function public.urn_list(filters jsonb default '{}', search text default '', page int default 1) returns jsonb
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

create function public.urn_get(id uuid) returns jsonb language plpgsql security definer set search_path='' as $$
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

create function public.urn_update(id uuid, patch jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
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

create function public.urn_transition(id uuid, to_status text, data jsonb default '{}') returns jsonb
language plpgsql security definer set search_path='' as $$
declare actor text := urn.require_staff(); a urn.applications; ath uuid; previous text; v_season text;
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
    select season into v_season from urn.fee_schedule where age_category=a.age_category and a.created_at::date between valid_from and valid_to limit 1;
    select x.id into ath from urn.athletes x where (x.urn=a.issued_urn) or (lower(x.first_name)=lower(a.first_name) and lower(x.last_name)=lower(a.last_name) and x.date_of_birth=a.date_of_birth) limit 1;
    if ath is null then insert into urn.athletes(first_name,last_name,date_of_birth,urn,season,membership_type_id,funding,processed_by,processed_at)
      values(a.first_name,a.last_name,a.date_of_birth,a.issued_urn,v_season,a.membership_type_id,a.funding,actor,now()) returning athletes.id into ath;
    else update urn.athletes set urn=a.issued_urn,registration_status='active',season=v_season,membership_type_id=a.membership_type_id,
      funding=a.funding,processed_by=actor,processed_at=now(),left_at=null,retain_until=null,retention_review_at=null where athletes.id=ath; end if;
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

create function public.urn_add_note(id uuid, body text) returns void language plpgsql security definer set search_path='' as $$
declare actor text := urn.require_staff(); begin
  insert into urn.notes(application_id,author,body) values(id,actor,body);
  insert into urn.access_log(staff_email,action,application_ids,detail) values(actor,'update',array[id],'{"note":true}');
end $$;
create function public.urn_link_duplicate(id uuid, other_id uuid) returns void language plpgsql security definer set search_path='' as $$
declare actor text := urn.require_staff(); begin
  if id=other_id or not exists(select 1 from urn.applications where applications.id=other_id) then raise exception 'invalid link'; end if;
  update urn.applications set duplicate_of=other_id,flags=array_append(array_remove(flags,'possible_duplicate'),'confirmed_duplicate'),updated_at=now() where applications.id=$1;
  if not found then raise exception 'not found'; end if;
  insert into urn.access_log(staff_email,action,application_ids) values(actor,'update',array[id,other_id]);
  perform public.urn_transition(id,'withdrawn',jsonb_build_object('reason','Duplicate linked to '||other_id::text));
end $$;
create function public.urn_withdraw(id uuid, reason text) returns jsonb language sql security definer set search_path='' as $$
  select public.urn_transition(id,'withdrawn',jsonb_build_object('reason',reason));
$$;
create function public.urn_request_info(id uuid, template text) returns void language plpgsql security definer set search_path='' as $$
declare actor text := urn.require_staff(); a urn.applications; begin
  if template not in ('check_detail','change_of_club') then raise exception 'invalid template'; end if;
  select * into a from urn.applications where applications.id=$1;
  if not found or a.email is null then raise exception 'not found'; end if;
  insert into urn.alert_queue(application_id,kind,recipient_email,reference) values(id,'request_info',a.email,a.reference);
  insert into urn.access_log(staff_email,action,application_ids,detail) values(actor,'update',array[id],jsonb_build_object('template',template));
end $$;
create function public.urn_log_copy(id uuid) returns void language plpgsql security definer set search_path='' as $$
declare actor text := urn.require_staff(); session_id text := auth.jwt()->>'session_id'; begin
  if not exists(select 1 from urn.applications where applications.id=$1) then raise exception 'not found'; end if;
  if session_id is null or not exists(select 1 from urn.access_log where staff_email=actor and action='copy'
    and application_ids=array[$1] and detail->>'session_id'=session_id) then
    insert into urn.access_log(staff_email,action,application_ids,detail) values(actor,'copy',array[id],jsonb_build_object('session_id',session_id));
  end if;
end $$;
create function public.urn_export(ids uuid[]) returns jsonb language plpgsql security definer set search_path='' as $$
declare actor text := urn.require_staff('admin'); result jsonb; begin
  if cardinality(ids)>100 or cardinality(ids)=0 then raise exception 'select 1 to 100 rows'; end if;
  select coalesce(jsonb_agg(to_jsonb(q)),'[]'::jsonb) into result from (
    select reference,title,first_name,last_name,date_of_birth,sex_at_birth,athletic_status,house,address_line1,address_line2,address_line3,town,postcode,phone,email,
    guardian_name,guardian_relationship,guardian_phone,guardian_email,membership_cost_pence,request_payment,roles,date_of_election,issued_urn
    from urn.applications where id=any(ids) order by created_at) q;
  insert into urn.access_log(staff_email,action,application_ids,detail) values(actor,'export',ids,jsonb_build_object('count',jsonb_array_length(result)));
  return result;
end $$;

create function public.urn_athletes_list(filters jsonb default '{}') returns jsonb language plpgsql security definer set search_path='' as $$
declare actor text := urn.require_staff(); result jsonb; begin
  select coalesce(jsonb_agg(to_jsonb(q)),'[]'::jsonb) into result from (select id,first_name,last_name,date_of_birth,urn,registration_status,season,membership_type_id,funding
    from urn.athletes where (filters->>'status' is null or registration_status=filters->>'status')
      and (filters->>'season' is null or season=filters->>'season')
      and (filters->>'expiring' is null or filters->>'expiring'<>'true' or (registration_status='active' and season=(select season from urn.fee_schedule where current_date between valid_from and valid_to limit 1)))
    order by last_name,first_name limit 100) q;
  insert into urn.access_log(staff_email,action) values(actor,'list'); return result;
end $$;
create function public.urn_athlete_get(id uuid) returns jsonb language plpgsql security definer set search_path='' as $$
declare actor text := urn.require_staff(); result jsonb; begin
  select jsonb_build_object('athlete',to_jsonb(a),'applications',(select coalesce(jsonb_agg(jsonb_build_object('id',id,'reference',reference,'status',status)),'[]'::jsonb) from urn.applications where athlete_id=a.id)) into result from urn.athletes a where a.id=$1;
  if result is null then raise exception 'not found'; end if;
  insert into urn.access_log(staff_email,action) values(actor,'view'); return result;
end $$;
create function public.urn_settings_get() returns jsonb language plpgsql security definer set search_path='' as $$
declare actor text := urn.require_staff('admin'); result jsonb; begin
  select jsonb_build_object('fees',(select coalesce(jsonb_agg(to_jsonb(x)),'[]'::jsonb) from urn.fee_schedule x),
    'age_rules',(select coalesce(jsonb_agg(to_jsonb(x)),'[]'::jsonb) from urn.age_rules x),
    'membership_types',(select coalesce(jsonb_agg(to_jsonb(x)),'[]'::jsonb) from urn.membership_types x),
    'roles',(select coalesce(jsonb_agg(to_jsonb(x)),'[]'::jsonb) from urn.roles x),
    'options',(select coalesce(jsonb_agg(to_jsonb(x)),'[]'::jsonb) from urn.options x)) into result;
  insert into urn.access_log(staff_email,action) values(actor,'settings'); return result;
end $$;
create function public.urn_settings_save(section text, rows jsonb) returns void language plpgsql security definer set search_path='' as $$
declare actor text := urn.require_staff('admin'); row jsonb; begin
  if jsonb_typeof(rows)<>'array' or jsonb_array_length(rows)>100 then raise exception 'invalid rows'; end if;
  for row in select value from jsonb_array_elements(rows) loop
    if section='fees' then
      if (row->>'valid_from')::date <= current_date then raise exception 'past fees are read-only'; end if;
      insert into urn.fee_schedule(season,age_category,fee_pence,valid_from,valid_to) values(row->>'season',row->>'age_category',(row->>'fee_pence')::int,(row->>'valid_from')::date,(row->>'valid_to')::date);
    elsif section='membership_types' then
      insert into urn.membership_types(name,cost_pence,includes_ea_fee,active,sort) values(row->>'name',(row->>'cost_pence')::int,(row->>'includes_ea_fee')::boolean,coalesce((row->>'active')::boolean,true),coalesce((row->>'sort')::int,0))
      on conflict(name) do update set cost_pence=excluded.cost_pence,includes_ea_fee=excluded.includes_ea_fee,active=excluded.active,sort=excluded.sort;
    elsif section='roles' then
      insert into urn.roles(name,active,sort) values(row->>'name',coalesce((row->>'active')::boolean,true),coalesce((row->>'sort')::int,0))
      on conflict(name) do update set active=excluded.active,sort=excluded.sort;
    elsif section='options' then
      insert into urn.options(kind,value,active,sort) values(row->>'kind',row->>'value',coalesce((row->>'active')::boolean,true),coalesce((row->>'sort')::int,0))
      on conflict(kind,value) do update set active=excluded.active,sort=excluded.sort;
    elsif section='age_rules' then
      update urn.age_rules set min_age=(row->>'min_age')::int,max_age=(row->>'max_age')::int,rule=row->>'rule' where age_category=row->>'age_category';
      if not found then raise exception 'unknown age category'; end if;
    else raise exception 'invalid section'; end if;
  end loop;
  insert into urn.access_log(staff_email,action,detail) values(actor,'settings',jsonb_build_object('section',section,'count',jsonb_array_length(rows)));
end $$;
create function public.urn_staff_list() returns jsonb language plpgsql security definer set search_path='' as $$
declare actor text := urn.require_staff('admin'); result jsonb; begin
  select coalesce(jsonb_agg(jsonb_build_object('email',s.email,'urn_role',s.urn_role,'active',s.active,
    'receives_alerts',s.receives_alerts,'mfa_enrolled',exists(select 1 from auth.users u
      join auth.mfa_factors f on f.user_id=u.id where lower(u.email)=s.email and f.factor_type='totp' and f.status='verified'))),'[]'::jsonb)
    into result from urn.staff s;
  insert into urn.access_log(staff_email,action) values(actor,'access'); return result;
end $$;
create function public.urn_staff_save(email text, role text, active boolean, alerts boolean) returns void language plpgsql security definer set search_path='' as $$
declare actor text := urn.require_staff('admin'); begin
  if email=actor and not active then raise exception 'cannot disable self'; end if;
  insert into urn.staff(email,urn_role,active,receives_alerts) values(lower($1),$2,$3,$4)
    on conflict on constraint staff_pkey do update set urn_role=excluded.urn_role,active=excluded.active,receives_alerts=excluded.receives_alerts;
  if $3 then update public.ta_staff_accounts set active=true where ta_staff_accounts.email=lower($1); end if;
  insert into urn.access_log(staff_email,action,detail) values(actor,'access',jsonb_build_object('target',email,'role',role,'active',active));
end $$;
create function public.urn_audit_list(filters jsonb default '{}') returns jsonb language plpgsql security definer set search_path='' as $$
declare actor text := urn.require_staff('admin'); result jsonb; begin
  select coalesce(jsonb_agg(to_jsonb(q)),'[]'::jsonb) into result from (select * from urn.access_log
    where (filters->>'staff_email' is null or staff_email=filters->>'staff_email')
    and (filters->>'action' is null or action=filters->>'action') order by at desc limit 200) q;
  insert into urn.access_log(staff_email,action,detail) values(actor,'access','{"audit":true}'); return result;
end $$;

create function public.urn_claim_alerts() returns jsonb language plpgsql security definer set search_path='' as $$
declare result jsonb; begin
  if auth.role()<>'service_role' then raise exception 'service role required' using errcode='42501'; end if;
  with claimed as (update urn.alert_queue set claimed_at=now(),attempts=attempts+1
    where id in (select id from urn.alert_queue where sent_at is null and (claimed_at is null or claimed_at<now()-interval '10 minutes') order by created_at limit 25 for update skip locked)
    returning *)
  select coalesce(jsonb_agg(jsonb_build_object('id',c.id,'kind',c.kind,'reference',c.reference,'age_category',c.age_category,
    'flags',c.flags,'recipient_email',c.recipient_email,
    'staff_recipients',(select coalesce(jsonb_agg(s.email),'[]'::jsonb) from urn.staff s join public.ta_staff_accounts a on a.email=s.email where s.active and s.receives_alerts and a.active))),'[]'::jsonb) into result from claimed c;
  return result;
end $$;
create function public.urn_finish_alert(alert_id uuid, success boolean, error text default null) returns void language plpgsql security definer set search_path='' as $$
begin
  if auth.role()<>'service_role' then raise exception 'service role required' using errcode='42501'; end if;
  update urn.alert_queue set sent_at=case when success then now() else null end,claimed_at=null,last_error=left(error,500) where id=alert_id;
end $$;

create function urn.retention_run() returns void language plpgsql security definer set search_path='' as $$
begin
  update urn.applications set status='withdrawn',withdrawn_at=now(),purge_after=now(),updated_at=now()
    where status in ('new','awaiting_information') and created_at<now()-interval '12 months';
  delete from urn.notes where application_id in (select id from urn.applications where purge_after<=now() and minimised_at is null);
  update urn.applications set existing_urn=null,ea_registered_name=null,ea_registered_dob=null,club_name=null,
    sex_at_birth=null,postcode=null,house=null,address_line1=null,address_line2=null,address_line3=null,town=null,
    phone=null,email=null,guardian_name=null,guardian_relationship=null,guardian_phone=null,guardian_email=null,
    young_phone=null,young_email=null,minimised_at=now(),updated_at=now()
    where purge_after<=now() and minimised_at is null;
  delete from urn.rate_limits where window_start<now()-interval '24 hours';
  update urn.athletes set registration_status='left' where retain_until<now() and registration_status<>'left';
end $$;
select cron.schedule('urn-nightly-retention','20 2 * * *','select urn.retention_run()');
select cron.schedule('urn-hourly-rate-cleanup','0 * * * *','delete from urn.rate_limits where window_start < now() - interval ''24 hours''');

-- Explicit grants for these PostgREST functions; preserve existing public API privileges.
do $$ declare f record; begin
  for f in select p.oid::regprocedure as signature from pg_proc p join pg_namespace n on n.oid=p.pronamespace
    where n.nspname='public' and p.proname like 'urn_%' loop
    execute format('revoke all on function %s from public, anon, authenticated', f.signature);
  end loop;
end $$;
revoke execute on all functions in schema urn from public, anon, authenticated;
grant execute on function public.urn_public_config() to anon, authenticated;
grant execute on function public.urn_submit(jsonb,jsonb,text,uuid) to service_role;
grant execute on function public.urn_list(jsonb,text,int), public.urn_get(uuid), public.urn_update(uuid,jsonb),
 public.urn_transition(uuid,text,jsonb), public.urn_add_note(uuid,text), public.urn_link_duplicate(uuid,uuid),
 public.urn_withdraw(uuid,text), public.urn_request_info(uuid,text), public.urn_log_copy(uuid), public.urn_athletes_list(jsonb),
 public.urn_athlete_get(uuid) to authenticated;
grant execute on function public.urn_export(uuid[]), public.urn_settings_get(), public.urn_settings_save(text,jsonb),
 public.urn_staff_list(), public.urn_staff_save(text,text,boolean,boolean), public.urn_audit_list(jsonb) to authenticated;
grant execute on function public.urn_claim_alerts(), public.urn_finish_alert(uuid,boolean,text) to service_role;
