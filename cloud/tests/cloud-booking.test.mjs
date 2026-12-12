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
 return {status:r.status,data:await r.json()};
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
  assert(list.every(x=>x.status===201));assert.equal(list.filter(x=>x.data.booking.status==='requested').length,2);assert.equal(list.filter(x=>x.data.booking.status==='waitlisted').length,18);
  let roster=(await api(mf,'/api/roster?sessionId='+classId)).data;
  assert.equal(roster.session.occupied,2);assert.equal(roster.session.remaining,0);assert.equal(roster.session.waiting,18);
  const first=roster.bookings[0],oldest=roster.bookings.find(b=>b.status==='waitlisted');
  const replay=await api(mf,'/api/reserve',{sessionId:classId,learnerId:first.learner_id,requestKey:first.seq?list.find(x=>x.data.booking.id===first.id).data.booking.request_key:'never'});
  assert.equal(replay.status,200);assert.equal(replay.data.booking.id,first.id);assert.equal(replay.data.replayed,true);
  const duplicate=await api(mf,'/api/reserve',{sessionId:classId,learnerId:first.learner_id,requestKey:'demo-duplicate'});assert.equal(duplicate.status,409);assert.equal(duplicate.data.error,'duplicate_booking');
  const rejected=await api(mf,'/api/reserve',{sessionId:classId,learnerId:'not-a-demo',requestKey:'demo-invalid'});assert.equal(rejected.status,400);
  const closed=await api(mf,'/api/reserve',{sessionId:'2027-01-22-0930-chinese-pastry',learnerId:'demo-closed',requestKey:'demo-closed-request'});assert.equal(closed.status,409);assert.equal(closed.data.error,'not_open');
  const confirmation=await api(mf,'/api/status',{bookingId:first.id,target:'confirmed',version:1});assert.equal(confirmation.status,200);assert.equal(confirmation.data.booking.version,2);
  const stale=await api(mf,'/api/status',{bookingId:first.id,target:'cancelled',version:1});assert.equal(stale.status,409);assert.equal(stale.data.error,'stale_version');
  const cancellation=await api(mf,'/api/status',{bookingId:first.id,target:'cancelled',version:2});assert.equal(cancellation.status,200);assert.equal(cancellation.data.promoted[0].id,oldest.id);
  roster=(await api(mf,'/api/roster?sessionId='+classId)).data;assert.equal(roster.session.occupied,2);assert.equal(roster.session.waiting,17);assert.equal(roster.bookings.find(b=>b.id===oldest.id).status,'requested');
  assert.equal((await api(mf,'/api/roster?sessionId='+otherId)).data.bookings.length,0);
  assert.equal((await api(mf,'/api/seed',{})).status,200);assert.equal((await api(mf,'/api/overview')).data.bookings,20);
  const overview=(await api(mf,'/api/overview')).data;assert.equal(overview.audit,23);
  await mf.dispose();mf=start(folder);
  const restarted=(await api(mf,'/api/roster?sessionId='+classId)).data;
  assert.equal(restarted.bookings.length,20);assert.equal(restarted.session.occupied,2);assert.equal(restarted.session.waiting,17);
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
  assert.equal((await reserve(classId,'demo-owner','demo-no-eligibility')).status,409);
  await post('designate',{sessionId:classId,product:'four_class'});await post('designate',{sessionId:otherId,product:'four_class'});
  assert.equal((await reserve(classId,'demo-friend-unauthorized','demo-no-grant')).status,409);
  assert.equal((await post('authorize',{entitlementId:eid,ownerId:'demo-different',learnerId:'demo-friend-0'})).status,409);
  for(let i=0;i<10;i++)assert.equal((await post('authorize',{entitlementId:eid,ownerId:'demo-owner',learnerId:'demo-friend-'+i})).status,200);
  // Deliberately leave six local synthetic seats for four credits: the ledger, not seat capacity, is the bottleneck.
  const fixtureDb=await mf.getD1Database('DB');await fixtureDb.prepare("UPDATE pth_cloud_sessions SET capacity=3 WHERE status='open'").run();
  const concurrent=await Promise.all(Array.from({length:10},(_,i)=>reserve(i%2?otherId:classId,'demo-friend-'+i,'demo-credit-'+i)));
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
test('D1 annual dates: one class per anniversary month, no transfer, no expiry-day booking',async()=>{
 const folder=mkdtempSync(join(tmpdir(),'pth-annual-test-'));const mf=start(folder);
 try{
  await migrate(mf);await api(mf,'/api/seed',{});
  const post=(p,d)=>api(mf,'/api/credits/'+p,d);
  const issue=await post('issue',{product:'annual',ownerId:'demo-annual',reference:'demo-annual-ref',startDate:'2026-12-31'});
  assert.equal(issue.status,201);const e=issue.data.entitlement;assert.equal(e.periods.length,12);assert.equal(e.periods[1].start_date,'2027-01-31');assert.equal(e.periods[1].end_date,'2027-02-28');
  assert.equal((await post('authorize',{entitlementId:e.id,ownerId:'demo-annual',learnerId:'demo-friend'})).status,409);
  await post('designate',{sessionId:classId,product:'annual'});await post('designate',{sessionId:otherId,product:'annual'});
  const reserve=(sid,key,learner='demo-annual',entitlement=e.id)=>post('reserve',{sessionId:sid,learnerId:learner,requestKey:key,entitlementId:entitlement});
  assert.equal((await reserve(classId,'demo-annual-friend','demo-friend')).status,409);
  const pair=await Promise.all([reserve(classId,'demo-annual-a'),reserve(otherId,'demo-annual-b')]);assert.equal(pair.filter(r=>r.status===201).length,1);assert.equal(pair.filter(r=>r.status===409).length,1);
  const booked=pair.find(r=>r.status===201).data.booking;
  assert.equal((await api(mf,'/api/status',{bookingId:booked.id,target:'cancelled',version:1})).status,200);
  assert.equal((await reserve(booked.session_id===classId?otherId:classId,'demo-annual-rebook')).status,201);
  const expired=await post('issue',{product:'four_class',ownerId:'demo-expired',reference:'demo-expired-ref',startDate:'2027-01-01',endDate:'2027-01-29'});
  await post('designate',{sessionId:classId,product:'four_class'});
  assert.equal((await reserve(classId,'demo-expired-credit','demo-expired',expired.data.entitlement.id)).status,409);
  const s=(await api(mf,'/api/credits?entitlementId='+e.id)).data;assert.equal(s.periods[0].available,0);assert.equal(s.periods[1].available,1);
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
  const old=(await api(mf,'/api/roster?sessionId=demo-old-session')).data;assert.equal(old.bookings.length,1);assert.equal(old.bookings[0].id,'demo-old-booking');
  assert.equal((await api(mf,'/api/overview')).data.audit,1);
  assert.equal((await api(mf,'/api/status',{bookingId:'demo-old-booking',target:'cancelled',version:1})).status,200);
  assert.equal((await api(mf,'/api/overview')).data.audit,2);
 }finally{await mf.dispose();rmSync(folder,{recursive:true,force:true});}
});
