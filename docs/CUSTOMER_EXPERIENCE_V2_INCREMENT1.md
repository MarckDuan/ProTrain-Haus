# Customer experience V2 · increment 1 (2026-12-22 Singapore)

**Development branch and private synthetic workflow only.** Parent `930d613e6289f67c562e033f0dd1559f65779b7c`; draft PR #1. No production source or original picture changes, no live booking, no real payment or messages.

- The private brand header leads directly to `/classes/`. The mobile-first cards show a published class's name, schedule, centre, test fee when known, and open seats or waitlist. When staging is empty, three explicitly unavailable planning examples communicate what the page is for without creating records. Use existing programme imagery where it actually matches; classes without an approved programme image display no invented picture.
- The customer can review a selected session, request a test booking or join the waitlist, see the saved status, and open My bookings. Status comes from D1 rather than a UI-generated receipt. A booking request is not confirmation or payment. The existing guide, operations paths, APIs and review roles remain separate and unchanged in access.
- The normal outer owner sign-in remains mandatory. Upon an explicit customer operation, existing review machinery starts a fixed synthetic guest or reuses the browser's scoped synthetic guest session; it never exposes or asks for a technical code, accepts a supplied identity, or switches a signed-in staff session to a customer. This is not real customer identity verification. Catalogue reads never seed or mutate D1.

## Evidence
- Root Astro check: 0 errors/warnings/hints; 38 routes built; 21 original Node tests passed.
- 10/10 local workerd/Miniflare D1 tests: prior nine plus catalogue projection, read-only blank database, origin and identity rejection, role isolation, actual reservation/account and seat count.
- Chromium 390 and 1440: new booking cards, original image decode, no horizontal overflow, no role selector/code form, booking status and account, full class waitlist. Also ran original local Chromium suites for all 35 brand pages, role guide, centres, activities/certificates, simulated finance and console.
- Hosted owner-only project still on version 8 with 23 D1 tables; read-only inspection found no booking rows. No hosted authenticated write or deployment performed in this increment.

## Next
Offer eligible credit or simulated checkout in the customer flow, then show balance/held credits and safe customer cancellation. Add independent local UI checks for credit holds, payment failure/retry, confirmation and cancellation release. The basic list built here is not the final mobile acceptance screen; it omits membership-event and certificate journeys, which remain on existing private paths. Before independent design review, verify authenticated hosted use under normal authorized login and confirm restricted reviewer access with the owner.
