# Integrated local acceptance candidate · 2026-12-11 (Singapore)

**Local synthetic review only. Not a deployed or production-approved system.** This milestone supersedes the older "next" implementation descriptions in DIGITAL_PLATFORM_PHASE1.md and ENTITLEMENT_STAGING.md, which remain historical checkpoints.

## Repeatable review
On Node 24 with project dependencies installed:
```sh
npm ci
npm run check
npm run build
npm test
npm run review
```
The last command creates a fresh temporary SQLite database, seeds a small connected sample from the 151 planned 2027 sessions, and prints local-only URLs plus randomly generated synthetic manager/instructor passwords and 30-minute customer codes. The server binds to loopback with an OS-assigned port. Use the printed links and credentials; never deploy this launcher or use real customer identities. Stop with Ctrl+C; the temporary review database is removed. No external payment, notification, identity service or network-side database is used. The rest of the published schedule is still planned.

## Review journeys
1. Homepage, programmes, prices and calendar; original image assets remain unchanged.
2. Customer account requires a staff-issued access code, then displays only verified booking and credit records. Inspect the four-class shared package (two available, one held, one redeemed at seed), annual member periods, existing paid booking, and designated classes. Use a credit to book; request the annual member activity; compare the updated staff view.
3. Staff manager sees the synthetic main and branch training centres, bookings, seat counts, membership issuance/authorization and payment records. Confirm a request, inspect check-in and cancellation/refund actions. Payment results are simulated only.
4. Check local notification previews (confirmation/cancellation and 24-hour course reminder, Singapore time); no delivery.
5. Verify the seeded test certificate with its printed code; certificate denotes a reviewed attendance record, not a professional qualification.
6. Sign in as branch instructor; only assigned centre sessions are visible. Manager retains cross-centre visibility. Shared friend may use explicitly authorized credits only.

## Verified in this increment
- Astro check: 0 errors, 0 warnings, 0 hints; build: 38 routes.
- Node: 21 tests passed, including fresh isolated fixture; previously tested lifecycle, concurrency, persistent bookings, scope, identity and test operations remain covered.
- Actual Chromium connected review at widths 1440 and 390 CSS px: 38 generated routes return HTTP 200; homepage/programmes/pricing/calendar, access-code account, credit reservation, annual activity request, manager bookings and payment/reminder displays, certificate lookup, branch scope. No page errors; final views did not overflow horizontally. 30 actual desktop/mobile screen captures inspected.
- Optional browser replay: install Playwright and Chromium in an approved test environment, build first, then run `python tests/review-acceptance-ui.py` (optionally set CHROMIUM_PATH and QA_SHOTS to an existing local output directory).

## Remaining acceptance gates
This is a reproducible **local** acceptance candidate, not a customer-accessible cloud deployment. The existing Netlify protected preview is not bypassed. A business-owned independent staging host for the frontend + compatible persistent server/database, secure access for reviewers and staff, protected configuration, backups, and isolation from production are still required. No paid resources purchased. Identity code delivery and staff authentication provider, payment gateway sandbox, reminder delivery sandbox, operational privacy and retention require configuration and end-to-end testing under owner-controlled accounts. Never transfer secrets into Git or chat.

Before any real booking, the owner must approve package expiry and sharing authorization, annual membership timing/rollover, eligible sessions/activities, rescheduling, late cancellation/refund/no-show policy, certificate issuance/revocation rules and centre roles. Current rules are transparent test assumptions; the franchise functionality is a centre/role foundation only. Production deployment remains exclusively subject to explicit owner approval.

Development branch only. Draft PR #1 must remain unmerged. Keep main, codex/courses-whatsapp-prototype, the production domain, Netlify protection and original assets unchanged.
