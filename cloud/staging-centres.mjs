// Centrally managed synthetic location directory; no franchise or actual addresses.
import {CloudBookingError} from './staging-store.mjs';
const fail=(code,message,status=400)=>{throw new CloudBookingError(code,message,status);};
const validId=v=>typeof v==='string'&&/^[a-zA-Z0-9_-]{1,100}$/.test(v);
const reservedActivity='2027-01-13-0930-special-events';
export function cloudCentres(db,session){
 const q=(sql,...args)=>db.prepare(sql).bind(...args);
 const list=async(sql,...args)=>(await q(sql,...args).all()).results;
 async function directory(){
  const results=await db.batch([
   q("SELECT c.id,c.name_en,c.name_zh,(SELECT COUNT(*) FROM pth_cloud_sessions s WHERE s.centre_id=c.id AND s.status='planned') planned,(SELECT COUNT(*) FROM pth_cloud_sessions s WHERE s.centre_id=c.id AND s.status='open') opened,(SELECT COUNT(*) FROM pth_cloud_bookings b JOIN pth_cloud_sessions s ON s.id=b.session_id WHERE s.centre_id=c.id AND b.status IN ('requested','confirmed','attended','no_show')) occupied FROM pth_cloud_centres c ORDER BY CASE c.id WHEN 'demo-main' THEN 1 WHEN 'demo-branch' THEN 2 ELSE 3 END"),
   q("SELECT actor_id,role,centre_id,assigned_by FROM pth_cloud_centre_staff ORDER BY role,actor_id"),
   q("SELECT id,session_id,actor,version,from_centre,to_centre,from_capacity,to_capacity,to_status,at FROM pth_cloud_schedule_audit ORDER BY rowid DESC LIMIT 20")
  ]);
  return {centres:results[0].results,staff:results[1].results,audit:results[2].results};
 }
 async function registerSatellite(actor){
  const r=await db.batch([
   q("INSERT OR IGNORE INTO pth_cloud_centres(id,name_en,name_zh,created_by) VALUES('demo-satellite','Satellite centre','新测试中心',?)",actor),
   q("INSERT OR IGNORE INTO pth_cloud_centre_staff(actor_id,role,centre_id,assigned_by) VALUES('demo-satellite-instructor','instructor','demo-satellite',?)",actor)
  ]);
  return {replayed:!r[0].meta.changes,directory:await directory()};
 }
 async function configure({sessionId,centreId,capacity,version,publish},actor){
  if(!validId(sessionId)||!validId(centreId)||!Number.isInteger(capacity)||capacity<1||capacity>30||!Number.isInteger(version)||version<1||typeof publish!=='boolean')fail('invalid_input','Choose a known centre, 1–30 test seats and current draft version');
  if(sessionId===reservedActivity)fail('member_activity','Use the member-only activity opening action',409);
  const mutation=crypto.randomUUID(),status=publish?'open':'planned';
  const r=await db.batch([
   q("INSERT INTO pth_cloud_schedule_audit(id,session_id,actor,version,from_centre,to_centre,from_capacity,to_capacity,to_status) SELECT ?,s.id,?,s.schedule_version+1,s.centre_id,?,s.capacity,?,? FROM pth_cloud_sessions s WHERE s.id=? AND s.status='planned' AND s.schedule_version=? AND EXISTS(SELECT 1 FROM pth_cloud_centres c WHERE c.id=?) AND NOT EXISTS(SELECT 1 FROM pth_cloud_bookings b WHERE b.session_id=s.id) AND NOT EXISTS(SELECT 1 FROM pth_cloud_member_activities a WHERE a.session_id=s.id)",mutation,actor,centreId,capacity,status,sessionId,version,centreId),
   q("UPDATE pth_cloud_sessions SET centre_id=?,capacity=?,status=?,schedule_version=schedule_version+1 WHERE id=? AND EXISTS(SELECT 1 FROM pth_cloud_schedule_audit a WHERE a.id=? AND a.session_id=pth_cloud_sessions.id)",centreId,capacity,status,sessionId,mutation)
  ]);
  if(!r[1].meta.changes)fail('schedule_conflict','Draft changed, centre unavailable, or class already opened/booked; refresh',409);
  return {session:await session(sessionId)};
 }
 return {directory,registerSatellite,configure};
}
