import {test} from 'node:test';
import assert from 'node:assert/strict';
import {openBookingStore,BookingError} from '../server/booking-store.mjs';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
const fixture={id:'test-class',date:'2027-01-15',start:'09:00',end:'12:00',programme:'demo',titleEn:'Demo class',titleZh:'测试课程'};
const denied=e=>e instanceof BookingError&&e.status===401;
test('guest access: isolated records, shared aggregate, no private references, expiry, renewal, revocation and persistence',()=>{
 const dir=mkdtempSync(join(tmpdir(),'protrain-guest-')),file=join(dir,'test.sqlite');let db=openBookingStore(file);const now=Date.now();
 try{
  db.importPlannedSessions([fixture]);db.setCapacityAndOpen(fixture.id,4);
  const book=l=>db.reserve({sessionId:fixture.id,learnerId:l,requestKey:'request-'+l}).booking;
  const owner=book('demo-owner'),friend=book('demo-friend'),other=book('demo-other');
  const pack=db.issueEntitlement({product:'four_class',ownerId:'demo-owner',startDate:'2027-01-01',reference:'demo-private-payment'});
  const annual=db.issueEntitlement({product:'annual',ownerId:'demo-other',startDate:'2027-01-01',reference:'demo-private-annual'});
  db.authorizeLearner(pack.id,'demo-friend');db.setSessionEligibility(fixture.id,'four_class',true);db.attachEntitlement(friend.id,pack.id,1);
  const a=db.issueGuestAccess('demo-owner',now),b=db.issueGuestAccess('demo-friend',now),c=db.issueGuestAccess('demo-other',now);
  const aa=db.guestAccount(a.code,now),bb=db.guestAccount(b.code,now),cc=db.guestAccount(c.code,now);
  assert.deepEqual(aa.bookings.map(i=>i.id),[owner.id]);assert.deepEqual(bb.bookings.map(i=>i.id),[friend.id]);assert.deepEqual(cc.bookings.map(i=>i.id),[other.id]);
  assert.equal(aa.entitlements[0].available,3);assert.equal(bb.entitlements[0].relationship,'shared');assert.equal(bb.bookings[0].credit.state,'held');assert.equal(cc.entitlements[0].periods.length,12);
  const serialized=JSON.stringify(bb);for(const privateValue of [owner.id,other.id,pack.id,annual.id,'demo-owner','demo-private-payment','request-demo-friend'])assert(!serialized.includes(privateValue));
  assert.throws(()=>db.guestAccount(a.code,a.expiresAt),denied);
  db.close();db=openBookingStore(file);assert.equal(db.guestAccount(b.code,now).bookings[0].id,friend.id);
  db.changeStatus(friend.id,'confirmed',2);db.changeStatus(friend.id,'attended',3);assert.equal(db.guestAccount(b.code,now).bookings[0].credit.state,'redeemed');
  const newCode=db.issueGuestAccess('demo-owner',now);assert.notEqual(newCode.code,a.code);assert.throws(()=>db.guestAccount(a.code,now),denied);
  db.revokeGuestAccess('demo-friend');assert.throws(()=>db.guestAccount(b.code,now),denied);assert.equal(db.guestAccount(newCode.code,now).bookings.length,1);
 }finally{db.close();rmSync(dir,{recursive:true,force:true});}
});
