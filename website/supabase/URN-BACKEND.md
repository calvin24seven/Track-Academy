# URN backend handoff

The backend from `strategy/urn-prd.md` is deployed to Supabase project `ddgchywxajftqdukcjbv` (eu-west-1). The public and staff UI have not been built. The `urn` schema is private; use only the public RPCs and Edge Function below. The admin foundation migration must precede the URN migrations on any new database.

## Public form contract

- API URL: `https://ddgchywxajftqdukcjbv.supabase.co`
- Turnstile site key: `0x4AAAAAAGYD4hbrRQ1eei96` (invisible widget; hosts `trackacademy.co.uk`, `localhost`, `127.0.0.1`). The secret is in Supabase Vault.
- Load options, age rules and fees with `supabase.rpc('urn_public_config')`. This is the only anonymous database RPC. It contains no applicant data.
- POST JSON to `/functions/v1/urn-submit` from `https://trackacademy.co.uk` with the site's Supabase publishable/anon key. Body:

```json
{
  "payload": {
    "submitted_by": "guardian",
    "urn_answer": "no",
    "other_club": "no",
    "title": "Ms",
    "first_name": "First",
    "last_name": "Last",
    "date_of_birth": "2014-05-10",
    "sex_at_birth": "Female",
    "athletic_status": "Not a current athlete",
    "postcode": "NW10 1AA",
    "house": "1",
    "address_line1": "Example Street",
    "town": "London",
    "phone": "07700 900123",
    "email": "parent@example.org",
    "guardian_name": "Parent Example",
    "guardian_relationship": "Parent",
    "guardian_phone": "07700 900123",
    "guardian_email": "parent@example.org"
  },
  "consents": {
    "privacy_ack": { "accepted": true, "wording": "Exact text displayed to the applicant", "version": "2026-11-29" },
    "guardian_consent": { "accepted": true, "wording": "Exact text displayed to the guardian", "version": "2026-11-29" }
  },
  "turnstile_token": "token returned by Turnstile",
  "idem_key": "crypto.randomUUID()",
  "website": ""
}
```

The shared validator is `src/lib/urn/schema.ts`. Dates are ISO `YYYY-MM-DD`; the UI can collect day/month/year and convert. UK phones are normalised to E.164. The confirmation response is `{ reference, fee_pence, age_category }`; it contains no personal details. Keep the same `idem_key` when retrying one submission. Guardian fields and guardian consent are required under 18. For existing URNs send `ea_registered_name` and `ea_registered_dob`; for another club send `club_name`. Optional fields are `existing_urn`, `address_line2`, `address_line3`, `young_phone`, `young_email`.

The endpoint verifies Turnstile, checks its hostname, uses a honeypot, limits the body to 20 KB, enforces five successful submissions per IP hash per hour, and validates the payload. It queues the reference-only confirmation and staff alert in the same database transaction as the application. The alert worker sends queued messages via Resend and logs them in `email_log`. No applicant details go into an email.

## Staff contract

Use Supabase Auth magic links followed by TOTP enrolment/challenge. Every staff RPC requires a JWT with `aal2` and an active `urn.staff` entry. An existing website or campaign admin has no URN access unless explicitly added. Access token lifetime and 30-minute idle sign-out are frontend/Auth configuration. Never put URN data into static HTML, URLs or analytics.

| RPC | Access | Purpose |
| --- | --- | --- |
| `urn_list(filters, search, page)` | processor | 25 rows, status counts, safe list columns |
| `urn_get(id)` | processor | EA entry view, notes and history |
| `urn_update(id, patch)` | processor | Membership, roles, election date, funding, assignee, payment tick; `approve_funding` requires admin |
| `urn_transition(id, to_status, data)` | processor | Enforced workflow; `data.note`, `data.reason`, or `data.urn` as required |
| `urn_add_note(id, body)` | processor | Internal note |
| `urn_resolve_duplicate(id, decision)` | processor | `same_athlete` or `not_duplicate` after review |
| `urn_link_duplicate(id, other_id)` | processor | Links and withdraws a duplicate application |
| `urn_withdraw(id, reason)` | processor | Withdraws |
| `urn_request_info(id, template)` | processor | Queues reference-only email; template `check_detail` or `change_of_club` |
| `urn_log_copy(id)` | processor | Logs one copy event per Auth session |
| `urn_athletes_list(filters)`, `urn_athlete_get(id)` | processor | Permanent registration records |
| `urn_export(ids)` | admin | Export data, logged with count and IDs; **escape CSV cells starting `= + - @` in the browser** |
| `urn_settings_get()`, `urn_settings_save(section, rows)` | admin | Fees, membership types, roles, options, age rules |
| `urn_staff_list()`, `urn_staff_save(email, role, active, alerts)` | admin | Access and TOTP enrolment status |
| `urn_audit_list(filters)` | admin | Audit log |
| `urn_athlete_set_status(id, new_status)` | admin | Active/lapsed/left; leaving sets six-year review date |

Status values: `new`, `awaiting_information`, `ready_to_register`, `submitted_to_ea`, `urn_issued`, `completed`, `withdrawn`. The database enforces field completion, approval, duplicate resolution and URN uniqueness. A `change_of_club` request starts in `awaiting_information`. Fees and membership costs are snapshotted at application time. The best-guess EA choices are editable, and the membership placeholders have £0 cost until the myAthletics screenshots are checked.

## Jobs and retention

`pg_cron` runs alert dispatch every minute, rate cleanup hourly, retention nightly, and a Monday 08:00 Europe/London stale digest. Secrets for Turnstile, IP hashing and the worker are in Supabase Vault, reached through a service-role-only RPC; no secret value is committed. The retention job removes contact/address/triage/sex/name/DOB from the temporary application and deletes notes 90 days after completion or withdrawal. It retains the separate athlete record and six-year consent/audit evidence. Athletes past `retain_until` are flagged for admin review.

## Frontend (built 1 Dec 2026)

- Public form: `src/pages/competitions/urn-registration.astro` (five steps, shared validator, postcodes.io check, Turnstile, reference-only confirmation). `/competitions` now links to it; `/privacy#england-athletics` explains use and retention.
- Staff area: `/staff/urn/` (`src/pages/staff/urn/index.astro`, `src/lib/urn/staff-app.ts`, `src/lib/urn/staff-client.ts`, `src/layouts/StaffLayout.astro`). Magic link + TOTP, AAL2 before any data, sessionStorage only, 25/30-minute idle warning and sign-out. Views: applications list, EA entry view with copy buttons, athletes, settings, staff access, audit log, admin CSV export (formula-escaped, myAthletics column order).
- `public/_headers` sets CSP, `X-Frame-Options: DENY`, `Referrer-Policy: no-referrer`, `noindex` and `no-store` on `/staff/*`. `/staff` redirects to `/staff/urn/`.
- `urn_me()` and `urn_lookups()` (migration `20261201090000_urn_staff_lookups.sql`) give processors the dropdown lists without admin settings access.
- Staff sign-in links use `redirect_to`. If Auth falls back to the Site URL, BaseLayout forwards a link to `/staff/urn/` when a staff link was requested in that browser in the last hour.

## Before go-live

1. Create Auth users for the URN staff (sign-in uses `create_user: false`), and add `https://trackacademy.co.uk/staff/urn/` to Auth redirect URLs.
2. Check the provisional EA dropdowns, membership types (currently £0), roles and costs against Matthew's screenshots, in Settings.
3. Get the payment policy, privacy/retention approval and Welfare Officer DPIA sign-off.
4. On production: one real submission, the staff alert and confirmation emails, one myAthletics copy, then completion.

## Verification

`supabase/tests/urn_access.sql` exercises direct table/RPC permissions, AAL1 denial, processor restrictions and non-URN denial with pgTAP. `supabase/tests/urn_workflow.sql` rolls back a synthetic renewal from submission through completion and verifies retention. Both passed against the hosted database on 29 Nov 2026. The deployed Edge Functions returned 400 for missing Turnstile and 403 for an unauthorised alert call. The Astro build passed. No live applicant submission or message to a real recipient was generated by these tests.
