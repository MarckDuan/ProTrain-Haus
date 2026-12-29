// Owner-private simulation only. No provider, payment instrument, contact or dispatch.
import {CloudBookingError} from './staging-store.mjs';
import {normalizeIssue,issueSteps} from './entitlements.mjs';
const fail=(code,message,status=400)=>{throw new CloudBookingError(code,message,status);};
const validId=v=>typeof v==='string'&&/^[a-zA-Z0-9_-]{1,100}$/.test(v);
const fees=Object.freeze({single:15800,four_class:56800,annual:99800});
const projection="p.id,p.learner_id,p.product,p.booking_id,p.entitlement_id,p.amount_cents,p.outcome,p.at,CASE WHEN r.id IS NOT NULL THEN 'refunded' ELSE p.outcome END AS status";
const joins=" FROM pth_cloud_payment_attempts p LEFT JOIN pth_cloud_payment_refunds r ON r.payment_id=p.id";
const employerProjection="p.id,p.learner_id,p.product,p.booking_id,p.entitlement_id,p.amount_cents,p.outcome,p.at,CASE WHEN p.refund_at IS NOT NULL THEN 'refunded' ELSE p.outcome END AS status"
export function cloudFinance(db){
 const q=(sql,...args)=>db.prepare(sql).bind(...args),rows=r=>r.results;
 async function payments(learner=null){return rows(await q('SELECT '+projection+joins+' WHERE (? IS NULL OR p.learner_id=?) UNION ALL SELECT '+employerProjection+' FROM pth_employer_receipts p WHERE (? IS NULL OR p.learner_id=?) ORDER BY at',learner,learner,learner,learner).all());}
 async function checkout({product,bookingId=null,requestKey,outcome},actor){
  if(!Object.hasOwn(fees,product)||!validId(requestKey)||!['failed','succeeded'].includes(outcome)||!(product==='single'?validId(bookingId):bookingId===null))fail('invalid_input','Choose a synthetic product and outcome');
  const id=crypto.randomUUID(),entitlementId=crypto.randomUUID(),amount=fees[product];
  if(product==='single'&&await q("SELECT 1 FROM pth_cloud_bookings b JOIN pth_cloud_sessions s ON s.id=b.session_id WHERE b.id=? AND s.title_en LIKE 'A Table for Three%'",bookingId).first()){
   const result=await db.batch([
    q(`INSERT OR IGNORE INTO pth_employer_receipts(id,request_key,learner_id,booking_id,outcome)
    SELECT ?,?,?,b.id,? FROM pth_cloud_bookings b JOIN pth_cloud_sessions s ON s.id=b.session_id
    WHERE b.id=? AND b.learner_id=? AND b.status IN ('requested','confirmed') AND s.status='open'
    AND NOT EXISTS(SELECT 1 FROM pth_people WHERE id=b.learner_id)
    AND NOT EXISTS(SELECT 1 FROM pth_cloud_entitlement_uses WHERE booking_id=b.id)
    AND NOT EXISTS(SELECT 1 FROM pth_cloud_payment_attempts WHERE booking_id=b.id AND outcome='succeeded')
    AND NOT EXISTS(SELECT 1 FROM pth_employer_receipts WHERE booking_id=b.id AND outcome='succeeded')`,id,requestKey,actor,outcome,bookingId,actor),
    q('SELECT '+employerProjection+' FROM pth_employer_receipts p WHERE request_key=? AND booking_id=? AND learner_id=? AND outcome=?',requestKey,bookingId,actor,outcome)])
   const payment=rows(result[1])[0]
   if(!payment)fail('checkout_unavailable','Payment unavailable',409)
   return {payment,replayed:!result[0].meta.changes}
  }
  // All eligibility and duplicate decisions evaluate within the serialized D1 batch.
  const eligible=product==='single'
   ? "EXISTS(SELECT 1 FROM pth_cloud_bookings b JOIN pth_cloud_sessions s ON s.id=b.session_id WHERE b.id=? AND b.learner_id=? AND b.status IN ('requested','confirmed') AND s.status='open' AND s.id IN ('2027-01-29-0930-chinese-pastry') AND NOT EXISTS(SELECT 1 FROM pth_cloud_activity_registrations a WHERE a.booking_id=b.id) AND NOT EXISTS(SELECT 1 FROM pth_cloud_entitlement_uses u WHERE u.booking_id=b.id) AND NOT EXISTS(SELECT 1 FROM pth_cloud_payment_attempts p WHERE p.booking_id=b.id AND p.outcome='succeeded'))"
   : "NOT EXISTS(SELECT 1 FROM pth_cloud_entitlements e WHERE e.owner_id=? AND e.product=? AND e.status='active' AND e.product='annual' AND e.end_date>date('now','+8 hours'))";
  const args=product==='single'?[bookingId,actor]:[actor,product];
  const steps=[q("INSERT OR IGNORE INTO pth_cloud_payment_attempts(id,request_key,learner_id,product,booking_id,amount_cents,outcome) SELECT ?,?,?,?,?,?,? WHERE "+eligible,id,requestKey,actor,product,bookingId,amount,outcome,...args)];
  if(product!=='single'&&outcome==='succeeded'){
   const cfg=normalizeIssue({product,ownerId:actor,reference:'demo-pay-'+id,startDate:new Date(Date.now()+28800000).toISOString().slice(0,10)});
   steps.push(...issueSteps(q,cfg,entitlementId,actor,id));
   steps.push(q('UPDATE pth_cloud_payment_attempts SET entitlement_id=? WHERE id=? AND EXISTS(SELECT 1 FROM pth_cloud_entitlements WHERE id=?)',entitlementId,id,entitlementId));
  }
  steps.push(q('SELECT '+projection+',p.request_key'+joins+' WHERE p.request_key=?',requestKey));
  const result=await db.batch(steps),record=rows(result.at(-1))[0];
  if(!record)fail('checkout_unavailable','This test purchase is unavailable',409);
  if(record.learner_id!==actor||record.product!==product||record.booking_id!==bookingId||record.outcome!==outcome)fail('idempotency_conflict','Request belongs to a different test purchase',409);
  const {request_key,...payment}=record;
  return {payment,replayed:!result[0].meta.changes};
 }
 async function refund({paymentId},actor){
  if(!validId(paymentId))fail('invalid_input','Invalid test receipt');
  const id=crypto.randomUUID();
  if(await q('SELECT 1 FROM pth_employer_receipts WHERE id=?',paymentId).first()){
   const result=await db.batch([q("UPDATE pth_employer_receipts SET refund_at=CURRENT_TIMESTAMP,refund_actor=? WHERE id=? AND outcome='succeeded' AND refund_at IS NULL AND booking_id IN (SELECT id FROM pth_cloud_bookings WHERE status='cancelled')",actor,paymentId),q('SELECT '+employerProjection+' FROM pth_employer_receipts p WHERE id=? AND refund_at IS NOT NULL',paymentId)])
   const payment=rows(result[1])[0]
   if(!payment)fail('refund_unavailable','Cancel first',409)
   return {payment,replayed:!result[0].meta.changes}
  }
  // Only cancelled single classes or wholly unused packages may be fully refunded.
  // Refund and entitlement deactivation are atomic; a concurrent hold wins or loses as a unit.
  const result=await db.batch([
   q("INSERT OR IGNORE INTO pth_cloud_payment_refunds(id,payment_id,actor) SELECT ?,p.id,? FROM pth_cloud_payment_attempts p WHERE p.id=? AND p.outcome='succeeded' AND ((p.product='single' AND EXISTS(SELECT 1 FROM pth_cloud_bookings b WHERE b.id=p.booking_id AND b.status='cancelled')) OR (p.product<>'single' AND EXISTS(SELECT 1 FROM pth_cloud_entitlements e WHERE e.id=p.entitlement_id AND e.status='active') AND NOT EXISTS(SELECT 1 FROM pth_cloud_entitlement_uses u WHERE u.entitlement_id=p.entitlement_id AND u.state IN ('held','redeemed','review')) AND NOT EXISTS(SELECT 1 FROM pth_cloud_activity_registrations a JOIN pth_cloud_bookings b ON b.id=a.booking_id WHERE a.entitlement_id=p.entitlement_id AND b.status<>'cancelled')))",id,actor,paymentId),
   q("UPDATE pth_cloud_entitlements SET status='refunded' WHERE id=(SELECT p.entitlement_id FROM pth_cloud_payment_attempts p JOIN pth_cloud_payment_refunds r ON p.id=r.payment_id WHERE r.id=?)",id),
   q("INSERT INTO pth_cloud_entitlement_audit(mutation_id,entitlement_id,action,detail,actor) SELECT ?,p.entitlement_id,'refunded','simulated full refund',? FROM pth_cloud_payment_attempts p JOIN pth_cloud_payment_refunds r ON p.id=r.payment_id WHERE r.id=? AND p.entitlement_id IS NOT NULL",id,actor,id),
   q('SELECT '+projection+joins+' WHERE p.id=?',paymentId)
  ]);
  const record=rows(result.at(-1))[0];
  if(!record||record.status!=='refunded')fail('refund_unavailable','Only cancelled or unused test purchases may be refunded',409);
  return {payment:record,replayed:!result[0].meta.changes};
 }
 async function reminders({sessionId,reference},actor){
  if(!validId(sessionId)||typeof reference!=='string'||!/^20\d\d-\d\d-\d\dT\d\d:\d\d$/.test(reference))fail('invalid_input','Use a Singapore test date/time');
  const ms=Date.parse(reference+':00+08:00');
  if(!Number.isFinite(ms)||new Date(ms+28800000).toISOString().slice(0,16)!==reference)fail('invalid_input','Invalid Singapore test date/time');
  const result=await q("INSERT OR IGNORE INTO pth_cloud_reminder_outbox(id,booking_id,kind,actor) SELECT 'reminder-'||b.id,b.id,'reminder',? FROM pth_cloud_bookings b JOIN pth_cloud_sessions s ON s.id=b.session_id WHERE s.id=? AND s.status='open' AND b.status='confirmed' AND unixepoch(s.date||'T'||s.start||'+08:00')>? AND unixepoch(s.date||'T'||s.start||'+08:00')<=? ON CONFLICT(booking_id,kind) DO UPDATE SET state='prepared',actor=excluded.actor,at=CURRENT_TIMESTAMP WHERE pth_cloud_reminder_outbox.state='withdrawn'",actor,sessionId,ms/1000,ms/1000+86400).run();
  return {prepared:result.meta.changes};
 }
 async function outbox(learner=null,sessionId=null){return rows(await q("SELECT o.booking_id,o.kind,o.state,s.date,s.start,s.title_en,s.title_zh FROM pth_cloud_reminder_outbox o JOIN pth_cloud_bookings b ON b.id=o.booking_id JOIN pth_cloud_sessions s ON s.id=b.session_id WHERE (? IS NULL OR b.learner_id=?) AND (? IS NULL OR s.id=?) ORDER BY o.rowid",learner,learner,sessionId,sessionId).all());}
 return {payments,checkout,refund,reminders,outbox};
}
export function outboxTransitionSteps(q,bookingId,mutation,target,actor){
 const steps=[];
 if(target==='cancelled'||target==='attended'||target==='no_show')steps.push(q("UPDATE pth_cloud_reminder_outbox SET state='withdrawn' WHERE booking_id=? AND state='prepared' AND (kind='reminder' OR (?='cancelled' AND kind='confirmation')) AND EXISTS(SELECT 1 FROM pth_cloud_bookings b WHERE b.id=booking_id AND b.last_mutation=?)",bookingId,target,mutation));
 const kind={confirmed:'confirmation',cancelled:'cancellation'}[target];
 if(kind)steps.push(q("INSERT OR IGNORE INTO pth_cloud_reminder_outbox(id,booking_id,kind,actor) SELECT ?,id,?,? FROM pth_cloud_bookings WHERE id=? AND last_mutation=?",crypto.randomUUID(),kind,actor,bookingId,mutation));
 return steps;
}
