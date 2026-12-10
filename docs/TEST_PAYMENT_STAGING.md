# Simulated single-class payment · 2026-12-10 Singapore

Development only: no actual payment provider, no card or bank data, no money movement. All learners and payments are synthetic. This is a local simulation, not a connected external payment sandbox.

## Implemented
- Manager can explicitly enable or disable simulated S$158 single-class checkout per session (default disabled for all 151 planned sessions). This is not a decision about actual course-specific prices or eligibility.
- Verified guest sees checkout only for their own open-session active unpaid reservation, with no held/redeemed/review entitlement credit. Waitlist, cancellation, completed attendance and already paid bookings cannot be paid through simulation. The fee is server-defined, not a client-entered amount.
- Bilingual success/failure test actions record a test-only receipt in SQLite. Failure leaves the booking unpaid. Success atomically records one successful attempt and marks the booking paid, without confirming attendance or changing capacity. Repeated identical requests return the same receipt; second successful payment is prevented and a unique successful-attempt index enforces the limit.
- Manager sees the same status and latest simulated payment reference in the booking list. Existing mark-refunded action updates the booking record while preserving historical test payment attempts. No money is returned; cancellation does not automatically set refunded. A separate credit cannot be attached to a paid booking. Instructor role has no checkout configuration or payment details.
- Customer page and manager panel show explicit simulated-payment notices. No test fees, access codes or private records are included in the static build. Connected mode remains loopback only.

## Validation
- Astro check 0 errors/warnings/hints; 37 pages built.
- 14 Node tests passed, including default off, explicit S$158 configuration, failure/retry, successful receipt, duplicate suppression, refund history, persistence, credit conflicts, waitlist and cancellation, and prior booking/identity/role tests.
- Actual Chromium desktop 1440px and mobile 390px with independent manager/customer contexts: default disabled, enable checkout, failed attempt (unpaid), successful attempt (paid), manager observes receipt, manager records simulated refund, guest refresh shows refunded, no horizontal overflow or page errors. Previous verified-credit and role browser workflows passed at both widths.

## Remaining
No real payment sandbox account or integration; checkout is an internal simulation. To integrate an external provider, require approved company sandbox credentials, exact fee/product/cancellation/refund rules and securely validated provider events. Never accept actual payment card details in the ProTrain application.
Next independent increments: reminder dry-run/outbox (no actual messaging), annual-member event booking, certificate validation, multi-centre foundations and integrated local acceptance. Hosted staging still requires company-controlled resources; see STAFF_ACCESS_AND_HOSTED_STAGING.md.
