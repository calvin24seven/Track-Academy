# Admin backend foundation

Migration: `migrations/20261125124546_admin_foundation.sql`.

This is database scaffolding only. No public page, tracking script, form endpoint,
email automation, Upshot import, or attendee workflow is connected. The migration
has not been applied to the hosted project by this change.

## Access

- `ta_staff_accounts` starts empty. Add the first CEO/admin email through the
  Supabase SQL editor after creating or inviting that Auth user, for example
  `insert into public.ta_staff_accounts (email, role) values ('approved@example.org', 'admin');`.
  A campaign admin is not automatically given access to child records.
  Subsequent staff can be given `admin` or `editor` roles by an admin.
- The signed JWT email must match an active staff row. This is checked in
  `ta_staff_role()` and every private RLS policy.
- Editors can read and work on contacts, enquiries, consent history and the
  contact timeline. Only admins can access participants, registrations and
  attendance. Only admins can change staff membership.
- The public role can insert only `page_view`, `register_click`, or
  `contact_click` events. Form events are reserved for a trusted server writer.
  Public clients cannot read events or any person records.

## Contracts for future integrations

- `website_events`: one anonymous event per page view or action. `path` is the
  path only, with no query string. Never put names, emails, form values, or full
  referrer URLs in any event field. `form_started` and `form_submitted` should be
  written by a trusted form handler after validation, not directly by a browser.
- `ta_contacts`: normalise email to lowercase before inserting. A phone-only
  contact is allowed because some existing families have no email on record.
  Link form submissions and campaign imports by `contact_id` after matching
  carefully; never assume two contacts with the same phone are one person.
- `ta_consent_events`: append a `granted` or `withdrawn` event with the exact
  wording shown. Determine current consent from the newest event per channel.
- `ta_enquiries`: create with `new`; staff can assign and move through
  `in_progress`, `replied`, and `closed`. A future form handler must save the
  contact, enquiry, and timeline event transactionally before sending email.
- `ta_participants`, `ta_participant_contacts`, `ta_registrations`, and
  `ta_attendance` are private placeholders for a child-first registration flow,
  Upshot import, and check-in. No medical, safeguarding, billing, or UC evidence
  belongs in these tables.
- `website_admin_stats(days_back)` returns bounded 1–90 day analytics.
  `ta_admin_overview(days_back)` returns that summary plus lead and operations
  counts for admins. Values stay zero until their producers are connected.

Before enabling any public analytics or form collection, update the privacy
notice for the actual processing and retention policy. Supabase RLS protects the
database but does not rate-limit anonymous event inserts; add edge rate limiting
when ingestion is connected.
