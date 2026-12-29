import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { openBookingStore, BookingError } from '../server/booking-store.mjs';
const rows=JSON.parse(readFileSync(new URL('../src/data/planned-sessions-2027.json',import.meta.url),'utf8'));
const isCode=code=>e=>e instanceof BookingError&&e.code===code;
test('151 planned sessions remain closed and have no invented capacity',()=>{
 const db=openBookingStore();try{assert.equal(db.importPlannedSessions(rows),151);assert.equal(db.importPlannedSessions(rows),151);assert.equal(db.listSessions().length,151);assert(db.listSessions().every(s=>s.status==='planned'&&s.remaining===null&&s.capacity===null));assert.throws(()=>db.reserve({sessionId:rows[0].id,learnerId:'demo-a',requestKey:'req-a'}),isCode('not_open'));}finally{db.close();}
});
test('capacity, idempotency, duplicates, queue, cancellation, confirmation, attendance, payment',()=>{
 const d=openBookingStore();try{d.importPlannedSessions(rows);const id=rows[0].id;
 assert.throws(()=>d.setCapacityAndOpen(id,0),isCode('invalid_capacity'));d.setCapacityAndOpen(id,2);
 const a=d.reserve({sessionId:id,learnerId:'demo-a',requestKey:'a'});
 const b=d.reserve({sessionId:id,learnerId:'demo-b',requestKey:'b'});
 const c=d.reserve({sessionId:id,learnerId:'demo-c',requestKey:'c'});
 const e=d.reserve({sessionId:id,learnerId:'demo-d',requestKey:'d'});
 assert.equal(a.booking.status,'requested');assert.equal(b.booking.status,'requested');assert.equal(c.booking.status,'waitlisted');assert.equal(e.booking.status,'waitlisted');assert.equal(d.getSession(id).remaining,0);assert.equal(d.getSession(id).waiting,2);
 assert.equal(d.reserve({sessionId:id,learnerId:'demo-a',requestKey:'a'}).booking.id,a.booking.id);
 assert.throws(()=>d.reserve({sessionId:id,learnerId:'demo-b',requestKey:'a'}),isCode('idempotency_conflict'));
 assert.throws(()=>d.reserve({sessionId:id,learnerId:'demo-a',requestKey:'different'}),isCode('duplicate_booking'));
 assert.throws(()=>d.setCapacityAndOpen(id,1),isCode('capacity_conflict'));
 assert.throws(()=>d.changeStatus(c.booking.id,'confirmed',1),isCode('invalid_transition'));
 const paid=d.changePayment(a.booking.id,'paid',1);assert.equal(paid.status,'requested');assert.equal(paid.payment_status,'paid');
 assert.throws(()=>d.changeStatus(a.booking.id,'confirmed',1),isCode('stale_version'));
 const confirmed=d.changeStatus(a.booking.id,'confirmed',2);assert.equal(confirmed.booking.payment_status,'paid');
 const cancelled=d.changeStatus(b.booking.id,'cancelled',1);assert.deepEqual(cancelled.promoted,[c.booking.id]);assert.equal(d.getBooking(c.booking.id).status,'requested');assert.equal(d.getBooking(e.booking.id).status,'waitlisted');
 d.changeStatus(a.booking.id,'attended',3);assert.equal(d.getSession(id).occupied,2);assert.equal(d.getSession(id).remaining,0);
 assert.equal(d.getBooking(a.booking.id).status,'attended');
 assert.throws(()=>d.changeStatus(a.booking.id,'attended',4),isCode('invalid_transition'));
 const audit=d.listAudit(id);assert.equal(audit.filter(r=>r.action==='waitlist_promoted').length,1);
 }finally{d.close();}
});
test('records persist after close, re-open and reimport',()=>{
 const folder=mkdtempSync(join(tmpdir(),'protrain-booking-'));const file=join(folder,'db.sqlite');let d=openBookingStore(file);
 try{d.importPlannedSessions(rows);const id=rows[0].id;d.setCapacityAndOpen(id,1);const b=d.reserve({sessionId:id,learnerId:'demo-persist',requestKey:'persist'}).booking;d.close();d=openBookingStore(file);d.importPlannedSessions(rows);assert.equal(d.getBooking(b.id).status,'requested');assert.equal(d.getSession(id).remaining,0);assert.equal(d.getSession(id).status,'open');}finally{d.close();rmSync(folder,{recursive:true,force:true});}
});
