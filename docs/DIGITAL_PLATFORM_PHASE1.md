# ProTrain Haus · Digital platform / Phase 1
Status: development preview only (2026-12-09, Singapore). Do not merge or deploy to the production domain without explicit business-owner acceptance.

## Original version preservation
- Original main: `63c9cceaea81d48c31d2e5e22c3e4713596640ca`; backup branch `backup/2026-12-09-main`.
- Website baseline: `1bba31ac38c93598b97dc902b8bda8eef511b011`; backup branch `backup/2026-12-09-website-source`.
- A complete Git bundle passed git fsck and bundle verify; a baseline static rebuild matches the actual live homepage byte-for-byte.
- Development branch: `dev/protrain-digital-phase1`. Do not change the original branches. Netlify production branch setting and stored environment configuration still require confirmation before any production deployment.

## Design scope
Keep the existing brand assets, homepage four training categories, images, original URLs, warm-white/ink/red palette, typography, existing layout, and WhatsApp link behavior. New CSS extends the existing variables and uses responsive layouts, clear CTAs and readable bilingual navigation.

- `/programmes/`: 12 programme/service cards; the original four training areas remain on the homepage.
- `/programmes/[slug]/`: programme details; 13 Chinese cooking techniques, healthy plate, pastry, healthy ageing, youth culinary skills, holiday camp, Western home cooking, intensive training, helper open classes, special events, five-day arrival training, employer education. New programme-specific images should be approved before final publication. Editorial text panels intentionally fill gaps where appropriate imagery is unavailable.
- `/calendar/`: 151 planned 2027 sessions imported from the business-approved planning worksheet version 5, only the class date, bilingual title and time; no school data or private information. June has no scheduled classes. All remain planned, no live seat availability or confirmed fees.
- `/courses/pricing/`: S$158 single, S$568 four credits shareable with friends, S$998 annual (one designated session per month, member-only, non-transferable), existing private coaching preserved.
- `/preview/admin/`: non-production demonstrator of request, confirmation, attendance and cancellation using tab-local simulated session records only. No person identifiers, actual payment, messaging, or real bookings.

## Operational backend (next implementation milestone)
Separate course metadata from dated class sessions. Staff creates draft sessions, sets capacity, confirms specific fees/eligibility and opens registration. Public visitors can browse without an account. Guest booking collects only necessary contact and attendee information, then validates and returns a confirmation reference. A customer checking private booking or membership data verifies their identity. Backoffice users authenticate and have role/centre-based access.

Database entities: courses, sessions, centres, customers, attendees, bookings, payments, products, entitlements, credit ledger, attendance, notifications, audit log. Use transactions and unique idempotency keys to prevent duplicate bookings, oversold seats and duplicate deductions. Distinguish planned/open/full/cancelled sessions and requested/confirmed/waitlisted/cancelled/attended/no-show bookings. Confirm/hold capacity atomically. Separate payment status from reservation and attendance, with a clear policy for late cancellation. Staff confirmation and check-in do not use client-side trust. For shared packages, record who may use credits, reservations against those credits and auditable redemption/reversal. Annual membership grants one designated eligible session per membership month; no assumed rollover until the owner determines the rule. Online payment and reminders are separate integrations, tested with sandbox accounts. No sensitive data in public Git code, build assets, URLs or local storage.

Use independent staging data and authenticated backend before activating real enrolment. Prefer a small managed relational datastore and server-side API, rather than changing the proven static Astro frontend. Compare service costs before provisioning paid products.

## Acceptance
`npm run check`: zero errors/warnings/hints. `npm run build`: 36 routes. Actual Chromium tests at 320, 360, 390, 430, 768, 1440 CSS px: 7 main views, home category images, 12 programme cards, all 13 technique entries, search/filter by month/series, multiple sessions per date, empty June, booking modal, guest demo records and staff status transitions. Every generated route returns HTTP 200 locally. Existing image files unchanged. UI screenshot review performed. Full functional production acceptance still pending because this is a simulation, not a connected booking system. Keep preview noindex until authorised. Netlify preview and live deployment must be verified separately.
