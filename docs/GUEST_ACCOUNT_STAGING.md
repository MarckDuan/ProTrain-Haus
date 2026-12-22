# Guest account staging milestone · 2026-12-10 Singapore

Development only. No real identity, payment, customer contact or online messaging.

## Implemented
- New bilingual customer page `/preview/account/`, reachable from the course calendar. Static builds show an informational only screen: access and records require the loopback test server.
- Staff page `/preview/admin/` issues or revokes a temporary, randomly generated 30-minute access code for a synthetic learner who already has a booking or entitlement. Code hashes and expiry are persisted in the SQLite database; staff sees the value only at issuance and new issuance replaces the old code. No codes in URLs, browser storage, Git, or audit records. A client can close the private view; refresh checks the current server authorization.
- The guest route derives identity solely from the valid access code. It returns only that learner's booking dates, time, titles, status, receipts, payment/credit state and authorized course-credit balances. Shared packages expose overall credit totals, not the other learners' identities or reservations; annual membership shows each of 12 periods, not a misleading single immediately usable balance. Dates, actual eligibility and capacity still determine whether a credit can be used.
- No self-service credit allocation or cancellation yet. Guest bookings in the pre-existing synthetic calendar remain demo-only; verified requests will be a separate increment.
- Manual test issuance is not real identity proof. A hosted test database, company-controlled identity verification/delivery and proper staff authentication are required prior to deployment. Do not expose this loopback test server to the internet.

## Validation
- Local `npm run check`: 0 errors, warnings, hints; `npm run build`: 37 pages.
- Node tests: 7 passed including new guest account isolation, authorized shared balance, redaction, expiry, rotation, revocation, persistence and HTTP route functionality. Existing capacity, concurrency and entitlement tests preserved.
- Actual Chromium desktop (1440 CSS px) and mobile (390 CSS px), independent staff and guest browser contexts: create booking, issue shared package, issue access code, query real test database, verify receipt and credit balance, revoke and refresh to clear private records, no horizontal overflow or page errors. No live data used.
- Local review paths only; Netlify protected static preview does not connect to the database.

## Next
Verified guest self-service booking with credit allocation in the same transaction (no duplicate charges or overselling); preserve the shared package authorization model, eligibility checks and cancellation review. Do not activate production payments or notifications without explicit owner acceptance.
