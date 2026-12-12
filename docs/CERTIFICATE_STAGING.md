# Test certificate lookup and verification · 2026-12-11 Singapore

Development-only attendance records. No real professional qualification, actual certificate PDF, official accreditation, digital signature, real learner name, contact or identity number is issued or stored.

## Implemented
- Manager explicitly enables test attendance certificate eligibility per session (default disabled). Annual-member-only activities cannot qualify. Eligibility may be disabled to stop new issues without invalidating already-issued records. A manager must manually review an attended booking and explicitly confirm issue; merely booking, paying or confirming a class cannot create a certificate.
- A unique random PTH-TEST code is generated once per booking, persists in SQLite and remains stable on repeated issuance. Manager may revoke an issued record after explicit confirmation, with named audit events. Repeated revoke is idempotent, revoked records cannot be silently re-issued or reactivated.
- Verified customer sees only their own code and issued/revoked status in `/preview/account/`. The new independent `/preview/certificates/` page accepts the full test code (POST, not URL query); it replies with verified/not found/revoked. A valid record reveals only test record type, course title and date/issue time, not customer name, learner ID, booking ID, payment, membership or staff details. Revoked/not-found responses return status only. The page expressly states it does not verify the holder identity or formal skills.
- Manager-only certificate configuration, issue/revoke and records; instructor roster remains minimal. Static protected Netlify/offline preview gives informational text and cannot access test records. No production pages or settings changed.

## Validation
- Astro check 0 errors/warnings/hints; 38 routes built.
- 18 Node tests passed. Certificate test covers default eligibility, review, status gating, member-only exclusion, duplicate issuance, minimum public payload, private lookup separation, revocation, no reactivation and restart persistence. HTTP staff-role test confirms instructor cannot designate or issue certificates.
- Real Chromium at 1440 and 390: designated session, synthetic learner booking and check-in, explicit manager approval, private access to code, independent unauthenticated test verification, nonexistent and revoked results, customer revocation synchronization, no horizontal overflow/page errors.

## Next
Multi-centre management foundation including explicit scoping of staff/centre authority, then integrated local acceptance and review package. Prior to production, company must approve exact course/assessment completion criteria, actual certificate wording and design, certificate numbering/holder-consent policy, revocation/reissue rules, public verification data minimization and company-controlled hosting/identity. Existing training attendance records are not Professional Skills Certificates.
