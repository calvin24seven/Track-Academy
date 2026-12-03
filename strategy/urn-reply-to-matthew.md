Subject: Re: URN registration section

Hi Matthew,

Thanks, this is very doable with the current website. I've spent this month building the database and admin dashboard behind the site, and this sits on top of that work. We don't need any new systems.

**How it would work**

- **Public form** at Competitions → "Register for a URN". It runs in short steps:
  - It starts by asking whether they already have a URN or belong to another club. Anyone first-claim elsewhere is told to start England Athletics' Change of Club process, so you're not chasing duplicates.
  - The athlete details match the EA Add Member form field for field, including address lookup with manual entry and "Not a current athlete".
  - Under-18s are detected from the date of birth automatically. The form then requires parent or guardian details and a separate parent consent. We keep a record of the exact wording they agreed to.
  - They get a reference number. The confirmation email contains no personal details.
- **Staff area** at a private address. Only staff you authorise can sign in, using an email link plus a code from an authenticator app.
  - A list with search, filters and your statuses: New, Awaiting Information, Ready to Register, Submitted to EA, URN Issued, Completed (plus Withdrawn for duplicates).
  - Each application opens in an **"EA entry view"**: the fields in the same order as myAthletics, each with a copy button, so entering someone takes about a minute.
  - Staff complete Membership Type (the cost fills in automatically), Request Payment, Roles and Date of Election there, add the URN once issued, and mark it complete.
  - A secure download is available when you need one. Every view, change and download is logged.
- **Notifications:** a new request sends an email like "New URN request TA-URN-7K4Q · Under 18" with a link to the staff area. It has no names or details.
- **Privacy:** the data is stored in a private part of the database that the public website can't reach. Personal details are automatically removed 90 days after a request is completed, and we keep only the name, URN and dates. I'll add an England Athletics section to the privacy notice explaining all of this.

**Going further with England Athletics**

EA offers an API for clubs to check registrations from their own systems. Once we have access:
- URNs entered on the form can be checked automatically.
- Applications can move to "URN Issued" by themselves once EA shows the athlete as registered.

The site still won't create URNs itself; that stays with myAthletics. Could you email registration@englandathletics.org to request API access for licence checks? While you're at it, please ask whether they have any API for submitting new registrations. I'll plug the checks in as soon as they reply.

**What I need from you**

1. Screenshots of each dropdown opened in myAthletics: Title, Sex at birth (and the "?" help text), Athletic Status, your Membership Types with costs, and Roles. I'll start with best-guess lists and switch to EA's exact wording when these arrive.
2. Who should receive the alerts, and which staff need access.
3. For 16–17 year olds: should we register the parent's email or the athlete's with EA?
4. Who pays the £23 EA fee: the club, families, or the club for bursary families only? This decides how staff use "Request Payment".

**Timeline and cost**

- **Timeline:** about 5 days of work, so you'll have a working version by **Wednesday 2 December at the latest**. That's ahead of January, which matters because EA lets athletes new to the sport who register between January and March stay registered until the end of March the following year.
- **Cost:** this is covered by **December's monthly updates allowance**, so there's no extra charge. Running costs are nil: everything runs on free tiers.

Happy to walk you through it.

Calvin
