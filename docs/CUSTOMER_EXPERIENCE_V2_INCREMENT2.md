# Customer experience V2 · increment 2 (2026-12-23 Singapore)

Development branch only; parent `715ce4a2c990eb5bb97496d68e964608afefef0d`. No real payment, customer data, delivery or public release.

## Delivered
- The chosen class shows only eligible in-period credit options and the option to simulate S$158 payment for the two configured test classes. Full classes offer the waitlist without payment or a credit hold. Already saved bookings show their true status and permit resuming an unpaid eligible test booking.
- The customer's simulated purchase uses the existing scoped finance ledger. Failed simulation can be retried; it is not a confirmed booking or payment. The package purchase drawer uses the existing S$568 and S$998 fixtures with server-set amounts and test membership dates. No payment-instrument or contact input. Membership starting in the future shows its effective date, and future annual months are not advertised as currently usable.
- My bookings shows upcoming confirmed class, usable and held credits separately, and current booking and simulated payment states. Customer cancellation uses an explicit confirmation and a versioned, same-session mutation. Ownership is checked on the atomic D1 update; credits release and waitlist promotion still use the existing store. A successful simulated payment is not automatically refunded; a staff member handles that separately. No production cancellation/refund policy is implied.
- Current owner-private synthetic identity and scope checks remain required. No technical code or staff controls are exposed on the customer path. No new schema or migrations.

## Verification
- 21 original Node tests, 11 local workerd/D1 tests, Astro check clean and 38 routes built. New D1 coverage includes wrong-owner cancellation, invalid/stale mutation, exact credit release and seat restoration.
- Local Chromium at 390 / 1440: new guest simulated checkout, failure and retry, package purchase with future effective date, full-class waitlist, returning package user hold → manager confirmation → customer cancellation and returned credit. The 35 brand pages, existing guide, centres, members/certificates, simulated finance and console were independently regressed.
- Same hosted site retains version 8. Native read of its D1 booking table returned no rows at start of this increment. No hosted writes/changes or authenticated owner runtime acceptance performed.

## Next
Complete the private brand calendar and pricing handoff to the new customer entry instead of routing a customer back into the role guide. Prepare a clearly separate restricted staging setup and reviewer checklist so the owner can follow a direct mobile journey with real authorized staging, not a screenshot or a bypass. Existing member activity/certificate surfaces are preserved but are not part of this new customer booking drawer. No designer invite until the owner confirms the restricted route to use.
