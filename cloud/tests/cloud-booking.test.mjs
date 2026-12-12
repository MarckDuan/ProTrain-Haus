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
