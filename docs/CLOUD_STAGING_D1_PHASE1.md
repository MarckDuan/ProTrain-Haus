# Independent cloud staging — D1 booking infrastructure, increment 1
2026-12-12 Singapore. Parent dev commit `f324bb6813d342be6b9f39f53b9f1106c63eb25c`. Owner explicitly authorized continued internal QA, issue fixes and independent cloud integration until design-review readiness, without interim confirmations. All production constraints remain.

## Actual hosted state
- Created a separate, owner-private ChatGPT Sites engineering staging project `appgprj_6b1cc7eafc008191ba59bb688e093135`, leaving the existing V2 private browser review unchanged. No production site/domain/Netlify configuration was touched, no paid service purchased.
- Deployment `appgdep_6b1cc84976888191951f3210a9b0b72a` returned succeeded; version 1, <https://protrain-haus-cloud-staging-20261212.rhys1.chatgpt.site/>. Owner-only access confirmed (one owner, zero external visitors); no public audience change.
- Native live DB read confirms real binding `DB` and the three migration-created tables `pth_cloud_sessions`, `pth_cloud_bookings`, `pth_cloud_audit`. Read of sessions confirms the actual column schema and zero rows. No seed or hosted mutation has been run: schema-only migration; do not claim remote booking write or cross-device runtime acceptance yet.
- This separate console requires normal owner sign-in. Do not use service-access credentials to circumvent the requested preview/access protection. Hosted authenticated Write/Read and cross-device confirmation remain explicit acceptance gates. Existing V2's browser session demo is not connected to this database yet.

## Implementation
- `cloud/db/schema.ts`, generated Drizzle migration and metadata, independent pinned package/lock, Worker and console.
- D1 relational booking adapter: explicit 151 approved planned sessions and only two sample test classes opened (capacity 2 each). No fabricated actual class availability. Idempotent seed doesn't overwrite booking data.
- A serialized D1 batch atomically selects seat vs waitlist, inserts booking and audit, and returns receipt. Request keys deduplicate retries; unique active learner/session and state filters prevent repeat requests. Staff transition uses exact version plus valid state, writes audit and promotes the oldest eligible waitlisted record in the same batch. Source code is synthetic-ID-only. Original Node SQLite logic unchanged.
- Normal owner-authenticated Sites boundary required for all routes; mutation requests limited to same origin, JSON and a bounded input payload. No real customer identity, vendor integration, fee or external notifications. At this increment the console is owner-only, not a multi-role staff/customer API.
- Main Astro check excludes the separate cloud package's independent dependencies, not frontend source.

## Verified
1. `npm test --prefix cloud` actual local Miniflare/workerd D1 (not an in-memory mock): schema migration, 151 rows + 2 open samples, 20 concurrent independent requests for 2 seats => exactly 2 requested and 18 waitlisted; replay/duplicate, closed course, synthetic IDs, nonauthenticated access refusal, same-origin check, version conflict, confirmation/cancellation + FIFO promotion, audit count, second centre isolated, idempotent reseed and database persistence after Worker restart. Passed.
2. Real Chromium local Miniflare D1 console at 390px and 1440px with two independent browser contexts: one context created 3 records, second context saw same D1 data, cancelled first record, automatically promoted earliest candidate, first context refreshed and saw cancellation. No horizontal overflow/page exceptions. Passed (local D1, not authenticated hosted runtime).
3. Existing Astro check 0 errors/warnings/hints; original 38 routes built; existing Node tests 21/21 passed. Actual V2 remains available to the owner.
4. Real private cloud deployment + native live D1 schema read confirmed, no hosted mutation performed. Keep exact distinction.

## Next engineering milestones (do not invite designer yet)
1. Extend normalized D1 transactional adapters and migration/acceptance suites for shared four-course and annual member credit holds, redemptions, reversals, expiration and owner-authorized friend usage. Atomic seat+credit reservation remains essential; no policy inventions.
2. Synthetic staff named/centre role access and guest short-lived identity verification tied to the authorized owner-private staging route; actual external identity sandbox/provider authorization still separate. Link approved Astro frontend to isolated API without changing the brand or creating a second authoritative source. Compare with local lifecycle tests.
3. Payment/refund and reminder dry-run, annual exclusive events, certificate issuance/revocation, and audit; provider sandboxes need authorized company resources. Do not send any actual messages or collect real data/payment.
4. Authenticated hosted runtime write/read across independent authorized contexts, persistence, concurrency and role testing with synthetic data; only then review user experience and independent designer handoff checklist. Owner-private production guardrails unchanged; no merge, publish or domain change for official website.
