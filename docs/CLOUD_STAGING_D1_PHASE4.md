# Cloud staging increment 4 — guided same-origin review

Date: 2026-12-12 (Singapore). Parent: ad65bc7f5971c61d0c3c6a348fe1df8abce40db3. Only dev/protrain-digital-phase1; PR #1 stays draft. No production changes.

## Delivered
- Owner-private guided interface at /review/start/ on the existing engineering Worker, with original logo, pastry photograph and Astro colour/type/spacing conventions. The existing 38-route Astro site, independent V2 browser review and engineering console root remain unchanged.
- Explicit synthetic scenarios: ordinary customer requests a class; four-class member checks balance and reserves a credit; manager confirms/cancels/checks in/marks absent; branch instructor records attendance for assigned centre only. Customers see booking history and credit state on refresh from the same real server-side scoped APIs.
- Each scenario selection idempotently prepares two open synthetic classes and a four-credit example package. It ends any previous scoped session first, then issues/redeems the existing one-use synthetic code through same-origin API calls. The normal Sites owner login is still required. No code or personal information is shown or entered; no code is persisted in browser storage. The server cookie remains HttpOnly, Secure and SameSite Strict. Role access is enforced server-side, not by the displayed buttons.
- Worker ESM hosting contract uses dist/server/index.js; the private guide assets are embedded in that bundle and served individually with content types and restrictive same-origin CSP. This is a deliberately compact scoped integration, **not** a claim that the full Astro or V2 frontend is cloud-connected.

## Actual verification
- 5/5 actual Miniflare D1 suites passed, including existing concurrent seats, credit lock/release/redeem, annual entitlement and migration/identity behavior.
- Chromium Playwright cloud-guide-ui.py passed 390px and 1440px independent browser contexts against one isolated local Miniflare D1: ordinary customer requests, manager confirms/checks in, customer refresh sees attendance; package balance 4→3, held→redeemed, customer sees final balance. Branch instructor sees only branch example class. Original logo/image loaded; no code input, horizontal overflow or JS errors. Visually inspected mobile and desktop screenshots; improved active scenario density and added complete selected course details below selector, then reran tests.
- Existing cloud-console-ui.py passed separate 390/1440 browser contexts, FIFO and cross-browser refresh consistency.
- Astro check: 0 errors/warnings/hints (60 files); build: 38 routes; Node test: 21/21.
- Browser test uses a local loopback-only identity fixture, not actual hosted authentication. No bypass token used.

## Genuine remote state
- Existing owner-only engineering Site: https://protrain-haus-cloud-staging-20261212.rhys1.chatgpt.site/review/start/
- Project appgprj_6b1cc7eafc008191ba59bb688e093135, Site source 19350cd52c0951acf94742f7ead6654126315578; saved version 4; native deployment appgdep_6b1ce8669ed881919b7bf076b142b045 succeeded and native get_site confirmed version 4; owner-only custom audience, one owner, zero external visitors/editors. D1 DB binding native overview confirms 13 tables. No new migration this increment.
- Hosted owner-authenticated runtime and write journey have NOT been run; native deployment/DB metadata are not evidence of authenticated runtime operation. The owner-only browser V2 remains unchanged at https://protrain-haus-acceptance-20261212.rhys1.chatgpt.site/review/start/.
- No actual payment, real contacts, messages, production data or public publication.

## Remaining work / acceptance boundary
Continue simulated S$158/S$568/S$998 payment and refund records plus reminder outbox (no delivery), events and certificate workflows on real D1, and guided UI coverage; retain centre authorization and replay/atomicity. Real identity, payment and message delivery sandbox integrations require authorized company resources and appropriate business policy. Full authorized hosted runtime QA and independent reviewer access remain outstanding; do not invite designer or release official site until acceptance gate is met. Current guide is synthetic owner review only, not a real staff/customer login or production booking system.
