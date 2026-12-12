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
