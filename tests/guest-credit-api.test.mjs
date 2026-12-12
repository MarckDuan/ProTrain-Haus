import {test} from 'node:test';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {mkdtempSync,rmSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {randomBytes} from 'node:crypto';
test('verified HTTP concurrent guest bookings keep one seat and one credit, replay returns same receipt',async()=>{
 const folder=mkdtempSync(join(tmpdir(),'protrain-credit-api-')),token=randomBytes(24).toString('hex');
 const child=spawn(process.execPath,['server/staging-server.mjs'],{env:{...process.env,PORT:'0',PROTRAIN_STAGING_DB:join(folder,'test.sqlite'),PROTRAIN_STAGING_STAFF_TOKEN:token},stdio:['ignore','pipe','pipe']});
 try{
  const port=await new Promise((resolve,reject)=>{let output='';const timer=setTimeout(()=>reject(Error('start timeout')),10000);child.stdout.on('data',b=>{output+=b;const m=output.match(/127\.0\.0\.1:(\d+)/);if(m){clearTimeout(timer);resolve(m[1]);}});child.once('exit',code=>{clearTimeout(timer);reject(Error('exited '+code));});});
  const base='http://127.0.0.1:'+port+'/api/staging';
  const req=async(path,method='GET',body,credential)=>{const r=await fetch(base+path,{method,headers:{...(body?{'Content-Type':'application/json'}:{}),...(credential?{Authorization:'Bearer '+credential}:{})},...(body?{body:JSON.stringify(body)}:{})});return {status:r.status,data:await r.json()};};
  const sessionId=(await req('/sessions')).data.sessions[0].id,id=encodeURIComponent(sessionId);
  assert.equal((await req('/staff/sessions/'+id+'/open','POST',{capacity:1},token)).status,200);
  assert.equal((await req('/staff/sessions/'+id+'/eligibility','PATCH',{product:'four_class',eligible:true},token)).status,200);
  const pack=await req('/staff/entitlements','POST',{product:'four_class',ownerId:'demo-owner',startDate:'2027-01-01',reference:'demo-payment'},token);assert.equal(pack.status,201);
  assert.equal((await req('/staff/entitlements/'+pack.data.id+'/learners','POST',{learnerId:'demo-friend'},token)).status,200);
  const access=await Promise.all(['demo-owner','demo-friend'].map(learnerId=>req('/staff/guest-access','POST',{learnerId},token)));assert(access.every(r=>r.status===201));
  const options=await Promise.all(access.map(a=>req('/guest/credit-options','GET',undefined,a.data.code)));assert(options.every(o=>o.status===200&&o.data.options.length===1&&o.data.options[0].remaining===1));
  const bodies=options.map((o,i)=>({sessionId,selection:o.data.options[0].selection,requestKey:'test-'+i}));
  const results=await Promise.all(bodies.map((body,i)=>req('/guest/credit-bookings','POST',body,access[i].data.code)));
  assert.deepEqual(results.map(r=>r.status).sort(),[201,409]);const winner=results.findIndex(r=>r.status===201);
  const ok=results[winner];assert.equal(ok.data.booking.status,'requested');assert.equal(ok.data.session.occupied,1);assert(!('learner_id'in ok.data.booking));assert(!('request_key'in ok.data.booking));
  const replay=await req('/guest/credit-bookings','POST',bodies[winner],access[winner].data.code);assert.equal(replay.status,200);assert.equal(replay.data.booking.id,ok.data.booking.id);
  const after=await req('/staff/entitlements/'+pack.data.id,'GET',undefined,token);assert.equal(after.data.available,3);assert.equal(after.data.periods[0].held,1);
  const list=await req('/staff/sessions/'+id+'/bookings','GET',undefined,token);assert.equal(list.data.bookings.length,1);assert.equal(list.data.bookings[0].entitlement.state,'held');
 }finally{child.kill('SIGTERM');await once(child,'exit').catch(()=>{});rmSync(folder,{recursive:true,force:true});}
});
