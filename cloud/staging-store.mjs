// D1 binding adapter for synthetic owner-private cloud staging.
// D1 batch() is an atomic transaction; capacity decisions and all related audit/queue writes
// occur in one serialized batch. The original Node SQLite store remains unchanged.
import { cloudEntitlements, creditTransitionSteps } from "./entitlements.mjs";
import {cloudFinance,outboxTransitionSteps} from "./staging-finance.mjs";
import {cloudMembers} from "./staging-members.mjs";
import {cloudCentres} from "./staging-centres.mjs";
export class CloudBookingError extends Error{
 constructor(code,message,status=400){super(message);this.code=code;this.status=status;}
}
const fail=(code,message,status=400)=>{throw new CloudBookingError(code,message,status);};
const active="('requested','confirmed','waitlisted','attended','no_show')";
const occupied="('requested','confirmed','attended','no_show')";
const isDemo=v=>typeof v==='string'&&/^demo-[a-z0-9-]{1,60}$/.test(v);
const cleanId=v=>typeof v==='string'&&/^[a-zA-Z0-9_-]{1,100}$/.test(v);
const rows=result=>result?.results??[];
const changes=result=>Number(result?.meta?.changes??0);
const fixtureClasses=[{id:'2027-01-29-0930-chinese-pastry',centre:'demo-main',capacity:8},{id:'2027-01-15-0930-special-events',centre:'demo-branch',capacity:2}];
export function cloudBookingStore(db){
 if(!db||typeof db.batch!=='function')fail('binding_unavailable','Cloud test database is not configured',503);
 const q=(sql,...args)=>db.prepare(sql).bind(...args);
 const first=async(sql,...args)=>q(sql,...args).first();
 const list=async(sql,...args)=>rows(await q(sql,...args).all());
 const session=async id=>{const data=await first(`SELECT s.*, (SELECT COUNT(*) FROM pth_cloud_bookings b WHERE b.session_id=s.id AND b.status IN ${occupied}) AS occupied,(SELECT COUNT(*) FROM pth_cloud_bookings b WHERE b.session_id=s.id AND b.status='waitlisted') AS waiting FROM pth_cloud_sessions s WHERE s.id=?`,id);if(!data)fail('not_found','Test class not found',404);return {...data,remaining:data.capacity===null?null:Math.max(0,data.capacity-data.occupied)};};
 async function seed(planned){
  if(!Array.isArray(planned)||planned.length!==151||!fixtureClasses.every(f=>planned.some(r=>r.id===f.id)))fail('invalid_fixture','Expected approved 151-session fixture',500);
  for(let i=0;i<planned.length;i+=30){
   await db.batch(planned.slice(i,i+30).map(r=>q(`INSERT OR IGNORE INTO pth_cloud_sessions(id,date,start,end,programme,title_en,title_zh) VALUES(?,?,?,?,?,?,?)`,r.id,r.date,r.start,r.end,r.programme,r.titleEn,r.titleZh)));
  }
  await db.batch(fixtureClasses.map(f=>q("UPDATE pth_cloud_sessions SET status='open',capacity=?,centre_id=? WHERE id=? AND status='planned' AND schedule_version=1",f.capacity,f.centre,f.id)));
  await db.batch(['four_class','annual'].map(p=>q("INSERT OR IGNORE INTO pth_cloud_entitlement_eligibility(id,session_id,product) SELECT lower(hex(randomblob(16))),id,? FROM pth_cloud_sessions WHERE programme IN ('chinese-techniques','chinese-pastry')",p)));
  return {planned:await first('SELECT COUNT(*) AS count FROM pth_cloud_sessions'),open:await list("SELECT id,date,title_en,title_zh,capacity,centre_id FROM pth_cloud_sessions WHERE status='open' ORDER BY date")};
 }
 async function reserve({sessionId,learnerId,requestKey,employerConfirmed},actor="demo-guest"){
  if(cleanId(sessionId)&&/^A Table for Three/i.test((await session(sessionId)).title_en)&&(actor!==learnerId||employerConfirmed!==true||await first('SELECT 1 FROM pth_people WHERE id=?',learnerId)))fail('employers_only','Employer confirmation required',409);
  if(!cleanId(sessionId)||!isDemo(learnerId)||!cleanId(requestKey))fail('invalid_input','Only synthetic demo learner IDs and valid test requests are accepted');
  const id=crypto.randomUUID(),mutation=crypto.randomUUID();
  const result=await db.batch([
   q(`INSERT INTO pth_cloud_bookings(id,session_id,learner_id,request_key,status,last_mutation)
     SELECT ?,s.id,?,?,CASE WHEN (SELECT COUNT(*) FROM pth_cloud_bookings b WHERE b.session_id=s.id AND b.status IN ${occupied})<s.capacity
       THEN 'requested' ELSE 'waitlisted' END,?
     FROM pth_cloud_sessions s WHERE s.id=? AND s.status='open'
       AND NOT EXISTS(SELECT 1 FROM pth_cloud_member_activities a WHERE a.session_id=s.id)
       AND NOT EXISTS(SELECT 1 FROM pth_cloud_bookings b WHERE b.request_key=?)
       AND NOT EXISTS(SELECT 1 FROM pth_cloud_bookings b WHERE b.session_id=s.id AND b.learner_id=? AND b.status IN ${active})`,id,learnerId,requestKey,mutation,sessionId,requestKey,learnerId),
   q(`INSERT INTO pth_cloud_audit(mutation_id,booking_id,session_id,actor,action,from_status,to_status)
       SELECT last_mutation,id,session_id,?,'reserve',NULL,status FROM pth_cloud_bookings WHERE id=? AND last_mutation=?`,actor,id,mutation),
   q('SELECT b.*,u.entitlement_id,a.entitlement_id AS activity_entitlement FROM pth_cloud_bookings b LEFT JOIN pth_cloud_entitlement_uses u ON b.id=u.booking_id LEFT JOIN pth_cloud_activity_registrations a ON b.id=a.booking_id WHERE b.request_key=?',requestKey)
  ]);
  const prior=rows(result[2])[0];
  if(prior){
   if(prior.session_id!==sessionId||prior.learner_id!==learnerId||prior.entitlement_id!==null||prior.activity_entitlement!==null)fail('idempotency_conflict','Request key used for a different test booking',409);
   return {booking:prior,replayed:!changes(result[0]),session:await session(sessionId)};
  }
  const s=await session(sessionId);
  if(await first('SELECT session_id FROM pth_cloud_member_activities WHERE session_id=?',sessionId))fail('member_activity','Use annual membership activity registration',409);
  if(s.status!=='open')fail('not_open','Registration is not open',409);
  fail('duplicate_booking','Learner already has an active booking',409);
 }
 async function changeStatus({bookingId,target,version},actor="demo-manager",centre=null,learner=null){
  if(!cleanId(bookingId)||!Number.isInteger(version)||version<1||!['confirmed','cancelled','attended','no_show'].includes(target))fail('invalid_input','Invalid test booking status or version');
  if(learner!==null&&(!isDemo(learner)||actor!==learner||target!=='cancelled'))fail('forbidden','Only cancel your own booking',403);
  if(target!=='cancelled'&&await first("SELECT 1 FROM pth_cloud_bookings b JOIN pth_cloud_sessions s ON s.id=b.session_id JOIN pth_people p ON p.id=b.learner_id WHERE b.id=? AND s.title_en LIKE 'A Table for Three%' AND p.kind<>'employer'",bookingId))fail('employers_only','Employer required',409)
  const mutation=crypto.randomUUID(),promotion=crypto.randomUUID();
  // A transition is guarded by both expected version and the actual previous status.
  const allowed={confirmed:['requested'],cancelled:['requested','confirmed','waitlisted'],attended:['confirmed'],no_show:['confirmed']}[target];
  const marks=allowed.map(()=>'?').join(',');
  const result=await db.batch([
   // Audit previous status BEFORE UPDATE, but within the same batch: match exact version and valid transition.
   q(`INSERT INTO pth_cloud_audit(mutation_id,booking_id,session_id,actor,action,from_status,to_status)
       SELECT ?,id,session_id,?,'change_status',status,? FROM pth_cloud_bookings
       WHERE id=? AND version=? AND status IN (${marks}) AND (? IS NULL OR EXISTS(SELECT 1 FROM pth_cloud_sessions s WHERE s.id=session_id AND s.centre_id=?)) AND (? IS NULL OR learner_id=?)`,mutation,actor,target,bookingId,version,...allowed,centre,centre,learner,learner),
   q(`UPDATE pth_cloud_bookings SET status=?,version=version+1,last_mutation=? WHERE id=? AND EXISTS
       (SELECT 1 FROM pth_cloud_audit a WHERE a.mutation_id=? AND a.booking_id=pth_cloud_bookings.id)`,target,mutation,bookingId,mutation),
   ...creditTransitionSteps(q,bookingId,mutation,target,actor),
   ...outboxTransitionSteps(q,bookingId,mutation,target,actor),
   // Promotion is allowed only when THIS mutation successfully cancelled a seat, the class still has room,
   // and the oldest waitlisted record is selected by its monotonically increasing sequence.
   q(`UPDATE pth_cloud_bookings SET status='requested',version=version+1,last_mutation=?
       WHERE seq=(SELECT w.seq FROM pth_cloud_bookings w JOIN pth_cloud_sessions s ON s.id=w.session_id
         WHERE w.status='waitlisted' AND s.status='open' AND w.session_id=(SELECT session_id FROM pth_cloud_bookings WHERE id=? AND last_mutation=? AND status='cancelled')
         AND (SELECT COUNT(*) FROM pth_cloud_bookings b WHERE b.session_id=w.session_id AND b.status IN ${occupied})<s.capacity
         ORDER BY w.seq LIMIT 1) AND ?='cancelled'`,promotion,bookingId,mutation,target),
   q(`INSERT INTO pth_cloud_audit(mutation_id,booking_id,session_id,actor,action,from_status,to_status)
       SELECT last_mutation,id,session_id,?,'waitlist_promoted','waitlisted','requested'
       FROM pth_cloud_bookings WHERE last_mutation=?`,actor,promotion),
   q('SELECT id,session_id,learner_id,request_key,status,version,seq FROM pth_cloud_bookings WHERE id=? AND (? IS NULL OR learner_id=?)',bookingId,learner,learner),
   q('SELECT id,session_id,status,version FROM pth_cloud_bookings WHERE last_mutation=?',promotion)
  ]);
  const booking=rows(result.at(-2))[0];
  if(!booking)fail('not_found','Test booking not found',404);
  if(!changes(result[1])){
   if(booking.version!==version)fail('stale_version','Booking changed; refresh before retrying',409);
   fail('invalid_transition','This booking status cannot be changed to the requested status',409);
  }
  return {booking,promoted:rows(result.at(-1)),session:await session(booking.session_id)};
 }
 async function bookings(sessionId){
  if(!cleanId(sessionId))fail('invalid_input','Invalid test class identifier');
  await session(sessionId);
  return list('SELECT id,session_id,learner_id,status,version,seq FROM pth_cloud_bookings WHERE session_id=? ORDER BY seq',sessionId);
 }
 async function overview(){
  return {sessions:Number((await first('SELECT COUNT(*) AS count FROM pth_cloud_sessions')).count),open:await list("SELECT id,date,title_en,title_zh,capacity,centre_id FROM pth_cloud_sessions WHERE status='open' ORDER BY date"),bookings:Number((await first('SELECT COUNT(*) AS count FROM pth_cloud_bookings')).count),audit:Number((await first('SELECT COUNT(*) AS count FROM pth_cloud_audit')).count)};
 }
 return {seed,reserve,changeStatus,session,bookings,overview,credits:cloudEntitlements(db,session),finance:cloudFinance(db),members:cloudMembers(db,session),centres:cloudCentres(db,session)};
}
