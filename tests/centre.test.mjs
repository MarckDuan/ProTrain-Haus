import {test} from 'node:test';
import assert from 'node:assert/strict';
import {openBookingStore,BookingError} from '../server/booking-store.mjs';
import {mkdtempSync,rmSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {DatabaseSync} from 'node:sqlite';
const row=id=>({id,date:'2027-01-15',start:'09:30',end:'12:00',programme:'demo',titleEn:'Synthetic class',titleZh:'测试课程'});
test('centre migration, session assignment, locked after opening, persistent guest centre',()=>{
 const dir=mkdtempSync(join(tmpdir(),'protrain-centre-')),file=join(dir,'test.sqlite');let d=openBookingStore(file);
 try{
  d.importPlannedSessions([row('a'),row('b')]);assert.equal(d.listCentres().length,2);assert.equal(d.getSession('a').centre.id,'demo-main');
  d.assignSessionCentre('b','demo-branch','demo-manager');assert.equal(d.getSession('b').centre.id,'demo-branch');assert(d.listAudit('b').some(a=>a.action==='centre_assignment'&&a.actor==='demo-manager'));
  assert.throws(()=>d.assignSessionCentre('a','unknown'),e=>e instanceof BookingError&&e.code==='not_found');d.setCapacityAndOpen('b',2);
  assert.throws(()=>d.assignSessionCentre('b','demo-main'),e=>e instanceof BookingError&&e.code==='centre_locked');
  const b=d.reserve({sessionId:'b',learnerId:'demo-learner',requestKey:'test-b'}).booking;const access=d.issueGuestAccess('demo-learner').code;
  assert.equal(d.guestAccount(access).bookings[0].centre.id,'demo-branch');
  d.close();d=openBookingStore(file);d.importPlannedSessions([row('a'),row('b'),row('c')]);assert.equal(d.getSession('b').centre.id,'demo-branch');assert.equal(d.getSession('c').centre.id,'demo-main');assert.equal(d.getBooking(b.id).status,'requested');
  // Simulate pre-centre database schema while preserving existing booking data.
  d.close();const raw=new DatabaseSync(file);raw.exec('DROP TABLE session_centres; DROP TABLE centres;');raw.close();d=openBookingStore(file);
  assert.equal(d.getSession('b').centre.id,'demo-main');assert.equal(d.getBooking(b.id).status,'requested');
 }finally{d.close();rmSync(dir,{recursive:true,force:true});}
});
