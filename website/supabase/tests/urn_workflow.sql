-- Synthetic end-to-end and retention checks. All fixtures roll back.
begin;
insert into urn.athletes(first_name,last_name,date_of_birth,urn,registration_status)
values ('Test','Renewal',date '2014-05-10','123456789','lapsed');
do $test$ <<urn_workflow>>
declare result jsonb; application_id uuid; membership_id uuid;
begin
  perform set_config('request.jwt.claims','{"role":"service_role"}',true);
  result := public.urn_submit(
    '{"submitted_by":"guardian","urn_answer":"yes","existing_urn":"123456789","ea_registered_name":"Test Renewal","ea_registered_dob":"2014-05-10","other_club":"no","title":"Ms","first_name":"Test","last_name":"Renewal","date_of_birth":"2014-05-10","sex_at_birth":"Female","athletic_status":"Not a current athlete","postcode":"NW10 1AA","house":"1","address_line1":"Test Street","town":"London","phone":"+447700900123","email":"parent@example.invalid","guardian_name":"Test Guardian","guardian_relationship":"Parent","guardian_phone":"+447700900123","guardian_email":"parent@example.invalid"}'::jsonb,
    '{"privacy_ack":{"accepted":true,"wording":"Test privacy wording","version":"test"},"guardian_consent":{"accepted":true,"wording":"Test guardian consent","version":"test"}}'::jsonb,
    repeat('a',64),'11111111-1111-4111-8111-111111111111'::uuid);
  select id into application_id from urn.applications where reference=result->>'reference';
  if not exists(select 1 from urn.applications where id=application_id and athlete_id is not null and 'possible_duplicate'=any(flags)) then
    raise exception 'renewal was not linked and flagged';
  end if;
  select id into membership_id from urn.membership_types where name='Athlete Registration';
  perform set_config('request.jwt.claims','{"role":"authenticated","sub":"11111111-1111-4111-8111-111111111111","email":"matthew@trackacademy.co.uk","aal":"aal2"}',true);
  begin
    perform public.urn_transition(application_id,'ready_to_register');
    raise exception 'missing fields were accepted';
  exception when others then
    if sqlerrm='missing fields were accepted' then raise; end if;
  end;
  perform public.urn_resolve_duplicate(application_id,'same_athlete');
  perform public.urn_update(application_id,jsonb_build_object('membership_type_id',membership_id,'roles',jsonb_build_array('Athlete'),'date_of_election',current_date,'funding','family'));
  begin
    perform public.urn_transition(application_id,'submitted_to_ea');
    raise exception 'skipped status was accepted';
  exception when others then
    if sqlerrm='skipped status was accepted' then raise; end if;
  end;
  perform public.urn_transition(application_id,'ready_to_register');
  perform public.urn_transition(application_id,'submitted_to_ea');
  perform public.urn_transition(application_id,'urn_issued','{"urn":"123456789"}');
  perform public.urn_transition(application_id,'completed');
  if (select count(*) from urn.athletes where urn='123456789')<>1 then raise exception 'renewal created a second athlete'; end if;
  if (select season from urn.athletes where urn='123456789')<>'2026/27' then raise exception 'wrong season'; end if;
  update urn.applications set purge_after=now()-interval '1 day' where id=application_id;
  perform urn.retention_run();
  if exists(select 1 from urn.applications where id=application_id and
    (email is not null or first_name is not null or date_of_birth is not null or sex_at_birth is not null or minimised_at is null)) then
    raise exception 'supporting data was not purged';
  end if;
  if (select count(*) from urn.consents where consents.application_id=urn_workflow.application_id)<>2 then
    raise exception 'consent evidence was removed';
  end if;
end $test$;
rollback;
