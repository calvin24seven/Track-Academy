# URN registration: research and implementation plan

Requested by Matthew (Head of Sport), 26 Nov 2026. Goal: collect everything needed for the England Athletics (EA) myAthletics **Add Member** form correctly the first time, and give authorised staff a secure place to process it. The site collects the details; staff still register the athlete in myAthletics.

---

## 0. Agreed with Matthew (29 Nov 2026). These override anything below.

**Access: three roles, and nobody else sees athlete or parent details**

| Person | Role | Can | Alerts |
|---|---|---|---|
| matthew@trackacademy.co.uk | URN admin | Everything, including managing access, fee settings and the audit log | Yes |
| yvonne@trackacademy.co.uk | URN admin | Same as Matthew | Yes |
| athleticsclub@trackacademy.co.uk (Ogor) | URN processor (**off until onboarding is confirmed**) | View and process applications, change statuses, add URNs. No access management, fee settings, bulk export or audit log. | No (can be turned on) |

- Campaign and website admins get **no** URN access by default.
- `athleticsclub@` looks like a shared mailbox. Anyone who can read it could receive a sign-in link. The required authenticator code (set up on Ogor's own phone) protects against that. A personal address for Ogor would still be better, because the audit log then names a person.

**Fees and funding: configurable, never hard-coded**
- `urn.fee_schedule` (admin-editable): season, age category, EA fee, valid from/to.
  - 2026/27: Athlete Registration £23; Under-10 scheme £23.
  - From 1 Apr 2027: £24.
  - The applicant's category is worked out from their date of birth on the date of the request.
- Per application: `funding` is one of:
  - **family pays** (Track Academy pays EA on their behalf);
  - **club-funded**;
  - **subsidised** (with amount);
  - **pending decision**.
  Club-funded and subsidised need an approval, which records who approved it and when.
- Age rules come from the fee schedule plus a small rules table:
  - Under-10s must be declared to EA, but registering them to compete is optional.
  - Under-12s must be registered to compete.
- Defaults wait for Patrik's payment policy. Until then, every new application is set to **pending decision**.

**EA API:** not part of launch. URNs are entered and checked by hand. The licence-check integration (§2.8) follows once EA approves it.

**Address lookup: launch without Google; Google is optional later**
- Launch: free **postcodes.io**. It checks the postcode is real and fills in the town. The person types their house and street. There is no account, key or cost, and nothing waits on Track Academy's Google setup.
- Optional upgrade, once Track Academy's own Google Cloud project exists: **Places API (New)**.
  - Uses **Autocomplete (New)** with session tokens, plus **Place Details (New)** requesting only `addressComponents` and `formattedAddress`, which keeps it at the lowest-priced level.
  - Expected cost: **£0/month**, because use is well inside Google's free monthly allowance per SKU.
  - Safeguards:
    - Places API (New) is the only enabled API.
    - The key is restricted to that API and used only server-side.
    - Daily quota cap of about 500 requests.
    - Budget alerts at £1 and £5.
  - Access: Track Academy keeps ownership and billing. Either they create the key and share it through a secure route, or they grant webmaster@ **API Keys Admin** (`roles/serviceusage.apiKeysAdmin`) and **Service Usage Consumer** (`roles/serviceusage.serviceUsageConsumer`) on that one project. Nothing more.

**Retention: keep a registration record, delete the supporting data**

| Kept while a member, plus 6 years after they leave (to confirm) | Deleted 90 days after the application is Completed or Withdrawn |
|---|---|
| Name, date of birth, URN, registration status and season, membership type, funding decision, dates and who processed it, consent evidence | Address, phone, email, parent/guardian contact details, sex at birth, triage answers (other club and so on), internal notes |

- The kept data becomes an **athlete registration record** (`urn.athletes`), one per person, linked to each season's application. This supports renewals and competition admin.
- Abandoned or duplicate applications are deleted entirely after 12 months, or 90 days after being withdrawn.
- Sex at birth is in the deleted column because EA holds it. Move it to "kept" if staff need it for competition entries.

---

## 1. Research findings

### England Athletics process (2026/27 Club Affiliation & Registration guidance, EA help desk)

| Fact | What it means for the build |
|---|---|
| Athlete registration costs **£23** (2026/27). The URN arrives in a digital registration pack **after payment** is received. | "URN Issued" depends on payment. Staff need to record who pays (club or family). |
| Clubs can send a **Request Payment** (Stripe) from myAthletics. If the EA fee is included in the membership type, the athlete is registered automatically when they pay. | "Request Payment" is a real workflow choice. If it is ticked, the EA email goes to the applicant. Track Academy pays for UC / bursary families, so this must be a staff decision per athlete. |
| EA requires **a valid email address** for every member, plus confirmation that the athlete knows their data is shared with EA. | The email field is mandatory. For children, the email is the parent's. The privacy acknowledgement maps directly to EA's tick-box. |
| **Under-11s:** myAthletics asks for the parent or guardian's name, email and consent. | Collect these for all under-18s (Matthew's request), so under-11s are covered automatically. |
| myAthletics checks for an existing EA account. **Competitive athletes registered first-claim elsewhere cannot be added.** They must start the **Change of Club** process from their own login, and the old club has 28 days to respond. | The "existing URN / other club" questions are an essential triage step. Their answers send the applicant down a different path, explained on screen. |
| **Second claim** needs an active registration with the first-claim club. Name and DOB must be entered *exactly* as on the existing EA account. | When someone has a URN, ask for the name exactly as registered with EA. |
| Register between **1 Apr and 30 Jun** to be eligible for the season. Athletes **new to the sport registered Jan–Mar** stay registered until 31 March of the *following* year. | Launch before **1 January 2027**. New athletes registered Jan–Mar 2027 get about 15 months of cover. |
| Sex observed at birth is required for competitive registration. EA asks that it is handled confidentially and only changed with the athlete's consent. | Show this field to staff on the detail view only. Never show it in lists or notifications. |
| **No public API or bulk import** for clubs is documented. Clubs can create their own membership types and prices in the portal. | Export is designed around fast, accurate **manual entry**, not a CSV upload. Membership types are a small editable list on our side. |

Not confirmed from public sources: the exact dropdown wording for **Title**, **Sex at birth** (and its "?" help text), **Athletic Status**, Track Academy's **Membership Types**, and **Roles**. Confirmed labels are "Not a current athlete" (from Matthew's screenshot) and "Second Claim" (EA help desk). **Matthew needs to screenshot each open dropdown in myAthletics** (5 minutes), so the form matches EA word for word.

### Current website and backend

- The site is **static Astro on Cloudflare** with a **Supabase** backend (Postgres + row-level security). It already has magic-link staff sign-in, edge functions, and Resend email with an email log (the campaign alert pattern). Everything needed already exists, so no new platform is required.
- The Supabase project is in **eu-west-1 (Ireland)**, which is fine for UK GDPR (EU adequacy).
- The organisation is on the **Free plan**, and **stays on Free** (decision, 26 Nov). The free plan has no downloadable backups, but the risk is small here. An application is only a temporary copy: once a request is completed, the official record lives in myAthletics. Losing the database would only lose requests still in progress, and families could resubmit. The site's steady traffic keeps the project from pausing. This should be reviewed if the site starts holding long-term records about children (registrations, attendance).
- `ta_staff_accounts` and the admin foundation (`20261125124546_admin_foundation.sql`) are **written but not applied** or committed. Live staff access is still `campaign_admins`. The URN work builds on the foundation, so apply it first.
- `/competitions` already promises "Request the competing-membership form… tell us whether you already have a URN". That button is currently a `mailto:admin@…` link, which is exactly the email-based process Matthew wants to replace.
- The privacy page has a "client approval before launch" note, and no retention schedule or EA sharing section yet.

---

## 2. How it should work

```
Applicant (public)                      Supabase (private)                       Staff
──────────────────                      ──────────────────                       ─────
/competitions/urn-registration          edge fn  urn-submit                      /staff/urn  (noindex)
  step 1  Triage (URN? other club?)  →    • Turnstile + honeypot + rate limit      magic link + MFA (TOTP)
  step 2  Athlete details                 • server-side validation (same schema)   │
  step 3  Address (lookup / manual)  ←→  edge fn  address-lookup (proxy, key       ├─ list: search / filter / status
  step 4  Contact + parent/guardian        hidden, rate-limited)                    ├─ detail: "EA entry view"
  step 5  Review + declarations          • insert into private schema `urn`        │   copy buttons in EA field order
  ✓ reference TA-URN-7K4Q                • audit + alert queue                     ├─ staff EA fields (type, cost,
                                         trigger → edge fn urn-alert → Resend      │   request payment, roles, election)
  confirmation email (reference only)     "New URN request TA-URN-7K4Q (U18)"      ├─ status workflow + notes
                                          no names, no details                     ├─ export (audited)
                                         pg_cron: retention purge, stale nudges    └─ audit log (admins)
```

### 2.1 Public form: `/competitions/urn-registration/`

A multi-step form on one page with a progress bar, built as a static Astro page with a small client script. No account is needed. Every field matches the EA field it feeds.

**Step 1: Triage (prevents duplicates before anyone types an address)**
1. Who is filling this in? *I'm the athlete (18+)*, *I'm the athlete (16–17)*, or *I'm a parent or guardian*.
2. Do you already have an England Athletics URN? *Yes*, *No*, or *Not sure*. If *Yes*: URN (optional) and "name and date of birth exactly as registered with EA".
3. Are you currently a member of another athletics club? *No*, *Yes, it's my first-claim club*, or *Yes, second claim*. If yes: the club name.
   - **First-claim elsewhere and wants to compete for Track Academy:** an inline explainer says you need to start **Change of Club** in your myAthletics account first. Link to it, then submit this form so staff are ready. Status starts as **Awaiting information** with a flag.
   - **Wants Track Academy as second claim:** status is set to second claim, and the Athletic Status is preset.

**Step 2: Athlete**
Title · First name · Last name · Date of birth (three inputs DD / MM / YYYY, not a browser date picker, which is unreliable on mobile and for older dates) · Sex at birth (EA wording plus EA's help text, and a short note on why it's needed) · Athletic status (EA list, including "Not a current athlete"). The age is computed live and shows which age group applies, which decides step 4.

**Step 3: Address**
The user starts typing their address and picks it from suggestions. That fills address lines 1–3, town and postcode. **Enter manually** is always available and is the fallback if the lookup fails or the address isn't listed. The postcode is checked against the UK format.

- **Provider: Google Places Autocomplete (New)**, under Google Cloud's monthly free usage allowance. That allowance is far more than a club's volume, so in practice it costs £0. It needs a Google Cloud billing account with a card on file. Set a **budget alert at £1** and a **daily quota cap**, so it can never cost money.
- Calls go through our own `address-lookup` edge function. The key is restricted to the Places API and stays server-side, and the endpoint is rate-limited.
- Use **session tokens**, which group keystrokes into one session, and restrict results to the UK, address types only.
- Show "Powered by Google" under the suggestions, as Google's terms require.
- Google's UK data is not Royal Mail's address file, so some flats and new builds may be missing. Manual entry covers that.
- Alternative: Ideal Postcodes uses Royal Mail data and costs about 4p per lookup. Only switch if Google's data proves patchy for Brent addresses.

**Step 4: Contact**
- **18+:** telephone and email (the athlete's own).
- **Under 18:** parent or guardian section with full name, relationship, phone, and email. **This email becomes the EA account email** for under-16s (decision for Matthew, see §5). The athlete's own phone and email are optional for 16–17s.
- Emergency contact is **not** collected. It isn't an EA field, so it stays out (data minimisation).

**Step 5: Review and declarations**
- A read-only summary laid out in EA order, with "Edit" links back to each step.
- A required tick, with EA's wording adapted: *"I understand Track Academy will pass these details to England Athletics to register me / my child, and they will be processed in line with the [Track Academy privacy notice] and [England Athletics privacy statement]."*
- **Under-18s:** a separate parent/guardian confirmation: *"I am the parent or legal guardian of [first name] and I consent to Track Academy registering them with England Athletics."* The exact wording shown is stored with a version, timestamp and IP hash. This is the same consent-evidence pattern as `ta_consent_events`.
- Submit shows a reference such as **TA-URN-7K4Q**, explains what happens next (including the £23 fee and who pays), and gives a contact route. A confirmation email goes to the contact email with **the reference only**. No personal details are echoed back.

**Quality details:** autocomplete attributes so phones autofill correctly; field-level errors as you go plus a summary at the top on submit; accessible to WCAG 2.2 AA (labels, focus order, error announcements); works without the lookup; no analytics on field values (only `form_started` / `form_submitted` events, written by the server); progress is not saved server-side (no half-complete child records).

### 2.2 Submission endpoint: edge function `urn-submit`

- The browser **never writes to a table**. Submissions go to an edge function that:
  - verifies **Cloudflare Turnstile** (free, no puzzles for real users) and a honeypot field;
  - rate-limits by hashed IP (for example 5 per hour);
  - re-validates with the **same schema** as the browser (one shared TypeScript module): required fields, date sanity (age 4–100), email/postcode/phone formats, length limits, and enum values pinned to the EA lists;
  - computes the age band and duplicate flags;
  - inserts the application, consent record and audit entry **in one transaction** (one RPC), then queues the alert.
- **Duplicate detection** checks open applications and past applications in the retention window for the same normalised first name + last name + DOB, or the same URN, or the same contact email + DOB. A match is **flagged, not blocked**; staff decide.
- An idempotency key prevents double-submits from double clicks.

### 2.3 Data model: a private `urn` schema, not exposed to the public API

The schema is created outside `public` and is **not** added to PostgREST's exposed schemas. Anonymous and authenticated roles get **no table grants at all**. Every read and write goes through `security definer` RPCs in `public` that check staff permission and **write an audit row**. Because the tables can't be reached directly, a misconfigured policy cannot leak them.

```
urn.applications
  id uuid pk, reference text unique (TA-URN-XXXX, no PII)
  status  new | awaiting_info | ready | submitted_to_ea | urn_issued | completed | withdrawn
  submitted_by  athlete | parent
  -- EA Add Member fields (applicant)
  title, first_name, last_name, date_of_birth, sex_at_birth,
  house, address_line1..3, town, postcode, address_source (lookup|manual),
  phone, email, athletic_status
  -- triage
  has_urn (yes|no|unsure), existing_urn, ea_registered_name, other_club, other_club_claim (first|second)
  -- under-18
  guardian_name, guardian_relationship, guardian_phone, guardian_email
  -- staff-only EA fields
  membership_type_id → urn.membership_types, membership_cost_pence (snapshot),
  request_payment bool, funded_by (club|family|bursary), roles text[], date_of_election date
  -- outcome
  issued_urn (validated format), submitted_to_ea_at/by, urn_issued_at/by, completed_at/by
  flags text[] (possible_duplicate, change_of_club, needs_guardian, …), assignee, internal_notes
  created_at, updated_at, purge_after

urn.consents          append-only: application_id, kind (privacy_ack | guardian_consent), wording, version, at, ip_hash
urn.status_history    append-only: from → to, by, at, note
urn.access_log        append-only: staff email, action (list|view|export|update|copy), application_id(s), at
urn.membership_types  name (exactly as in myAthletics), cost_pence, includes_ea_fee, active
urn.roles             EA role names (exactly as in myAthletics), active
```

**Status workflow.** Transitions are enforced in the RPC, so staff cannot skip steps by accident:

| Status | Meaning | Required to enter |
|---|---|---|
| New | Just arrived | (automatic) |
| Awaiting information | Something is missing or wrong, or Change of Club is pending | a note saying what's needed |
| Ready to register | Checked; staff EA fields complete | membership type, roles, date of election, funded_by |
| Submitted to EA | Entered in myAthletics | (stamped with who and when) |
| URN issued | EA has confirmed | URN in a valid format |
| Completed | Applicant told, nothing left to do | (stamped); starts the retention clock |
| Withdrawn | Duplicate, ineligible or cancelled | reason |

### 2.4 Access control

- **Permission model:** extend `ta_staff_accounts` with a `can_process_urn` flag (or a `urn_officer` role). This stays separate from the campaign admins: being a website or campaign admin does **not** grant child data. This matches the principle the foundation migration already states.
- **MFA is required** for URN access. Supabase Auth supports TOTP. Every URN RPC checks `auth.jwt()->>'aal' = 'aal2'`, so a stolen magic-link inbox alone isn't enough. Staff enrol once with an authenticator app.
- Shorter sessions for staff (1 hour JWT, refresh revoked on sign-out). The staff page is `noindex` and holds no data in the HTML. Data only loads after authentication.
- An admin-only **access log view**: who viewed or exported which records, and when.

### 2.5 Staff backend: `/staff/urn/`

This is a new private area. The Protect Brent dashboard is a campaign tool, so this deliberately starts a proper `/staff` home that later work (enquiries, registrations) can share.

- **List view:** status tabs with counts (New 3 · Awaiting info 1 · Ready 2 · …), search (name, reference, postcode, URN), filters (age band, athletic status, duplicate / change-of-club flags, assignee, date range), sorted oldest-waiting first, with an "age in status" badge for anything stuck. The list shows name, age band, status, flags and days waiting. It shows **no DOB, address or sex**.
- **Detail view (the main screen): "EA entry view."** Fields are laid out in the **same order and with the same labels as myAthletics Add Member**. Each has a **copy button**, and DOB is pre-formatted DD/MM/YYYY. Staff keep myAthletics open in another tab and copy across field by field in about 60 seconds. Opening the detail view is audit-logged.
- **Staff EA fields:** membership type (dropdown from `urn.membership_types`; cost fills in automatically and is read-only, as in EA), Request Payment (with a hint: *ticking sends the family a Stripe payment request from EA; leave unticked for club-funded / bursary athletes*), Roles (multi-select), Date of Election (defaults to today).
- **Actions:** change status (the right fields are prompted for each step), record the URN, assign to a colleague, add internal notes, and mark as possible duplicate or link to the earlier application.
- **"Request more info":** sends the applicant a templated email via Resend, for example *"We need to check one detail on your Track Academy URN request TA-URN-7K4Q. Please call/reply to…"*. It contains no personal data, and the send is logged in `email_log`.
- **"URN issued" email (optional):** tells the family that registration is complete and that EA will email them directly with the URN and code-of-conduct sign-up. We **don't** put the URN in our email; EA delivers it.
- **Export:** select rows and choose **Download CSV**. The file is generated in the browser from an RPC response, so **no file is ever stored or emailed**. Each export is audit-logged with a row count. Cells are escaped against spreadsheet formula injection. Exports are intended for one-off reconciliation; the copy panel is the main tool.

### 2.6 Notifications

- A database trigger calls an `urn-alert` edge function through `pg_net`, using the same "claim unsent rows" pattern as `campaign-alert`, which is already proven.
- Email to the URN officers: **"New URN request TA-URN-7K4Q · Under 18 · Possible duplicate"** plus a link to `/staff/urn`. **No names, DOB, address or contact details.**
- A weekly digest (pg_cron) of items waiting more than 7 days in *New* or *Awaiting information*.

### 2.7 Privacy, retention and security

- **Retention** is automatic, run by a nightly pg_cron job:
  - 90 days after **Completed** or **Withdrawn**, the application is minimised. DOB, sex, address, phone, emails and guardian details are cleared. Name, reference, URN, dates and the audit trail are kept as the record of what was done.
  - Consent records are kept for 6 years as evidence of consent, unless the trustees set a different period.
  - Applications left in **New** or **Awaiting information** for 12 months are withdrawn and purged.
  - Matthew and the DPO lead should confirm these periods.
- **Privacy notice:** a new "England Athletics registration" section on `/privacy` covering what we collect and why (legal basis: legitimate interests / contract for membership, with parental consent for under-18s), who receives it (England Athletics as a separate controller; Supabase, Google (address lookup) and Resend as processors), where it is stored (EU), how long it is kept (above), and rights. It links to EA's privacy statement. It is linked from step 5 and from the confirmation email.
- **Security checklist before go-live:** `get_advisors` security pass clean; RLS and grant tests written as pgTAP (anon and non-URN staff get nothing); MFA enforced; Turnstile on; no PII in logs (edge functions log references only); CSP headers on `/staff`; a DPIA-lite (one page) because the data is about children; sign-off by the Welfare Officer.

### 2.8 EA licence-check API (phase 2)

EA offers an API for clubs to **check** licences and registrations from their own systems; this is the same data as http://ea-registration-check.myathletics.uk/. Access is by application to Membership Services (registration@englandathletics.org). It **checks** registrations; it does **not create** them, so submission stays manual.

EA's terms: all searches are tracked, and any breach of use nullifies the membership of the party involved. So the club's own EA membership is at stake.

Uses:
1. **Triage on submit:** a URN entered on the form is checked server-side.
   - Active with another club → flag Change of Club or second claim.
   - Lapsed → renewal: reuse the URN instead of creating a duplicate.
   - Not found → staff ask the family to check the number.
   - The result is shown to staff only, never to the applicant.
2. **Auto "URN issued":** a nightly job checks applications in *Submitted to EA* and moves them on once the registration shows as active.
3. **April renewals:** a list of club athletes whose registration has lapsed.

Rules:
- Calls are made only from edge functions, and the key is kept server-side.
- Lookups are made only for a real application or a current club athlete. Staff get no free-text search.
- Every lookup is written to `urn.access_log`.

The integration is built behind a switch, so it can be turned on once EA sends the documentation and key.

---

## 3. Build plan

**Commercials:** included in the **December monthly updates allowance**. November's database and admin-dashboard work (the admin foundation) is the base this builds on, which is why it fits in 5 days.

**5 build days → working product by Wednesday 2 December 2026 at the latest.**

| Day | Work |
|---|---|
| 1 · Thu 26 Nov | Apply and commit the admin foundation; migrate campaign admins; add `can_process_urn`; enable MFA and pg_cron. `urn` schema, RPCs, status workflow, audit log. |
| 2 · Fri 27 Nov | Retention job and access tests. Edge functions: `urn-submit` (Turnstile, validation, duplicate flags), `address-lookup` (Google), `urn-alert`, applicant emails. |
| 3 · Mon 30 Nov | Public multi-step form; replace the `mailto:` button on `/competitions`. |
| 4 · Tue 1 Dec | `/staff/urn`: list, EA entry view, staff fields, status changes, export, access log. |
| 5 · Wed 2 Dec | Privacy notice section, accessibility pass, end-to-end test with Matthew on 3–4 real cases, go-live. |

The build starts with best-guess dropdown lists. The exact EA wording is swapped in from Matthew's screenshots when they arrive; this takes minutes, because the lists are data rather than code.

**Phase 2 (after launch, not in the 5 days):**
- EA licence-check API (§2.8), once EA grants access. About 1.5 days.
- Optional "fill in myAthletics for me" browser helper, once EA's terms are confirmed. About 1–2 days.

**Running costs: £0.**
- Supabase stays on Free (see §1).
- Google Places is within Google's free monthly allowance, with a budget alert and quota cap set.
- Cloudflare Turnstile and Resend are free at this volume.

---

## 4. Considered and rejected

- **Google Form or Microsoft Forms:** fast, but the data sits in a spreadsheet anyone with the link can share, there is no status workflow or audit trail, and EA field matching is weak. Matthew explicitly wants to move away from this kind of handling.
- **Direct table insert from the browser** (the campaign pattern): fine for petitions, but too thin for children's data. There is no server-side validation, spam control or transaction.
- **Application-level field encryption** (pgsodium / Vault per column): Supabase already encrypts at rest. Column encryption would break search and adds key management for little real gain once tables are unexposed, MFA is enforced and access is audited. This can be revisited if the scope grows to medical data.
- **Automating myAthletics entry** (browser scripting): against the portal's terms, fragile, and it moves child data through another tool. Manual entry with the copy panel is about 1 minute per athlete.

---

## 5. Decisions for Matthew

1. **Exact dropdown wording** from myAthletics (screenshots).
2. **Who receives new-request alerts**, and which staff get URN access (each will set up MFA).
3. **Whose email goes to EA for 16–17s:** the parent's (simpler for consent and payment requests) or the athlete's own (they log in to sign the code of conduct).
4. **Default for Request Payment / who pays:** does Track Academy cover the £23 for everyone, for bursary or UC families only, or never?
5. **Retention periods:** 90 days after completion, and 6 years for consent evidence.
6. Please email registration@englandathletics.org to ask for **licence-check API access**, and ask whether any API exists for **submitting** registrations.
7. Should the applicant get an email when the URN is issued, or should staff tell them in person?
