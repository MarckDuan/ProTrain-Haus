// Server-side synthetic reviewer routes. Not a public customer/staff API.
// No route relies on a role, centre or learner selected by the client.
import {family,limits,changeLimit,noticeClear,changeSeat} from './family.mjs';
import {CloudBookingError} from './staging-store.mjs';
const fail=(code,message,status=400)=>{throw new CloudBookingError(code,message,status);};
const scopedId=v=>typeof v==='string'&&/^[a-zA-Z0-9_-]{1,100}$/.test(v);
const only=(data,keys)=>{if(Object.keys(data).some(k=>!keys.includes(k)))fail('invalid_input','Unexpected test request field');};
const manager=a=>{if(a.role!=='manager')fail('forbidden','Manager access required',403);};
const publicCredit=e=>({id:e.id,product:e.product,status:e.status,start_date:e.start_date,end_date:e.end_date,available:e.available,periods:e.periods.map(({period,start_date,end_date,credit_limit,held,redeemed,review,available})=>({period,start_date,end_date,credit_limit,held,redeemed,review,available}))});
const publicBooking=b=>({id:b.id,session_id:b.session_id,status:b.status,version:b.version,credit_state:b.credit_state??null,member_activity:Boolean(b.member_activity)});
export async function scopedReview({req,url,db,store,actor,identity,body}){
 const path=url.pathname,q=(sql,...args)=>db.prepare(sql).bind(...args);
 const first=(sql,...args)=>q(sql,...args).first();
 const list=async(sql,...args)=>(await q(sql,...args).all()).results;
 const allowedSession=async id=>{
  if(!scopedId(id))fail('invalid_input','Invalid session identifier');
  const s=await store.session(id);
  if(actor.role==='instructor'&&s.centre_id!==actor.centre_id)fail('forbidden','Session is outside the assigned centre',403);
  return s;
 };
 const creditAccess=async id=>{
  if(!scopedId(id))fail('invalid_input','Invalid entitlement identifier');
  if(actor.role==='manager')return;
  if(actor.role!=='guest'||!await first('SELECT 1 AS allowed FROM pth_cloud_entitlement_learners WHERE entitlement_id=? AND learner_id=?',id,actor.id))fail('forbidden','Credit record is not available to this review identity',403);
 };
 if(req.method==='GET'){
  if(path==='/api/scoped/me')return actor;
  if(path==='/api/scoped/centres'){manager(actor);return store.centres.directory();}
  if(path==='/api/scoped/certificates'){manager(actor);const id=url.searchParams.get('sessionId');await allowedSession(id);return {certificates:await store.members.certificates(null,id)};}
  if(path==='/api/scoped/payments'){manager(actor);return {payments:await store.finance.payments()};}
  if(path==='/api/scoped/reminders'){manager(actor);const id=url.searchParams.get('sessionId');await allowedSession(id);return {outbox:await store.finance.outbox(null,id)};}
  if(path==='/api/scoped/calendar'){
   const sessions=await list("SELECT s.id,s.date,s.start,s.end,s.programme,s.title_en,s.title_zh,s.centre_id,s.status,s.capacity,s.schedule_version,(SELECT COUNT(*) FROM pth_cloud_bookings b WHERE b.session_id=s.id AND b.status IN ('requested','confirmed','attended','no_show')) AS occupied,(SELECT COUNT(*) FROM pth_cloud_bookings b WHERE b.session_id=s.id AND b.status='waitlisted') AS waiting,COALESCE(c.name_en,'Test centre') AS centre_name_en,COALESCE(c.name_zh,'测试中心') AS centre_name_zh,((s.id='2027-01-29-0930-chinese-pastry' OR s.title_en LIKE 'A Table for Three%')) AS test_checkout_enabled,EXISTS(SELECT 1 FROM pth_cloud_member_activities a WHERE a.session_id=s.id) AS member_activity,COALESCE((SELECT c.enabled FROM pth_cloud_certificate_eligibility c WHERE c.session_id=s.id),0) AS certificate_enabled FROM pth_cloud_sessions s LEFT JOIN pth_cloud_centres c ON c.id=s.centre_id WHERE (? IS NULL OR s.centre_id=?) ORDER BY date,start",actor.role==='instructor'?actor.centre_id:null,actor.role==='instructor'?actor.centre_id:null);await limits(db,sessions);return {sessions};
  }
  if(path==='/api/scoped/account'){
   if(actor.role!=='guest')fail('forbidden','Customer review identity required',403);
   const bookings=await list(`SELECT b.learner_id,b.id,b.session_id,b.status,b.version,u.entitlement_id,
    EXISTS(SELECT 1 FROM pth_cloud_audit log WHERE log.booking_id=b.id AND log.action='reschedule') AS moved,s.title_en,s.date,s.start,s.end,((s.id='2027-01-29-0930-chinese-pastry' OR s.title_en LIKE 'A Table for Three%') AND s.status='open') AS checkout_enabled,u.state AS credit_state,EXISTS(SELECT 1 FROM pth_cloud_activity_registrations a WHERE a.booking_id=b.id) AS member_activity FROM pth_cloud_bookings b JOIN pth_cloud_sessions s ON s.id=b.session_id LEFT JOIN pth_cloud_entitlement_uses u ON b.id=u.booking_id WHERE b.learner_id=? OR b.learner_id IN (SELECT id FROM pth_people WHERE owner=?) ORDER BY b.seq`,actor.id,actor.id);
   const ids=await list('SELECT entitlement_id FROM pth_cloud_entitlement_learners WHERE learner_id=? ORDER BY entitlement_id',actor.id);
   return {...await family(db,store,actor),bookings:bookings.map(b=>({...publicBooking(b),clearNotice:b.status==='waitlisted'||noticeClear(b.date,b.start),moved:Boolean(b.moved),passId:b.entitlement_id,person:b.learner_id,title_en:b.title_en,date:b.date,start:b.start,end:b.end,checkout_enabled:Boolean(b.checkout_enabled)})),certificates:await store.members.certificates(actor.id),payments:await store.finance.payments(actor.id),outbox:await store.finance.outbox(actor.id),entitlements:await Promise.all(ids.map(async x=>publicCredit(await store.credits.summary(x.entitlement_id))))};
  }
  if(path==='/api/scoped/credits'){
   const id=url.searchParams.get('entitlementId');await creditAccess(id);
   const e=await store.credits.summary(id);return actor.role==='manager'?e:publicCredit(e);
  }
  if(path==='/api/scoped/roster'){
   if(actor.role==='guest')fail('forbidden','Staff access required',403);
   const session=await allowedSession(url.searchParams.get('sessionId'));
   const bookings=await store.bookings(session.id);
   const roster=await list('SELECT b.id,p.name,p.kind,e.product FROM pth_cloud_bookings b LEFT JOIN pth_people p ON p.id=b.learner_id LEFT JOIN pth_cloud_entitlement_uses u ON u.booking_id=b.id LEFT JOIN pth_cloud_entitlements e ON e.id=u.entitlement_id WHERE b.session_id=?',session.id);
   return {session,bookings:bookings.map(b=>({...b,...roster.find(r=>r.id===b.id)}))};
  }
 }
 if(req.method==='POST'){
  const data=await body(req);
  if(path==='/api/scoped/family')return family(db,store,actor,data)
  if(path==='/api/scoped/limit')return changeLimit(db,data,actor)
  if(path==='/api/scoped/centres/register'){manager(actor);only(data,[]);return store.centres.registerSatellite(actor.id);}
  if(path==='/api/scoped/centres/schedule'){manager(actor);only(data,['sessionId','centreId','capacity','version','publish']);return store.centres.configure(data,actor.id);}
  if(path==='/api/scoped/activities/open'){manager(actor);only(data,[]);return store.members.openActivity(actor.id);}
  if(path==='/api/scoped/activities/register'){if(actor.role!=='guest')fail('forbidden','Customer review identity required',403);only(data,['sessionId','requestKey']);return store.members.register(data,actor.id);}
  if(path==='/api/scoped/certificates/configure'){manager(actor);only(data,['sessionId','enabled']);return store.members.configureCertificate(data,actor.id);}
  if(path==='/api/scoped/certificates/issue'){manager(actor);only(data,['bookingId','reviewed']);return store.members.issueCertificate(data,actor.id);}
  if(path==='/api/scoped/certificates/revoke'){manager(actor);only(data,['bookingId','reviewed']);return store.members.revokeCertificate(data,actor.id);}
  if(path==='/api/scoped/certificates/verify'){only(data,['code']);return store.members.verifyCertificate(data);}
  if(path==='/api/scoped/checkout'){if(actor.role!=='guest')fail('forbidden','Customer review identity required',403);only(data,['product','bookingId','requestKey','outcome']);return store.finance.checkout(data,actor.id);}
  if(path==='/api/scoped/refund'){manager(actor);only(data,['paymentId','approvedException']);if(data.approvedException!==true)fail('approval_required','An approved exception is required',409);return store.finance.refund(data,actor.id);}
  if(path==='/api/scoped/reminders/prepare'){manager(actor);only(data,['sessionId','reference']);await allowedSession(data.sessionId);return store.finance.reminders(data,actor.id);}
  if(path==='/api/scoped/issue-guest'){manager(actor);only(data,['learnerId']);return identity.issue(data.learnerId,'guest',actor.id);}
  if(path==='/api/scoped/account/seat'){
   only(data,['bookingId','version','sessionId','person','acceptTerms']);
   return changeSeat(db,store,actor,data);
  }
  if(path==='/api/scoped/account/cancel'){
   if(actor.role!=='guest')fail('forbidden','Customer review identity required',403);
   only(data,['bookingId','version']);
   const linked=await first('SELECT p.id FROM pth_people p JOIN pth_cloud_bookings b ON b.learner_id=p.id WHERE b.id=? AND p.owner=?',data.bookingId,actor.id);
   const person=linked?.id??actor.id
   const slot=await first('SELECT s.date,s.start,b.status FROM pth_cloud_sessions s JOIN pth_cloud_bookings b ON s.id=b.session_id WHERE b.id=? AND b.learner_id=?',data.bookingId,person);
   // Inside the undecided window stop self-service. Never forfeit or release a credit here.
   if(slot&&slot.status!=='waitlisted'&&!noticeClear(slot.date,slot.start))fail('notice_review','Review required before any change',409);
   const r=await store.changeStatus({...data,target:'cancelled'},person,null,person);
   return {booking:publicBooking(r.booking)};
  }
  if(path==='/api/scoped/reserve'){
   if(actor.role!=='guest')fail('forbidden','Customer review identity required',403);
   only(data,['sessionId','requestKey','employerConfirmed']);
   const r=await store.reserve({...data,learnerId:actor.id},actor.id);
   return {booking:publicBooking(r.booking),replayed:r.replayed,session:r.session};
  }
  if(path==='/api/scoped/credits/reserve'){
   if(actor.role!=='guest')fail('forbidden','Customer review identity required',403);
   only(data,['sessionId','requestKey','entitlementId']);await creditAccess(data.entitlementId);
   if(await first("SELECT 1 FROM pth_cloud_entitlements WHERE id=? AND product='annual'",data.entitlementId))fail('household_only','Select household helpers in the class list',409);
   const r=await store.credits.reserve({...data,learnerId:actor.id},actor.id);
   return {booking:publicBooking(r.booking),replayed:r.replayed,entitlement:publicCredit(r.entitlement),session:r.session};
  }
  if(path==='/api/scoped/credits/authorize'&&actor.role==='guest'){
   only(data,['entitlementId','learnerId']);await creditAccess(data.entitlementId);
   const r=await store.credits.authorize({...data,ownerId:actor.id},actor.id);
   return {entitlement:publicCredit(r.entitlement),replayed:r.replayed};
  }
  if(path==='/api/scoped/status'){
   if(actor.role==='guest')fail('forbidden','Staff access required',403);
   only(data,['bookingId','target','version']);
   if(actor.role==='instructor'&&!['attended','no_show'].includes(data.target))fail('forbidden','Instructor may record attendance only',403);
   if(!scopedId(data.bookingId))fail('invalid_input','Invalid booking identifier');
   const b=await first('SELECT session_id FROM pth_cloud_bookings WHERE id=?',data.bookingId);
   if(!b)fail('not_found','Test booking not found',404);
   await allowedSession(b.session_id);
   return store.changeStatus(data,actor.id,actor.role==='instructor'?actor.centre_id:null);
  }
  if(path==='/api/scoped/credits/issue'){manager(actor);only(data,['product','ownerId','reference','startDate','endDate']);return store.credits.issue(data,actor.id);}
  if(path==='/api/scoped/credits/authorize'){manager(actor);only(data,['entitlementId','ownerId','learnerId']);return store.credits.authorize(data,actor.id);}
  if(path==='/api/scoped/credits/designate'){manager(actor);only(data,['sessionId','product']);return store.credits.designate(data,actor.id);}
  if(path==='/api/scoped/credits/review'){manager(actor);only(data,['bookingId','version','decision']);return store.credits.resolveReview(data,actor.id);}
 }
 fail('not_found','Unknown scoped test route',404);
}
