create or replace function urn.queue_stale_digest() returns void language plpgsql security definer set search_path='' as $$
declare n int;
begin
  if extract(isodow from now() at time zone 'Europe/London')<>1 or
     extract(hour from now() at time zone 'Europe/London')<>8 then return; end if;
  select count(*) into n from urn.applications where status in ('new','awaiting_information') and updated_at<now()-interval '7 days';
  if n>0 then insert into urn.alert_queue(kind,reference) values('stale_digest',n::text||' URN requests'); end if;
end $$;
select cron.schedule('urn-weekly-stale-digest','0 7,8 * * 1','select urn.queue_stale_digest()');
