# Booking confirmation and class reminder previews · 2026-12-10 Singapore

Local synthetic testing only. No email, SMS, WhatsApp, messaging provider, real contact fields, actual dispatch, or new scheduled delivery has been configured.

## Implemented
- Booking confirmation creates a bilingual confirmation preview in the same transaction as the staff confirmation. Cancellation creates a bilingual cancellation preview and withdraws unprocessed confirmation/reminder previews. Attendance or no-show withdraws an unprocessed class reminder.
- Manager selects a class and a clearly labeled Singapore test reference date/time. A helper fills exactly 24 hours before class. Only opened sessions starting strictly after the reference and at most 24 hours later, and only confirmed bookings, are eligible for a reminder. Requested, waitlisted, cancelled, attended and no-show bookings receive no additional reminder. Date and time are validated in Singapore UTC+08:00; class-start time itself is excluded.
- Unique booking/kind records prevent duplicate confirmation, cancellation and reminder previews; repeated reminder preparation returns zero new records. The SQLite transaction preserves preview state on restart. Each staff-created record names the synthetic actor. Message text contains date, time and bilingual course title, not a real address or contact.
- Manager sees the bilingual preview content and prepared/withdrawn state. Verified customers see their own booking's notification-preview statuses only. Instructor role cannot list or generate notification previews. No preview is called sent or delivered.
- This is a manually triggered dry-run for a selected class, not a live automatic reminder scheduler. Existing historical confirmations are not backfilled into confirmation previews; a still-confirmed booking can be included in a valid reminder dry-run. No real business rule for reminder timing is presumed.

## Validation
- Astro check: 0 errors/warnings/hints; 37 static routes.
- Node: 15 tests passed including exact 24-hour SGT boundary, invalid dates/times, no duplicate, wrong booking states, cancellation withdrawal, attendance withdrawal, private guest view and database persistence; earlier booking/payment/credit/role tests preserved.
- Chromium desktop 1440 and mobile 390: separate staff and guest contexts, confirmation, generated reminder at 24h, duplicate preparation, verified customer sees matching preview, cancellation withdraws both outstanding previews and creates cancellation preview, no horizontal overflow/page errors. Manager panel screenshots reviewed. Previous role, payment and verified guest booking browser regressions passed.

## Next
Annual membership exclusive activity registration; certificate issue/lookup/verification; multi-centre data and role scopes; integrated local acceptance. Hosted delivery, provider credentials and production rules must be approved by the company. Future dispatch must recheck booking/class status, consent, delivery address and event time immediately before sending, separate delivery attempts and failures from prepared previews, and suppress duplicates.
