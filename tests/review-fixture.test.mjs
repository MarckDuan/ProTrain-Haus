import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createReviewFixture} from '../server/review-fixture.mjs';
import {openBookingStore} from '../server/booking-store.mjs';
import {rmSync} from 'node:fs';
test('fresh review fixture exercises all modules without touching existing data',()=>{
 const f=createReviewFixture(),other=createReviewFixture();const db=openBookingStore(f.dbFile),second=openBookingStore(other.dbFile);
 try{
  assert.notEqual(f.dbFile,other.dbFile);assert.notEqual(f.guest.code,other.guest.code);
  assert.equal(db.listSessions().length,151);assert.equal(db.listSessions().filter(s=>s.status==='open').length,7);
  const account=db.guestAccount(f.guest.code);assert.equal(account.bookings.length,2);
  assert(account.bookings.some(b=>b.certificate?.state==='issued'));assert(account.bookings.some(b=>b.payment_status==='paid'&&b.test_payment.attempts.length===1));
  assert(account.bookings.some(b=>b.notification_previews.some(n=>n.kind==='class_reminder')));
  assert.equal(account.entitlements.find(e=>e.product==='four_class').available,2);
  assert.equal(account.entitlements.find(e=>e.product==='annual').available,12);
  assert.equal(db.guestAccount(f.friendAccess.code).entitlements[0].available,2);
  assert.equal(db.guestMemberEvents(f.guest.code).events.length,1);
  assert(db.guestCreditOptions(f.guest.code).options.some(o=>o.centre.id==='demo-branch'));
  assert.equal(db.verifyTestCertificate(f.certificateCode).status,'verified');
  assert.equal(db.listCentres().length,2);assert.equal(db.getSession(f.ids.branch).centre.id,'demo-branch');
  assert.equal(second.getSession(other.ids.event).remaining,3);
 }finally{db.close();second.close();for(const x of [f,other])rmSync(x.folder,{recursive:true,force:true});}
});
