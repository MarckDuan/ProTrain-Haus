// Synthetic D1 credit operations. No actual payment/identity provider.
// Every multi-row business event is a single D1 batch transaction.
import {CloudBookingError} from './staging-store.mjs';
const fail=(code,message,status=400)=>{throw new CloudBookingError(code,message,status);};
const demo=v=>typeof v==='string'&&/^demo-[a-z0-9-]{1,60}$/.test(v);
const id=v=>typeof v==='string'&&/^[a-zA-Z0-9_-]{1,100}$/.test(v);
const products=['four_class','annual'];
const date=v=>typeof v==='string'&&/^20\d\d-\d\d-\d\d$/.test(v)&&!Number.isNaN(Date.parse(v))&&new Date(v).toISOString().slice(0,10)===v;
const plusMonths=(s,n)=>{const [y,m,d]=s.split('-').map(Number);const first=new Date(Date.UTC(y,m-1+n,1)),last=new Date(Date.UTC(first.getUTCFullYear(),first.getUTCMonth()+1,0)).getUTCDate();first.setUTCDate(Math.min(d,last));return first.toISOString().slice(0,10);};
const rows=r=>r?.results??[];
const changed=r=>Number(r?.meta?.changes??0)>0;
const active="('requested','confirmed','waitlisted','attended','no_show')";
const occupied="('requested','confirmed','attended','no_show')";
const used="('held','redeemed','review')";
// Shared issuance steps used inside the same atomic batch as a synthetic payment.
export function normalizeIssue({product,ownerId,reference,startDate,endDate=null}){
 if(!products.includes(product)||!demo(ownerId)||!demo(reference)||!date(startDate)||!(endDate===null||date(endDate)&&endDate>startDate))fail('invalid_input','Use synthetic IDs and a valid date range');
 if(product==='annual'){const expected=plusMonths(startDate,12);if(endDate!==null&&endDate!==expected)fail('invalid_date','Annual test membership uses 12 anniversary months');endDate=expected;}
 if(product==='four_class'){
  const limit=plusMonths(startDate,3);
  if(endDate!==null&&endDate>limit)fail('invalid_date','Four-class packages last at most three calendar months');
  endDate??=limit;
 }
 return {product,ownerId,reference,startDate,endDate};
}
export function issueSteps(q,{product,ownerId,reference,startDate,endDate},e,actor,paymentId=null){
 const mutation=crypto.randomUUID(),periods=product==='annual'?12:1;
 const statements=[q("INSERT OR IGNORE INTO pth_cloud_entitlements(id,product,owner_id,reference,start_date,end_date) SELECT ?,?,?,?,?,? WHERE (? IS NULL OR EXISTS(SELECT 1 FROM pth_cloud_payment_attempts WHERE id=? AND outcome='succeeded'))",e,product,ownerId,reference,startDate,endDate,paymentId,paymentId),
 q('INSERT INTO pth_cloud_entitlement_learners(id,entitlement_id,learner_id) SELECT ?,id,owner_id FROM pth_cloud_entitlements WHERE id=?',crypto.randomUUID(),e)];
 for(let i=0;i<periods;i++)statements.push(q('INSERT INTO pth_cloud_entitlement_periods(id,entitlement_id,period,start_date,end_date,credit_limit) SELECT ?,id,?,?,?,? FROM pth_cloud_entitlements WHERE id=?',crypto.randomUUID(),product==='annual'?i+1:0,product==='annual'?plusMonths(startDate,i):startDate,product==='annual'?plusMonths(startDate,i+1):endDate,product==='annual'?1:4,e));
 statements.push(q("INSERT INTO pth_cloud_entitlement_audit(mutation_id,entitlement_id,action,detail,actor) SELECT ?,id,'issued',product,? FROM pth_cloud_entitlements WHERE id=?",mutation,actor,e));
 return statements;
}

export function cloudEntitlements(db,session){
 const q=(sql,...args)=>db.prepare(sql).bind(...args);
 const first=(sql,...args)=>q(sql,...args).first();
 const list=async(sql,...args)=>rows(await q(sql,...args).all());
 async function summary(entitlementId){
  if(!id(entitlementId))fail('invalid_input','Invalid synthetic entitlement identifier');
  const e=await first('SELECT * FROM pth_cloud_entitlements WHERE id=?',entitlementId);
  if(!e)fail('not_found','Synthetic entitlement not found',404);
  const periods=await list(`SELECT p.*, EXISTS(SELECT 1 FROM pth_cloud_entitlement_uses u JOIN pth_cloud_bookings b ON b.id=u.booking_id WHERE u.period_id=p.id AND u.state<>'released' AND date(b.created_at,'+8 hours')>=p.end_date) late, (SELECT COUNT(*) FROM pth_cloud_entitlement_uses u WHERE u.period_id=p.id AND u.state='held') held,
    (SELECT COUNT(*) FROM pth_cloud_entitlement_uses u WHERE u.period_id=p.id AND u.state='redeemed') redeemed,
    (SELECT COUNT(*) FROM pth_cloud_entitlement_uses u WHERE u.period_id=p.id AND u.state='review') review
    FROM pth_cloud_entitlement_periods p WHERE entitlement_id=? ORDER BY period`,e.id);
  // Read old unbounded packages without changing receipts or previous bookings.
  if(e.product==='four_class'&&!e.end_date){
   e.end_date=plusMonths(e.start_date,3);
   for(const p of periods)p.end_date??=e.end_date;
  }
  const enriched=periods.map(p=>({...p,available:e.status==='active'?p.credit_limit-p.held-p.redeemed-p.review:0}));
  return {...e,authorized_learners:(await list('SELECT learner_id FROM pth_cloud_entitlement_learners WHERE entitlement_id=? ORDER BY learner_id',e.id)).map(x=>x.learner_id),periods:enriched,available:enriched.reduce((v,p)=>v+p.available,0)};
 }
 async function issue({product,ownerId,reference,startDate,endDate=null},actor="demo-engineer"){
  if(typeof reference==='string'&&reference.startsWith('demo-pay-'))fail('invalid_input','Reserved payment reference');
  const cfg=normalizeIssue({product,ownerId,reference,startDate,endDate});
  const e=crypto.randomUUID();
  const statements=issueSteps(q,cfg,e,actor);
  statements.push(q('SELECT * FROM pth_cloud_entitlements WHERE reference=?',reference));
  const result=await db.batch(statements),record=rows(result.at(-1))[0];
  if(!record||record.product!==product||record.owner_id!==ownerId||record.start_date!==startDate||(record.end_date??(product==='four_class'?plusMonths(record.start_date,3):null))!==cfg.endDate)fail('idempotency_conflict','Reference belongs to a different synthetic entitlement',409);
  return {entitlement:await summary(record.id),replayed:!changed(result[0])};
 }
 async function authorize({entitlementId,ownerId,learnerId},actor="demo-engineer"){
  if(!id(entitlementId)||!demo(ownerId)||!demo(learnerId))fail('invalid_input','Invalid synthetic learner authorization');
  const grant=crypto.randomUUID(),mutation=crypto.randomUUID();
  const result=await db.batch([
   q("INSERT OR IGNORE INTO pth_cloud_entitlement_learners(id,entitlement_id,learner_id) SELECT ?,id,? FROM pth_cloud_entitlements WHERE id=? AND owner_id=? AND product='four_class' AND status='active'",grant,learnerId,entitlementId,ownerId),
   q("INSERT INTO pth_cloud_entitlement_audit(mutation_id,entitlement_id,action,detail,actor) SELECT ?,entitlement_id,'authorized',learner_id,? FROM pth_cloud_entitlement_learners WHERE id=?",mutation,actor,grant),
   q('SELECT product,owner_id,status FROM pth_cloud_entitlements WHERE id=?',entitlementId)]);
  const e=rows(result[2])[0];if(!e||e.status!=='active'||e.product!=='four_class'||e.owner_id!==ownerId)fail('authorization_required','Only the synthetic four-class owner may authorize sharing',409);
  return {entitlement:await summary(entitlementId),replayed:!changed(result[0])};
 }
 async function designate({sessionId,product},actor="demo-engineer"){
  if(!id(sessionId)||!products.includes(product))fail('invalid_input','Invalid test eligibility');
  if(/^A Table for Three/i.test((await session(sessionId)).title_en))fail('employers_only','Employer classes are separate',409);
  const grant=crypto.randomUUID(),mutation=crypto.randomUUID();
  const result=await db.batch([
   q('INSERT OR IGNORE INTO pth_cloud_entitlement_eligibility(id,session_id,product) SELECT ?,?,? WHERE NOT EXISTS(SELECT 1 FROM pth_cloud_member_activities WHERE session_id=?)',grant,sessionId,product,sessionId),
   q("INSERT INTO pth_cloud_entitlement_audit(mutation_id,session_id,action,detail,actor) SELECT ?,session_id,'designated',product,? FROM pth_cloud_entitlement_eligibility WHERE id=?",mutation,actor,grant)]);
  if(!await first("SELECT 1 AS eligible FROM pth_cloud_entitlement_eligibility WHERE session_id=? AND product=?",sessionId,product))fail("member_activity","Member activity cannot use course credits",409);
  return {sessionId,product,eligible:true,replayed:!changed(result[0])};
 }
 async function reserve({sessionId,learnerId,entitlementId,requestKey},actor="demo-engineer"){
  if(!id(sessionId)||!demo(learnerId)||!id(entitlementId)||!id(requestKey))fail('invalid_input','Use synthetic learner and valid test identifiers');
  const booking=crypto.randomUUID(),mutation=crypto.randomUUID();
  const info=await first('SELECT product,start_date,end_date FROM pth_cloud_entitlements WHERE id=?',entitlementId);
  const limit=info?.product==='four_class'?(info.end_date??plusMonths(info.start_date,3)):null;
  // Select period based on the class date (not registration date); explicit
  // eligibility, authorized learner, and aggregate period capacity in one write.
  const validPeriod=`SELECT p.id FROM pth_cloud_entitlement_periods p JOIN pth_cloud_entitlements e ON e.id=p.entitlement_id
    JOIN pth_cloud_entitlement_learners l ON l.entitlement_id=e.id AND l.learner_id=?
    JOIN pth_cloud_entitlement_eligibility g ON g.product=e.product AND g.session_id=s.id
    WHERE s.title_en NOT LIKE 'A Table for Three%' AND e.id=? AND e.status='active' AND NOT EXISTS(SELECT 1 FROM pth_cloud_member_activities a WHERE a.session_id=s.id) AND e.product='four_class'
      AND s.date>=p.start_date AND s.date<? AND (p.end_date IS NULL OR s.date<p.end_date)
      AND (SELECT COUNT(*) FROM pth_cloud_entitlement_uses u WHERE u.period_id=p.id AND u.state IN ${used})<p.credit_limit`;
  const result=await db.batch([
   q(`INSERT INTO pth_cloud_bookings(id,session_id,learner_id,request_key,status,last_mutation)
       SELECT ?,s.id,?,?,'requested',? FROM pth_cloud_sessions s WHERE s.id=? AND s.status='open'
       AND (SELECT COUNT(*) FROM pth_cloud_bookings b WHERE b.session_id=s.id AND b.status IN ${occupied})<s.capacity
       AND NOT EXISTS(SELECT 1 FROM pth_cloud_bookings b WHERE b.session_id=s.id AND b.status='waitlisted')
       AND NOT EXISTS(SELECT 1 FROM pth_cloud_bookings b WHERE b.request_key=?)
       AND NOT EXISTS(SELECT 1 FROM pth_cloud_bookings b WHERE b.session_id=s.id AND b.learner_id=? AND b.status IN ${active})
       AND EXISTS(${validPeriod})`,booking,learnerId,requestKey,mutation,sessionId,requestKey,learnerId,learnerId,entitlementId,limit),
   q(`INSERT INTO pth_cloud_entitlement_uses(booking_id,entitlement_id,period_id,state,last_mutation)
       SELECT b.id,?,(${validPeriod}),'held',? FROM pth_cloud_bookings b JOIN pth_cloud_sessions s ON s.id=b.session_id WHERE b.id=? AND b.last_mutation=?`,entitlementId,learnerId,entitlementId,limit,mutation,booking,mutation),
   q("INSERT INTO pth_cloud_audit(mutation_id,booking_id,session_id,actor,action,from_status,to_status) SELECT last_mutation,id,session_id,?,'reserve_credit',NULL,status FROM pth_cloud_bookings WHERE id=? AND last_mutation=?",actor,booking,mutation),
   q("INSERT INTO pth_cloud_entitlement_audit(mutation_id,entitlement_id,booking_id,session_id,action,detail,actor) SELECT u.last_mutation,u.entitlement_id,b.id,b.session_id,'held',u.period_id,? FROM pth_cloud_entitlement_uses u JOIN pth_cloud_bookings b ON b.id=u.booking_id WHERE b.id=? AND u.last_mutation=?",actor,booking,mutation),
   q('SELECT b.*,u.entitlement_id,u.period_id,u.state AS credit_state FROM pth_cloud_bookings b LEFT JOIN pth_cloud_entitlement_uses u ON b.id=u.booking_id WHERE b.request_key=?',requestKey)
  ]);
  const b=rows(result[4])[0];
  if(!b)fail('credit_booking_unavailable','No eligible available seat and credit (or an active booking already exists)',409);
  if(b.session_id!==sessionId||b.learner_id!==learnerId||b.entitlement_id!==entitlementId)fail('idempotency_conflict','Request belongs to a different booking',409);
  return {booking:b,replayed:!changed(result[0]),entitlement:await summary(entitlementId),session:await session(sessionId)};
 }
 async function resolveReview({bookingId,version,decision},actor="demo-engineer"){
  if(!id(bookingId)||!Number.isInteger(version)||version<1||!['released','redeemed'].includes(decision))fail('invalid_input','Explicit synthetic review decision and version required');
  const mutation=crypto.randomUUID();
  const result=await db.batch([
   q(`UPDATE pth_cloud_entitlement_uses SET state=?,last_mutation=? WHERE booking_id=? AND state='review'
     AND EXISTS(SELECT 1 FROM pth_cloud_bookings b WHERE b.id=booking_id AND b.status='no_show' AND b.version=?)`,decision,mutation,bookingId,version),
   q("UPDATE pth_cloud_bookings SET version=version+1,last_mutation=? WHERE id=? AND EXISTS(SELECT 1 FROM pth_cloud_entitlement_uses u WHERE u.booking_id=pth_cloud_bookings.id AND u.last_mutation=?)",mutation,bookingId,mutation),
   q("INSERT INTO pth_cloud_entitlement_audit(mutation_id,entitlement_id,booking_id,session_id,action,detail,actor) SELECT u.last_mutation,u.entitlement_id,b.id,b.session_id,'no_show_review',u.state,? FROM pth_cloud_entitlement_uses u JOIN pth_cloud_bookings b ON b.id=u.booking_id WHERE u.booking_id=? AND u.last_mutation=?",actor,bookingId,mutation),
   q('SELECT entitlement_id,state FROM pth_cloud_entitlement_uses WHERE booking_id=?',bookingId)]);
  if(!changed(result[0]))fail('review_conflict','No unresolved credit review at the requested booking version',409);
  return {state:rows(result[3])[0].state,entitlement:await summary(rows(result[3])[0].entitlement_id)};
 }
 return {issue,authorize,designate,reserve,summary,resolveReview};
}
// Insert directly inside a booking transition batch (before promotion).
export function creditTransitionSteps(q,bookingId,mutation,target,actor="demo-engineer"){
 const next={attended:'redeemed',cancelled:'released',no_show:'review'}[target];
 if(!next)return [];
 return [
  q(`UPDATE pth_cloud_entitlement_uses SET state=?,last_mutation=? WHERE booking_id=? AND state='held' AND EXISTS
   (SELECT 1 FROM pth_cloud_bookings b WHERE b.id=booking_id AND b.last_mutation=? AND b.status=?)`,next,mutation,bookingId,mutation,target),
  q("INSERT INTO pth_cloud_entitlement_audit(mutation_id,entitlement_id,booking_id,session_id,action,detail,actor) SELECT u.last_mutation,u.entitlement_id,b.id,b.session_id,u.state,u.period_id,? FROM pth_cloud_entitlement_uses u JOIN pth_cloud_bookings b ON b.id=u.booking_id WHERE u.booking_id=? AND u.last_mutation=?",actor,bookingId,mutation)
 ];
}
