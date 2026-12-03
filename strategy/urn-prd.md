# PRD: England Athletics URN registration

*Version 1.0 · 29 Nov 2026 · Owner: Calvin · Stakeholder: Matthew (Head of Sport)*
*Companion docs: [urn-registration-plan.md](urn-registration-plan.md) (research and rationale). Where the two differ, this PRD wins. It includes everything agreed with Matthew on 29 Nov.*

---

## 1. Summary

Families currently send URN details by email, phone or a chat at training, and staff retype them into England Athletics' myAthletics **Add Member** form. Details go missing, typos get through, and children's personal data sits in people's inboxes.

We will build:

1. **A public URN request form** on trackacademy.co.uk. It collects every Add Member field correctly the first time, sorts out existing URN and other-club cases before anyone types an address, and records parent or guardian consent for under-18s.
2. **A secure staff area** (`/staff/urn`) where authorised staff check, complete, track and record each request through to an issued URN, then keep a permanent registration record for renewals.

The site **does not issue URNs**. Staff still submit in myAthletics. The system makes that step take about a minute per athlete and removes retyping errors.

### Goals
| # | Goal | Measure |
|---|---|---|
| G1 | Collect complete, correct data the first time | ≥ 90% of applications reach *Ready to register* without an *Awaiting information* step |
| G2 | Fast staff processing | Median ≤ 2 min from opening a request to pressing Add Member in myAthletics |
| G3 | No child data in email or the public site | 0 personal details in any notification; 0 PII reachable through the public API (tested) |
| G4 | No duplicate registrations | Every existing-URN or other-club case is flagged before staff submit |
| G5 | Full accountability | 100% of views, changes and exports are in the audit log |

### Non-goals (launch)
- Creating URNs automatically or submitting to myAthletics (EA has no submission API).
- EA licence-check API (phase 2, once EA approves access).
- Taking payment on our site. Fees are recorded and decided here; payment happens through EA or Track Academy's existing process.
- Full address autocomplete via Google (optional later upgrade).
- Applicant accounts or save-and-resume.

---

## 2. Users and roles

| Role | Who | Access | Alerts |
|---|---|---|---|
| **Applicant** | Athlete aged 18+, athlete aged 16–17, or a parent/guardian | Public form only. Never sees stored data after submitting. | Confirmation email (reference only) |
| **URN admin** | Matthew, Yvonne | Everything: applications, exports, fee and list settings, staff access, audit log | Yes |
| **URN processor** | Ogor (`athleticsclub@`), **switched off until her onboarding is confirmed** | View and process applications, change status, add URNs, add notes. **No** exports, settings, access management or audit log. | Off by default, can be turned on |
| **Other staff and campaign/website admins** | Everyone else | **None.** Being a website or campaign admin gives no URN access. | No |

All URN staff sign in with the existing email magic link **plus an authenticator-app code (TOTP MFA)**.

---

## 3. User journeys

### 3.1 Applicant (parent registering a 12-year-old, the most common case)
1. On `/competitions`, clicks **Request your URN** (replaces today's `mailto:` button).
2. **Triage:** "I'm a parent or guardian" → "No URN" → "Not in another club".
3. **Athlete:** title, names, DOB. The form shows "Age group: U13" and knows a guardian section is needed.
4. **Address:** enters postcode → we confirm it and fill in the town → they type the house and street.
5. **Contact:** parent's name, relationship, phone and email.
6. **Review:** checks the summary, ticks the privacy acknowledgement and the guardian consent.
7. Sees **reference TA-URN-7K4Q**, what happens next and the expected fee. Gets a confirmation email with the reference only.

### 3.2 Alternate applicant paths
| Triage answer | What happens |
|---|---|
| Has a URN, first-claim at another club, wants to compete for TA | Inline explainer: start **Change of Club** in your own myAthletics login first (old club has 28 days). They can still submit; it is flagged `change_of_club` and starts in *Awaiting information*. |
| Wants TA as **second claim** | Asks for name and DOB *exactly as registered with EA*. Athletic status preset to Second Claim. Flagged `second_claim`. |
| Has a URN, no current club (lapsed) | Treated as a renewal: existing URN captured and flagged `renewal`, so no duplicate is created. |
| Not sure | Continue as normal. Flagged `urn_unsure` for staff to check. |
| Athlete is 16–17 filling in themselves | Guardian section still required, with a step for the guardian's consent (see §11, open question on whose email goes to EA). |

### 3.3 Staff processing (Yvonne)
1. Gets alert: **"New URN request TA-URN-7K4Q · Under 18"** with a link. No names.
2. Signs in to `/staff/urn` (magic link + code). Sees *New (3)*.
3. Opens the request. It's laid out in the **same order as myAthletics Add Member**, with a copy button per field.
4. Fills the staff fields: membership type (cost fills in), funding decision, Request Payment, roles, date of election. Moves it to *Ready to register*.
5. In another tab, opens myAthletics → Add Member and copies the fields across. Presses Add Member. Back in our system, marks *Submitted to EA*.
6. When EA issues the URN, enters it → *URN issued* → tells the family → *Completed*.
7. The athlete now has a permanent **registration record**. Supporting details (address, contacts, notes) are deleted automatically 90 days later.

### 3.4 Admin tasks (Matthew)
- Updates the fee schedule each season (e.g. £24 from 1 Apr 2027).
- Approves club-funded or subsidised registrations.
- Switches Ogor's access on once onboarding is confirmed.
- Reviews the audit log; exports a CSV for reconciliation when needed.

---

## 4. Frontend requirements: public form

**Route:** `/competitions/urn-registration/` · static Astro page + one client script · uses BaseLayout and site design system · indexable (it's a public service page) but holds no data.

### 4.1 Structure
A five-step wizard on one page with a progress bar ("Step 2 of 5: Athlete"). Back/Next keep all entered data in memory only. Nothing is saved to the server or `localStorage` until submit. Refreshing warns before losing data.

### 4.2 Fields

All option lists are loaded from **one shared config module** (`src/lib/urn/options.ts`), also used by the server, so wording is data, not code. Labels marked † are best guesses until Matthew's myAthletics screenshots arrive.

| Step | Field | Type / validation | Required | EA field |
|---|---|---|---|---|
| 1 Triage | Who is filling this in? | Radio: *I'm the athlete (18+)* / *I'm the athlete (16–17)* / *I'm a parent or guardian* | Yes | – |
| | Already have an EA URN? | Radio: Yes / No / Not sure | Yes | – |
| | URN | Digits, EA format check | If Yes (optional) | – |
| | Name and DOB as registered with EA | Text | If Yes | – |
| | Member of another club? | Radio: No / Yes, first claim / Yes, second claim | Yes | – |
| | Club name | Text, ≤ 120 | If Yes | – |
| 2 Athlete | Title † | Select | Yes | Title |
| | First name, Last name | Text, 1–60, letters, spaces, `'` and `-` | Yes | First / Last name |
| | Date of birth | Three inputs DD / MM / YYYY (no date picker); real date; age 4–100 | Yes | Date of birth |
| | Sex at birth † | Radio with EA wording, EA help text and a short "why we ask" note | Yes | Sex at birth |
| | Athletic status † | Select, includes *Not a current athlete* | Yes | Athletic status |
| | *Live age group* | Read-only ("Age group: U13"), calculated from DOB | – | – |
| 3 Address | Postcode | UK format, checked with **postcodes.io**; fills town | Yes | Postcode |
| | House number/name | Text | Yes | House |
| | Address line 1 (street), 2, 3 | Text | Line 1 yes | Address |
| | Town | Prefilled, editable | Yes | Town |
| | *Enter manually* | Always available; skips the postcode check if the service is down | – | – |
| 4 Contact | Telephone | UK phone, normalised to E.164 | Yes | Telephone |
| | Email | Valid email; entered twice to confirm | Yes | Email |
| | *Under 18:* guardian full name, relationship, phone, email | As above | Yes if under 18 | Parent details (EA asks for U11) |
| | *16–17:* athlete's own phone and email | Optional | No | – |
| 5 Review | Read-only summary in EA order, "Edit" per section | – | – | – |
| | Privacy acknowledgement | Checkbox with EA-adapted wording + links to TA and EA privacy notices | Yes | Privacy statement |
| | Guardian consent | Checkbox: *"I am the parent or legal guardian of [first name] and consent to Track Academy registering them with England Athletics."* | Yes if under 18 | – |
| | Turnstile | Invisible Cloudflare Turnstile | Yes | – |

Emergency contact, medical info and photos are **not** collected (not EA fields; data minimisation).

### 4.3 Behaviour and quality
- **Errors:** inline per field on blur, plus an error summary at the top on Next/Submit, linked to each field.
- **Accessibility:** WCAG 2.2 AA. Real `<label>`s, `fieldset/legend` for radio groups, `aria-describedby` for help/errors, focus moves to the step heading on step change, errors announced via a live region, 44px touch targets, works at 320px wide and 200% zoom.
- **Autofill:** correct `autocomplete` tokens (`given-name`, `family-name`, `postal-code`, `address-line1`, `tel`, `email`, `bday-day` etc.). For a guardian filling in, use `section-` prefixes so their own details don't autofill into the athlete's fields.
- **Resilience:** works without JavaScript enhancements for the postcode check; a lookup failure never blocks submit.
- **Submit:** button disables with a spinner; an idempotency key stops double-submits. On server error the data stays on screen with a retry button.
- **Confirmation screen:** reference, what happens next, the current EA fee for their age group from the fee schedule ("The England Athletics fee is £23. We'll confirm who pays."), and how to contact the club.
- **Analytics:** only `form_started` and `form_submitted` (written server-side). No field values, no third-party trackers on this page.
- **Copy:** plain English, Track Academy tone of voice. "Why we ask" notes on DOB, sex at birth and address.

### 4.4 Related site changes
- `/competitions`: replace the `mailto:` CTA with **Request your URN** → the form. Update the step flow copy to match the new process.
- `/privacy`: new **England Athletics registration** section (see §7.4).

---

## 5. Frontend requirements: staff area

**Routes:** `/staff/` (sign-in and home), `/staff/urn/` (list), `/staff/urn/?id=…` (detail), `/staff/urn/settings/` (admins). All `noindex`, CSP-locked, no data in the HTML. Data loads only after authentication at AAL2 (MFA).

### 5.1 Sign-in
- Email → magic link → **authenticator code**. First sign-in walks the user through TOTP enrolment (QR code + manual key).
- Session: 1-hour access token, auto sign-out after 30 minutes idle with a warning at 25.
- Anyone signed in without URN permission sees "You don't have access to URN registrations" and nothing else.

### 5.2 List view
- **Status tabs with counts:** New · Awaiting information · Ready to register · Submitted to EA · URN issued · Completed · Withdrawn · All.
- **Search:** name, reference, postcode, URN (server-side).
- **Filters:** age group, athletic status, flags (possible duplicate, change of club, second claim, renewal), funding decision, assignee, date range.
- **Columns:** reference, athlete name, age group, status, flags, funding, assignee, days in status. **Never** DOB, address, sex or contact details.
- Default sort: oldest waiting first. A badge for anything more than 7 days in one status.
- Paginated (25 per page). Every list load is audit-logged.

### 5.3 Detail view: the EA entry view
The main screen. Two columns on desktop, stacked on mobile.

**Left: "Copy into myAthletics" panel**
- Fields in exactly the order and with exactly the labels of myAthletics Add Member.
- Each value has a **copy button** (confirms with a tick). DOB is formatted DD/MM/YYYY.
- A "Copy all as text" button for pasting into notes.
- Sex at birth appears here only, never in lists or alerts.

**Right: staff panel**
- **Status bar** with the next allowed actions as buttons. Each button asks only for what that step needs (see §6.4).
- **Flags** with explanations (e.g. "Possible duplicate of TA-URN-3B9X: same name and DOB", with a link).
- **Staff EA fields:** Membership type (from settings; cost fills in read-only), Request Payment (with hint: *"Ticking makes EA email the family a payment request. Leave unticked if the club is paying."*), Roles (multi-select), Date of election (defaults to today).
- **Funding:** Family pays / Club-funded / Subsidised (£ amount) / Pending decision. Club-funded and subsidised show "Awaiting approval" until an admin approves; the approval records who and when.
- **Fee:** the fee schedule amount for this athlete's age category and season, shown read-only.
- **URN** field (format-validated) when moving to *URN issued*.
- **Assignee**, **internal notes** (timestamped, author shown), **status history**.
- **Actions:** Request more info (templated email, no personal data), Mark duplicate / link to another application, Withdraw (reason required).
- Opening the detail view is audit-logged. Copy-button clicks are logged as one `copy` event per session, not per click.

### 5.4 Athlete registration records
- A second tab, **Athletes**: one row per person with name, DOB, URN, registration status and season, membership type, funding history and linked applications.
- Used for renewals ("expiring this season" filter) and competition admin.
- A new application with a matching athlete record links to it automatically, so renewals don't create a second person.

### 5.5 Export (admins only)
- Select rows, choose **Download CSV**. The file is built in the browser from an RPC response. Nothing is stored server-side or emailed.
- Columns in myAthletics order. Cells starting with `= + - @` are escaped (formula injection).
- A confirmation dialog states the row count. Each export is audit-logged with the row count and the IDs.

### 5.6 Settings (admins only)
- **Fee schedule:** season, age category, EA fee, valid from/to. Add new rows; past rows read-only.
- **Membership types:** name (exactly as in myAthletics), cost, includes EA fee, active.
- **Roles** and dropdown option lists (Title, Sex at birth, Athletic status): editable, so the screenshot wording can be dropped in.
- **Age rules:** e.g. U10 declare-only, U12 must register to compete.
- **Staff access:** add/remove URN admins and processors, turn alerts on/off per person, see MFA enrolment status.
- **Audit log:** filterable by person, action, application, date.

---

## 6. Backend requirements

### 6.1 Architecture

```
Browser (public form) ──POST──▶ edge fn urn-submit ──RPC (service role)──▶ urn.* (private schema)
Browser (public form) ──GET───▶ api.postcodes.io (public, no key, no PII beyond postcode)
Browser (staff, AAL2 JWT) ─RPC─▶ public.urn_* security definer functions ──▶ urn.*  + urn.access_log
urn.alert_queue ──trigger/pg_net──▶ edge fn urn-alert ──▶ Resend (reference + age group only)
pg_cron nightly ──▶ retention purge · stale digest (weekly)
```

Built on what exists: Supabase (eu-west-1, Free plan), Resend + `email_log`, the `campaign-alert` claim-unsent-rows pattern, and the **admin foundation migration (`20261125124546_admin_foundation.sql`), which must be applied first**.

### 6.2 Data model: private `urn` schema

The `urn` schema is **not exposed** through PostgREST. `anon` and `authenticated` get **no grants** on its tables. All access is via `security definer` functions in `public` that check permission, enforce rules and write the audit log.

| Table | Purpose | Key columns |
|---|---|---|
| `urn.applications` | One per request | `id`, `reference` (TA-URN-XXXX, no PII), `status`, `submitted_by`, EA applicant fields, triage fields, guardian fields, staff EA fields (`membership_type_id`, `membership_cost_pence` snapshot, `request_payment`, `roles[]`, `date_of_election`), `funding` (`family`/`club_funded`/`subsidised`/`pending`), `subsidy_pence`, `funding_approved_by/at`, `fee_pence` snapshot, `issued_urn`, stage timestamps + actors, `flags[]`, `assignee`, `athlete_id`, `purge_after`, `minimised_at`, `created_at`, `updated_at` |
| `urn.athletes` | Permanent registration record | `id`, `first_name`, `last_name`, `date_of_birth`, `urn` (unique), `registration_status`, `season`, `membership_type_id`, `left_at`, `retain_until` |
| `urn.consents` | Append-only consent evidence | `application_id`, `kind` (`privacy_ack`/`guardian_consent`), `wording`, `version`, `at`, `ip_hash` |
| `urn.notes` | Internal notes | `application_id`, `author`, `body`, `at` |
| `urn.status_history` | Append-only | `application_id`, `from`, `to`, `by`, `at`, `note` |
| `urn.access_log` | Append-only audit | `staff_email`, `action` (`list`/`view`/`update`/`export`/`copy`/`settings`/`access`), `application_ids[]`, `detail jsonb`, `at` |
| `urn.staff` | URN permissions | `email` → `ta_staff_accounts`, `urn_role` (`admin`/`processor`), `active`, `receives_alerts` |
| `urn.fee_schedule` | Admin-editable | `season`, `age_category`, `fee_pence`, `valid_from`, `valid_to` |
| `urn.age_rules` | Admin-editable | `age_category`, `min_age`, `max_age`, `rule` (`declare_only`/`must_register`) |
| `urn.membership_types`, `urn.roles`, `urn.options` | Editable lists | name exactly as in myAthletics, `active`, `sort` |
| `urn.alert_queue` | Outbound alerts | `application_id`, `kind`, `sent_at` |
| `urn.rate_limits` | Submission throttling | `ip_hash`, `window_start`, `count` |

Constraints: check constraints on every enum and length; `issued_urn` format check; DOB between 1926 and today; indexes on `status, created_at`, `reference`, normalised `(lower(last_name), date_of_birth)`, `issued_urn`.

Seed: 2026/27 fees (£23 Athlete Registration, £23 U10 scheme), from 1 Apr 2027 (£24); best-guess option lists.

### 6.3 API surface (RPCs)

Each function: checks `urn.staff` role **and** `auth.jwt()->>'aal' = 'aal2'`; validates input; writes `urn.access_log`; returns only the columns that screen needs.

| Function | Role | Does |
|---|---|---|
| `urn_submit(payload, consents, ip_hash, idem_key)` | service role only (edge fn) | Inserts application + consents + history + alert in **one transaction**; computes age category, fee, flags, duplicates; returns reference |
| `urn_list(filters, search, page)` | processor+ | List columns only, counts per status |
| `urn_get(id)` | processor+ | Full detail for the EA entry view |
| `urn_update(id, patch)` | processor+ | Staff EA fields, assignee; funding approval admin only |
| `urn_transition(id, to_status, data)` | processor+ | Enforces the workflow (§6.4) |
| `urn_add_note(id, body)` | processor+ | Appends note |
| `urn_link_duplicate(id, other_id)` / `urn_withdraw(id, reason)` | processor+ | |
| `urn_request_info(id, template)` | processor+ | Queues the "we need to check a detail" email |
| `urn_log_copy(id)` | processor+ | One copy event per view session |
| `urn_export(ids)` | admin | Export rows, logged with count |
| `urn_athletes_list(filters)` / `urn_athlete_get(id)` | processor+ | Registration records |
| `urn_settings_get()` / `urn_settings_save(section, rows)` | admin | Fees, types, roles, options, age rules |
| `urn_staff_list()` / `urn_staff_save(email, role, active, alerts)` | admin | Access management |
| `urn_audit_list(filters)` | admin | Audit log |
| `urn_public_config()` | anon | **Only** option lists and current fee table, no PII. Used by the form. |

### 6.4 Status workflow (enforced in `urn_transition`)

| From → To | Requires |
|---|---|
| New → Awaiting information | Note saying what's needed (optionally sends Request more info) |
| New / Awaiting → Ready to register | Membership type, roles, date of election, funding not `pending` (and approved if club-funded/subsidised), no unresolved `possible_duplicate` |
| Ready → Submitted to EA | Stamps who and when |
| Submitted → URN issued | Valid URN, not already on another athlete record |
| URN issued → Completed | Stamps who and when; creates/updates `urn.athletes`; sets `purge_after = now() + 90 days` |
| Any open → Withdrawn | Reason; sets `purge_after` |
| Back one step | Admin only, with a note |

### 6.5 Edge functions

| Function | Trigger | Requirements |
|---|---|---|
| `urn-submit` | Public POST | CORS limited to the site origin; verify Turnstile; honeypot; rate limit 5/hour per IP hash (salted SHA-256, salt in secrets); body ≤ 20 KB; validate with the **shared schema** (`src/lib/urn/schema.ts`, same module as the browser); call `urn_submit`; send confirmation email; log reference only, never field values |
| `urn-alert` | `pg_net` from alert queue | Same claim-unsent-rows pattern as `campaign-alert`; email to `urn.staff` with `receives_alerts`; subject/body: reference, age group, flags, link. **No names, DOB, address or contacts.** Logged in `email_log` |
| `urn-applicant-email` | From `urn-submit` and `urn_request_info` / completion | Templates: confirmation, need more info, registration complete. Reference only, no personal data, no URN (EA sends that). Logged in `email_log` |

Secrets: `TURNSTILE_SECRET`, `IP_HASH_SALT`, `RESEND_API_KEY` (existing). No Google key at launch.

### 6.6 Scheduled jobs (pg_cron)
- **Nightly retention** (§7.3): minimise applications past `purge_after`; delete abandoned/duplicate ones; flag athlete records past `retain_until` for admin review (not auto-deleted).
- **Weekly digest** (Monday 8am): count of items more than 7 days in *New* or *Awaiting information*, no PII.
- **Rate-limit cleanup:** hourly, drop windows older than 24 hours.

### 6.7 Duplicate detection (on submit and on demand)
Flag `possible_duplicate` (never block) if any match an open application, an application in the retention window or an athlete record:
- normalised first + last name + DOB;
- same URN;
- same contact email + same DOB.

---

## 7. Security, privacy and retention

### 7.1 Security requirements
- No PII in: public HTML, public API, alert emails, applicant emails, edge function logs, URLs or analytics.
- `urn` schema unexposed; zero table grants to `anon`/`authenticated`; every RPC checks role + AAL2.
- MFA (TOTP) required for all URN staff. Short sessions, idle timeout.
- Turnstile + honeypot + rate limit + server-side validation on the only public write.
- CSP, `X-Frame-Options: DENY`, `Referrer-Policy: no-referrer` and `noindex` on `/staff/*`.
- CSV formula-injection escaping.
- Supabase `get_advisors` security check clean before go-live.

### 7.2 Access tests (pgTAP, must pass before launch)
- `anon` cannot read any `urn.*` table or call any staff RPC.
- An authenticated non-URN staff member (e.g. campaign admin) gets nothing.
- A URN processor without MFA (AAL1) gets nothing.
- A processor cannot export, change settings, approve funding, manage staff or read the audit log.
- Workflow rules reject skipped steps and missing fields.
- Retention job clears exactly the right columns.

### 7.3 Retention (agreed 29 Nov, periods to be confirmed by Matthew)

| Data | Kept |
|---|---|
| **Athlete registration record:** name, DOB, URN, registration status and season, membership type, funding decision, dates and who processed it | While a member + **6 years** after leaving |
| **Consent evidence** | 6 years |
| **Audit log, status history** | 6 years |
| **Supporting data:** address, phone, emails, guardian details, sex at birth, triage answers, internal notes | Deleted **90 days** after *Completed* or *Withdrawn* |
| Applications left in *New* / *Awaiting information* | Withdrawn and deleted after 12 months |

### 7.4 Privacy notice (`/privacy`, new section)
What we collect and why; legal basis (contract/legitimate interests for membership, parental consent for under-18s); who receives it (England Athletics as a separate controller; Supabase, Resend, Cloudflare and postcodes.io as processors/services); stored in the EU (Ireland); retention as above; rights and contact. Linked from form step 5 and the confirmation email. The consent wording version shown is stored with each consent.

### 7.5 Governance before go-live
One-page DPIA (children's data), sign-off from the Welfare Officer, and Matthew's approval of the privacy section.

---

## 8. Fees and funding

- Fees live in `urn.fee_schedule`, never in code. The applicant's category comes from their DOB on the request date, matched to the schedule row valid on that date.
- Funding per application: **Family pays** (TA pays EA on their behalf) / **Club-funded** / **Subsidised** (£ amount) / **Pending decision**.
- **Default: Pending decision** until Patrik confirms the payment policy. Club-funded and subsidised need admin approval.
- Request Payment is a separate staff tick, with guidance that it makes EA email the family a payment request.
- The fee and membership cost are **snapshotted** onto the application so later fee changes don't rewrite history.

---

## 9. Non-functional requirements

| Area | Requirement |
|---|---|
| Performance | Form page ≤ 100 KB JS; LCP < 2.5s on 4G; submit round trip < 2s |
| Availability | Form degrades gracefully if postcodes.io or Turnstile is slow; never loses typed data |
| Browsers | Last 2 versions of Chrome, Safari (iOS), Edge, Firefox; Samsung Internet |
| Accessibility | WCAG 2.2 AA, keyboard-only and screen-reader tested (VoiceOver iOS, NVDA) |
| Cost | £0/month running (Supabase Free, Turnstile, postcodes.io, Resend free tier) |
| Maintainability | Option lists, fees, types, roles and age rules editable by admins without a deploy |

---

## 10. Acceptance criteria (launch)

1. A parent can complete and submit the form for an under-18 on a phone in under 5 minutes, and receives a reference.
2. A first-claim-elsewhere applicant sees the Change of Club explainer and the request is flagged.
3. Submitting the same child twice flags a possible duplicate.
4. Matthew and Yvonne receive an alert containing no personal details. Ogor receives nothing while switched off.
5. A signed-in admin without MFA cannot see any application.
6. Staff can take a request from *New* to *Completed*, with each step's required fields enforced, and the athlete record is created.
7. Copy buttons produce values that paste correctly into myAthletics (tested with 3–4 real cases with Matthew).
8. An admin can change a fee for a future season; existing applications keep their snapshot.
9. The retention job, run with a past `purge_after`, clears only the supporting data.
10. All pgTAP access tests pass; Supabase security advisors clean.
11. The privacy section is live and linked.

---

## 11. Delivery

**Commercials:** included in the December monthly updates allowance. **Target: working product by Wednesday 2 December 2026.**

| Order | Workstream |
|---|---|
| 1 | Apply and commit the admin foundation migration; enable MFA and pg_cron; `urn` schema, seed data, RPCs, workflow, audit, retention, pgTAP tests |
| 2 | Edge functions: `urn-submit`, `urn-alert`, `urn-applicant-email`; Turnstile; shared validation schema |
| 3 | Public form + `/competitions` CTA change |
| 4 | `/staff` sign-in with MFA, list, EA entry view, athletes tab, settings, export, audit log |
| 5 | Privacy section, accessibility pass, end-to-end test with Matthew, go-live |

**Schedule note:** the dated plan started Thu 26 Nov, but the database changes haven't been applied yet (waiting on the Supabase connection). With build starting Monday 30 Nov, Wednesday leaves 3 days for 5 days of work. Either the Wednesday date moves to around Friday 4 Dec, or launch on Wednesday with the public form, core staff list/detail and workflow, and follow on Thu–Fri with settings screens, athletes tab and export (admins can edit fees in the database meanwhile).

**Dependencies on Track Academy**
- Screenshots of each open myAthletics dropdown: Title, Sex at birth, Athletic status, Membership types, Roles. (Not blocking: lists are data.)
- Confirmation of Ogor's onboarding before her access is switched on.
- Patrik's payment policy (not blocking: defaults to Pending decision).
- Matthew's confirmation of retention periods and privacy wording.

---

## 12. Phase 2 (not in launch)

| Item | Notes | Effort |
|---|---|---|
| EA licence-check API | Once EA grants access. Server-side only. Checks a URN on submit (active elsewhere / lapsed / not found), auto-moves *Submitted to EA* → *URN issued*, April lapsed-registration list. Lookups only for real applications or current athletes; every lookup logged. Behind a feature switch. | ~1.5 days |
| Google Places address autocomplete | Only if Track Academy sets up its own Google Cloud project. Places API (New) Autocomplete + Place Details (address fields only), key server-side, daily cap, £1/£5 alerts. webmaster@ gets API Keys Admin + Service Usage Consumer only. | ~0.5 day |
| "Fill in myAthletics for me" helper | Bookmarklet/extension that fills Add Member from our record. Only once EA's terms are confirmed. | 1–2 days |

---

## 13. Open questions

1. **Sex at birth:** delete after 90 days (EA holds it) or keep in the registration record for competition entries?
2. **16–17s:** whose email goes to EA, the parent's (consent, payment) or the athlete's (code-of-conduct login)?
3. **Ogor's email:** `athleticsclub@` is shared. A personal address would make the audit log name a person.
4. **Retention periods:** confirm 90 days and member + 6 years.
5. **URN issued email:** do we email the family, or do staff tell them in person? (EA emails the URN directly either way.)

## 14. Risks

| Risk | Mitigation |
|---|---|
| EA dropdown wording differs from our guesses | Lists are editable data; swap in from screenshots in minutes |
| Supabase Free has no backups | Applications are temporary copies; myAthletics is the system of record. Revisit when athlete records grow, since `urn.athletes` is now long-lived. |
| Free project pauses after inactivity | The site's steady traffic keeps it active; monitor |
| Shared inbox for a processor | MFA on her own phone; recommend a personal address |
| Spam or bot submissions | Turnstile, honeypot, rate limit, validation |
| Staff skip steps or mis-enter URNs | Workflow enforced in the database; URN format and uniqueness checks |
| Timeline slip (see §11) | Phase the launch: form + core workflow first |
