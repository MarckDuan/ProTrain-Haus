# Private cloud booking staging (increment 1)
Run from the repository root with Node 24:
```sh
npm ci --prefix cloud
npm test --prefix cloud
cd cloud
CHROMIUM_PATH=/path/to/chromium python tests/cloud-console-ui.py
```
The Node test builds the Worker and opens a disposable local Miniflare D1 database with schema-only migrations. The optional Python Playwright test starts a loopback-only local worker fixture; the identity header is a local test fixture, never real hosted authorization. Both tests clean up their temporary databases. The production Astro build and V2 owner browser review are unaffected.

For the separate owner-private cloud Site project only, use a Worker artifact at `dist/server/index.js` and the Site manifest `{"project_id":"<existing private staging project id>","d1":"DB","r2":null}`; include the immutable generated `cloud/drizzle/` migrations as the Site checkout's root `drizzle/`. Do not put actual identity information, tokens or secrets into source. No real booking data or production services. The current worker is an engineering console, not the public frontend; it requires the normal Sites authenticated owner identity. Do not make the project public.

## Guided owner-private experience (increment 4)

Visit `/review/start/` on the same private Worker origin after normal owner sign-in. Choose an example customer, four-class package member, manager or branch instructor. An explicit choice prepares the synthetic sessions and package idempotently, then uses the existing short-lived synthetic review session. The browser never asks for a technical code or collects real personal information. Scoped API responses, not local storage, populate the booking history, balance and roster. Returning to the start revokes the review session. These example roles are not real customer or staff accounts.

The Worker build serves a small embedded HTML/CSS/JavaScript interface and the existing approved logo and pastry image. The full Astro site and V2 experience remain separate. To reproduce the real local database/browser journey:
```sh
npm test --prefix cloud
CHROMIUM_PATH=/path/to/chromium python cloud/tests/cloud-guide-ui.py
CHROMIUM_PATH=/path/to/chromium python cloud/tests/cloud-console-ui.py
```
The browser test uses separate 390px/1440px loopback-only contexts, never a hosted identity bypass.

## Synthetic finance / reminders (increment 5)

The guided review now shows simulated S$158 class checkout and S$568/S$998 package purchases, failed attempts, receipts, explicit manager refund, and a 24-hour Singapore-time reminder preview. No payment or message provider is invoked. Single-class checkout is limited to the two open sample classes and active unpaid ordinary reservations; package purchases are a fixed-date synthetic example and allow one active same-product entitlement per owner. Full refund is a test-only manager decision (cancelled single class or package with no held, redeemed or review credits); package credits become unavailable atomically. The reminder outbox has only prepared/withdrawn states, with no delivery job.

Run `CHROMIUM_PATH=/path/to/chromium python cloud/tests/cloud-finance-ui.py` after the cloud build to reproduce the shared D1 customer/manager journey. See docs/CLOUD_STAGING_D1_PHASE5.md for verification and remaining policy gates.

## Synthetic member activities and attendance records (increment 6)

Manager may explicitly open the one-seat planned example special event as annual-member-only. It cannot be paid as an ordinary class or consume course credits; the effective annual entitlement must cover the event date. No waitlist in this test. Cancellation releases the seat; active/attended/no-show activity rights block simulated full refund, and a refunded entitlement cannot register. Managers may enable test attendance records for ordinary classes, explicitly issue after check-in and revoke; customer sees only own reference, with optional private minimal verification. This is not a professional certificate or proof of holder identity.

Run `CHROMIUM_PATH=/path/to/chromium python cloud/tests/cloud-members-ui.py` after cloud build for the combined local D1 journey. See docs/CLOUD_STAGING_D1_PHASE6.md.

## Synthetic centre planning and staff (increment 7)

Manager sees the persistent centre directory, fixed named staff scope, per-centre planned/open/occupied counts, recent named schedule change history, and can register a third fixed synthetic centre and teacher. Choose an unopened class, centre and 1–30 synthetic seats; save its versioned draft or explicitly open test registration. Opened or historically booked sessions cannot be reassigned through this workflow. Guest calendar uses actual registered centre names and computed occupancy; instructors can attend only their assigned centre. This is central oversight, not independent franchise tenancy or real staff provisioning.

Run `CHROMIUM_PATH=/path/to/chromium python cloud/tests/cloud-centres-ui.py` after cloud build. See docs/CLOUD_STAGING_D1_PHASE7.md.

## Integrated brand preview (increment 8)

Build from the GitHub development root with root Node dependencies and Python Pillow available. `npm run build --prefix cloud` builds the unchanged Astro source with WhatsApp disabled, creates delivery-only optimized copies, and embeds them plus the scoped guide in the one Worker ESM. No original image/page source is changed. The brand home is `/`; the previous engineering console moved to `/review/engineering/`. All three original local demo paths redirect to the scoped guide, so no browser-local mock appears in the cloud site. Brand calendar reads only non-private class status/remaining seats and links open sessions to the explicit guided role selection; only scoped API routes mutate actual synthetic D1. No real providers.

Use `CHROMIUM_PATH=/path/to/chromium python cloud/tests/cloud-brand-ui.py` against an isolated local build. See docs/CLOUD_STAGING_D1_PHASE8.md and docs/DESIGNER_INDEPENDENT_ACCEPTANCE.md.
