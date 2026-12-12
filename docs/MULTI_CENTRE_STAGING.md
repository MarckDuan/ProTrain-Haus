# Multi-centre foundation · 2026-12-11 Singapore

Only synthetic centres and staff accounts. No real branch, franchise operation, address, legal entity, franchise agreement or financial arrangement exists in this test data.

## Implemented
- Persistent centre and session-centre mappings, with two clearly labeled fixtures: demo-main (Main test centre / 总部测试中心) and demo-branch (Branch test centre / 分中心测试中心). Existing and newly imported 151 planned sessions default to the main test centre, not a claim about the real venue. Migration preserves booking data and prior assignments on later imports.
- Central manager can filter sessions by centre, assign an unopened session with no booking history to either test centre, and view all rosters and activity. Once opened or booked, centre cannot change through this simple workflow. Named audit captures assignment.
- Staff-account mode supports explicit instructor centreIds. Default for existing local fixtures is demo-main; missing/unknown actual centre access is not assumed. Only authorised centres and sessions appear in the instructor's staff interface. Server-side checks also enforce centre scope on roster requests and attendance/no-show actions; manager-only payment, membership, customer-code, certificate and notification actions remain unavailable to instructors. Public course metadata remains visible; private rosters do not.
- Connected calendar and private customer records display the class's synthetic centre label. Guest credit and activity option records include the centre. All existing booking and credit lifecycle rules remain unchanged. Centre-based package acceptance or revenue sharing is not implemented or promised.
- Architecture is a centrally managed organisation with scoped instructors, not a full independent franchise tenancy system. No separate branch administrator, commercial agreement, settlement, staff provisioning UI, approved locations or actual franchise operations.

## Validation
- Astro check 0 errors/warnings/hints; 38 routes built.
- Node: 20 passed, including schema migration/assignment lock/persistence, and separate manager/main/branch instructor accounts. Each instructor sees their own centre's roster, can check-in their own centre's learners and cannot operate on the other centre. Prior tests passed.
- Real Chromium 1440 and 390: independent central manager, two instructors and guest. Assign unopened class to branch, filter centre, open and book class, public label visible, central manager confirms, main teacher cannot see branch session, branch teacher checks in only their permitted session, central audit shows named actor; no page errors/horizontal overflow. Mobile/desktop screenshots reviewed.

## Next
Integrated acceptance on the independent local connected build, document a repeatable fresh demo start/seed and reviewable user flows with images. Separately retain the company-controlled hosting, real identity/provider and business-rule prerequisites; do not use the original official deployment or bypass preview protection.

## Integrated regression follow-up
- During full browser regression, a rapid follow-up manager form action could be ignored while a preceding refresh was still completing. The connected staff workspace now uses a native disabled fieldset with aria-busy during outstanding mutations/refresh/sign-in; controls are visibly unavailable until the operation and refresh complete rather than silently accepting clicks. This preserves independent control disabled states. The failing credit/guest-access workflow was re-run successfully at 1440 and 390.
