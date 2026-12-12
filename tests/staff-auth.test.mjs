import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createStaffAuth} from '../server/staff-auth.mjs';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {mkdtempSync,rmSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {randomBytes} from 'node:crypto';
const fixtures=()=>['manager','instructor'].map(role=>({username:'demo-'+role,role,password:randomBytes(24).toString('hex')}));
test('individual local staff session expires and logout revokes it',()=>{
 let now=Date.now();const accounts=fixtures(),auth=createStaffAuth({accountsJson:JSON.stringify(accounts),clock:()=>now});
 const a=auth.login(accounts[0].username,accounts[0].password),b=auth.login(accounts[1].username,accounts[1].password);
 assert.equal(auth.authenticate('Bearer '+a.token).role,'manager');assert.equal(auth.authenticate('Bearer '+b.token).role,'instructor');
 auth.logout('Bearer '+a.token);assert.throws(()=>auth.authenticate('Bearer '+a.token),{status:401});
 assert.equal(auth.authenticate('Bearer '+b.token).username,accounts[1].username);now=b.expiresAt;assert.throws(()=>auth.authenticate('Bearer '+b.token),{status:401});
});
test('staff account HTTP roles: instructor sees roster and can check in but cannot change payments or manage packages',async()=>{
 const accounts=fixtures(),folder=mkdtempSync(join(tmpdir(),'protrain-role-api-'));
 const env={...process.env,PORT:'0',PROTRAIN_STAGING_DB:join(folder,'test.sqlite'),PROTRAIN_STAGING_STAFF_ACCOUNTS:JSON.stringify(accounts)};delete env.PROTRAIN_STAGING_STAFF_TOKEN;
 const child=spawn(process.execPath,['server/staging-server.mjs'],{env,stdio:['ignore','pipe','pipe']});
 try{
  const port=await new Promise((resolve,reject)=>{let output='';const timer=setTimeout(()=>reject(Error('start timeout')),10000);child.stdout.on('data',b=>{output+=b;const m=output.match(/127\.0\.0\.1:(\d+)/);if(m){clearTimeout(timer);resolve(m[1]);}});child.once('exit',code=>{clearTimeout(timer);reject(Error('exited '+code));});});
  const base='http://127.0.0.1:'+port+'/api/staging';
  const req=async(path,method='GET',body,credential)=>{const r=await fetch(base+path,{method,headers:{...(body?{'Content-Type':'application/json'}:{}),...(credential?{Authorization:'Bearer '+credential}:{})},...(body?{body:JSON.stringify(body)}:{})});return {status:r.status,data:await r.json()};};
  assert.equal((await req('/staff/auth-mode')).data.mode,'accounts');
  const logins=await Promise.all(accounts.map(({username,password})=>req('/staff/login','POST',{username,password})));
  assert(logins.every(r=>r.status===200));const [manager,instructor]=logins.map(r=>r.data.token);
  assert.equal((await req('/staff/me','GET',undefined,instructor)).data.role,'instructor');
  const sessionId=(await req('/sessions')).data.sessions[0].id,id=encodeURIComponent(sessionId);
  assert.equal((await req('/staff/sessions/'+id+'/open','POST',{capacity:2},manager)).status,200);
  const booking=(await req('/bookings','POST',{sessionId,learnerId:'demo-learner',requestKey:'role-test'})).data.booking;
  assert.equal((await req('/staff/bookings/'+booking.id+'/status','PATCH',{status:'confirmed',version:1},manager)).status,200);
  assert.equal((await req('/staff/bookings/'+booking.id+'/payment','PATCH',{paymentStatus:'paid',version:2},manager)).status,200);
  const roster=await req('/staff/sessions/'+id+'/bookings','GET',undefined,instructor);
  assert.equal(roster.status,200);assert.equal(roster.data.bookings.length,1);assert.deepEqual(Object.keys(roster.data.bookings[0]).sort(),['id','learner_id','session_id','status','version']);
  // Verify the expected role boundary through normal application routes.
  assert.equal((await req('/staff/entitlements','GET',undefined,instructor)).status,403);
  assert.equal((await req('/staff/sessions/'+id+'/certificate-eligibility','PATCH',{enabled:true},instructor)).status,403);
  assert.equal((await req('/staff/bookings/'+booking.id+'/certificate','POST',{reviewed:true},instructor)).status,403);
  assert.equal((await req('/staff/sessions/'+id+'/open','POST',{capacity:3},instructor)).status,403);
  assert.equal((await req('/staff/bookings/'+booking.id+'/payment','PATCH',{paymentStatus:'refunded',version:3},instructor)).status,403);
  assert.equal((await req('/staff/bookings/'+booking.id+'/status','PATCH',{status:'cancelled',version:3},instructor)).status,403);
  assert.equal((await req('/staff/guest-access','POST',{learnerId:'demo-learner'},instructor)).status,403);
  assert.equal((await req('/staff/bookings/'+booking.id+'/status','PATCH',{status:'attended',version:3},instructor)).status,200);
  const audit=await req('/staff/sessions/'+id+'/audit','GET',undefined,manager);
  assert(audit.data.audit.some(a=>a.action==='change_status'&&a.to_status==='attended'&&a.actor==='demo-instructor'));
  assert(audit.data.audit.some(a=>a.action==='change_payment'&&a.actor==='demo-manager'));
  assert.equal((await req('/staff/logout','POST',{},instructor)).status,200);
  assert.equal((await req('/staff/me','GET',undefined,instructor)).status,401);
  assert.equal((await req('/staff/me','GET',undefined,manager)).status,200);
 }finally{child.kill('SIGTERM');await once(child,'exit').catch(()=>{});rmSync(folder,{recursive:true,force:true});}
});
