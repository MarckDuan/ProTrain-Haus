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
