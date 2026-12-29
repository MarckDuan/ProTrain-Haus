# Customer experience V2 · increment 3 (2026-12-23 Singapore)

Development only. Base `18ec838733eae24841ba4f085b1d8f16d4dcf680`; PR #1 remains draft.

- All private test brand pages keep their original source imagery/type/layout. Calendar, pricing and the legacy customer account path lead directly to the new customer surface, not to the staff role selector. The calendar opens the chosen class and pricing opens the purchase drawer. Staff entry retains its separate scope and existing role checks.
- Open annual activities can be reviewed and booked on the customer page, using the same server-side date/seat entitlement rules. No charge, credit use or waitlist for these activity fixtures. Attendance records display and verify for the signed-in synthetic customer without asking for codes; former independent verification is retained in the existing guide for operations.
- Added separate `/review/customer-setup/` for the already-authenticated owner only. Explicit same-origin action prepares the existing synthetic fixtures, without resetting bookings or creating real records, messages or charges. Scoped sessions may not use this setup endpoint. No database migration or Site audience change.
- Design review protocol is in DESIGNER_INDEPENDENT_ACCEPTANCE.md. The restricted engineering Site is not safe to share directly with a reviewer because it relies on owner-only Site admission for its control plane. Propose a supervised owner-led review pending explicit user approval; do not invite or expand permissions.

## Verification and remaining gate
- 21 original Node tests; 11 workerd/D1 tests (guarded setup, read-only empty-catalogue behavior, customer and staff separation, own-credit cancellation); original 38-route Astro build; 35 delivered brand routes. Browser journeys at 390px and 1440px cover regular/credit booking, payment failure/retry, full waitlist, approval, cancellation, brand links, membership and attendance; local fixture headers only.
- This build does not imply hosted end-to-end acceptance. Confirm owner-private audience and current URL of the existing Site via native tooling; only a normal authorized owner login and an actual hosted synthetic write/read can verify live operation. No purchases, real identity/provider integration, real data, or official domain release.
