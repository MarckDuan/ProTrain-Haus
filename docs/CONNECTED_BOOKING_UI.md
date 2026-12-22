# Connected booking UI — isolated staging milestone, 2026-12-10 (Singapore)

## Completed
The actual Astro calendar and staff operations page now connect to the transactional SQLite test store through the local HTTP service. The same-origin server serves the compiled site and injects a local-staging marker into HTML; the hosted Netlify static preview and standalone review copies retain their clearly labelled demonstration mode. No new public booking endpoint is deployed and no real customer data is permitted.

- Calendar: 151 planned sessions, explicit open/not-open status, server-calculated remaining seats, booking or waitlist action, synthetic learner ID, server receipt. Errors do not become local mock success.
- Management: local staff token held only in memory, session search, capacity/open controls, live booking list with status and payment records, confirm/cancel/check-in/no-show, waitlist promotion and recent audit log displayed in Singapore time.
- Local API: loopback only, same-origin JSON, static files restricted to the compiled site, no credentials in code or static assets.
- No planned session opens automatically. Payments are manual test status records; no payment gateway, real customer contact, account or notification integration.

## Local running / QA
Node 24, `npm ci`, `npm run check`, `npm run build`, and `node --test tests/*.test.mjs`.
Set a random local-only staff token through environment variable PROTRAIN_STAGING_STAFF_TOKEN (minimum 24 characters) and run `node server/staging-server.mjs`. Open the loopback URL printed by the service; calendar at /calendar/ and staff at /preview/admin/. Persistent SQLite stays in ignored .staging/ by default. Do not expose this service to the internet.

Optional browser test: Python Playwright + Chromium; set CHROMIUM_PATH to an installed Chromium executable if needed; run `python tests/connected-ui.py` after building. Test starts/stops a temporary service and database; checks wrong token, planned status, opening two seats, three independent browser requests, automatic waitlist, payment, confirmation, check-in, cancellation, FIFO promotion and persistence after restart. Desktop 1440px and mobile 390px passed; Astro check zero errors, warnings, hints; 36 static pages built; backend four test suites passed including 20 concurrent requests/4 seats.

## Remaining gates
For real online staging, provision an isolated managed database and backend deployment under a company-controlled account with authorized access. Replace local token with actual staff identity and role/centre checks; add verified guest receipt management, secure contact data storage, privacy controls and rate limits, operational expiry and cancellation policy, notification delivery, and payment reconciliation. No real capacity, payment or customer details until approved. The protected Netlify preview currently displays demo UI, not the connected loopback service. Do not remove preview protection or merge the production branch.
