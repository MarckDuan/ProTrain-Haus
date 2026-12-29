// Node 24. Local in-memory DB only. No hosted requests or real transactions.
import assert from 'node:assert/strict'
import {DB,request,handle} from './fixture.mjs'
import {normalizeIssue} from './entitlements.mjs'
const key=()=>'customer-'+crypto.randomUUID()
const clock=iso=>{Date.now=()=>Date.parse(iso)}
const issue=(startDate,endDate)=>normalizeIssue({ownerId:'demo-local',product:'four_class',reference:'demo-month',startDate,endDate})
assert.equal(issue('2026-11-30').endDate,'2027-02-28')
assert.equal(issue('2027-11-30').endDate,'2028-02-29')
assert.equal(issue('2027-01-31').endDate,'2027-04-30')
assert.throws(()=>issue('2026-10-01','2027-01-02'))
const pricing=await handle(new Request('https://demo.local/courses/pricing/',{headers:{'oai-authenticated-user-id':'fixture'}}))
const html=await pricing.text()
assert.match(html,/购买起三个月/)
assert.match(html,/不能预支/)
assert.doesNotMatch(html,/仅限登记会员本人使用/)
clock('2026-10-19T16:01Z')
async function newGuest(){
 const actorId='demo-'+crypto.randomUUID()
 let cookie
 async function login(){
  const {code}=await request('review/issue',{kind:'guest',actorId})
  cookie=(await request('review/redeem',{code})).cookie
 }
 await login()
 const api=(p,d)=>request('scoped/'+p,d,cookie)
 const add=async(name,kind='helper')=>(await api('family',{action:'add',name,kind})).id
 const pay=(product='four_class',outcome='succeeded',requestKey=key())=>api('checkout',{product,outcome,requestKey})
 const book=(sessionId,pass,person,k=key())=>api('family',{sessionId,k,items:[{pass,person}]})
 return {api,login,add,pay,book,read:()=>api('account')}
}
const {code}=await request('review/issue',{kind:'staff',actorId:'demo-manager'})
let staff=(await request('review/redeem',{code})).cookie
const manager=(p,d)=>request('scoped/'+p,d,staff)
const five=(await manager('calendar')).sessions.filter(x=>x.programme==='chinese-techniques').slice(0,6)
for(const x of five)await manager('centres/schedule',{sessionId:x.id,centreId:'demo-main',capacity:8,version:x.schedule_version,publish:true})
const [steam,fry,,,later]=five
const out=await newGuest(),outside=await out.add('Outside')
const expired=(await out.pay()).payment.entitlement_id
assert.equal((await out.read()).passes[0].end,steam.date)
await assert.rejects(out.book(steam.id,expired,outside),/credit_unavailable/)
DB.prepare('UPDATE pth_cloud_entitlements SET end_date=NULL WHERE id=?').bind(expired).run()
DB.prepare('UPDATE pth_cloud_entitlement_periods SET end_date=NULL WHERE entitlement_id=?').bind(expired).run()
await assert.rejects(out.book(steam.id,expired,outside),/credit_unavailable/)
await assert.rejects(out.api('credits/reserve',{sessionId:steam.id,entitlementId:expired,requestKey:key()}),/credit_booking_unavailable/)
assert.equal(DB.prepare('SELECT end_date FROM pth_cloud_entitlements WHERE id=?').bind(expired).first().end_date,null)
assert.equal((await out.read()).bookings.length,0)
console.log('PASS calendar months, SGT, exclusive expiry, legacy null via both reservation paths, pricing')
clock('2026-12-10T04:00Z')
staff=(await request('review/redeem',{code:(await request('review/issue',{kind:'staff',actorId:'demo-manager'})).code})).cookie
await out.login()
const a=await newGuest()
const first=await a.add('One'),second=await a.add('Two','other')
await a.pay('four_class','failed')
assert.equal((await a.read()).passes.length,0)
const purchase=key(),receipt=(await a.pay('four_class','succeeded',purchase)).payment
const pass=receipt.entitlement_id
assert.equal((await a.pay('four_class','succeeded',purchase)).payment.entitlement_id,pass)
assert.equal((await a.read()).passes.length,1)
await assert.rejects(manager('refund',{paymentId:receipt.id}),/approval_required/)
const order=key()
await a.book(steam.id,pass,first,order)
const b=(await a.read()).bookings[0]
const change=(version,d)=>a.api('account/seat',{bookingId:b.id,version,...d})
await assert.rejects(change(1,{person:second}),/invalid_input/)
await assert.rejects(change(1,{person:outside,acceptTerms:true}),/change_unavailable/)
await assert.rejects(out.api('account/seat',{bookingId:b.id,version:1,person:outside,acceptTerms:true}),/change_unavailable/)
await change(1,{person:second,acceptTerms:true})
await assert.rejects(change(1,{person:second,acceptTerms:true}),/change_unavailable/)
await assert.rejects(change(2,{sessionId:fry.id}),/change_unavailable/)
await change(2,{sessionId:later.id})
await assert.rejects(change(3,{sessionId:steam.id}),/change_unavailable/)
await a.book(steam.id,pass,first,order)
const snap=await a.read()
assert.equal(snap.passes[0].balance,3)
assert.equal(snap.bookings.length,1)
assert.equal(snap.bookings[0].person,second)
assert.equal(snap.bookings[0].session_id,later.id)
assert.equal(snap.bookings[0].moved,true)
assert.equal(snap.bookings[0].credit_state,'held')
assert.equal(snap.bookings[0].passId,pass)
assert.equal(snap.bookings[0].version,3)
await a.api('account/cancel',{bookingId:b.id,version:3})
assert.equal((await a.read()).passes[0].balance,4)
assert.equal((await a.read()).payments.find(p=>p.id===receipt.id).status,'succeeded')
console.log('PASS failed checkout, retry, seat transfer, terms, scope, same-class reschedule once, stale replay, single hold and credit return with no refund')
const fresh=await newGuest()
const unused=(await fresh.pay()).payment
await assert.rejects(fresh.api('refund',{paymentId:unused.id,approvedException:true}),/forbidden/)
await assert.rejects(manager('refund',{paymentId:unused.id}),/approval_required/)
await manager('refund',{paymentId:unused.id,approvedException:true})
assert.equal((await fresh.read()).payments[0].status,'refunded')
const who=outside
async function household(tag,startDate){
 const actorId='demo-'+tag
 const {code}=await request('review/issue',{kind:'guest',actorId})
 const ck=(await request('review/redeem',{code})).cookie
 const api=(p,d)=>request('scoped/'+p,d,ck)
 const {entitlement:{id:pass}}=await manager('credits/issue',{product:'annual',ownerId:actorId,startDate,reference:'demo-pass-'+tag})
 const people=[]
 for(const name of ['A','B'])people.push((await api('family',{action:'add',kind:'helper',name})).id)
 DB.prepare('INSERT INTO pth_binding VALUES(?,?)').bind(pass,people[0]).run()
 const read=()=>api('account')
 const balance=async()=> (await read()).passes[0].balance
 const book=(i,...ids)=>api('family',{sessionId:five[i].id,k:key(),items:ids.map(person=>({person,pass}))})
 return {people,book,read,balance,api}
}
const split=await household('split','2026-09-01')
const [one,two]=split.people
assert.equal(await split.balance(),4)
await assert.rejects(split.book(1,who),/duplicate/)
await split.book(0,one,two);await split.book(1,one,two)
assert.equal(await split.balance(),0)
const rec=(await split.read()).bookings
for(const id of split.people)assert.equal(rec.filter(x=>x.person===id).length,2)
const cancel=rec.find(x=>x.person===two)
await split.api('account/cancel',{bookingId:cancel.id,version:cancel.version})
assert.equal(await split.balance(),1)
await assert.rejects(split.book(2,one,two),/credit_unavailable/)
assert.equal(await split.balance(),1)
await split.book(2,one)
assert.equal(await split.balance(),0)
const solo=await household('solo','2026-09-01')
for(let i=0;i<4;i++)await solo.book(i,solo.people[1])
assert.equal(await solo.balance(),0)
console.log('PASS legacy binding, other household denied, 2+2, partial cancellation back to shared pool, no partial booking, 4+0')
await a.book(fry.id,pass,first)
clock(fry.date+'T00:10:00+08:00')
await a.login();await out.login()
const near=(await a.read()).bookings.find(b=>b.session_id===fry.id)
assert.equal(near.clearNotice,false)
await assert.rejects(a.api('account/cancel',{bookingId:near.id,version:1}),/notice_review/)
assert.equal((await a.read()).passes[0].balance,3)
assert.equal((await out.read()).passes[0].balance,0)
console.log('PASS exception confirmation, near-start review with no mutation, legacy expiry')
