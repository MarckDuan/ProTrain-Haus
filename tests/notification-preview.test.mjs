import {test} from 'node:test';
import assert from 'node:assert/strict';
import {openBookingStore,BookingError} from '../server/booking-store.mjs';
import {mkdtempSync,rmSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
test('confirmation, 24h SGT reminder preview, idempotence, withdrawal and private account persistence',()=>{
 const dir=mkdtempSync(join(tmpdir(),'protrain-reminder-')),file=join(dir,'test.sqlite');let d=openBookingStore(file);
 try{
  const row={id:'a',date:'2027-01-15',start:'09:30',end:'12:00',programme:'demo',titleEn:'Demo class',titleZh:'测试课程'};
  d.importPlannedSessions([row]);assert.equal(d.prepareReminderPreviews('a','2027-01-14T09:30').created,0);
  d.setCapacityAndOpen('a',3);
  const book=l=>d.reserve({sessionId:'a',learnerId:l,requestKey:l}).booking;
  const a=book('demo-a'),b=book('demo-b'),c=book('demo-c'),w=book('demo-waiting');assert.equal(w.status,'waitlisted');
  d.changeStatus(a.id,'confirmed',1,'demo-manager');d.changeStatus(c.id,'confirmed',1,'demo-manager');
  assert.equal(d.listNotificationPreviews('a').length,2);
  assert.equal(d.prepareReminderPreviews('a','2027-01-14T09:29').created,0);
  assert.equal(d.prepareReminderPreviews('a','2027-01-15T09:30').created,0);
  assert.equal(d.prepareReminderPreviews('a','2027-01-15T09:31').created,0);
  assert.throws(()=>d.prepareReminderPreviews('a','2027-02-30T09:30'),e=>e instanceof BookingError);
  assert.throws(()=>d.prepareReminderPreviews('a','2027-01-14T25:00'),e=>e instanceof BookingError);
  const first=d.prepareReminderPreviews('a','2027-01-14T09:30','demo-manager');assert.equal(first.created,2);assert.equal(first.within_window,true);
  assert.equal(d.prepareReminderPreviews('a','2027-01-14T10:30').created,0);
  const all=d.listNotificationPreviews('a');assert.equal(all.length,4);assert(all.every(r=>r.learner_id==='demo-a'||r.learner_id==='demo-c'));
  const access=d.issueGuestAccess('demo-a').code,privateView=d.guestAccount(access).bookings[0].notification_previews;
  assert.deepEqual(privateView.map(n=>n.kind),['confirmation','class_reminder']);assert(privateView.every(n=>n.body_en.includes('2027-01-15 09:30–12:00 SGT')));
  assert(!JSON.stringify(privateView).includes('demo-c'));
  d.changeStatus(a.id,'cancelled',2,'demo-manager');
  assert.deepEqual(d.guestAccount(access).bookings[0].notification_previews.map(n=>[n.kind,n.state]),[['confirmation','withdrawn'],['class_reminder','withdrawn'],['cancellation','prepared']]);
  d.changeStatus(c.id,'attended',2,'demo-instructor');assert.equal(d.listNotificationPreviews('a').find(n=>n.booking_id===c.id&&n.kind==='class_reminder').state,'withdrawn');
  assert.equal(d.prepareReminderPreviews('a','2027-01-14T10:30').created,0);assert.equal(d.getBooking(b.id).status,'requested');assert.equal(d.getBooking(w.id).status,'requested');
  d.close();d=openBookingStore(file);assert.equal(d.listNotificationPreviews('a').length,5);
 }finally{d.close();rmSync(dir,{recursive:true,force:true});}
});
