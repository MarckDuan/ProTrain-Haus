import {test} from 'node:test';
import assert from 'node:assert/strict';
import {openBookingStore,BookingError} from '../server/booking-store.mjs';
import {mkdtempSync,rmSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
const row=(id,date='2027-01-15',programme='special-events')=>({id,date,start:'09:30',end:'12:00',programme,titleEn:'Demo activity '+id,titleZh:'测试活动'});
const code=c=>e=>e instanceof BookingError&&e.code===c;
test('member activities: explicit classification, valid annual owner, no credit or fee, capacity, replay, cancellation and persistence',()=>{
 const dir=mkdtempSync(join(tmpdir(),'protrain-events-')),file=join(dir,'test.sqlite');let d=openBookingStore(file);
 try{
  d.importPlannedSessions([row('a'),row('b'),row('expired','2028-01-01'),row('ordinary','2027-01-15','cooking')]);
  for(const id of ['a','b','expired','ordinary'])d.setCapacityAndOpen(id,1);
  assert.equal(d.getSession('a').member_only,false);assert.throws(()=>d.setMemberEvent('ordinary',true),code('not_special_event'));
  d.setSessionEligibility('a','annual',true);assert.throws(()=>d.setMemberEvent('a',true),code('product_conflict'));d.setSessionEligibility('a','annual',false);
  d.setTestFee('a',true);assert.throws(()=>d.setMemberEvent('a',true),code('product_conflict'));d.setTestFee('a',false);
  for(const id of ['a','b','expired'])d.setMemberEvent(id,true,'demo-manager');
  assert.throws(()=>d.setSessionEligibility('a','annual',true),code('member_event'));assert.throws(()=>d.setTestFee('a',true),code('member_event'));
  assert.throws(()=>d.reserve({sessionId:'a',learnerId:'demo-a',requestKey:'ordinary'}),code('member_event'));
  const annual=(learner,ref)=>d.issueEntitlement({product:'annual',ownerId:learner,startDate:'2027-01-01',reference:ref});
  const a=annual('demo-a','demo-annual-a'),b=annual('demo-b','demo-annual-b');
  const p=d.issueEntitlement({product:'four_class',ownerId:'demo-package',startDate:'2027-01-01',reference:'demo-pack'});
  const ac=d.issueGuestAccess('demo-a').code,bc=d.issueGuestAccess('demo-b').code,pc=d.issueGuestAccess('demo-package').code;
  assert.deepEqual(d.guestMemberEvents(ac).events.map(e=>e.session_id),['a','b']);assert.equal(d.guestMemberEvents(pc).events.length,0);
  const register=(credential,id,key)=>d.guestReserveMemberEvent(credential,{sessionId:id,requestKey:key});
  assert.throws(()=>register(pc,'a','invalid'),code('member_required'));assert.throws(()=>register(ac,'expired','expired'),code('member_required'));
  const first=register(ac,'a','request');assert.equal(first.booking.payment_status,'not_required');assert.equal(first.booking.status,'requested');assert.equal(first.session.remaining,0);assert.equal(d.getBookingEntitlement(first.booking.id),null);
  assert.equal(register(ac,'a','request').booking.id,first.booking.id);assert.throws(()=>register(ac,'b','request'),code('idempotency_conflict'));assert.throws(()=>register(ac,'a','second'),code('duplicate_booking'));
  assert.throws(()=>register(bc,'a','first'),code('class_full'));assert.equal(d.guestMemberEvents(bc).events.find(e=>e.session_id==='a').remaining,0);
  assert.throws(()=>d.setMemberEvent('a',false),code('booking_exists'));assert.equal(d.entitlementSummary(a.id).available,12);
  assert.equal(d.entitlementSummary(b.id).available,12);assert.equal(d.entitlementSummary(p.id).available,4);
  assert.equal(d.guestAccount(ac).bookings[0].member_event,true);assert.equal(d.getTestPayment(first.booking.id).eligible,false);
  d.changeStatus(first.booking.id,'cancelled',1);assert.equal(d.getSession('a').remaining,1);
  const second=register(bc,'a','after-cancel');d.changeStatus(second.booking.id,'confirmed',1);d.changeStatus(second.booking.id,'attended',2);assert.equal(d.entitlementSummary(b.id).available,12);
  d.close();d=openBookingStore(file);assert.equal(d.getSession('a').member_only,true);assert.equal(d.getBooking(second.booking.id).status,'attended');assert.equal(d.entitlementSummary(b.id).available,12);
 }finally{d.close();rmSync(dir,{recursive:true,force:true});}
});
