# Owner-only interactive browser acceptance · 2026-12-12 Singapore

## Why this separate preview exists
The existing Netlify PR preview remains protected; the owner saw the invited-Netlify-account wall on Android. HTML file previews on Android displayed source code. Do not alter Netlify access, production domains, original image files, main or codex/courses-whatsapp-prototype. The owner expressly requested a new phone-accessible, hands-on test link without another confirmation.

## Verified private preview
- Source of UI and operating logic: `dev/protrain-digital-phase1` at `b85c405c7d1ab474c5360c1f9111fdb2c243a920`. All 87 retrieved text source files matched the Git tree; standard Astro build 38 routes. Existing approved brand imagery retained using compressed delivery copies from the previously authorized offline preview; original Git image assets unchanged.
- Independent ChatGPT Sites **owner-only** acceptance project, not the company's production project: <https://protrain-haus-acceptance-20261212.rhys1.chatgpt.site/>.
- Private publication confirmed succeeded (Site project `appgprj_6b1ca733c4d88191b6e873da6008ef63`, deployment `appgdep_6b1ca8b89d0c8191bb24cbca1388b31f`). A normal browser visit confirmed the private ChatGPT sign-in gate. The owner should open with the same ChatGPT account; no Netlify invitation or paid upgrade. No public audience change, no customer-facing release.
- Private review helper and additional browser tests are separate from the original production build. No production source changes required.

## What is testable
Keep normal navigation and design from the current Astro development branch. A temporary review guide provides links to calendar, customer, manager and certificate; quick buttons start synthetic customer/staff roles and certificate test. Use only demo IDs prefilled in test forms. Ordinary booking, shared credit hold, annual member activity, staff confirmation, payment and notification preview, scoped instructor, certificate verification operate through the same booking-store SQL business logic using WebAssembly SQLite **inside the browser session**, with a synthetic fixture. Data persists across pages in the same tab; an explicit reset restores seed data. No external message, real payment or customer data is submitted.

## Verification
- Original Node suites: 21 passed.
- Original source: Astro check 0 errors/warnings/hints, 38 routes.
- Managed browser preview: guest code, credit hold and remaining balance, annual event, manager login, same booking confirmation and certificate validity successfully operated.
- Actual Chromium browser regression on the exact private build at 390px and 1440px: all 38 routes, no horizontal overflow in key views, ordinary booking visible in customer account, credit balance reduced, member activity registration, manager confirmation/payment/reminder, assigned-centre instructor, certificate. All passed, no page errors. The same deployed artifact was tested in a synthetic local static routing fixture; this does not claim authenticated remote end-to-end testing. Owner access after ChatGPT login remains for owner verification.

## Rebuild
With Node 24 and original source in the dev branch:
```sh
npm ci
npm ci --prefix review
node review/build-private-browser.mjs /absolute/new-output-directory
REVIEW_DIST=/absolute/new-output-directory CHROMIUM_PATH=/path/to/chromium python review/browser-acceptance.py
```
The wrapper creates a temporary copy; it never patches production source or its normal dist. Serve only the separate build in an owner-private test environment. Review routing/seed are derived from the b85c405 local route table and fixture. If the server changes, review their parity and update tests. The browser bridge, role simulation and session storage contain **only synthetic** data; they are not security controls for genuine customer data. Dependencies and licences are separate from the main Astro project.

## Still pending
This is an **interactive owner acceptance copy**, not a managed hosted booking backend. Browser-local data is not shared across devices, staff authentication is simulated within the private preview, and no remote database, external verification provider, actual payment gateway or reminder delivery is connected. The real company-controlled independent staging host/database and sandbox credentials described in INTEGRATED_LOCAL_ACCEPTANCE.md remain required for final operational acceptance. Confirm business rules and get explicit owner approval before any real-data activation or production release.
