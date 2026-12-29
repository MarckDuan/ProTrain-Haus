// Isolated synthetic SQLite and the local Worker only. No external transport.
import {DB, request} from './fixture.mjs'
import assert from 'node:assert/strict'
Date.now=()=>Date.parse("2026-12-29T09:00Z")
const key=()=>'customer-'+crypto.randomUUID()
async function login(kind,actorId){
 const {code}=await request('review/issue',{kind,actorId})
 const {cookie}=await request('review/redeem',{code})
 return (p,d)=>request('scoped/'+p,d,cookie)
}
const manager=await login('staff','demo-manager'),guest=await login('guest','demo-'+crypto.randomUUID())
const [src,dst]=(await manager('calendar')).sessions.filter(s=>s.title_en==='Chinese Techniques · Steam'&&s.date<'2027-03-29')
for(const s of [src,dst])await manager('centres/schedule',{sessionId:s.id,centreId:'demo-main',capacity:1,version:s.schedule_version,publish:true})
const person=(await guest('family',{action:'add',name:'Fixture A',kind:'helper'})).id
const pass=(await guest('checkout',{product:'four_class',outcome:'succeeded',requestKey:key()})).payment.entitlement_id
await guest('family',{sessionId:src.id,k:key(),items:[{pass,person}]})
const [b]=(await guest('account')).bookings
await manager('status',{bookingId:b.id,version:b.version,target:'confirmed'})
const [c]=(await guest('account')).bookings
assert.equal(c.status,'confirmed')

const waiters=[]
for (let i=0;i<2;i++){
 const w=await login('guest','demo-'+crypto.randomUUID())
 const {booking}=await w('reserve',{sessionId:src.id,requestKey:key()})
 assert.equal(booking.status,'waitlisted')
 waiters.push(booking.id)
}
const one=sql=>DB.prepare(sql).bind(c.id).first()
const state=id=>DB.prepare("select status from pth_cloud_bookings where id=?").bind(id).first().status
const queue=()=>waiters.map(state)
const notify=s=>manager('reminders/prepare',{sessionId:s.id,reference:s.date+'T01:00'})
const reminder=()=>one("select state from pth_cloud_reminder_outbox where kind='reminder' and booking_id=?").state
const change=(v,d)=>guest('account/seat',{bookingId:c.id,version:v,...d})
assert.equal((await notify(src)).prepared,1)
const alternate=(await guest('family',{action:'add',name:'Fixture B',kind:'helper'})).id
await change(c.version,{person:alternate,acceptTerms:true})
let [seat]=(await guest('account')).bookings
assert.equal(seat.status,'confirmed')
assert.equal(seat.person,alternate)
assert.equal(reminder(),'prepared')
assert.deepEqual(queue(),['waitlisted','waitlisted'])
const reschedule=()=>change(seat.version,{sessionId:dst.id})
// Competing requests for the destination have priority, even if inventory changes.
const blocker=await login('guest','demo-'+crypto.randomUUID())
const {booking:block}=await blocker('reserve',{sessionId:dst.id,requestKey:key()})
await assert.rejects(reschedule(),/change_unavailable/)
assert.equal(reminder(),'prepared')
assert.deepEqual(queue(),['waitlisted','waitlisted'])
await blocker('account/cancel',{bookingId:block.id,version:block.version})
const result=await Promise.allSettled([reschedule(),reschedule()])
assert.equal(result.filter(r=>r.status==='fulfilled').length,1)
assert.equal(result.filter(r=>r.status==='rejected'&&r.reason.message==='change_unavailable').length,1)
assert.deepEqual(queue(),['requested','waitlisted'])
assert.equal(reminder(),'withdrawn')
const after=await guest('account')
assert.equal(after.bookings.length,1)
const updated=after.bookings[0]
assert.equal(updated.id,c.id)
assert.equal(updated.date,dst.date)
assert.equal(updated.status,'confirmed')
assert.equal(updated.credit_state,'held')
assert.equal(updated.person,alternate)
assert.equal(updated.moved,true)
assert.equal(after.passes[0].balance,3)
assert.equal(one("SELECT count(*) n FROM pth_cloud_entitlement_uses WHERE booking_id=? AND state='held'").n,1)
assert.equal(one("SELECT count(*) n FROM pth_cloud_audit WHERE booking_id=? AND action='reschedule'").n,1)
assert.equal((await notify(src)).prepared,0)
assert.equal((await notify(dst)).prepared,1)
assert.equal(reminder(),'prepared')
assert.equal((await notify(dst)).prepared,0)
assert.equal(one("select count(*) n from pth_cloud_reminder_outbox where state='prepared' and booking_id=?").n,2)
assert.equal(one("select count(*) n from pth_cloud_reminder_outbox where kind='reminder' and booking_id=?").n,1)
await assert.rejects(change(updated.version,{sessionId:src.id}),/change_unavailable/)
assert.equal(reminder(),'prepared')
console.log('PASS confirmed transfer, full destination rollback, duplicate submission, source FIFO, same hold, one change, reminder withdrawal and re-prepare')
