import {test} from 'node:test';
import assert from 'node:assert/strict';
import {openBookingStore,BookingError} from '../server/booking-store.mjs';
const row=(id,date='2027-01-15')=>({id,date,start:'09:00',end:'12:00',programme:'demo',titleEn:'Demo '+id,titleZh:'测试课程'});
const code=c=>e=>e instanceof BookingError&&e.code===c;
test('verified shared credit: atomic seat and credit, idempotent receipt, full class unchanged and cancellation release',()=>{
 const d=openBookingStore();try{
  const rows=['a','b','c','d','e','full','not-eligible'].map(x=>row(x));d.importPlannedSessions(rows);
  for(const r of rows){d.setCapacityAndOpen(r.id,r.id==='full'?1:5);if(r.id!=='not-eligible')d.setSessionEligibility(r.id,'four_class',true);}
  const p=d.issueEntitlement({product:'four_class',ownerId:'demo-owner',startDate:'2027-01-01',reference:'demo-pack'});
  d.authorizeLearner(p.id,'demo-friend');
  const owner=d.issueGuestAccess('demo-owner').code,friend=d.issueGuestAccess('demo-friend').code;
  const opt=(access,id)=>d.guestCreditOptions(access).options.find(o=>o.session_id===id);
  const reserve=(access,id,key)=>d.guestReserveCredit(access,{sessionId:id,selection:opt(access,id).selection,requestKey:key});
  d.reserve({sessionId:'full',learnerId:'demo-other',requestKey:'other'});
  const full=opt(owner,'full');assert.equal(full.remaining,0);assert.throws(()=>d.guestReserveCredit(owner,{sessionId:'full',selection:full.selection,requestKey:'full'}),code('class_full'));assert.equal(d.listBookings('full').length,1);assert.equal(d.entitlementSummary(p.id).available,4);assert.equal(opt(owner,'not-eligible'),undefined);
  const aOption=opt(owner,'a'),request={sessionId:'a',selection:aOption.selection,requestKey:'first'};
  const a=d.guestReserveCredit(owner,request);assert.equal(a.booking.status,'requested');assert.equal(a.booking.version,2);assert.equal(d.getBookingEntitlement(a.booking.id).state,'held');assert.equal(a.session.occupied,1);
  assert.equal(d.guestReserveCredit(owner,request).booking.id,a.booking.id);
  assert.throws(()=>d.guestReserveCredit(owner,{...request,sessionId:'b'}),code('idempotency_conflict'));
  assert.throws(()=>d.guestReserveCredit(owner,{...request,requestKey:'second'}),code('duplicate_booking'));
  reserve(friend,'b','friend-b');reserve(owner,'c','owner-c');
  const lastOwner=opt(owner,'d'),lastFriend=opt(friend,'e');d.guestReserveCredit(friend,{sessionId:'e',selection:lastFriend.selection,requestKey:'friend-e'});
  assert.throws(()=>d.guestReserveCredit(owner,{sessionId:'d',selection:lastOwner.selection,requestKey:'owner-d'}),code('credit_unavailable'));assert.equal(d.listBookings('d').length,0);
  assert.equal(d.entitlementSummary(p.id).available,0);assert.equal(d.guestAccount(friend).entitlements[0].available,0);
  d.changeStatus(a.booking.id,'cancelled',2);assert.equal(d.entitlementSummary(p.id).available,1);assert.equal(d.getBookingEntitlement(a.booking.id).state,'released');assert.equal(d.guestReserveCredit(owner,request).booking.status,'cancelled');
  const again=reserve(owner,'d','after-cancel');assert.equal(d.getBookingEntitlement(again.booking.id).state,'held');
  assert(d.listAudit('d').some(r=>r.action==='entitlement_hold'&&r.actor==='verified_guest'));
 }finally{d.close();}
});
test('verified annual credit: designated month and one credit per period',()=>{
 const d=openBookingStore();try{
  d.importPlannedSessions([row('a','2027-01-15'),row('b','2027-01-20'),row('c','2027-02-15'),row('old','2026-12-20'),row('late','2028-01-01')]);
  for(const id of ['a','b','c','old','late']){d.setCapacityAndOpen(id,3);d.setSessionEligibility(id,'annual',true);}
  const p=d.issueEntitlement({product:'annual',ownerId:'demo-member',startDate:'2027-01-01',reference:'demo-annual'});
  const access=d.issueGuestAccess('demo-member').code,options=d.guestCreditOptions(access).options;
  assert.deepEqual(options.map(o=>o.session_id),['a','b','c']);assert.deepEqual(options.map(o=>o.period),[1,1,2]);
  const book=id=>d.guestReserveCredit(access,{sessionId:id,selection:options[0].selection,requestKey:id});book('a');
  assert.throws(()=>book('b'),code('credit_unavailable'));assert.equal(d.listBookings('b').length,0);book('c');
  assert.equal(d.entitlementSummary(p.id).available,10);assert.equal(d.guestAccount(access).bookings.length,2);
 }finally{d.close();}
});
