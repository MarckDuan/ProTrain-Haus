// Synthetic activity and attendance certificate workflows, owner-private only.
import {CloudBookingError} from './staging-store.mjs';
const fail=(code,message,status=400)=>{throw new CloudBookingError(code,message,status);};
const id=v=>typeof v==='string'&&/^[a-zA-Z0-9_-]{1,100}$/.test(v);
const occupied="('requested','confirmed','attended','no_show')";
const active="('requested','confirmed','waitlisted','attended','no_show')";
const sampleActivity='2027-01-13-0930-special-events';
const codePattern=/^PTH-TEST-[A-F0-9]{32}$/;
export function cloudMembers(db,session){
 const q=(sql,...args)=>db.prepare(sql).bind(...args);
 const first=(sql,...args)=>q(sql,...args).first();
 const list=async(sql,...args)=>(await q(sql,...args).all()).results;
 // Deliberately one separate pre-planned synthetic special-event fixture. No live event designation.
 async function openActivity(actor){
  const result=await db.batch([
   q("INSERT OR IGNORE INTO pth_cloud_member_activities(session_id,actor) SELECT id,? FROM pth_cloud_sessions s WHERE s.id=? AND s.programme='special-events' AND s.status='planned' AND NOT EXISTS(SELECT 1 FROM pth_cloud_bookings b WHERE b.session_id=s.id) AND NOT EXISTS(SELECT 1 FROM pth_cloud_entitlement_eligibility e WHERE e.session_id=s.id) AND NOT EXISTS(SELECT 1 FROM pth_cloud_certificate_eligibility c WHERE c.session_id=s.id)",actor,sampleActivity),
   q("UPDATE pth_cloud_sessions SET status='open',capacity=1,centre_id='demo-main' WHERE id=? AND status='planned' AND EXISTS(SELECT 1 FROM pth_cloud_member_activities a WHERE a.session_id=pth_cloud_sessions.id)",sampleActivity),
   q("SELECT a.session_id FROM pth_cloud_member_activities a JOIN pth_cloud_sessions s ON s.id=a.session_id WHERE a.session_id=? AND s.status='open'",sampleActivity)
  ]);
  if(!result[2].results.length)fail('activity_unavailable','Test activity cannot be designated',409);
  return {session:await session(sampleActivity),replayed:!result[0].meta.changes};
 }
 async function register({sessionId,requestKey},actor){
  if(!id(sessionId)||!id(requestKey))fail('invalid_input','Select a test activity');
  const bookingId=crypto.randomUUID(),mutation=crypto.randomUUID();
  const eligible="SELECT e.id FROM pth_cloud_entitlements e WHERE e.owner_id=? AND e.product='annual' AND e.status='active' AND s.date>=e.start_date AND s.date<e.end_date ORDER BY e.created_at,e.id LIMIT 1";
  const result=await db.batch([
   q("INSERT INTO pth_cloud_bookings(id,session_id,learner_id,request_key,status,last_mutation) SELECT ?,s.id,?,?,'requested',? FROM pth_cloud_sessions s JOIN pth_cloud_member_activities a ON a.session_id=s.id WHERE s.id=? AND s.status='open' AND (SELECT COUNT(*) FROM pth_cloud_bookings b WHERE b.session_id=s.id AND b.status IN "+occupied+")<s.capacity AND NOT EXISTS(SELECT 1 FROM pth_cloud_bookings b WHERE b.request_key=?) AND NOT EXISTS(SELECT 1 FROM pth_cloud_bookings b WHERE b.session_id=s.id AND b.learner_id=? AND b.status IN "+active+") AND EXISTS("+eligible+")",bookingId,actor,requestKey,mutation,sessionId,requestKey,actor,actor),
   q("INSERT INTO pth_cloud_activity_registrations(booking_id,entitlement_id) SELECT b.id,("+eligible+") FROM pth_cloud_bookings b JOIN pth_cloud_sessions s ON s.id=b.session_id WHERE b.id=? AND b.last_mutation=?",actor,bookingId,mutation),
   q("INSERT INTO pth_cloud_audit(mutation_id,booking_id,session_id,actor,action,from_status,to_status) SELECT last_mutation,id,session_id,?,'reserve_activity',NULL,status FROM pth_cloud_bookings WHERE id=? AND last_mutation=?",actor,bookingId,mutation),
   q("SELECT b.id,b.session_id,b.learner_id,b.status,b.version,a.entitlement_id AS activity_entitlement FROM pth_cloud_bookings b LEFT JOIN pth_cloud_activity_registrations a ON a.booking_id=b.id WHERE b.request_key=?",requestKey)
  ]);
  const b=result[3].results[0];
  if(!b)fail('activity_unavailable','No eligible annual membership or seat; activity has no waitlist',409);
  if(b.learner_id!==actor||b.session_id!==sessionId||!b.activity_entitlement)fail('idempotency_conflict','Request belongs to a different test booking',409);
  return {booking:{id:b.id,session_id:b.session_id,status:b.status,version:b.version,member_activity:true},replayed:!result[0].meta.changes};
 }
 async function configureCertificate({sessionId,enabled},actor){
  if(!id(sessionId)||typeof enabled!=='boolean')fail('invalid_input','Choose certificate eligibility');
  const result=await q("INSERT INTO pth_cloud_certificate_eligibility(session_id,enabled,actor) SELECT s.id,?,? FROM pth_cloud_sessions s WHERE s.id=? AND NOT EXISTS(SELECT 1 FROM pth_cloud_member_activities a WHERE a.session_id=s.id) ON CONFLICT(session_id) DO UPDATE SET enabled=excluded.enabled,actor=excluded.actor,at=CURRENT_TIMESTAMP",enabled?1:0,actor,sessionId).run();
  if(!result.meta.changes)fail('certificate_unavailable','Member activities do not qualify',409);
  return {sessionId,enabled};
 }
 const certProjection="c.booking_id,c.code,c.issued_at,c.revoked_at,s.title_en,s.title_zh,s.date,CASE WHEN c.revoked_at IS NULL THEN 'issued' ELSE 'revoked' END AS status";
 const certFrom=" FROM pth_cloud_certificates c JOIN pth_cloud_bookings b ON b.id=c.booking_id JOIN pth_cloud_sessions s ON s.id=b.session_id";
 async function certificates(learner=null,sessionId=null){return list("SELECT "+certProjection+certFrom+" WHERE (? IS NULL OR b.learner_id=?) AND (? IS NULL OR b.session_id=?) ORDER BY c.issued_at,c.booking_id",learner,learner,sessionId,sessionId);}
 async function issueCertificate({bookingId,reviewed},actor){
  if(!id(bookingId)||reviewed!==true)fail('invalid_input','Explicit attendance review required');
  const code='PTH-TEST-'+crypto.randomUUID().replaceAll('-','').toUpperCase();
  const result=await db.batch([
   q("INSERT OR IGNORE INTO pth_cloud_certificates(booking_id,code,issued_by) SELECT b.id,?,? FROM pth_cloud_bookings b JOIN pth_cloud_certificate_eligibility e ON e.session_id=b.session_id AND e.enabled=1 WHERE b.id=? AND b.status='attended' AND NOT EXISTS(SELECT 1 FROM pth_cloud_activity_registrations a WHERE a.booking_id=b.id)",code,actor,bookingId),
   q("SELECT "+certProjection+certFrom+" WHERE c.booking_id=?",bookingId)
  ]);
  const c=result[1].results[0];if(!c||c.status==='revoked')fail('certificate_unavailable','Only eligible reviewed attendance may be issued; revoked certificates stay revoked',409);
  return {certificate:c,replayed:!result[0].meta.changes};
 }
 async function revokeCertificate({bookingId,reviewed},actor){
  if(!id(bookingId)||reviewed!==true)fail('invalid_input','Explicit revocation review required');
  const result=await db.batch([
   q("UPDATE pth_cloud_certificates SET revoked_at=CURRENT_TIMESTAMP,revoked_by=? WHERE booking_id=? AND revoked_at IS NULL",actor,bookingId),
   q("SELECT "+certProjection+certFrom+" WHERE c.booking_id=?",bookingId)
  ]);
  const c=result[1].results[0];if(!c)fail('not_found','No test certificate',404);
  return {certificate:c,replayed:!result[0].meta.changes};
 }
 async function verifyCertificate({code}){
  if(typeof code!=='string'||!codePattern.test(code))return {status:'not_found'};
  const c=await first("SELECT c.revoked_at,c.issued_at,s.title_en,s.title_zh,s.date"+certFrom+" WHERE c.code=?",code);
  if(!c)return {status:'not_found'};if(c.revoked_at)return {status:'revoked'};
  return {status:'verified',record_type:'synthetic attendance only',title_en:c.title_en,title_zh:c.title_zh,date:c.date,issued_at:c.issued_at};
 }
 return {openActivity,register,configureCertificate,certificates,issueCertificate,revokeCertificate,verifyCertificate};
}
