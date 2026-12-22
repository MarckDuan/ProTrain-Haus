# Verified guest credit booking · 2026-12-10 Singapore

Development-only synthetic data. Local connected paths: `/preview/account/`, `/preview/admin/`, `/calendar/`. Protected static Netlify preview has no connected database. No payment, messages or live customer data.

## Implemented
- Authenticated guest account shows explicitly designated, opened class sessions falling within the learner's authorized product validity and available credit period. Full classes are labeled full and cannot be reserved with credit. The selected session's full bilingual name, date/time and product detail are shown outside the select control, for mobile readability.
- A verified request derives the learner from the existing temporary access code, not an editable identity field. The selectable option is scoped to that code and authorized entitlement, without exposing the underlying entitlement ID or other learners.
- In one SQLite transaction, validate eligibility and availability, insert one requested seat and hold one credit. A single request key returns the same receipt after retries, and existing active bookings cannot be duplicated. When the class or credit is no longer available, the transaction makes no changes. The guest view refreshes the same database and the staff view receives the reservation and held credit.
- Shared package authorization, four-credit total, annual designated-session and anniversary-month limits, existing staff confirmation, check-in redemption, cancellation release and no-show review remain in force. Full sessions do not reserve credits or automatically move a credit request to the waitlist; the existing separate synthetic waitlist continues for ordinary booking. A future business-approved credit-waitlist workflow may be developed independently.
- Self-service cancellation and guest self-authorization of friends are not enabled pending explicit business rules; staff can cancel and release the hold. The existing unauthenticated synthetic booking exercise stays local only. No production identity verification, hosted database or staff account provisioning yet.

## Validation
- Astro check: 0 errors/warnings/hints. Build: 37 routes.
- Node: 10 tests passed, including shared package depletion and stale availability, full-class zero changes, duplicate/retry handling and cancellation release; annual designated periods and validity; two simultaneous HTTP credit requests for a single seat (one accepted, one declined, exactly one held credit, one receipt on retry). Prior guest privacy, capacity, entitlement and persistence tests passed.
- Real Chromium at desktop 1440px and mobile 390px: separate staff/guest browser contexts; staff opens and designates class, creates package and issues temporary access code; guest selects class and reserves a real test seat and credit; staff sees the reservation and 3 remaining credits; staff cancels and guest refresh shows returned credit; access revocation clears private records. Screens inspected with no horizontal overflow. Previous connected ordinary booking and entitlement browser regression workflows passed at both widths.

## Next
Prepare a company-controlled independent hosted staging architecture and proper staff identity/role design, then implement remaining booking and membership workflows using synthetic data. Production SMS/email delivery, payment sandbox accounts and hosted database provisioning require company-controlled authorization/configuration; do not purchase or publish independently. Preserve official site and draft PR.
