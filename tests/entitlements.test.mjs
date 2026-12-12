import {test} from 'node:test';
import assert from 'node:assert/strict';
import {openBookingStore,BookingError} from '../server/booking-store.mjs';
const spec=(id,date)=>({id,date,start:'09:30',end:'13:00',programme:'demo',titleEn:'Demo class',titleZh:'测试课程'});
const fixture=[spec('a','2027-01-31'),spec('b','2027-02-10'),spec('c','2027-02-28'),spec('d','2027-03-30'),spec('e','2027-03-31'),spec('f','2027-04-05'),spec('g','2028-01-31')];
const code=c=>e=>e instanceof BookingError&&e.code===c;
function setup(){const d=openBookingStore();d.importPlannedSessions(fixture);for(const s of fixture)d.setCapacityAndOpen(s.id,10);return d;}
function book(d,s,l){return d.reserve({sessionId:s,learnerId:l,requestKey:s+'-'+l}).booking;}
test('four-class shared entitlement: 4 holds, friend permissions, cancel frees credit, check-in redeems',()=>{
 const d=setup();try{const e=d.issueEntitlement({product:'four_class',ownerId:'demo-owner',startDate:'2027-01-01',reference:'demo-payment-1'});assert.equal(e.price_cents,56800);assert.equal(e.available,4);
 assert.equal(d.issueEntitlement({product:'four_class',ownerId:'demo-owner',startDate:'2027-01-01',reference:'demo-payment-1'}).id,e.id);
 assert.throws(()=>d.issueEntitlement({product:'four_class',ownerId:'demo-other',startDate:'2027-01-01',reference:'demo-payment-1'}),code('reference_conflict'));
 const a=book(d,'a','demo-owner'),b=book(d,'b','demo-friend'),c=book(d,'c','demo-owner'),x=book(d,'d','demo-owner'),y=book(d,'e','demo-owner');
 assert.throws(()=>d.attachEntitlement(a.id,e.id,1),code('session_not_eligible'));
 for(const s of fixture)d.setSessionEligibility(s.id,'four_class',true);
 assert.throws(()=>d.attachEntitlement(b.id,e.id,1),code('learner_not_authorized'));d.authorizeLearner(e.id,'demo-friend');
 for(const item of [a,b,c,x])d.attachEntitlement(item.id,e.id,1);
 assert.equal(d.entitlementSummary(e.id).available,0);assert.throws(()=>d.attachEntitlement(y.id,e.id,1),code('credit_unavailable'));
 assert.throws(()=>d.attachEntitlement(a.id,e.id,2),code('already_attached'));assert.throws(()=>d.changePayment(a.id,'paid',2),code('entitlement_payment_conflict'));
 assert.throws(()=>d.setSessionEligibility('a','four_class',false),code('eligibility_conflict'));
 d.changeStatus(b.id,'cancelled',2);assert.equal(d.entitlementSummary(e.id).available,1);d.attachEntitlement(y.id,e.id,1);
 d.changeStatus(a.id,'confirmed',2);d.changeStatus(a.id,'attended',3);
 const p=d.entitlementSummary(e.id).periods[0];assert.equal(p.held,3);assert.equal(p.redeemed,1);assert.equal(p.available,0);
 assert.equal(d.getBookingEntitlement(b.id).state,'released');assert.equal(d.getBookingEntitlement(a.id).state,'redeemed');
 assert(d.listEntitlementHistory(e.id).some(h=>h.action==='credit_redeemed'));
 }finally{d.close();}
});
test('annual: one eligible class per anniversary month, non-transferable, no automatic no-show penalty, end excluded',()=>{
 const d=setup();try{const e=d.issueEntitlement({product:'annual',ownerId:'demo-member',startDate:'2027-01-31',reference:'demo-year'});assert.equal(e.price_cents,99800);assert.equal(e.end_date,'2028-01-31');assert.equal(e.periods.length,12);
 assert.throws(()=>d.authorizeLearner(e.id,'demo-friend'),code('non_transferable'));
 for(const s of fixture)d.setSessionEligibility(s.id,'annual',true);
 const a=book(d,'a','demo-member'),b=book(d,'b','demo-member'),c=book(d,'c','demo-member'),x=book(d,'d','demo-member'),y=book(d,'e','demo-member'),z=book(d,'g','demo-member');
 d.attachEntitlement(a.id,e.id,1);assert.equal(d.getBookingEntitlement(a.id).period,1);
 assert.throws(()=>d.attachEntitlement(b.id,e.id,1),code('credit_unavailable'));
 d.attachEntitlement(c.id,e.id,1);assert.equal(d.getBookingEntitlement(c.id).period,2);
 assert.throws(()=>d.attachEntitlement(x.id,e.id,1),code('credit_unavailable'));
 d.attachEntitlement(y.id,e.id,1);assert.equal(d.getBookingEntitlement(y.id).period,3);
 assert.throws(()=>d.attachEntitlement(z.id,e.id,1),code('outside_validity'));
 d.changeStatus(a.id,'confirmed',2);d.changeStatus(a.id,'no_show',3);
 assert.equal(d.getBookingEntitlement(a.id).state,'review');assert.equal(d.entitlementSummary(e.id).periods[0].available,0);
 assert.throws(()=>d.resolveNoShowCredit(a.id,'released',3),code('stale_version'));
 d.resolveNoShowCredit(a.id,'released',4);assert.equal(d.entitlementSummary(e.id).periods[0].available,1);d.attachEntitlement(b.id,e.id,1);
 assert.throws(()=>d.resolveNoShowCredit(a.id,'redeemed',5),code('invalid_state'));
 }finally{d.close();}
});
