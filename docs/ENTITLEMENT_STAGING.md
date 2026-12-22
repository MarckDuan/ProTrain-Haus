# Entitlement staging milestone, 2026-12-10 Singapore
Development branch only; synthetic IDs; no real purchase or customer data.

## Implemented
- Four-class shared S$568: four credits, purchaser and explicitly authorized demo friends; validity can be explicitly configured. No default expiry imposed.
- Annual S$998: 12 monthly periods, one designated class per period, registered member only, no transfers. Testing uses anniversary-month boundaries (month-end clamped); rollover and exact calendar policy are not approved for production.
- Explicit course eligibility for each product, default false. Staff manually issues test entitlements with unique demo payment reference and attaches one eligible credit to an active unpaid seat reservation. Waitlist alone cannot hold a credit. Credit holds, redemptions, releases and no-show review are auditable and transactional.
- Credit held when attached; check-in redeems; cancellation releases; no-show remains locked for explicit staff decision. These lifecycle rules are test assumptions pending final cancellation/no-show policy; no automatic irreversible penalty. Separate course payment cannot be recorded while a credit is held/redeemed/reviewed.
- Staff UI issues/authorizes entitlements, designates courses, shows 4-credit ledger or 12 monthly periods, attaches credits to eligible learner bookings and resolves no-show review. No online payment integration or public membership lookup yet.

## Validation
Node six test suites passed: existing 151-session planning/booking, concurrency, persistence, and new four-class plus annual tests (duplicate reference, authorization, eligibility, capacity, cancellation, redemption, month-end and expiry, stale updates, no-show). Actual browser tests on desktop 1440 and mobile 390 passed for underlying guest requests, admin entitlement issue/hold/check-in, waitlist promotion, persisted credit after restart; original paid booking workflow still passes. Astro zero errors/warnings/hints; 36 static pages built.

## Next
Implement verified guest receipt/credit lookup and self-service booking with identity checks; keep private information off static pages and avoid trusting client-supplied identity. Formal monthly, expiry and cancellation rules require business approval before real activation. Managed hosted staging, staff auth and live payment/notifications remain gated by company-controlled resources and final acceptance.
