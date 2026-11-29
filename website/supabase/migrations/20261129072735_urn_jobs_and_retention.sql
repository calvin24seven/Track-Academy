-- Queue delivery uses Vault values named urn_project_url and urn_worker_secret.
-- Both must be configured alongside the Edge Function's URN_WORKER_SECRET.
create extension if not exists pg_net with schema extensions;
alter table urn.applications alter column submitted_by drop not null;
alter table urn.applications alter column urn_answer drop not null;
alter table urn.applications alter column other_club drop not null;
alter table urn.applications alter column title drop not null;
alter table urn.applications alter column athletic_status drop not null;
alter table urn.athletes add column retention_review_at timestamptz;

create or replace function urn.retention_run() returns void language plpgsql security definer set search_path='' as $$
begin
  update urn.applications set status='withdrawn',withdrawn_at=now(),purge_after=now(),updated_at=now()
    where status in ('new','awaiting_information') and created_at<now()-interval '12 months';
  delete from urn.notes where application_id in (select id from urn.applications where purge_after<=now() and minimised_at is null);
  update urn.applications set submitted_by=null,urn_answer=null,other_club=null,existing_urn=null,
    ea_registered_name=null,ea_registered_dob=null,club_name=null,title=null,sex_at_birth=null,
    athletic_status=null,postcode=null,house=null,address_line1=null,address_line2=null,address_line3=null,town=null,
    phone=null,email=null,guardian_name=null,guardian_relationship=null,guardian_phone=null,guardian_email=null,
    young_phone=null,young_email=null,minimised_at=now(),updated_at=now()
    where purge_after<=now() and minimised_at is null;
  delete from urn.consents where at<now()-interval '6 years';
  delete from urn.status_history where at<now()-interval '6 years';
  delete from urn.access_log where at<now()-interval '6 years';
  delete from urn.rate_limits where window_start<now()-interval '24 hours';
  update urn.athletes set retention_review_at=now() where retain_until<now() and retention_review_at is null;
end $$;

create function urn.queue_stale_digest() returns void language plpgsql security definer set search_path='' as $$
declare n int;
begin
  select count(*) into n from urn.applications where status in ('new','awaiting_information') and updated_at<now()-interval '7 days';
  if n>0 then insert into urn.alert_queue(kind,reference) values('stale_digest',n::text||' URN requests'); end if;
end $$;
revoke all on function urn.queue_stale_digest() from public, anon, authenticated;
select cron.schedule('urn-weekly-stale-digest','0 8 * * 1','select urn.queue_stale_digest()');

create function urn.dispatch_alert_worker() returns void language plpgsql security definer set search_path='' as $$
declare project_url text; worker_secret text;
begin
  if not exists(select 1 from urn.alert_queue where sent_at is null and (claimed_at is null or claimed_at<now()-interval '10 minutes')) then return; end if;
  select decrypted_secret into project_url from vault.decrypted_secrets where name='urn_project_url';
  select decrypted_secret into worker_secret from vault.decrypted_secrets where name='urn_worker_secret';
  if project_url is null or worker_secret is null then return; end if;
  perform net.http_post(url=>project_url||'/functions/v1/urn-alert',
    headers=>jsonb_build_object('content-type','application/json','x-urn-worker-secret',worker_secret),body=>'{}'::jsonb);
end $$;
revoke all on function urn.dispatch_alert_worker() from public, anon, authenticated;
select cron.schedule('urn-alert-dispatch','* * * * *','select urn.dispatch_alert_worker()');
