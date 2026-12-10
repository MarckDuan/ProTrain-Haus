import {test} from 'node:test';
import assert from 'node:assert/strict';
import {openBookingStore,BookingError} from '../server/booking-store.mjs';
import {mkdtempSync,rmSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
const row=id=>({id,date:'2027-01-15',start:'09:00',end:'12:00',programme:'demo',titleEn:'Demo '+id,titleZh:'测试课程'});
const code=c=>e=>e instanceof BookingError&&e.code===c;
test('simulation only: default off, configured S$158, failed/success receipt, replay, refund history, persistent records',()=>{
 const dir=mkdtempSync(join(tmpdir(),'protrain-test-pay-')),file=join(dir,'test.sqlite');let d=openBookingStore(file);
 try{
  d.importPlannedSessions([row('a')]);d.setCapacityAndOpen('a',2);
  const b=d.reserve({sessionId:'a',learnerId:'demo-payer',requestKey:'request'}).booking;
  const credential=d.issueGuestAccess('demo-payer').code;
  const pay=(outcome,requestKey)=>d.simulateGuestPayment(credential,{bookingId:b.id,outcome,requestKey});
  assert.equal(d.getTestFee('a').enabled,false);assert.equal(d.getTestPayment(b.id).eligible,false);
  assert.throws(()=>pay('succeeded','before-enabled'),code('payment_unavailable'));
  d.setTestFee('a',true,'demo-manager');assert.equal(d.getTestPayment(b.id).amount_cents,15800);
  const failed=pay('failed','failure');assert.equal(failed.payment_status,'unpaid');assert.equal(d.getBooking(b.id).version,1);assert.equal(pay('failed','failure').attempt.id,failed.attempt.id);
  const succeeded=pay('succeeded','success');assert.equal(succeeded.payment_status,'paid');assert.equal(succeeded.attempt.amount_cents,15800);assert.equal(d.getBooking(b.id).version,2);
  assert.equal(pay('succeeded','success').attempt.id,succeeded.attempt.id);assert.throws(()=>pay('succeeded','another'),code('payment_unavailable'));
  assert.equal(d.getTestPayment(b.id).attempts.length,2);assert.equal(d.getTestPayment(b.id).eligible,false);
  assert.throws(()=>d.changePayment(b.id,'paid',2),code('invalid_payment_transition'));
  assert.equal(d.changePayment(b.id,'refunded',2).payment_status,'refunded');
  assert.equal(pay('succeeded','success').payment_status,'refunded');d.setTestFee('a',false);
  const guest=d.guestAccount(credential);assert.equal(guest.bookings[0].test_payment.attempts.length,2);assert.equal(guest.bookings[0].payment_status,'refunded');
  d.close();d=openBookingStore(file);assert.equal(d.getTestPayment(b.id).attempts.length,2);assert.equal(d.getBooking(b.id).payment_status,'refunded');
 }finally{d.close();rmSync(dir,{recursive:true,force:true});}
});
test('test checkout excludes waitlisted, cancelled and credit-held bookings',()=>{
 const d=openBookingStore();try{
  d.importPlannedSessions([row('a')]);d.setCapacityAndOpen('a',1);d.setTestFee('a',true);d.setSessionEligibility('a','four_class',true);
  const pack=d.issueEntitlement({product:'four_class',ownerId:'demo-owner',reference:'demo-pack',startDate:'2027-01-01'});
  const a=d.reserve({sessionId:'a',learnerId:'demo-owner',requestKey:'a'}).booking;d.attachEntitlement(a.id,pack.id,1);
  const b=d.reserve({sessionId:'a',learnerId:'demo-waiter',requestKey:'b'}).booking;
  const owner=d.issueGuestAccess('demo-owner').code,waiter=d.issueGuestAccess('demo-waiter').code;
  const pay=(credential,id)=>d.simulateGuestPayment(credential,{bookingId:id,outcome:'succeeded',requestKey:'test'});
  assert.throws(()=>pay(owner,a.id),code('payment_unavailable'));assert.throws(()=>pay(waiter,b.id),code('payment_unavailable'));
  d.changeStatus(a.id,'cancelled',2);assert.throws(()=>pay(owner,a.id),code('payment_unavailable'));assert.equal(d.getTestPayment(a.id).attempts.length,0);
  assert.equal(d.getTestPayment(b.id).eligible,true);assert.equal(pay(waiter,b.id).payment_status,'paid');
 }finally{d.close();}
});
