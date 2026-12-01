-- Run with pgTAP; all fixture data is rolled back.
begin;
create extension if not exists pgtap with schema extensions;
select extensions.plan(16);

select extensions.ok(not has_schema_privilege('anon','urn','USAGE'),'anon cannot enter private schema');
select extensions.ok(not has_table_privilege('anon','urn.applications','SELECT'),'anon cannot read applications');
select extensions.ok(not has_table_privilege('authenticated','urn.applications','SELECT'),'authenticated cannot read applications directly');
select extensions.ok(not has_function_privilege('anon','public.urn_list(jsonb,text,integer)','EXECUTE'),'anon cannot call staff list');
select extensions.ok(not has_function_privilege('anon','public.urn_submit(jsonb,jsonb,text,uuid)','EXECUTE'),'anon cannot submit by RPC');
select extensions.ok(not has_function_privilege('authenticated','public.urn_submit(jsonb,jsonb,text,uuid)','EXECUTE'),'staff cannot submit by RPC');
select extensions.ok(has_function_privilege('anon','public.urn_public_config()','EXECUTE'),'public config is accessible');
select extensions.ok(not has_function_privilege('anon','public.urn_lookups()','EXECUTE'),'anon cannot load staff lookups');
select extensions.ok(not has_function_privilege('anon','public.urn_me()','EXECUTE'),'anon cannot call urn_me');

insert into public.ta_staff_accounts(email,role,active) values('urn-test@example.invalid','editor',true);
insert into urn.staff(email,urn_role,active) values('urn-test@example.invalid','processor',true);
select set_config('request.jwt.claims','{"role":"authenticated","sub":"11111111-1111-4111-8111-111111111111","email":"urn-test@example.invalid","aal":"aal1"}',true);
select extensions.throws_ok('select public.urn_list()', '42501','URN access requires MFA','AAL1 is denied');
select extensions.throws_ok('select public.urn_lookups()', '42501','URN access requires MFA','AAL1 cannot load lookups');
select set_config('request.jwt.claims','{"role":"authenticated","sub":"11111111-1111-4111-8111-111111111111","email":"urn-test@example.invalid","aal":"aal2"}',true);
select extensions.lives_ok('select public.urn_list()', 'AAL2 processor can list');
select extensions.throws_ok('select public.urn_settings_get()', '42501','URN access denied','processor cannot change settings');
select extensions.throws_ok('select public.urn_export(array[gen_random_uuid()])', '42501','URN access denied','processor cannot export');
select set_config('request.jwt.claims','{"role":"authenticated","sub":"11111111-1111-4111-8111-111111111111","email":"outsider@example.invalid","aal":"aal2"}',true);
select extensions.throws_ok('select public.urn_list()', '42501','URN access denied','non-URN staff denied');
select extensions.throws_ok('select public.urn_me()', '42501','URN access denied','non-URN staff get no identity');

do $$ declare failure text; begin
  select string_agg(f.result, E'\n') into failure from extensions.finish() as f(result);
  if failure is not null then raise exception 'pgTAP: %', failure; end if;
end $$;
rollback;
