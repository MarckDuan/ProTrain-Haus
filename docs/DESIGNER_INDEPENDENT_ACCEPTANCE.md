# ProTrain Haus private independent acceptance checklist
Updated 2026-12-23 Singapore · development only, no production deployment or real data.

## Access gate — owner first, designer later
- Owner-only engineering preview: Use the current live URL shown in the existing engineering Site (project `appgprj_6b1cc7eafc008191ba59bb688e093135`), then open `/classes/` with normal ChatGPT owner sign-in.
- The owner should open it with the owning ChatGPT account, then run one synthetic smoke journey below. No technical codes, password sharing, customer information, charge or message. If the normal gate prevents access, stop and report the visible error; never weaken protection or use a bypass.
- Designer cannot currently access the owner-only link. Do not invite, send files externally, make the site public, grant editor or change access without explicit owner decision. After owner verifies actual hosted operation, the lowest-risk review is a supervised walkthrough from the owner’s own signed-in device, without sharing credentials. Do not add a designer as a viewer to this engineering Site: Site admission is the outer owner boundary for its setup and engineering routes. Only after explicit consent and a genuinely isolated reviewer surface is available should a named, revocable review link be considered. No purchase or plan upgrade without approval. If the reviewer can only see a separate visual preview, say that it does not prove shared cloud operations.
- This checklist is for an independent reviewer after access approval; not a production release sign-off. Review on a physical phone and computer. Synthetic state persists; avoid resetting or deleting history. If an example has already been exercised, inspect existing record or use another manager-approved test class.

## First owner smoke (about 3 minutes)
1. Sign in as Site owner. If the customer list has no open classes, open `/review/customer-setup/` once and choose **Prepare examples**, then **Open customer booking**. Preparation is idempotent; never reset historical records.
2. From `/classes/`, tap the Chinese Pastry card. Try the simulated S$158 purchase (no payment details or real charge); confirm that the booking is pending and visible in **My bookings**. A deliberate simulated failure should be retryable without duplicating the booking.
3. In a separate authorized owner browser context, open `/review/start/?task=manager` and choose **Manage bookings**. Check the same record and confirm it. In the customer context reopen **My bookings**; confirm that the status and next-class data changed. This is the hosted shared-database proof.
4. Optional: use an eligible example course with a synthetic four-class package to check held and returned credit. Do not enter real names, make payment, send messages, or share a screenshot of credentials. Record Pass / Fail / Not tested. Stop if an unexpected charge, permission screen or external contact appears.


## Independent reviewer tasks
Use 390px phone and a desktop; evaluate whether an ordinary user finds the intended action without instructions. Check all four training categories, programmes, prices and calendar before operational tasks.

| Area | Task | Expected result |
| --- | --- | --- |
| Brand and navigation | Open home, programmes, category detail, pricing, calendar and back | Original imagery, typography, spacing, readable bilingual hierarchy; clear private-test label; no horizontal scroll, overlapping controls, dead links or external messaging. |
| Calendar | Filter month/programme/search, switch to month view, open a published test class | Planned vs open vs full clearly distinguished; only explicitly open classes link to the actual D1-backed customer page, with the class preselected. |
| Ordinary booking | Request seat; manager confirms; customer refreshes | Same synthetic record, accurate remaining seats and FIFO waitlist when full. No duplicated bookings; no payment implied. |
| Credits | Enter four-class package experience; reserve one designated class and then cancel or check in | Credit is held on reservation and refunded on cancellation or consumed on attendance; no-show stays under review. |
| Simulated finance | For eligible ordinary booking, failed test payment then success; manager refund cancelled booking; buy unused package and refund | Exact S$158/S$568/S$998 simulated records, failed attempt no charge, successful attempt no real payment; unused membership revokes on refund. |
| Reminder | Confirm; manager prepares 24h test reminder; cancel | Prepared/withdrawn clearly shown, never sent. |
| Annual activity | Manager opens special member event; customer buys synthetic annual membership and registers | Active date-valid annual members only, one test seat, no class-credit deduction or charge, full activity has no test waitlist; active/used rights prevent refund. |
| Attendance record | Manager enables ordinary course attendance records; after check-in explicitly issues; customer verifies; manager revokes | Reference stable, minimal synthetic course/date result; revoked status; no actual professional qualification. No real learner details. |
| Centres | Manager registers example centre, plans/publishes test class, guest books, manager confirms, instructor views assigned roster | Correct centre and seat count; other instructor cannot see/manage roster; no unauthorized pricing or financial control. |
| Usability | Use customer entry and separate staff path; return to brand pages | No technical sign-in codes, no ambiguity between customer and staff, concise understandable task instructions. |

Record each task as Pass / Fail / Not tested, device, date, steps to reproduce and issue severity. For visual review, compare against the existing approved design rather than redesigning it. Independent technical/security/privacy review is distinct from designer visual acceptance.

## Release gates (not passed by this checklist alone)
- Actual hosted owner-authorized runtime read/write and independent reviewer access.
- Company decisions on credit sharing/expiry/eligible classes, annual monthly periods/rollover/events, payment timing/seat hold, cancellation/refunds/no-show/reschedule, approved centre and staff roles, and certificate meaning/consent/revocation.
- Company-owned real staging/production identity, payment and message provider sandboxes, operational privacy/retention/backups and security review. No actual payments, customer information, messages or migration to official domain until approved separately.
- Existing main, original website branch, Netlify protection and production domain stay unchanged; draft PR #1 remains unmerged.
