# Local staging booking backend — 2026-12-09

This milestone preserves the deployed Astro preview. It introduces a real transactional local SQLite store and a local-only HTTP service, not a production backend. It does not collect real customer data, send messages, accept payments, or change Netlify production configuration.

## Implementation
- Node 24 built-in SQLite, file-backed for development; no new runtime dependencies.
- Imports all 151 planned sessions idempotently without publishing registration or inventing capacity. Staff must set an explicit test capacity and open a session.
- Atomic transactions, unique active learner/session key, idempotency key, versioned staff updates, audit events.
- Distinct requested, confirmed, waitlisted, cancelled, attended and no-show states. Requested/confirmed/attended/no-show hold capacity; cancelling an active booking promotes the first waitlisted record. No implicit real notification or payment.
- Payment status is separate (unpaid/paid/refunded/not_required); recording payment cannot implicitly confirm a booking or consume a membership credit.
- The local HTTP API binds only to loopback and accepts only synthetic learner IDs. Staff endpoints require a local bearer token from the environment, not from source. This is a test mechanism, NOT production identity or permission management.
- Local database excluded from Git.

## Tests and reproducibility
From repository root, on Node 24:
```
node --test tests/*.test.mjs
```
Four suites cover all 151 planned sessions, import idempotence, opening and capacity validation, same-request replay, duplicate booking, waitlist FIFO, cancellations, payment/booking independence, stale updates, attendance, audit, restart persistence, unauthorized staff access, synthetic-only guest identities, and concurrent HTTP requests (20 requests / 4 seats: exactly four requested, sixteen waitlisted).

To run the local-only service, define a random test token of at least 24 characters in PROTRAIN_STAGING_STAFF_TOKEN through the development environment, then run `node server/staging-server.mjs`. Default file path .staging/booking.sqlite and loopback port 3456. Never store a real credential or token in source. Staff token is required even for testing.

## Next gate
Before any publicly usable registration is opened, implement a persistent managed staging datastore (not the Netlify build filesystem), real customer verification, role/centre-scoped staff authorization, rate limits, privacy retention and consent, notification delivery, secure payment reconciliation, and production data isolation. Connect the existing calendar and admin UI to this API after selecting a hosting/datastore arrangement. The local implementation and tests serve as the business-logic baseline; it is not exposed through the public Netlify preview.
