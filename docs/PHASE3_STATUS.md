# 06.1 · Private development record · 29 December 2026 SGT

Draft PR #1 only. The baseline c017fe8 synchronised nine runtime files from owner-private engineering V12 (43daa4bb). V13 (f679ce8ab9f061a06b285de6ad0cd7dd82b94a28) deployed successfully to the same owner-only engineering Site. Access policy revision 1 was verified unchanged after publication. No production change. No historical record was reset or replayed.

## 18:21 SGT · Manual recovery, V14

The 18:15 scheduled run failed before it recorded progress. This increment was completed separately in the recovery session. Count only later work as evidence of unattended execution. The existing owner-only engineering Site published V14 (336dbbae171d202e93c8b802b097aa206de394cb). Access policy revision 1 remains owner-only. No production deployment or permission change.

- Reproduced change_unavailable for an eligible confirmed credit booking on V13. V14 permits same-class rescheduling or transfer to an eligible linked learner, preserving confirmation, the original booking and its single credit hold. A date change releases one seat to the first waiting learner on the original date. Transfers leave the queue unchanged. A full destination or waiting list blocks a move. A stale repeat cannot release a second seat.
- A previously prepared synthetic reminder is withdrawn on a successful move. It can be prepared once for the new slot in its own 24-hour window. No messages are sent.
- Passed node cloud/confirmed-seat-test.mjs in the isolated SQLite fixture with the portable Worker, including full destination rollback, simultaneous repeat submission, FIFO, transferred attendee, unchanged hold, reminder withdrawal and re-preparation. Passed Worker and guide syntax checks and git diff --check. No owner-accepted flow was replayed. This does not establish browser acceptance or a hosted transaction.
- Next work is paid single-class changes and remaining browser and reviewer checks. Preserve original terms and separate employer eligibility. Compare current remote heads first.

## Historical V13 work and evidence
- Matched the bilingual pricing source and the private pricing page. New four-class purchases use Singapore dates and three calendar months, with month-end clamping and exclusive end. Read legacy unbounded records with an effective expiry without rewriting them. Explicit shorter engineering fixtures remain available.
- The new buttons cover requested, credit-backed seats only. Transfer to a linked person requires acceptance of original terms. Annual seats require a helper in the same household. One reschedule to another eligible same-class sitting with available capacity, no active queue at either sitting. Same booking, same hold, version check and audit in a single batch. Other cases remain outside this self-service subset.
- Self-service stops for review where the two plausible day-notice interpretations can differ or the class has started. No decision on precise cutoff, penalties for absence or late cancellation, or annual seat transfer across households. Cancellation never automatically refunds cash. A manager must acknowledge an approved simulated exception. No external provider.
- Ran node cloud/phase3-test.mjs using the V13 portable Worker with Node 24 and isolated in-memory SQLite. Passed Singapore midnight, leap year and month-end, expiry via both credit paths, untouched legacy data, bilingual pricing, failed checkout/retry, duplicate requests, owner isolation, original terms, one change, stale replay, no extra holds, cancellation after change, annual 2+2 and 4+0, rejected overdraft, review window and refund guard. The fixture never makes network requests. GitHub paths adapted for its cloud/dist and cloud/drizzle structure.
- Worker and guide syntax, pricing TypeScript load, whitespace checks and compressed bundle size passed. No full Astro/Miniflare validation in this environment. The local fixture is not a hosted browser run.

## Resume on the same workflow
1. Compare latest Site source and PR before changes. Never backfill from V12 or ask the owner to repeat the accepted 24 December checks. Check new and uncovered cases only.
2. Finish single-payment seat changes with safe existing outbox and queue handling. Confirmed credit-backed changes were completed in V14. Keep unsettled boundaries under review. Verify the adapted GitHub build and test fixtures, including calendar and credit inventory expectations.
3. Exercise the changed screens in clean 390px and 1440px browsers, recording click counts, first screen, results, failure recovery, refresh and remaining uncovered waitlist cases. No authenticated browser was available for that evidence here.
4. Verify isolated synthetic reviewer data, denial of privileged routes, named access and revocation before declaring handoff readiness. The engineering Site still uses a single fixed owner test customer. Do not share it. No invitations or production changes.
