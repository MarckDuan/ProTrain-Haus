import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdtempSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { randomBytes } from 'node:crypto';
test('staging HTTP service: authorized staff, 20 concurrent requests, no overselling or private field leaks',async()=>{
 const folder=mkdtempSync(join(tmpdir(),'protrain-api-')),token=randomBytes(24).toString('hex');
 const child=spawn(process.execPath,['server/staging-server.mjs'],{env:{...process.env,PORT:'0',PROTRAIN_STAGING_DB:join(folder,'test.sqlite'),PROTRAIN_STAGING_STAFF_TOKEN:token},stdio:['ignore','pipe','pipe']});let output='';
 try{
  const port=await new Promise((resolve,reject)=>{const timeout=setTimeout(()=>reject(Error('start timeout')),10000);child.stdout.on('data',b=>{output+=b;const m=output.match(/127\.0\.0\.1:(\d+)/);if(m){clearTimeout(timeout);resolve(m[1]);}});child.once('exit',code=>{clearTimeout(timeout);reject(Error('server exited '+code));});});
  const base='http://127.0.0.1:'+port+'/api/staging';
  const req=async(path,method='GET',body,staff=false)=>{const r=await fetch(base+path,{method,headers:{...(body?{'Content-Type':'application/json'}:{}),...(staff?{Authorization:'Bearer '+token}:{})},...(body?{body:JSON.stringify(body)}:{})});return {status:r.status,data:await r.json()};};
  const list=await req('/sessions');assert.equal(list.data.sessions.length,151);const id=encodeURIComponent(list.data.sessions[0].id);assert.equal((await req('/staff/sessions/'+id+'/bookings')).status,401);
  assert.equal((await req('/staff/sessions/'+id+'/open','POST',{capacity:4},true)).status,200);
  const all=await Promise.all(Array.from({length:20},(_,i)=>req('/bookings','POST',{sessionId:decodeURIComponent(id),learnerId:'demo-learner-'+i,requestKey:'demo-key-'+i})));
  assert(all.every(r=>r.status===201));assert.equal(all.filter(r=>r.data.booking.status==='requested').length,4);assert.equal(all.filter(r=>r.data.booking.status==='waitlisted').length,16);
  assert(all.every(r=>!('learner_id'in r.data.booking)&&!('request_key'in r.data.booking)));const snapshot=await req('/sessions/'+id);assert.equal(snapshot.data.occupied,4);assert.equal(snapshot.data.remaining,0);assert.equal(snapshot.data.waiting,16);
  assert.equal((await req('/bookings','POST',{sessionId:decodeURIComponent(id),learnerId:'real-person',requestKey:'x'})).status,400);
  const staffList=await req('/staff/sessions/'+id+'/bookings','GET',undefined,true);assert.equal(staffList.data.bookings.length,20);
  const access=await req('/staff/guest-access','POST',{learnerId:'demo-learner-0'},true);
  assert.equal(access.status,201);assert.equal(access.data.code.length,32);
  const account=await fetch(base+'/guest/account',{headers:{Authorization:'Bearer '+access.data.code}});
  assert.equal(account.status,200);assert.equal(account.headers.get('cache-control'),'no-store');
  const accountBody=await account.json();assert.equal(accountBody.bookings.length,1);assert.equal(accountBody.bookings[0].id,all[0].data.booking.id);
  assert.equal((await req('/staff/guest-access/revoke','POST',{learnerId:'demo-learner-0'},true)).status,200);
  assert.equal((await fetch(base+'/guest/account',{headers:{Authorization:'Bearer '+access.data.code}})).status,401);
  const first=staffList.data.bookings.find(b=>b.status==='requested');
  const cancelled=await req('/staff/bookings/'+first.id+'/status','PATCH',{status:'cancelled',version:first.version},true);
  assert.equal(cancelled.status,200);assert.equal(cancelled.data.promoted.length,1);assert.equal(cancelled.data.session.occupied,4);assert.equal(cancelled.data.session.waiting,15);
 }finally{child.kill('SIGTERM');await once(child,'exit').catch(()=>{});rmSync(folder,{recursive:true,force:true});}
});
