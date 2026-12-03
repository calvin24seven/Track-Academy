# Phase 2 basics: leads, subscribers and a dashboard Patrik can use

Prepared 29 Oct 2026. Builds on what is already live: Supabase (own database), Resend on `mail.trackacademy.co.uk`, magic-link admin login, and the Protect Brent Athletics campaign tables.

## Where we are today

| Area | Today | Problem |
|---|---|---|
| Enquiries (schools, performance, volunteer, contact) | `mailto:` buttons | Nothing is recorded. No idea how many leads, from where, or whether anyone replied. |
| Newsletter | Sender popup and the footer form | Subscribers live only in Sender. Can't connect them to petition signers, parents or enquiries. |
| Registration | Links out to Upshot | We can't see who started registering, or from which page. |
| Campaign | Supabase tables + `/protect-brent-athletics/dashboard` | Works, but sits apart from everything else. |
| Content | Hardcoded in the site's code | Any text, event or photo change needs a developer. |

## The three pieces

### 1. Lead and subscriber tracking (the foundation)

One record per person, however many times they contact us, with a timeline and provable consent.

**Tables (Supabase):**
- `contacts`: one row per email address. Name, phone, postcode, ward, first source, tags (parent, school, funder, volunteer, press, campaign supporter), created and last seen.
- `contact_events`: append-only timeline, e.g. *enquiry*, *petition signed*, *newsletter subscribed*, *offer of help*, *registration clicked*, *email sent to them*. Each event has its source page, partner `ref` and UTM tags.
- `consents`: append-only record of each permission (newsletter, campaign updates, SMS), granted or withdrawn, with the exact wording shown and when. GDPR proof, and Phase 1B (SMS and welcome emails) depends on it.
- `enquiries`: the message itself, its audience type, status (new → replied → closed), who's handling it and internal notes.

**Wiring:**
- **Real enquiry forms** replace the `mailto:` buttons on Schools, Performance Pathway, Support/volunteer and Contact. Each one:
  - saves the enquiry;
  - emails the right person (Patrik / Erick) through Resend;
  - sends the enquirer an automatic "we've got your message" reply.
- **Existing campaign data feeds in automatically:** petition signers, offers and stories create or update a contact through a database trigger. The ~40 signers already in become contacts on day one.
- **Newsletter (Sender stays the sending tool):** sync subscribers into `contacts` (subscribed or unsubscribed) so the dashboard shows one list. Use Sender's webhooks if the account plan has them; otherwise a scheduled import through Sender's API. *To confirm in Sender settings.*
- **Registration intent:** log clicks on the Upshot buttons as "registration started", with the page and source. Completed registrations stay in Upshot until the Upshot sync in a later phase.
- **Attribution across the whole site:** capture `?ref=` and UTM tags on every page (as the campaign page already does), so every lead shows where it came from.

### 2. One dashboard at `/dashboard`

Same magic-link login as today. Sections:

| Section | What Patrik can do |
|---|---|
| **Overview** | New leads this week by type and source, enquiries waiting for a reply, newsletter growth, campaign headline numbers |
| **Enquiries** | Inbox: read, mark replied or closed, assign, add notes, reply by email |
| **Contacts** | Search anyone; see their timeline and consents; tag; export lists (e.g. "parents, Roundwood, opted in") |
| **Campaign** | The current campaign dashboard, moved here (old address redirects) |
| **Content** | Edit site content (see 3) |
| **Team** (admins only) | Add or remove staff, set role: *admin* (everything) or *editor* (content and enquiries only) |

`campaign_admins` becomes a general `staff` table with roles, so adding Yvonne or Erick is a click, not a database change.

### 3. Content editing ("like a CMS")

**Recommendation: Sanity for content, linked from the dashboard.** The original build plan already specifies it.
- **Why not build our own editor?** A safe editor is a lot of work to get right: rich text, image upload and cropping, previews, drafts, undo and version history. A homemade version would be weaker and slower to deliver. Sanity gives all of that free at Track Academy's size.
- **How publishing works:** Patrik edits in Sanity and presses Publish. Sanity calls a Cloudflare deploy hook, and the site rebuilds and goes live in about 1–2 minutes. The site stays fast and static.
- **Where it lives:** a hosted Studio (e.g. `trackacademy.sanity.studio`) opened from the dashboard's Content tab. It's a separate sign-in (Google or email). Embedding the Studio inside `/dashboard` is possible later if one login matters.
- **What's editable first** (from the build plan; pick the top 3–4 to start):
  - Events and fixtures
  - Session times and prices
  - Team members
  - Stats and impact figures
  - Stories and testimonials
  - Homepage and campaign headlines
  - Policies (file uploads)
  - Funder logos
  - SEO text
- **What stays in code:** page layouts, navigation structure, and the registration and enquiry form logic.
- **Lighter alternative**, if Patrik only needs to change a few fields (e.g. campaign headline, stats, session times): a "Site text" form inside `/dashboard`, saved to Supabase and published with the same deploy hook. Quicker for a handful of fields; it doesn't scale to events, team or images.

## Suggested order

1. **Foundation:** contacts, events, consents and enquiries tables; triggers from the campaign tables; site-wide source tracking.
2. **Enquiry forms + alerts + auto-replies**, replacing the `mailto:` buttons.
3. **`/dashboard` shell:** Overview, Enquiries, Contacts; move Campaign in; staff roles.
4. **Newsletter sync** from Sender.
5. **Sanity:** schemas for the first content types, move that content out of the code, Publish → deploy hook, Content tab.

Steps 1–3 give Patrik a working lead inbox and contact list. Step 5 gives him content editing. After that comes Phase 1B from the systems proposal (welcome emails, SMS email-recovery campaign), which uses the same contacts and consents.

## Decisions needed

1. **CMS approach:** Sanity (recommended) or the lighter in-dashboard "site text" form.
2. **Content Patrik wants to edit first:** the top 3–4 from the list above.
3. **Who gets dashboard access** (e.g. Yvonne, Erick) and which role.
4. **Enquiry routing:** who receives schools, performance, volunteer, press and general enquiries.
5. **Sender:** confirm the plan includes webhooks or API access, and which list or group the website form adds people to.

## Needs from Track Academy
- Access: Sanity account (free; Calvin can create it under a Track Academy email), and a Cloudflare deploy hook (Builds → Deploy Hooks → Add).
- Sender API key, stored by them in Supabase secrets, never in chat.
- Wording for automatic replies, or approval of drafts.
- An update to the privacy notice covering the contact database, consents and retention.
