import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,readFileSync,readdirSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {Miniflare} from 'miniflare';
const root=resolve(import.meta.dirname,'..');
const origin='https://protrain-cloud-synthetic.test';
const classId='2027-01-29-0930-chinese-pastry';
const otherId='2027-01-15-0930-special-events';
function start(storage){
 return new Miniflare({modules:true,scriptPath:join(root,'dist/server/index.js'),compatibilityDate:'2026-07-30',d1Databases:{DB:'protrain-cloud-isolated'},d1Persist:storage});
}
async function migrate(mf){
 const db=await mf.getD1Database('DB');
 for(const file of readdirSync(join(root,'drizzle')).filter(x=>x.endsWith('.sql')).sort()){
  const statements=readFileSync(join(root,'drizzle',file),'utf8').split('--> statement-breakpoint').map(s=>s.trim()).filter(Boolean);
  await db.batch(statements.map(s=>db.prepare(s)));
 }
}
async function api(mf,path,data,opts={}){
 const headers={'oai-authenticated-user-id':'local-test-fixture-owner',...(data===undefined?{}:{'Content-Type':'application/json','Origin':origin}),...opts.headers};if(opts.anon)delete headers['oai-authenticated-user-id'];
 const r=await mf.dispatchFetch(origin+path,{method:data===undefined?'GET':'POST',headers,...(data===undefined?{}:{body:JSON.stringify(data)})});
 return {status:r.status,data:await r.json(),cookie:r.headers.get('set-cookie')?.split(';')[0],setCookie:r.headers.get('set-cookie')};
}
test('actual Miniflare D1: migrations, concurrent capacity, duplicate/idempotency, FIFO, audit, reopen persistence',async()=>{
 const folder=mkdtempSync(join(tmpdir(),'pth-d1-test-'));let mf=start(folder);
 try{
  await migrate(mf);
  let r=await api(mf,'/api/overview',undefined,{anon:true});assert.equal(r.status,401);
  r=await api(mf,'/api/seed',{}, {headers:{Origin:'https://unrelated.test'}});assert.equal(r.status,403);
  r=await api(mf,'/api/overview');assert.equal(r.data.sessions,0);
  r=await api(mf,'/api/seed',{});assert.equal(r.status,200);assert.equal(r.data.planned.count,151);assert.equal(r.data.open.length,2);
  const list=await Promise.all(Array.from({length:20},(_,i)=>api(mf,'/api/reserve',{sessionId:classId,learnerId:'demo-learner-'+i,requestKey:'demo-request-'+i})));
  assert(list.every(x=>x.status===201));assert.equal(list.filter(x=>x.data.booking.status==='requested').length,8);assert.equal(list.filter(x=>x.data.booking.status==='waitlisted').length,12);
  let roster=(await api(mf,'/api/roster?sessionId='+classId)).data;
  assert.equal(roster.session.occupied,8);assert.equal(roster.session.remaining,0);assert.equal(roster.session.waiting,12);
  const first=roster.bookings[0],oldest=roster.bookings.find(b=>b.status==='waitlisted');
  const replay=await api(mf,'/api/reserve',{sessionId:classId,learnerId:first.learner_id,requestKey:first.seq?list.find(x=>x.data.booking.id===first.id).data.booking.request_key:'never'});
  assert.equal(replay.status,200);assert.equal(replay.data.booking.id,first.id);assert.equal(replay.data.replayed,true);
  const duplicate=await api(mf,'/api/reserve',{sessionId:classId,learnerId:first.learner_id,requestKey:'demo-duplicate'});assert.equal(duplicate.status,409);assert.equal(duplicate.data.error,'duplicate_booking');
  const rejected=await api(mf,'/api/reserve',{sessionId:classId,learnerId:'not-a-demo',requestKey:'demo-invalid'});assert.equal(rejected.status,400);
  const closed=await api(mf,'/api/reserve',{sessionId:'2027-01-22-0930-chinese-pastry',learnerId:'demo-closed',requestKey:'demo-closed-request'});assert.equal(closed.status,409);assert.equal(closed.data.error,'not_open');
  const confirmation=await api(mf,'/api/status',{bookingId:first.id,target:'confirmed',version:1});assert.equal(confirmation.status,200);assert.equal(confirmation.data.booking.version,2);
  const stale=await api(mf,'/api/status',{bookingId:first.id,target:'cancelled',version:1});assert.equal(stale.status,409);assert.equal(stale.data.error,'stale_version');
  const cancellation=await api(mf,'/api/status',{bookingId:first.id,target:'cancelled',version:2});assert.equal(cancellation.status,200);assert.equal(cancellation.data.promoted[0].id,oldest.id);
  roster=(await api(mf,'/api/roster?sessionId='+classId)).data;assert.equal(roster.session.occupied,8);assert.equal(roster.session.waiting,11);assert.equal(roster.bookings.find(b=>b.id===oldest.id).status,'requested');
  assert.equal((await api(mf,'/api/roster?sessionId='+otherId)).data.bookings.length,0);
  assert.equal((await api(mf,'/api/seed',{})).status,200);assert.equal((await api(mf,'/api/overview')).data.bookings,20);
  const overview=(await api(mf,'/api/overview')).data;assert.equal(overview.audit,23);
  await mf.dispose();mf=start(folder);
  const restarted=(await api(mf,'/api/roster?sessionId='+classId)).data;
  assert.equal(restarted.bookings.length,20);assert.equal(restarted.session.occupied,8);assert.equal(restarted.session.waiting,11);
  assert.equal(restarted.bookings.find(b=>b.id===first.id).status,'cancelled');
 }finally{await mf.dispose();rmSync(folder,{recursive:true,force:true});}
});

test('D1 shared four-class credits: authorization, atomic seat+credit concurrency, cancel/redeem/review and restart',async()=>{
 const folder=mkdtempSync(join(tmpdir(),'pth-credit-test-'));let mf=start(folder);
 try{
  await migrate(mf);await api(mf,'/api/seed',{});
  const post=(path,data)=>api(mf,'/api/credits/'+path,data);
  const input={product:'four_class',ownerId:'demo-owner',reference:'demo-four-ref',startDate:'2027-01-01'};
  const issued=await post('issue',input);assert.equal(issued.status,201);const eid=issued.data.entitlement.id;
  const again=await post('issue',input);assert.equal(again.status,200);assert.equal(again.data.entitlement.id,eid);
  assert.equal((await post('issue',{...input,ownerId:'demo-different'})).status,409);
  const reserve=(sessionId,learnerId,requestKey)=>post('reserve',{sessionId,learnerId,requestKey,entitlementId:eid});
  assert.equal((await reserve(otherId,'demo-owner','demo-no-eligibility')).status,409);
  await post('designate',{sessionId:classId,product:'four_class'});assert.equal((await post('designate',{sessionId:otherId,product:'four_class'})).status,409);
  assert.equal((await reserve(classId,'demo-friend-unauthorized','demo-no-grant')).status,409);
  assert.equal((await post('authorize',{entitlementId:eid,ownerId:'demo-different',learnerId:'demo-friend-0'})).status,409);
  for(let i=0;i<10;i++)assert.equal((await post('authorize',{entitlementId:eid,ownerId:'demo-owner',learnerId:'demo-friend-'+i})).status,200);
  // Deliberately leave six local synthetic helper seats for four credits: the ledger, not seat capacity, is the bottleneck.
  const fixtureDb=await mf.getD1Database('DB');await fixtureDb.prepare("UPDATE pth_cloud_sessions SET capacity=6 WHERE programme='chinese-pastry' AND status='open'").run();
  const concurrent=await Promise.all(Array.from({length:10},(_,i)=>reserve(classId,'demo-friend-'+i,'demo-credit-'+i)));
  const accepted=concurrent.filter(r=>r.status===201);assert.equal(accepted.length,4);assert.equal(concurrent.filter(r=>r.status===409).length,6);
  assert.equal((await api(mf,'/api/overview')).data.bookings,4);
  let s=(await api(mf,'/api/credits?entitlementId='+eid)).data;assert.equal(s.available,0);assert.equal(s.periods[0].held,4);
  const a=accepted[0].data.booking,b=accepted[1].data.booking,c=accepted[2].data.booking;
  assert.equal((await reserve(a.session_id,a.learner_id,a.request_key)).status,200);
  assert.equal((await api(mf,'/api/reserve',{sessionId:a.session_id,learnerId:a.learner_id,requestKey:a.request_key})).status,409);
  assert.equal((await api(mf,'/api/status',{bookingId:a.id,target:'cancelled',version:1})).status,200);
  s=(await api(mf,'/api/credits?entitlementId='+eid)).data;assert.equal(s.available,1);assert.equal(s.periods[0].held,3);
  assert.equal((await api(mf,'/api/status',{bookingId:b.id,target:'confirmed',version:1})).status,200);
  assert.equal((await api(mf,'/api/status',{bookingId:b.id,target:'attended',version:2})).status,200);
  assert.equal((await api(mf,'/api/status',{bookingId:c.id,target:'confirmed',version:1})).status,200);
  assert.equal((await api(mf,'/api/status',{bookingId:c.id,target:'no_show',version:2})).status,200);
  s=(await api(mf,'/api/credits?entitlementId='+eid)).data;assert.equal(s.periods[0].redeemed,1);assert.equal(s.periods[0].review,1);assert.equal(s.available,1);
  assert.equal((await post('review',{bookingId:c.id,version:2,decision:'released'})).status,409);
  const reviewed=await Promise.all([post('review',{bookingId:c.id,version:3,decision:'released'}),post('review',{bookingId:c.id,version:3,decision:'redeemed'})]);
  assert.equal(reviewed.filter(x=>x.status===200).length,1);assert.equal(reviewed.filter(x=>x.status===409).length,1);
  const fresh=await mf.getD1Database('DB');const audit=await fresh.prepare("SELECT action,COUNT(*) AS n FROM pth_cloud_entitlement_audit WHERE entitlement_id=? GROUP BY action").bind(eid).all();
  assert.equal(audit.results.find(x=>x.action==='held').n,4);assert.equal(audit.results.find(x=>x.action==='no_show_review').n,1);
  const before=(await api(mf,'/api/credits?entitlementId='+eid)).data;
  await mf.dispose();mf=start(folder);s=(await api(mf,'/api/credits?entitlementId='+eid)).data;assert.deepEqual(s,before);
 }finally{await mf.dispose();rmSync(folder,{recursive:true,force:true});}
});
test('D1 annual anniversary dates, no direct annual spending outside household flow, exclusive package expiry',async()=>{
 const folder=mkdtempSync(join(tmpdir(),'pth-annual-test-'));const mf=start(folder);
 try{
  await migrate(mf);await api(mf,'/api/seed',{});
  const post=(p,d)=>api(mf,'/api/credits/'+p,d);
  const issue=await post('issue',{product:'annual',ownerId:'demo-annual',reference:'demo-annual-ref',startDate:'2026-12-31'});
  assert.equal(issue.status,201);const e=issue.data.entitlement;assert.equal(e.periods.length,12);assert.equal(e.periods[1].start_date,'2027-01-31');assert.equal(e.periods[1].end_date,'2027-02-28');
  assert.equal((await post('authorize',{entitlementId:e.id,ownerId:'demo-annual',learnerId:'demo-friend'})).status,409);
  await post('designate',{sessionId:classId,product:'annual'});assert.equal((await post('designate',{sessionId:otherId,product:'annual'})).status,409);
  const reserve=(sid,key,learner='demo-annual',entitlement=e.id)=>post('reserve',{sessionId:sid,learnerId:learner,requestKey:key,entitlementId:entitlement});
  assert.equal((await reserve(classId,'demo-annual-friend','demo-friend')).status,409);
  // Annual holds require a linked helper. See phase3-test.mjs for 2+2 and 4+0.
  assert.equal((await reserve(classId,'demo-annual-a')).status,409);
  const expired=await post('issue',{product:'four_class',ownerId:'demo-expired',reference:'demo-expired-ref',startDate:'2027-01-01',endDate:'2027-01-29'});
  await post('designate',{sessionId:classId,product:'four_class'});
  assert.equal((await reserve(classId,'demo-expired-credit','demo-expired',expired.data.entitlement.id)).status,409);
  const s=(await api(mf,'/api/credits?entitlementId='+e.id)).data;assert.equal(s.periods[0].available,1);assert.equal(s.periods[1].available,1);
 }finally{await mf.dispose();rmSync(folder,{recursive:true,force:true});}
});
test('D1 additive migration preserves pre-existing booking and audit records',async()=>{
 const folder=mkdtempSync(join(tmpdir(),'pth-upgrade-test-'));const mf=start(folder);
 try{
  const db=await mf.getD1Database('DB');
  const apply=async file=>db.batch(readFileSync(join(root,'drizzle',file),'utf8').split('--> statement-breakpoint').map(s=>s.trim()).filter(Boolean).map(s=>db.prepare(s)));
  await apply('0000_complex_umar.sql');
  await db.batch([
    db.prepare("INSERT INTO pth_cloud_sessions(id,date,start,end,programme,title_en,title_zh,status,capacity) VALUES('demo-old-session','2027-01-01','09:00','10:00','demo','Demo','测试','open',2)"),
    db.prepare("INSERT INTO pth_cloud_bookings(id,session_id,learner_id,request_key,status,last_mutation) VALUES('demo-old-booking','demo-old-session','demo-old-learner','demo-old-key','requested','demo-old-mutation')"),
    db.prepare("INSERT INTO pth_cloud_audit(mutation_id,booking_id,session_id,actor,action,to_status) VALUES('demo-old-mutation','demo-old-booking','demo-old-session','demo-guest','reserve','requested')")
  ]);
  await apply('0001_left_khan.sql');
  await apply('0002_vengeful_lethal_legion.sql');
  await apply('0003_wet_the_renegades.sql');
  await apply('0004_perpetual_the_anarchist.sql');
  await apply('0005_friendly_speed.sql');
  const old=(await api(mf,'/api/roster?sessionId=demo-old-session')).data;assert.equal(old.bookings.length,1);assert.equal(old.bookings[0].id,'demo-old-booking');
  assert.equal((await api(mf,'/api/overview')).data.audit,1);
  assert.equal((await api(mf,'/api/status',{bookingId:'demo-old-booking',target:'cancelled',version:1})).status,200);
  assert.equal((await api(mf,'/api/overview')).data.audit,2);
 }finally{await mf.dispose();rmSync(folder,{recursive:true,force:true});}
});

test('D1 named review sessions: one-time codes, scoped guest and centre staff operations, named audit and expiry',async()=>{
 const folder=mkdtempSync(join(tmpdir(),'pth-review-identity-'));let mf=start(folder);
 try{
  await migrate(mf);await api(mf,'/api/seed',{});
  const owner=(path,data)=>api(mf,path,data);
  const scoped=(cookie,path,data)=>api(mf,'/api/scoped/'+path,data,{headers:{Cookie:cookie}});
  const issue=(actorId,kind)=>owner('/api/review/issue',{actorId,kind});
  const redeem=code=>owner('/api/review/redeem',{code});
  assert.equal((await issue('demo-unknown-staff','staff')).status,400);
  const managerCode=await issue('demo-manager','staff');assert.equal(managerCode.status,201);
  const pair=await Promise.all([redeem(managerCode.data.code),redeem(managerCode.data.code)]);
  assert.equal(pair.filter(x=>x.status===200).length,1);
  const manager=pair.find(x=>x.status===200);assert(manager.cookie);assert(manager.setCookie.includes('HttpOnly'));assert(manager.setCookie.includes('Secure'));assert.equal(manager.data.actor.role,'manager');
  const guestCode=await scoped(manager.cookie,'issue-guest',{learnerId:'demo-customer-a'});assert.equal(guestCode.status,200);
  const guest=await redeem(guestCode.data.code);assert.equal(guest.status,200);assert.equal(guest.data.actor.id,'demo-customer-a');
  const otherCode=await scoped(manager.cookie,'issue-guest',{learnerId:'demo-customer-b'});
  const other=await redeem(otherCode.data.code);assert.equal(other.status,200);
  const teacherCode=await issue('demo-branch-instructor','staff'),teacher=await redeem(teacherCode.data.code);
  assert.equal(teacher.data.actor.centre_id,'demo-branch');
  assert.equal((await scoped(teacher.cookie,'roster?sessionId='+classId)).status,403);
  assert.equal((await scoped(teacher.cookie,'roster?sessionId='+otherId)).status,200);
  assert.equal((await api(mf,'/api/overview',undefined,{headers:{Cookie:teacher.cookie}})).status,403);
  assert.equal((await api(mf,'/api/scoped/me',undefined,{headers:{Cookie:teacher.cookie},anon:true})).status,401);
  const result=await scoped(guest.cookie,'reserve',{sessionId:otherId,employerConfirmed:true,requestKey:'demo-scope-book'});
  assert.equal(result.status,200);const b=result.data.booking;assert(!('learner_id' in b));assert.equal(b.status,'requested');
  const account=await scoped(guest.cookie,'account');assert.equal(account.data.bookings.length,1);
  assert.equal((await scoped(other.cookie,'account')).data.bookings.length,0);
  assert.equal((await scoped(guest.cookie,'roster?sessionId='+otherId)).status,403);
  assert.equal((await scoped(teacher.cookie,'status',{bookingId:b.id,target:'confirmed',version:1})).status,403);
  assert.equal((await scoped(manager.cookie,'status',{bookingId:b.id,target:'confirmed',version:1})).status,200);
  assert.equal((await scoped(teacher.cookie,'status',{bookingId:b.id,target:'attended',version:2})).status,200);
  const issued=await scoped(manager.cookie,'credits/issue',{product:'four_class',ownerId:'demo-customer-a',reference:'demo-scope-credit',startDate:'2027-01-01'});
  assert.equal(issued.status,200);const eid=issued.data.entitlement.id;
  assert.equal((await scoped(manager.cookie,'credits/designate',{sessionId:classId,product:'four_class'})).status,200);
  assert.equal((await scoped(other.cookie,'credits?entitlementId='+eid)).status,403);
  assert.equal((await scoped(teacher.cookie,'credits?entitlementId='+eid)).status,403);
  assert.equal((await scoped(guest.cookie,'credits/authorize',{entitlementId:eid,learnerId:'demo-customer-b'})).status,200);
  const shared=await scoped(other.cookie,'credits?entitlementId='+eid);assert.equal(shared.status,200);assert(!('owner_id' in shared.data));assert(!('reference' in shared.data));assert(!('authorized_learners' in shared.data));
  const booked=await scoped(other.cookie,'credits/reserve',{sessionId:classId,entitlementId:eid,requestKey:'demo-scope-credit-reservation'});assert.equal(booked.status,200);assert.equal(booked.data.entitlement.available,3);
  assert.equal((await scoped(manager.cookie,'status',{bookingId:booked.data.booking.id,target:'confirmed',version:1})).status,200);
  assert.equal((await scoped(teacher.cookie,'status',{bookingId:booked.data.booking.id,target:'attended',version:2})).status,403);
  const db=await mf.getD1Database('DB');
  const audit=await db.prepare('SELECT actor,action FROM pth_cloud_audit ORDER BY seq').all();
  assert(audit.results.some(x=>x.actor==='demo-customer-a'&&x.action==='reserve'));
  assert(audit.results.some(x=>x.actor==='demo-branch-instructor'&&x.action==='change_status'));
  const ca=await db.prepare("SELECT actor FROM pth_cloud_entitlement_audit WHERE action='held'").all();assert.equal(ca.results[0].actor,'demo-customer-b');
  // Local fixture advances the stored expiry to exercise normal expired-session handling.
  await db.prepare("UPDATE pth_cloud_review_sessions SET expires_at=0 WHERE actor_id='demo-customer-b'").run();
  assert.equal((await scoped(other.cookie,'account')).status,401);
  const ended=await api(mf,'/api/review/logout',{}, {headers:{Cookie:guest.cookie}});assert.equal(ended.status,200);assert(ended.setCookie.includes('Max-Age=0'));
  assert.equal((await scoped(guest.cookie,'account')).status,401);
  const expired=await issue('demo-customer-expired','guest');await db.prepare("UPDATE pth_cloud_review_codes SET expires_at=0 WHERE actor_id='demo-customer-expired'").run();
  assert.equal((await redeem(expired.data.code)).status,401);
  const persisted=manager.cookie;await mf.dispose();mf=start(folder);
  assert.equal((await scoped(persisted,'me')).data.id,'demo-manager');
 }finally{await mf.dispose();rmSync(folder,{recursive:true,force:true});}
});

test('D1 simulated checkout/refund and reminder outbox: atomic purchase, scope, concurrency, expiry boundary and restart',async()=>{
 const folder=mkdtempSync(join(tmpdir(),'pth-finance-'));let mf=start(folder);
 try{
  await migrate(mf);await api(mf,'/api/seed',{});
  const login=async(actorId,kind)=>{const code=(await api(mf,'/api/review/issue',{actorId,kind})).data.code;return (await api(mf,'/api/review/redeem',{code})).cookie;};
  const guest=await login('demo-finance-guest','guest'),other=await login('demo-finance-other','guest'),manager=await login('demo-manager','staff'),teacher=await login('demo-branch-instructor','staff');
  const scoped=(cookie,path,data)=>api(mf,'/api/scoped/'+path,data,{headers:{Cookie:cookie}});
  const booking=(await scoped(guest,'reserve',{sessionId:classId,requestKey:'finance-book'})).data.booking;
  const pay=(cookie,product,key,outcome='succeeded',bookingId=null)=>scoped(cookie,'checkout',{product,requestKey:key,outcome,bookingId});
  assert.equal((await pay(other,'single','wrong','succeeded',booking.id)).status,409);
  assert.equal((await scoped(guest,'checkout',{product:'single',bookingId:booking.id,requestKey:'bad',outcome:'succeeded',amountCents:1})).status,400);
  const failed=await pay(guest,'single','finance-fail','failed',booking.id);assert.equal(failed.data.payment.status,'failed');assert.equal(failed.data.payment.amount_cents,15800);
  const pair=await Promise.all([pay(guest,'single','finance-success','succeeded',booking.id),pay(guest,'single','finance-success','succeeded',booking.id)]);
  assert(pair.every(r=>r.status===200));assert.equal(pair[0].data.payment.id,pair[1].data.payment.id);assert.equal(pair.filter(r=>!r.data.replayed).length,1);
  const receipt=pair[0].data.payment.id;
  assert.equal((await pay(guest,'single','finance-another','succeeded',booking.id)).status,409);
  assert.equal((await scoped(manager,'refund',{approvedException:true,paymentId:receipt})).status,409);
  assert.equal((await scoped(guest,'refund',{paymentId:receipt})).status,403);
  assert.equal((await scoped(teacher,'payments')).status,403);
  assert.equal((await scoped(other,'account')).data.payments.length,0);
  assert.equal((await scoped(manager,'status',{bookingId:booking.id,target:'confirmed',version:1})).status,200);
  const prepare=reference=>scoped(manager,'reminders/prepare',{sessionId:classId,reference});
  assert.equal((await prepare('2027-01-28T09:29')).data.prepared,0);
  assert.equal((await prepare('2027-01-29T09:30')).data.prepared,0);
  assert.equal((await prepare('2027-02-30T09:30')).status,400);
  assert.equal((await prepare('2027-01-28T09:30')).data.prepared,1);
  assert.equal((await prepare('2027-01-28T09:31')).data.prepared,0);
  assert.equal((await scoped(guest,'account')).data.outbox.length,2);
  assert.equal((await scoped(teacher,'reminders?sessionId='+classId)).status,403);
  await scoped(manager,'status',{bookingId:booking.id,target:'cancelled',version:2});
  const refund=await scoped(manager,'refund',{approvedException:true,paymentId:receipt});assert.equal(refund.data.payment.status,'refunded');
  assert.equal((await scoped(manager,'refund',{approvedException:true,paymentId:receipt})).data.replayed,true);
  const out=(await scoped(guest,'account')).data.outbox;assert.deepEqual(out.map(o=>o.state),['withdrawn','withdrawn','prepared']);
  const packageFail=await pay(guest,'four_class','finance-package-failed','failed');assert.equal(packageFail.data.payment.entitlement_id,null);assert.equal((await scoped(guest,'account')).data.entitlements.length,0);
  const purchase=await Promise.all([pay(guest,'four_class','finance-four-a'),pay(guest,'four_class','finance-four-b')]);
  assert.equal(purchase.filter(r=>r.status===200).length,1);assert.equal(purchase.filter(r=>r.status===409).length,1);
  const four=purchase.find(r=>r.status===200).data.payment;assert.equal(four.amount_cents,56800);
  assert.equal((await scoped(guest,'account')).data.entitlements[0].available,4);
  const annual=(await pay(guest,'annual','finance-annual')).data.payment;assert.equal(annual.amount_cents,99800);
  assert.equal((await scoped(guest,'account')).data.entitlements.find(e=>e.product==='annual').periods.length,12);
  await scoped(manager,'credits/designate',{sessionId:classId,product:'four_class'});
  const credit=(await scoped(guest,'credits/reserve',{sessionId:classId,entitlementId:four.entitlement_id,requestKey:'finance-credit'})).data.booking;
  assert.equal((await scoped(manager,'refund',{approvedException:true,paymentId:four.id})).status,409);
  await scoped(manager,'status',{bookingId:credit.id,target:'cancelled',version:1});
  assert.equal((await scoped(manager,'refund',{approvedException:true,paymentId:four.id})).status,200);
  const account=(await scoped(guest,'account')).data;assert.equal(account.entitlements.find(e=>e.id===four.entitlement_id).available,0);
  assert.equal((await scoped(guest,'credits/reserve',{sessionId:classId,entitlementId:four.entitlement_id,requestKey:'finance-revoked'})).status,409);
  assert.equal((await scoped(manager,'refund',{approvedException:true,paymentId:annual.id})).status,200);
  const otherPurchase=(await pay(other,'four_class','finance-other-four')).data.payment;
  const race=await Promise.all([scoped(manager,'refund',{approvedException:true,paymentId:otherPurchase.id}),scoped(other,'credits/reserve',{sessionId:classId,entitlementId:otherPurchase.entitlement_id,requestKey:'refund-race-hold'})]);
  assert.equal(race.filter(r=>r.status===200).length,1);
  assert.equal(race.filter(r=>r.status===409).length,1);
  const db=await mf.getD1Database('DB');
  assert.equal((await db.prepare("SELECT COUNT(*) AS n FROM pth_cloud_payment_refunds").first()).n,3+(race[0].status===200?1:0));
  assert.equal((await db.prepare("SELECT COUNT(*) AS n FROM pth_cloud_entitlements WHERE status='refunded'").first()).n,2+(race[0].status===200?1:0));
  await mf.dispose();mf=start(folder);
  const again=(await scoped(guest,'account')).data;
  assert.equal(again.payments.filter(p=>p.status==='refunded').length,3);
  assert.equal(again.entitlements.filter(e=>e.status==='refunded').length,2);
  assert.equal(again.outbox.length,4);
 }finally{await mf.dispose();rmSync(folder,{recursive:true,force:true});}
});

test('D1 annual member activities and reviewed attendance certificates: atomic registration, refund, role and revocation',async()=>{
 const folder=mkdtempSync(join(tmpdir(),'pth-member-cert-'));let mf=start(folder);
 try{
  await migrate(mf);await api(mf,'/api/seed',{});
  const login=async(actorId,kind)=>{const code=(await api(mf,'/api/review/issue',{actorId,kind})).data.code;return (await api(mf,'/api/review/redeem',{code})).cookie;};
  const guest=await login('demo-event-guest','guest'),other=await login('demo-event-other','guest'),nonmember=await login('demo-event-nonmember','guest'),expired=await login('demo-event-expired','guest'),manager=await login('demo-manager','staff'),teacher=await login('demo-branch-instructor','staff');
  const scoped=(cookie,path,data)=>api(mf,'/api/scoped/'+path,data,{headers:{Cookie:cookie}});
  const event='2027-01-13-0930-special-events';
  assert.equal((await scoped(teacher,'activities/open',{})).status,403);
  assert.equal((await scoped(manager,'activities/open',{})).data.session.id,event);
  assert.equal((await scoped(manager,'activities/open',{})).data.replayed,true);
  assert.equal((await scoped(manager,'credits/designate',{sessionId:event,product:'annual'})).status,409);
  assert.equal((await scoped(manager,'certificates/configure',{sessionId:event,enabled:true})).status,409);
  const buy=async(cookie,key)=> (await scoped(cookie,'checkout',{product:'annual',outcome:'succeeded',requestKey:key})).data.payment;
  const raceMember=await login('demo-event-race','guest'),racePayment=await buy(raceMember,'event-race-pay');
  const race=await Promise.all([scoped(manager,'refund',{approvedException:true,paymentId:racePayment.id}),scoped(raceMember,'activities/register',{sessionId:event,requestKey:'event-race-reg'})]);
  assert.equal(race.filter(r=>r.status===200).length,1);assert.equal(race.filter(r=>r.status===409).length,1);
  if(race[1].status===200){await scoped(manager,'status',{bookingId:race[1].data.booking.id,target:'cancelled',version:1});assert.equal((await scoped(manager,'refund',{approvedException:true,paymentId:racePayment.id})).status,200);}
  const a=await buy(guest,'event-annual-a'),b=await buy(other,'event-annual-b');
  await scoped(manager,'credits/issue',{product:'annual',ownerId:'demo-event-expired',reference:'demo-event-expired',startDate:'2025-01-01'});
  const reg=(cookie,key)=>scoped(cookie,'activities/register',{sessionId:event,requestKey:key});
  assert.equal((await reg(nonmember,'event-no-member')).status,409);
  assert.equal((await reg(expired,'event-expired')).status,409);
  const four=(await scoped(nonmember,'checkout',{product:'four_class',outcome:'succeeded',requestKey:'event-four'})).data.payment;
  assert.equal((await reg(nonmember,'event-four-no')).status,409);
  assert.equal((await scoped(nonmember,'reserve',{sessionId:event,requestKey:'event-ordinary'})).status,409);
  assert.equal((await scoped(guest,'credits/reserve',{sessionId:event,entitlementId:a.entitlement_id,requestKey:'event-credit'})).status,409);
  const pair=await Promise.all([reg(guest,'event-a'),reg(other,'event-b')]);assert.equal(pair.filter(r=>r.status===200).length,1);assert.equal(pair.filter(r=>r.status===409).length,1);
  const winner=pair[0].status===200?guest:other,loser=winner===guest?other:guest,payment=winner===guest?a:b,key=winner===guest?'event-a':'event-b',booking=pair.find(r=>r.status===200).data.booking;
  assert.equal((await reg(winner,key)).data.replayed,true);
  assert.equal((await scoped(winner,'reserve',{sessionId:event,requestKey:key})).status,409);
  assert.equal((await scoped(winner,'account')).data.entitlements[0].available,12);
  assert.equal((await scoped(winner,'account')).data.bookings[0].member_activity,true);
  assert.equal((await scoped(winner,'checkout',{product:'single',bookingId:booking.id,outcome:'succeeded',requestKey:'event-pay'})).status,409);
  assert.equal((await scoped(manager,'refund',{approvedException:true,paymentId:payment.id})).status,409);
  assert.equal((await scoped(teacher,'roster?sessionId='+event)).status,403);
  await scoped(manager,'status',{bookingId:booking.id,target:'cancelled',version:1});
  assert.equal((await scoped(manager,'refund',{approvedException:true,paymentId:payment.id})).status,200);
  assert.equal((await reg(winner,'event-refunded')).status,409);
  const next=(await reg(loser,'event-next')).data.booking;
  assert(next);await scoped(manager,'status',{bookingId:next.id,target:'confirmed',version:1});await scoped(manager,'status',{bookingId:next.id,target:'attended',version:2});
  assert.equal((await scoped(manager,'certificates/issue',{bookingId:next.id,reviewed:true})).status,409);
  assert.equal((await scoped(manager,'refund',{approvedException:true,paymentId:(loser===guest?a:b).id})).status,409);
  // Ordinary attendance cannot issue until eligible and explicitly reviewed.
  const ordinary=(await scoped(nonmember,'reserve',{sessionId:classId,requestKey:'cert-regular'})).data.booking;
  assert.equal((await scoped(manager,'certificates/issue',{bookingId:ordinary.id,reviewed:true})).status,409);
  assert.equal((await scoped(teacher,'certificates/configure',{sessionId:classId,enabled:true})).status,403);
  assert.equal((await scoped(manager,'certificates/configure',{sessionId:classId,enabled:true})).status,200);
  await scoped(manager,'status',{bookingId:ordinary.id,target:'confirmed',version:1});
  assert.equal((await scoped(manager,'certificates/issue',{bookingId:ordinary.id,reviewed:true})).status,409);
  await scoped(manager,'status',{bookingId:ordinary.id,target:'attended',version:2});
  assert.equal((await scoped(manager,'certificates/issue',{bookingId:ordinary.id,reviewed:false})).status,400);
  assert.equal((await scoped(teacher,'certificates/issue',{bookingId:ordinary.id,reviewed:true})).status,403);
  const issues=await Promise.all([scoped(manager,'certificates/issue',{bookingId:ordinary.id,reviewed:true}),scoped(manager,'certificates/issue',{bookingId:ordinary.id,reviewed:true})]);
  assert(issues.every(r=>r.status===200));const cert=issues[0].data.certificate;assert.equal(cert.code,issues[1].data.certificate.code);
  assert.equal((await scoped(guest,'account')).data.certificates.length,0);
  assert.equal((await scoped(nonmember,'account')).data.certificates[0].code,cert.code);
  const verify=code=>scoped(other,'certificates/verify',{code});
  const valid=await verify(cert.code);assert.equal(valid.data.status,'verified');assert.deepEqual(Object.keys(valid.data).sort(),['date','issued_at','record_type','status','title_en','title_zh'].sort());
  assert.deepEqual((await verify('PTH-TEST-'+'A'.repeat(32))).data,{status:'not_found'});
  assert.equal((await scoped(manager,'certificates/configure',{sessionId:classId,enabled:false})).status,200);
  assert.equal((await verify(cert.code)).data.status,'verified');
  assert.equal((await scoped(manager,'certificates/revoke',{bookingId:ordinary.id,reviewed:true})).data.certificate.status,'revoked');
  assert.equal((await scoped(manager,'certificates/revoke',{bookingId:ordinary.id,reviewed:true})).data.replayed,true);
  assert.deepEqual((await verify(cert.code)).data,{status:'revoked'});
  assert.equal((await scoped(manager,'certificates/issue',{bookingId:ordinary.id,reviewed:true})).status,409);
  await mf.dispose();mf=start(folder);
  assert.deepEqual((await verify(cert.code)).data,{status:'revoked'});
  assert.equal((await scoped(loser,'account')).data.entitlements[0].available,12);
 }finally{await mf.dispose();rmSync(folder,{recursive:true,force:true});}
});

test('D1 registered centres and fixed staff: draft version, publish, capacity, centre role and persistence',async()=>{
 const folder=mkdtempSync(join(tmpdir(),'pth-centres-'));let mf=start(folder);
 try{
  await migrate(mf);await api(mf,'/api/seed',{});
  const login=async(actorId,kind)=>{const response=await api(mf,'/api/review/issue',{actorId,kind});assert.equal(response.status,201);return (await api(mf,'/api/review/redeem',{code:response.data.code})).cookie;};
  const manager=await login('demo-manager','staff'),main=await login('demo-main-instructor','staff'),branch=await login('demo-branch-instructor','staff'),guest=await login('demo-centre-guest','guest');
  const scoped=(cookie,path,data)=>api(mf,'/api/scoped/'+path,data,{headers:{Cookie:cookie}});
  const draft='2027-01-22-0930-chinese-pastry';
  assert.equal((await scoped(manager,'centres')).data.centres.length,2);
  assert.equal((await scoped(branch,'centres')).status,403);
  assert.equal((await scoped(guest,'centres/register',{})).status,403);
  assert.equal((await api(mf,'/api/review/issue',{actorId:'demo-satellite-instructor',kind:'staff'})).status,400);
  assert.equal((await api(mf,'/api/review/issue',{actorId:'demo-satellite-instructor',kind:'guest'})).status,400);
  assert.equal((await scoped(manager,'centres/register',{})).data.directory.centres.length,3);
  assert.equal((await scoped(manager,'centres/register',{})).data.replayed,true);
  const satellite=await login('demo-satellite-instructor','staff');
  assert.equal((await scoped(satellite,'me')).data.centre_id,'demo-satellite');
  const cfg=(cookie,sessionId,centreId,capacity,version,publish)=>scoped(cookie,'centres/schedule',{sessionId,centreId,capacity,version,publish});
  assert.equal((await cfg(branch,draft,'demo-branch',2,1,false)).status,403);
  assert.equal((await cfg(manager,draft,'demo-missing',2,1,false)).status,409);
  assert.equal((await cfg(manager,draft,'demo-branch',0,1,false)).status,400);
  assert.equal((await cfg(manager,classId,'demo-branch',2,1,false)).status,409);
  assert.equal((await cfg(manager,'2027-01-13-0930-special-events','demo-branch',2,1,true)).status,409);
  const saved=await cfg(manager,draft,'demo-branch',3,1,false);assert.equal(saved.status,200);assert.equal(saved.data.session.schedule_version,2);
  assert.equal((await cfg(manager,draft,'demo-main',1,1,true)).status,409);
  const race=await Promise.all([cfg(manager,draft,'demo-satellite',1,2,true),cfg(manager,draft,'demo-satellite',1,2,true)]);
  assert.equal(race.filter(r=>r.status===200).length,1);assert.equal(race.filter(r=>r.status===409).length,1);
  const published=(await scoped(guest,'calendar')).data.sessions.find(s=>s.id===draft);
  assert.equal(published.centre_name_en,'Satellite centre');assert.equal(published.status,'open');assert.equal(published.capacity,1);
  assert.equal(published.test_checkout_enabled,0);
  assert(!((await scoped(main,'calendar')).data.sessions.some(s=>s.id===draft)));
  assert(!((await scoped(branch,'calendar')).data.sessions.some(s=>s.id===draft)));
  assert((await scoped(satellite,'calendar')).data.sessions.some(s=>s.id===draft));
  const b=(await scoped(guest,'reserve',{sessionId:draft,requestKey:'centre-guest-book'})).data.booking;
  const other=await login('demo-centre-other','guest');
  const waiting=(await scoped(other,'reserve',{sessionId:draft,requestKey:'centre-wait-book'})).data.booking;
  assert.equal(waiting.status,'waitlisted');
  assert.equal((await cfg(manager,draft,'demo-main',3,3,true)).status,409);
  assert.equal((await scoped(main,'roster?sessionId='+draft)).status,403);
  assert.equal((await scoped(satellite,'roster?sessionId='+draft)).data.bookings.length,2);
  assert.equal((await scoped(satellite,'status',{bookingId:b.id,target:'confirmed',version:1})).status,403);
  await scoped(manager,'status',{bookingId:b.id,target:'confirmed',version:1});
  assert.equal((await scoped(branch,'status',{bookingId:b.id,target:'attended',version:2})).status,403);
  assert.equal((await scoped(satellite,'status',{bookingId:b.id,target:'attended',version:2})).status,200);
  await api(mf,'/api/seed',{});
  const dir=(await scoped(manager,'centres')).data;
  assert.equal(dir.audit.length,2);assert.equal(dir.audit[0].actor,'demo-manager');
  assert.equal(dir.centres.find(c=>c.id==='demo-satellite').opened,1);
  assert.equal(dir.centres.find(c=>c.id==='demo-satellite').occupied,1);
  await mf.dispose();mf=start(folder);
  assert.equal((await scoped(satellite,'roster?sessionId='+draft)).data.bookings[0].status,'attended');
  assert.equal((await scoped(manager,'centres')).data.audit.length,2);
 }finally{await mf.dispose();rmSync(folder,{recursive:true,force:true});}
});

test('D1 brand delivery is authenticated and read-only calendar metadata stays separate from scoped operations',async()=>{
 const folder=mkdtempSync(join(tmpdir(),'pth-brand-'));const mf=start(folder);
 try{
  await migrate(mf);
  const header={'oai-authenticated-user-id':'local-test-fixture-owner'};
  const get=(path,auth=true)=>mf.dispatchFetch(origin+path,{headers:auth?header:{},redirect:'manual'});
  assert.equal((await get('/',false)).status,401);
  const home=await get('/');assert.equal(home.status,200);assert.equal(home.headers.get('x-robots-tag'),'noindex, nofollow');assert.match(await home.text(),/cloud-staging-bar/);
  const calendar=await get('/calendar/');const html=await calendar.text();assert.match(html,/brand\/calendar\.js/);assert(!html.includes('booking-dialog'));assert(!html.includes('/preview/account/'));
  const old=await get('/preview/account/');assert.equal(old.status,302);assert.equal(old.headers.get('location'),'/classes/?view=account');
  assert.equal((await get('/api/review/calendar',false)).status,401);
  const before=(await api(mf,'/api/review/calendar')).data;assert.equal(before.sessions.length,0);
  assert.equal((await api(mf,'/api/overview')).data.sessions,0);
  await api(mf,'/api/seed',{});
  const meta=(await api(mf,'/api/review/calendar')).data.sessions;
  assert.equal(meta.length,151);assert.equal(meta.find(x=>x.id===classId).remaining,8);
  assert.deepEqual(Object.keys(meta.find(x=>x.id===classId)).sort(),['id','status','capacity','centre_name_en','centre_name_zh','member_activity','remaining'].sort());
  assert.equal((await api(mf,'/api/scoped/account')).status,401);
  const booking=await api(mf,'/api/reserve',{sessionId:classId,learnerId:'demo-brand-booking',requestKey:'brand-reservation'});
  assert.equal(booking.status,201);
  assert.equal((await api(mf,'/api/review/calendar')).data.sessions.find(x=>x.id===classId).remaining,7);
  const image=await get('/images/categories/01-home-beauty-wellness-hero.png');assert.equal(image.status,200);assert.equal(image.headers.get('content-type'),'image/webp');assert((await image.arrayBuffer()).byteLength>1000);
 }finally{await mf.dispose();rmSync(folder,{recursive:true,force:true});}
});

test('D1 customer catalogue reads only published class data; no setup write or customer identity input',async()=>{
 const folder=mkdtempSync(join(tmpdir(),'pth-customer-test-'));const mf=start(folder);
 try{
  await migrate(mf);
  const catalogue='/api/customer/classes',session='/api/customer/session';
  assert.equal((await api(mf,catalogue,undefined,{anon:true})).status,401);
  assert.equal((await api(mf,session,{}, {anon:true})).status,401);
  assert.deepEqual((await api(mf,catalogue)).data.sessions,[]);
  assert.equal((await api(mf,'/api/overview')).data.sessions,0);
  assert.equal((await api(mf,session,{}, {headers:{Origin:'https://unrelated.test'}})).status,403);
  assert.equal((await api(mf,session,{actorId:'demo-manager'})).status,400);
  const setup='/api/review/customer-setup';
  assert.equal((await api(mf,setup,{}, {anon:true})).status,401);
  assert.equal((await api(mf,setup,{}, {headers:{Origin:'https://unrelated.test'}})).status,403);
  assert.equal((await api(mf,setup,{actorId:'demo-manager'})).status,400);
  assert.deepEqual((await api(mf,setup,{})).data,{prepared:true});
  assert.deepEqual((await api(mf,setup,{})).data,{prepared:true});
  const shown=(await api(mf,catalogue)).data.sessions;
  assert.equal(shown.length,2);
  const first=shown.find(s=>s.id===classId);
  assert.equal(first.remaining,8);
  assert.equal(first.price,'S$158');
  assert.deepEqual([...first.creditProducts].sort(),['annual','four_class']);
  assert.equal(first.image,'/images/courses/topics/chinese-pastry-dim-sum.webp');
  assert.deepEqual(Object.keys(first).sort(),['id','date','start','end','titleEn','titleZh','centre','remaining','image','price','checkoutEnabled','creditProducts','activity','employersOnly'].sort());
  const staffCode=(await api(mf,'/api/review/issue',{actorId:'demo-manager',kind:'staff'})).data.code;
  const staff=(await api(mf,'/api/review/redeem',{code:staffCode})).cookie;
  assert.equal((await api(mf,session,{}, {headers:{Cookie:staff}})).data.error,'staff_session_active');
  assert.equal((await api(mf,setup,{}, {headers:{Cookie:staff}})).data.error,'end_review_first');
  const guest=await api(mf,session,{});
  assert.deepEqual(guest.data,{ready:true});
  assert.match(guest.setCookie,/HttpOnly/i);
  assert.match(guest.setCookie,/SameSite=Strict/i);
  const headers={Cookie:guest.cookie};
  assert.equal((await api(mf,session,{}, {headers})).cookie,undefined);
  assert.equal((await api(mf,'/api/scoped/me',undefined,{headers})).data.role,'guest');
  assert.equal((await api(mf,'/api/scoped/roster?sessionId='+classId,undefined,{headers})).status,403);
  const booking=(await api(mf,'/api/scoped/reserve',{sessionId:classId,requestKey:'demo-customer-catalogue-test'},{headers})).data.booking;
  assert.equal(booking.status,'requested');
  assert.equal((await api(mf,catalogue)).data.sessions.find(s=>s.id===classId).remaining,7);
  assert.equal((await api(mf,'/api/scoped/account',undefined,{headers})).data.bookings[0].id,booking.id);
 }finally{await mf.dispose();rmSync(folder,{recursive:true,force:true});}
});

test('customer cancellation is owner-scoped, versioned, and atomically releases an attached credit',async()=>{
 const folder=mkdtempSync(join(tmpdir(),'pth-customer-cancel-'));const mf=start(folder);
 try{
  await migrate(mf);await api(mf,'/api/seed',{});
  const owner='demo-customer-cancel-owner';
  const issued=await api(mf,'/api/credits/issue',{ownerId:owner,product:'four_class',reference:'demo-cancel-product',startDate:'2027-01-01'});
  const credit=issued.data.entitlement.id;
  await api(mf,'/api/credits/designate',{sessionId:classId,product:'four_class'});
  const guest=async id=>{
   const {data:{code}}=await api(mf,'/api/review/issue',{actorId:id,kind:'guest'});
   return {headers:{Cookie:(await api(mf,'/api/review/redeem',{code})).cookie}};
  };
  const customer=await guest(owner),unrelated=await guest('demo-unrelated');
  const r=await api(mf,'/api/scoped/credits/reserve',{sessionId:classId,entitlementId:credit,requestKey:'demo-cancel-credit-hold'},customer);
  const booking=r.data.booking;
  assert.equal(r.data.entitlement.available,3);
  const path='/api/scoped/account/cancel',payload={bookingId:booking.id,version:booking.version};
  assert.equal((await api(mf,path,payload,unrelated)).status,404);
  assert.equal((await api(mf,path,{...payload,target:'attended'},customer)).status,400);
  assert.equal((await api(mf,path,{...payload,version:booking.version+1},customer)).data.error,'stale_version');
  assert.equal((await api(mf,'/api/scoped/account',undefined,customer)).data.entitlements[0].available,3);
  const cancel=await api(mf,path,payload,customer);
  assert.equal(cancel.data.booking.status,'cancelled');
  assert.deepEqual(Object.keys(cancel.data),['booking']);
  const account=(await api(mf,'/api/scoped/account',undefined,customer)).data;
  assert.equal(account.bookings[0].credit_state,'released');
  assert.equal(account.entitlements[0].available,4);
  assert.equal(account.entitlements[0].periods[0].held,0);
  assert.equal((await api(mf,path,payload,customer)).status,409);
  assert.equal((await api(mf,'/api/customer/classes')).data.sessions.find(s=>s.id===classId).remaining,8);
 }finally{await mf.dispose();rmSync(folder,{recursive:true,force:true});}
});
