# Annual member activity registration · 2026-12-10 Singapore

Development only; all data is synthetic. No event is actually designated on the production site and no live customers, charges or notifications are involved.

## Implemented
- Manager can explicitly designate an existing special-programme session as annual-member-only in the local database. Default is ordinary/unclassified for all 151 planned sessions. Designation cannot change after any booking exists, or while ordinary course-credit or test fee eligibility is configured. Designation audit records the staff actor.
- Connected calendar labels the designated session as annual members only and links to the private customer account rather than the ordinary synthetic booking form. The ordinary booking and course-credit endpoints reject member-only sessions; fee and course-credit designation are mutually exclusive.
- Verified customer account lists open designated activities only if the authenticated customer is the owner of an annual membership valid on the event date. Four-credit package owners (including authorized shared learners), expired annual members and unverified guests are not eligible. The date-based eligibility and no-fee/no-credit treatment are staging assumptions, not final membership promises.
- Registration atomically creates a requested seat, not-required payment state and a reference to the qualifying annual entitlement, with no deduction from 12 monthly course credits. Duplicate requests return the same receipt, duplicate active registration is rejected, full activities are not waitlisted through this flow, and staff confirmation/attendance/cancellation use the existing lifecycle with notification previews. Cancellation releases the seat without changing credits.
- All new UI is bilingual, using the existing styling. Staff role boundary remains in place. Protected static Netlify/offline preview does not access the database.

## Validation
- Astro check 0 errors/warnings/hints; 37 pages built.
- Node: 17 tests passed. Includes explicit designation/conflicts, valid membership on activity date, no credit/fee, duplicate/replay, persistence and cancellation; simultaneous HTTP requests by two eligible members for one seat produce exactly one registration and zero credit deductions.
- Chromium at 1440px and 390px: manager designates and opens a synthetic event, public calendar links to member access, annual member registers and receives receipt, manager confirms, four-class package owner sees no eligible activity, cancellation restores seat, all 12 credits remain unused; no horizontal overflow or page errors. Screens reviewed.

## Next
Certificate issuance and verification; multi-centre management foundation; integrated local acceptance. Real activity selection, benefits, capacity, cancellation, time limits and whether some premium events have fees require company approval before any launch. Hosted staging and real identity/messaging/payment providers remain unprovisioned.
