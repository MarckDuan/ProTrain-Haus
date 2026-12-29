// Owner-private synthetic scenario sessions, not a production identity provider.
// The outer Sites authenticated owner boundary is required independently.
import {CloudBookingError} from './staging-store.mjs';
const fail=(code,message,status=400)=>{throw new CloudBookingError(code,message,status);};
const reservedStaff=new Set(['demo-manager','demo-branch-instructor','demo-main-instructor','demo-satellite-instructor']);
const name='__Host-pth-review';
export const reviewCookiePresent=req=>req.headers.get('cookie')?.split(';').some(x=>x.trim().startsWith(name+'='))??false;
function cookieToken(req){const values=(req.headers.get('cookie')||'').split(';').map(x=>x.trim()).filter(x=>x.startsWith(name+'=')).map(x=>x.slice(name.length+1));return values.length===1?values[0]:null;}
const random=()=>Array.from(crypto.getRandomValues(new Uint8Array(32)),b=>b.toString(16).padStart(2,'0')).join('');
const validToken=v=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v);
const digest=async token=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(token))),b=>b.toString(16).padStart(2,'0')).join('');
export const expiredCookie=()=>name+'=; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age=0';
const sessionCookie=token=>name+'='+token+'; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age=1800';
const changes=r=>Number(r?.meta?.changes??0);
export function reviewIdentity(db,clock=Date.now){
 const q=(sql,...args)=>db.prepare(sql).bind(...args);
 const first=(sql,...args)=>q(sql,...args).first();
 async function issue(actorId,kind,issuedBy='demo-engineer'){
  let role,centre;
  if(kind==='staff'&&typeof actorId==='string'&&reservedStaff.has(actorId)){
   const assignment=await first('SELECT role,centre_id FROM pth_cloud_centre_staff WHERE actor_id=?',actorId);
   if(!assignment)fail('invalid_actor','Synthetic staff assignment is not registered');
   role=assignment.role;centre=assignment.centre_id;
  }
  else if(kind==='guest'&&typeof actorId==='string'&&/^demo-[a-z0-9-]{1,60}$/.test(actorId)&&!reservedStaff.has(actorId)&&actorId!=='demo-engineer'){role='guest';centre=null;}
  else fail('invalid_actor','Select a known synthetic staff role or synthetic guest');
  const code=random(),hash=await digest(code),now=clock(),expiry=now+5*60*1000;
  const result=await db.batch([
   q('INSERT OR IGNORE INTO pth_cloud_review_actors(id,role,centre_id) VALUES(?,?,?)',actorId,role,centre),
   q('INSERT INTO pth_cloud_review_codes(digest,actor_id,expires_at) SELECT ?,id,? FROM pth_cloud_review_actors WHERE id=? AND role=? AND centre_id IS ?',hash,expiry,actorId,role,centre),
   q("INSERT INTO pth_cloud_review_audit(id,actor_id,action,at,issued_by) SELECT ?,actor_id,'code_issued',?,? FROM pth_cloud_review_codes WHERE digest=?",crypto.randomUUID(),now,issuedBy,hash)
  ]);
  if(!changes(result[1]))fail('actor_conflict','Synthetic identity already has a different role',409);
  return {code,expiresAt:expiry,actor:{id:actorId,role,centre_id:centre}};
 }
 async function redeem(code){
  if(!validToken(code))fail('invalid_code','Invalid or expired test code',401);
  const now=clock(),hash=await digest(code),nonce=crypto.randomUUID(),token=random(),tokenHash=await digest(token);
  const results=await db.batch([
   q('UPDATE pth_cloud_review_codes SET consumed_at=?,consume_nonce=? WHERE digest=? AND consumed_at IS NULL AND expires_at>?',now,nonce,hash,now),
   q('INSERT INTO pth_cloud_review_sessions(digest,actor_id,expires_at) SELECT ?,actor_id,? FROM pth_cloud_review_codes WHERE digest=? AND consume_nonce=?',tokenHash,now+30*60*1000,hash,nonce),
   q("INSERT INTO pth_cloud_review_audit(id,actor_id,action,at,issued_by) SELECT ?,actor_id,'session_started',?,actor_id FROM pth_cloud_review_sessions WHERE digest=?",crypto.randomUUID(),now,tokenHash),
   q("SELECT a.id,a.role,a.centre_id,s.expires_at FROM pth_cloud_review_sessions s JOIN pth_cloud_review_actors a ON a.id=s.actor_id WHERE s.digest=? AND (a.role='guest' OR EXISTS(SELECT 1 FROM pth_cloud_centre_staff f WHERE f.actor_id=a.id AND f.role=a.role AND f.centre_id IS a.centre_id))",tokenHash)
  ]);
  if(!changes(results[0])||!results[3].results.length)fail('invalid_code','Invalid or expired test code',401);
  return {actor:results[3].results[0],cookie:sessionCookie(token)};
 }
 async function current(req){
  const token=cookieToken(req);if(!validToken(token))fail('review_sign_in_required','Start a synthetic review session',401);
  const hash=await digest(token);
  const a=await first("SELECT a.id,a.role,a.centre_id,s.expires_at FROM pth_cloud_review_sessions s JOIN pth_cloud_review_actors a ON a.id=s.actor_id WHERE s.digest=? AND s.revoked_at IS NULL AND s.expires_at>? AND (a.role='guest' OR EXISTS(SELECT 1 FROM pth_cloud_centre_staff f WHERE f.actor_id=a.id AND f.role=a.role AND f.centre_id IS a.centre_id))",hash,clock());
  if(!a)fail('review_sign_in_required','Review session expired or ended',401);
  return a;
 }
 async function logout(req){
  const actor=await current(req),hash=await digest(cookieToken(req)),now=clock();
  await db.batch([
   q('UPDATE pth_cloud_review_sessions SET revoked_at=? WHERE digest=? AND revoked_at IS NULL',now,hash),
   q("INSERT OR IGNORE INTO pth_cloud_review_audit(id,actor_id,action,at,issued_by) SELECT ?,actor_id,'session_ended',?,actor_id FROM pth_cloud_review_sessions WHERE digest=? AND revoked_at=?",'logout-'+hash,now,hash,now)
  ]);return {actor,cookie:expiredCookie()};
 }
 return {issue,redeem,current,logout};
}
