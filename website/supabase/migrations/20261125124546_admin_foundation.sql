-- Track Academy admin foundation. Public form and attendee APIs are not opened here.
create table public.ta_staff_accounts (
  email text primary key check (email = lower(email) and char_length(email) <= 254),
  role text not null check (role in ('admin', 'editor')),
  active boolean not null default true,
  created_at timestamptz not null default now()
);
alter table public.ta_staff_accounts enable row level security;

create function public.ta_staff_role()
returns text language sql stable security definer set search_path = ''
as $$
  select s.role from public.ta_staff_accounts s
  where s.email = lower(auth.jwt() ->> 'email')
    and s.active and (select auth.uid()) is not null limit 1;
$$;
revoke all on function public.ta_staff_role() from public, anon;
grant execute on function public.ta_staff_role() to authenticated;
create policy "staff see directory" on public.ta_staff_accounts for select to authenticated
  using ((select public.ta_staff_role()) is not null);
create policy "admins add staff" on public.ta_staff_accounts for insert to authenticated
  with check ((select public.ta_staff_role()) = 'admin');
create policy "admins update staff" on public.ta_staff_accounts for update to authenticated
  using ((select public.ta_staff_role()) = 'admin')
  with check ((select public.ta_staff_role()) = 'admin');
create policy "admins remove staff" on public.ta_staff_accounts for delete to authenticated
  using ((select public.ta_staff_role()) = 'admin');
revoke all on public.ta_staff_accounts from public, anon, authenticated;
grant select, insert, update, delete on public.ta_staff_accounts to authenticated;

-- Anonymous event records contain no names, form values, full URLs, or browser IDs.
-- Form events are reserved for a trusted future server integration.
create table public.website_events (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  event_name text not null check (event_name in
    ('page_view', 'register_click', 'contact_click', 'form_started', 'form_submitted')),
  path text not null check (char_length(path) between 1 and 160 and left(path, 1) = '/'),
  label text check (char_length(label) <= 80),
  source text check (char_length(source) <= 100),
  medium text check (char_length(medium) <= 60),
  campaign text check (char_length(campaign) <= 100)
);
create index website_events_created_at_idx on public.website_events (created_at desc);
create index website_events_name_created_at_idx on public.website_events (event_name, created_at desc);
alter table public.website_events enable row level security;
create policy "visitors record basic activity" on public.website_events for insert to anon, authenticated
  with check (event_name in ('page_view', 'register_click', 'contact_click'));
create policy "staff read activity" on public.website_events for select to authenticated
  using ((select public.ta_staff_role()) is not null);
revoke all on public.website_events from public, anon, authenticated;
grant insert on public.website_events to anon, authenticated;
grant select on public.website_events to authenticated;
grant usage on sequence public.website_events_id_seq to anon, authenticated;

create table public.ta_contacts (
  id uuid primary key default gen_random_uuid(),
  email text unique check (email = lower(email) and char_length(email) <= 254),
  full_name text check (char_length(full_name) <= 160),
  phone text check (char_length(phone) between 1 and 40),
  tags text[] not null default '{}',
  first_source text check (char_length(first_source) <= 100),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (email is not null or phone is not null)
);
create index ta_contacts_created_at_idx on public.ta_contacts (created_at desc);
alter table public.ta_contacts enable row level security;
create policy "staff read contacts" on public.ta_contacts for select to authenticated
  using ((select public.ta_staff_role()) is not null);
create policy "staff add contacts" on public.ta_contacts for insert to authenticated
  with check ((select public.ta_staff_role()) is not null);
create policy "staff update contacts" on public.ta_contacts for update to authenticated
  using ((select public.ta_staff_role()) is not null)
  with check ((select public.ta_staff_role()) is not null);
revoke all on public.ta_contacts from public, anon, authenticated;
grant select, insert, update on public.ta_contacts to authenticated;

-- Consent and contact timelines are append-only.
create table public.ta_consent_events (
  id uuid primary key default gen_random_uuid(),
  contact_id uuid not null references public.ta_contacts(id) on delete cascade,
  channel text not null check (channel in ('newsletter', 'campaign_email', 'sms')),
  choice text not null check (choice in ('granted', 'withdrawn')),
  wording text not null check (char_length(wording) between 1 and 1000),
  source text check (char_length(source) <= 160),
  recorded_at timestamptz not null default now()
);
create index ta_consent_events_contact_idx on public.ta_consent_events (contact_id, channel, recorded_at desc);
alter table public.ta_consent_events enable row level security;
create policy "staff read consent" on public.ta_consent_events for select to authenticated
  using ((select public.ta_staff_role()) is not null);
create policy "staff append consent" on public.ta_consent_events for insert to authenticated
  with check ((select public.ta_staff_role()) is not null);
revoke all on public.ta_consent_events from public, anon, authenticated;
grant select, insert on public.ta_consent_events to authenticated;

create table public.ta_contact_events (
  id uuid primary key default gen_random_uuid(),
  contact_id uuid not null references public.ta_contacts(id) on delete cascade,
  event_name text not null check (event_name in
    ('enquiry', 'petition_signed', 'newsletter_subscribed', 'registration_clicked', 'email_sent', 'note')),
  detail text check (char_length(detail) <= 1000),
  source text check (char_length(source) <= 160),
  created_at timestamptz not null default now()
);
create index ta_contact_events_contact_idx on public.ta_contact_events (contact_id, created_at desc);
alter table public.ta_contact_events enable row level security;
create policy "staff read contact timeline" on public.ta_contact_events for select to authenticated
  using ((select public.ta_staff_role()) is not null);
create policy "staff append contact timeline" on public.ta_contact_events for insert to authenticated
  with check ((select public.ta_staff_role()) is not null and event_name in ('enquiry', 'note'));
revoke all on public.ta_contact_events from public, anon, authenticated;
grant select, insert on public.ta_contact_events to authenticated;

create table public.ta_enquiries (
  id uuid primary key default gen_random_uuid(),
  contact_id uuid not null references public.ta_contacts(id),
  category text not null check (category in ('general', 'parent', 'school', 'performance', 'funding', 'volunteer', 'press')),
  subject text not null check (char_length(subject) between 1 and 180),
  message text not null check (char_length(message) between 1 and 10000),
  status text not null default 'new' check (status in ('new', 'in_progress', 'replied', 'closed')),
  assignee_email text references public.ta_staff_accounts(email) on delete set null,
  internal_notes text check (char_length(internal_notes) <= 10000),
  source_path text check (char_length(source_path) <= 160),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index ta_enquiries_status_created_idx on public.ta_enquiries (status, created_at desc);
create index ta_enquiries_contact_idx on public.ta_enquiries (contact_id);
create index ta_enquiries_assignee_idx on public.ta_enquiries (assignee_email) where assignee_email is not null;
alter table public.ta_enquiries enable row level security;
create policy "staff read enquiries" on public.ta_enquiries for select to authenticated
  using ((select public.ta_staff_role()) is not null);
create policy "staff add enquiries" on public.ta_enquiries for insert to authenticated
  with check ((select public.ta_staff_role()) is not null);
create policy "staff update enquiries" on public.ta_enquiries for update to authenticated
  using ((select public.ta_staff_role()) is not null)
  with check ((select public.ta_staff_role()) is not null);
revoke all on public.ta_enquiries from public, anon, authenticated;
grant select, insert, update on public.ta_enquiries to authenticated;

-- Operational records are admin-only. Medical, safeguarding and billing data
-- need separate designs and permissions when those workflows are built.
create table public.ta_participants (
  id uuid primary key default gen_random_uuid(),
  first_name text not null check (char_length(first_name) between 1 and 100),
  last_name text not null check (char_length(last_name) between 1 and 100),
  date_of_birth date,
  status text not null default 'prospective' check (status in ('prospective', 'active', 'inactive', 'alumni')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table public.ta_participant_contacts (
  participant_id uuid not null references public.ta_participants(id) on delete cascade,
  contact_id uuid not null references public.ta_contacts(id) on delete cascade,
  relationship text not null check (relationship in ('parent', 'guardian', 'self', 'other')),
  primary_contact boolean not null default false,
  primary key (participant_id, contact_id)
);
create index ta_participant_contacts_contact_idx on public.ta_participant_contacts (contact_id);
create unique index ta_participant_primary_contact_idx on public.ta_participant_contacts (participant_id) where primary_contact;
create table public.ta_registrations (
  id uuid primary key default gen_random_uuid(),
  participant_id uuid not null references public.ta_participants(id),
  programme_key text not null check (char_length(programme_key) between 1 and 80),
  status text not null default 'started' check (status in ('started', 'submitted', 'approved', 'withdrawn')),
  source_system text not null default 'track_academy' check (source_system in ('track_academy', 'upshot', 'staff_import')),
  external_id text check (char_length(external_id) <= 120),
  submitted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (status not in ('submitted', 'approved') or submitted_at is not null),
  unique (source_system, external_id)
);
create index ta_registrations_participant_idx on public.ta_registrations (participant_id);
create index ta_registrations_status_created_idx on public.ta_registrations (status, created_at desc);
create table public.ta_attendance (
  id uuid primary key default gen_random_uuid(),
  registration_id uuid not null references public.ta_registrations(id),
  session_date date not null,
  session_key text not null default 'main' check (char_length(session_key) between 1 and 80),
  status text not null check (status in ('attended', 'absent', 'excused')),
  checked_in_at timestamptz,
  recorded_at timestamptz not null default now(),
  unique (registration_id, session_date, session_key)
);
create index ta_attendance_session_idx on public.ta_attendance (session_date, status);

do $$
declare table_name text;
begin
  foreach table_name in array array['ta_participants', 'ta_participant_contacts', 'ta_registrations', 'ta_attendance'] loop
    execute format('alter table public.%I enable row level security', table_name);
    execute format('create policy "admins manage %s" on public.%I for all to authenticated using ((select public.ta_staff_role()) = ''admin'') with check ((select public.ta_staff_role()) = ''admin'')', table_name, table_name);
    execute format('revoke all on public.%I from public, anon, authenticated', table_name);
    execute format('grant select, insert, update, delete on public.%I to authenticated', table_name);
  end loop;
end;
$$;

create function public.ta_touch_updated_at()
returns trigger language plpgsql set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;
revoke all on function public.ta_touch_updated_at() from public, anon, authenticated;
create trigger ta_contacts_updated before update on public.ta_contacts
  for each row execute function public.ta_touch_updated_at();
create trigger ta_enquiries_updated before update on public.ta_enquiries
  for each row execute function public.ta_touch_updated_at();
create trigger ta_participants_updated before update on public.ta_participants
  for each row execute function public.ta_touch_updated_at();
create trigger ta_registrations_updated before update on public.ta_registrations
  for each row execute function public.ta_touch_updated_at();

-- Bounded analytics summary; the period is London calendar days.
create function public.website_admin_stats(days_back integer default 30)
returns jsonb language plpgsql stable security definer set search_path = ''
as $$
declare
  period integer := greatest(1, least(coalesce(days_back, 30), 90));
  today date := (now() at time zone 'Europe/London')::date;
  start_day date := (now() at time zone 'Europe/London')::date - (greatest(1, least(coalesce(days_back, 30), 90)) - 1);
  since timestamptz := (((now() at time zone 'Europe/London')::date - (greatest(1, least(coalesce(days_back, 30), 90)) - 1))::timestamp at time zone 'Europe/London');
  result jsonb;
begin
  if (select public.ta_staff_role()) is null then raise exception 'not authorised'; end if;
  select jsonb_build_object(
    'period', period,
    'page_views', count(*) filter (where event_name = 'page_view'),
    'register_clicks', count(*) filter (where event_name = 'register_click'),
    'contact_clicks', count(*) filter (where event_name = 'contact_click'),
    'form_starts', count(*) filter (where event_name = 'form_started'),
    'form_submissions', count(*) filter (where event_name = 'form_submitted'),
    'daily', (select coalesce(jsonb_agg(to_jsonb(d) order by d.day), '[]'::jsonb) from (
      select day::date as day,
        count(e.id) filter (where e.event_name = 'page_view') as page_views,
        count(e.id) filter (where e.event_name = 'register_click') as register_clicks,
        count(e.id) filter (where e.event_name = 'form_submitted') as form_submissions
      from generate_series(start_day::timestamp, today::timestamp, interval '1 day') day
      left join public.website_events e on e.created_at >= since
        and (e.created_at at time zone 'Europe/London')::date = day::date
      group by day
    ) d),
    'top_pages', (select coalesce(jsonb_agg(to_jsonb(p) order by p.views desc), '[]'::jsonb) from (
      select path, count(*) as views from public.website_events
      where created_at >= since and event_name = 'page_view'
      group by path order by views desc limit 10
    ) p),
    'sources', (select coalesce(jsonb_agg(to_jsonb(s) order by s.visits desc), '[]'::jsonb) from (
      select coalesce(nullif(source, ''), 'Direct / unknown') as source, count(*) as visits
      from public.website_events where created_at >= since and event_name = 'page_view'
      group by 1 order by visits desc limit 10
    ) s),
    'registration_routes', (select coalesce(jsonb_agg(to_jsonb(r) order by r.clicks desc), '[]'::jsonb) from (
      select coalesce(label, 'Unspecified') as route, count(*) as clicks
      from public.website_events where created_at >= since and event_name = 'register_click'
      group by 1 order by clicks desc
    ) r)
  ) into result from public.website_events where created_at >= since;
  return result;
end;
$$;
revoke all on function public.website_admin_stats(integer) from public, anon;
grant execute on function public.website_admin_stats(integer) to authenticated;

create function public.ta_admin_overview(days_back integer default 30)
returns jsonb language plpgsql stable security definer set search_path = ''
as $$
declare since timestamptz := now() - (greatest(1, least(coalesce(days_back, 30), 90)) || ' days')::interval;
begin
  if (select public.ta_staff_role()) <> 'admin' or (select public.ta_staff_role()) is null then
    raise exception 'not authorised';
  end if;
  return jsonb_build_object(
    'website', public.website_admin_stats(days_back),
    'contacts_new', (select count(*) from public.ta_contacts where created_at >= since),
    'enquiries_new', (select count(*) from public.ta_enquiries where created_at >= since),
    'enquiries_waiting', (select count(*) from public.ta_enquiries where status in ('new', 'in_progress')),
    'registrations_submitted', (select count(*) from public.ta_registrations where submitted_at >= since),
    'participants_active', (select count(*) from public.ta_participants where status = 'active'),
    'attendance_today', (select count(*) from public.ta_attendance
      where session_date = (now() at time zone 'Europe/London')::date and status = 'attended')
  );
end;
$$;
revoke all on function public.ta_admin_overview(integer) from public, anon;
grant execute on function public.ta_admin_overview(integer) to authenticated;
