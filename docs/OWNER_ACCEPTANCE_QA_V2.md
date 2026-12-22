# Owner acceptance audit V2 · 2026-12-12 Singapore

## Owner feedback and assessment
The owner could operate the private preview but did not understand what to do after entering, and saw an access-code prompt. Engineering controls were exposed to an owner who should only judge business outcomes. Passing functional tests is not a usability pass. V1 first-use UX is therefore **not accepted**. Do not claim self-testing replaces a genuinely independent reviewer or final business acceptance.

## Findings, changes and validation
| Severity | Evidence / finding | Disposition |
| --- | --- | --- |
| P1 | V1 showed a flat set of seven preview links, with no role or task guidance. | V2 separate `/review/start/` has sequential customer booking, member lookup and staff confirmation tasks; certificate and branch teacher are optional. Original site remains at `/`. |
| P1 | Nontechnical owner did not know what the temporary “access code” was. | Guided customer, manager, instructor and certificate views automatically prepare synthetic identity/verification inputs and hide technical forms. Manual mode remains available for engineers. No real login or credential bypass: this only operates the synthetic local review adapter behind the private site gate. |
| P1 | Customer had to scroll past activities and reservations to find balance; annual table occupied the page. | Actual development account view puts credits and bookings first; four-class balance is emphasized, annual month-by-month information is expandable. |
| P1 | Staff roster appeared below course configuration, membership and access-code management. | Actual development admin view puts the selected course, metrics, then bookings before settings; settings are manager-only. Guide selects the same seeded 29 Jan test class and links directly to roster. |
| P1 | User could book an example that already has a sample booking or click a closed planned date. | Added one clearly identified synthetic open 29 Jan pastry class to the private review fixture, with guided links; the approved calendar data and planned/open production assumptions are unchanged. |
| P1 | Payment/booking status and cancellation require different business decisions; payments and holds are independent in underlying design. | Observed and tested failure and retry, credit restoration on cancellation and actual receipt/attendance linkage. No arbitrary auto-expiry, refund deadline or payment-required rule introduced. |
| P0 release gate | Private preview still stores synthetic SQLite data in the browser session, not an actual shared managed database. No real staff identity/guest delivery/payment provider/reminders. | Do not allow real customer data or production launch. Company-controlled cloud staging credentials, persistent data and provider sandboxes required before a final operational acceptance. |
| P2 | Pricing page has intentionally separate approved design and no persistent header; no direct purchase until provider integration. | Keep approved visual design; customer navigation and purchase path should receive a targeted review before launch. |

## Evidence for this round
- `npm run check`: 0 errors, 0 warnings, 0 hints. `npm run build`: 38 original website routes. `npm test`: 21/21 passed (concurrency/capacity, waitlist, duplicate prevention, shared and annual credit lifecycle, synthetic identity, scoped instructor, payment, notifications, certificates).
- Original connected local browser regression: 390px and 1440px passed, 38 routes.
- Private browser build regression: 390px and 1440px passed; 38 website routes + 1 owner guide. Actual Chromium rendered owner guide at 360, 390, 430 and 1440px without horizontal overflow.
- New `review/guided-acceptance.py` passed 390px: direct first-use guide, ordinary customer booking, automatic synthetic customer entry (without manually typed code), balance first, credit hold, automatically selected matching staff course, confirmation and attendance, cancellation returns credit, alternate authorized shared learner's simulated payment failure then success, automatically verified test certificate, scoped branch instructor. No browser page exceptions. Original connected local and private browser implementations both tested; no real charge, message or data.
- Visual inspection of actual handset-sized screenshots: orientation page and first balance card readable, primary action and optional tests separated. Final owner usability acceptance is still pending; do not mark it as passed solely by developer.

## Owner and independent reviewer
The owner should judge a small number of business outputs and approve business policy, not debug credentials or test APIs. An independent designer can review the mobile layout, findability and first-use language, but cannot open this owner-only test link unless owner grants separate appropriate access. Do not change protection or share with any third party without explicit permission. Independent professional technical/security/privacy/operational review is recommended before production. A reviewer need not be the original designer.

## Business decisions still open
1. Four-class expiry, which people can share, and which courses qualify.
2. Annual membership anniversary-month/rollover and members' activity eligibility.
3. Payment-before-confirmation vs manual confirmation, how long unpaid reservations hold a seat, refunds, late cancellation, no-show and rescheduling.
4. Who issues/revokes attendance certificates, what certificate means, how staff and centre roles are actually allocated.
5. Independent company-controlled staging infrastructure and sandbox identities/delivery; formal business approval precedes real data, payment, notifications or production domain release.

All functional and visual changes are isolated to dev and the existing private acceptance site. Production branch/domain, Netlify protection and original images unchanged.

## Final V2 verification checkpoint
- Owner-private Site version 2 deployment `appgdep_6b1cacc0311881919f9f7e424e6a11f0` returned succeeded; owner-only access reconfirmed. Entry: <https://protrain-haus-acceptance-20261212.rhys1.chatgpt.site/review/start/>. V2 uses a separate browser-session fixture namespace so previous synthetic V1 data is not overwritten.
- In addition to the integrated local and private guided regressions above, all nine original focused browser suites individually passed at both 390 and 1440px: connected booking/FIFO/persistence, credit lifecycle, genuine local guest code/revocation, staff roles, test checkout failure/success/refund, reminder preview/withdrawal, annual event eligibility, test certificate issue/verification/revocation, and centre filtering/attendance/audit.
- Original production source branch refs reconfirmed unchanged; dev commit `3dc493164aa9bfb9e49273471600887d1738d2a8` and PR #1 remain draft and unmerged.
