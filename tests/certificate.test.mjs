import {test} from 'node:test';
import assert from 'node:assert/strict';
import {openBookingStore,BookingError} from '../server/booking-store.mjs';
import {mkdtempSync,rmSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
const row=(id,programme='cooking')=>({id,date:'2027-01-15',start:'09:30',end:'12:00',programme,titleEn:'Synthetic class',titleZh:'测试课程'});
const code=c=>e=>e instanceof BookingError&&e.code===c;
test('test attendance certificates: explicit eligibility and review, private retrieval, minimal public verification, revocation, persistence',()=>{
 const dir=mkdtempSync(join(tmpdir(),'protrain-certificate-')),file=join(dir,'test.sqlite');let d=openBookingStore(file);
 try{
  d.importPlannedSessions([row('a'),row('b','special-events')]);d.setCapacityAndOpen('a',3);d.setMemberEvent('b',true);
  assert.throws(()=>d.setCertificateEligibility('b',true),code('member_event'));assert.equal(d.getCertificateEligibility('a').enabled,false);
  const a=d.reserve({sessionId:'a',learnerId:'demo-certificate-holder',requestKey:'test-a'}).booking;
  const b=d.reserve({sessionId:'a',learnerId:'demo-other',requestKey:'test-b'}).booking;
  assert.throws(()=>d.issueTestCertificate(a.id,true),code('not_eligible'));
  d.setCertificateEligibility('a',true,'demo-manager');assert.throws(()=>d.issueTestCertificate(a.id,true),code('not_eligible'));d.changeStatus(a.id,'confirmed',1);d.changeStatus(a.id,'attended',2);
  assert.throws(()=>d.issueTestCertificate(a.id,false),code('review_required'));
  d.setCertificateEligibility('a',false);assert.throws(()=>d.issueTestCertificate(a.id,true),code('not_eligible'));d.setCertificateEligibility('a',true);
  const cert=d.issueTestCertificate(a.id,true,'demo-manager');assert.match(cert.code,/^PTH-TEST-[0-9A-F]{24}$/);
  assert.equal(d.issueTestCertificate(a.id,true,'demo-manager').code,cert.code);assert.equal(d.certificateView(b.id),null);
  assert.deepEqual(d.verifyTestCertificate('not-a-code'),{status:'not_found'});
  const result=d.verifyTestCertificate(cert.code.toLowerCase());assert.equal(result.status,'verified');assert.equal(result.record_type,'test_attendance_only');assert.equal(result.course_date,'2027-01-15');
  assert.deepEqual(Object.keys(result).sort(),['course_date','issued_at','record_type','status','title_en','title_zh']);
  const access=d.issueGuestAccess('demo-certificate-holder').code,other=d.issueGuestAccess('demo-other').code;
  assert.equal(d.guestAccount(access).bookings[0].certificate.code,cert.code);assert.equal(d.guestAccount(other).bookings[0].certificate,null);
  d.setCertificateEligibility('a',false);assert.equal(d.verifyTestCertificate(cert.code).status,'verified');
  d.revokeTestCertificate(a.id,'demo-manager');assert.deepEqual(d.verifyTestCertificate(cert.code),{status:'revoked'});assert.equal(d.guestAccount(access).bookings[0].certificate.state,'revoked');
  assert.equal(d.issueTestCertificate(a.id,true).state,'revoked');assert.equal(d.revokeTestCertificate(a.id).state,'revoked');
  assert.equal(d.listAudit('a').filter(i=>i.action==='test_certificate_issued').length,1);assert.equal(d.listAudit('a').filter(i=>i.action==='test_certificate_revoked').length,1);
  d.close();d=openBookingStore(file);assert.deepEqual(d.verifyTestCertificate(cert.code),{status:'revoked'});
 }finally{d.close();rmSync(dir,{recursive:true,force:true});}
});
