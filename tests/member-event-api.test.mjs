import {test} from 'node:test';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {mkdtempSync,rmSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {randomBytes} from 'node:crypto';
test('member activity HTTP registration: two eligible members, one seat, one receipt; no credit deducted',async()=>{
 const folder=mkdtempSync(join(tmpdir(),'protrain-event-api-')),token=randomBytes(24).toString('hex');
 const child=spawn(process.execPath,['server/staging-server.mjs'],{env:{...process.env,PORT:'0',PROTRAIN_STAGING_DB:join(folder,'test.sqlite'),PROTRAIN_STAGING_STAFF_TOKEN:token},stdio:['ignore','pipe','pipe']});
 try{
  const port=await new Promise((resolve,reject)=>{let output='';const timer=setTimeout(()=>reject(Error('start timeout')),10000);child.stdout.on('data',b=>{output+=b;const m=output.match(/127\.0\.0\.1:(\d+)/);if(m){clearTimeout(timer);resolve(m[1]);}});child.once('exit',code=>{clearTimeout(timer);reject(Error('exited '+code));});});
  const base='http://127.0.0.1:'+port+'/api/staging';
  const req=async(path,method='GET',body,credential)=>{const r=await fetch(base+path,{method,headers:{...(body?{'Content-Type':'application/json'}:{}),...(credential?{Authorization:'Bearer '+credential}:{})},...(body?{body:JSON.stringify(body)}:{})});return {status:r.status,data:await r.json()};};
  const sessionId=(await req('/sessions')).data.sessions[0].id,id=encodeURIComponent(sessionId);
  assert.equal((await req('/staff/sessions/'+id+'/member-event','PATCH',{enabled:true},token)).status,200);
  assert.equal((await req('/staff/sessions/'+id+'/open','POST',{capacity:1},token)).status,200);
  const ids=['demo-a','demo-b'];
  const plans=await Promise.all(ids.map(ownerId=>req('/staff/entitlements','POST',{product:'annual',ownerId,startDate:'2027-01-01',reference:'demo-pay-'+ownerId},token)));assert(plans.every(p=>p.status===201));
  const access=await Promise.all(ids.map(learnerId=>req('/staff/guest-access','POST',{learnerId},token)));assert(access.every(r=>r.status===201));
  const options=await Promise.all(access.map(a=>req('/guest/member-events','GET',undefined,a.data.code)));assert(options.every(o=>o.status===200&&o.data.events.length===1&&o.data.events[0].remaining===1));
  const bodies=ids.map((_,i)=>({sessionId,requestKey:'event-'+i}));
  const outcomes=await Promise.all(bodies.map((body,i)=>req('/guest/member-events','POST',body,access[i].data.code)));
  assert.deepEqual(outcomes.map(o=>o.status).sort(),[201,409]);const winner=outcomes.findIndex(o=>o.status===201);
  const replay=await req('/guest/member-events','POST',bodies[winner],access[winner].data.code);assert.equal(replay.status,200);assert.equal(replay.data.booking.id,outcomes[winner].data.booking.id);
  const roster=await req('/staff/sessions/'+id+'/bookings','GET',undefined,token);assert.equal(roster.data.bookings.length,1);assert.equal(roster.data.bookings[0].payment_status,'not_required');assert.equal(roster.data.bookings[0].entitlement,null);
  for(const plan of plans){const summary=await req('/staff/entitlements/'+plan.data.id,'GET',undefined,token);assert.equal(summary.data.available,12);}
 }finally{child.kill('SIGTERM');await once(child,'exit').catch(()=>{});rmSync(folder,{recursive:true,force:true});}
});
