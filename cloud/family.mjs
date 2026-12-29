import {CloudBookingError} from './staging-store.mjs';
const uuid=()=>crypto.randomUUID()
const reject=(code='unavailable',status=409)=>{throw new CloudBookingError(code,code,status)}
const today=()=>new Date(Date.now()+28800000).toISOString().slice(0,10)
const busy="('requested','confirmed','attended','no_show')"
const paidClasses=['2027-01-29-0930-chinese-pastry']
export async function setupFamily(db){
 if(!await db.prepare("SELECT 1 FROM sqlite_master WHERE name='pth_employer_receipts'").first())await db.batch([
 db.prepare(`CREATE TABLE IF NOT EXISTS pth_employer_receipts(id TEXT PRIMARY KEY,request_key TEXT UNIQUE NOT NULL,learner_id TEXT NOT NULL,booking_id TEXT NOT NULL REFERENCES pth_cloud_bookings(id),product TEXT DEFAULT 'single',entitlement_id TEXT,amount_cents INTEGER NOT NULL DEFAULT 9900 CHECK(amount_cents=9900),outcome TEXT NOT NULL DEFAULT 'succeeded' CHECK(outcome IN ('succeeded','failed')),at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,refund_actor TEXT,refund_at TEXT)`),
 db.prepare("CREATE UNIQUE INDEX IF NOT EXISTS pth_employer_paid ON pth_employer_receipts(booking_id) WHERE outcome='succeeded'"),
 db.prepare("DELETE FROM pth_cloud_entitlement_eligibility WHERE session_id IN (SELECT id FROM pth_cloud_sessions WHERE title_en LIKE 'A Table for Three%')")
 ])
 if(await db.prepare("SELECT 1 FROM sqlite_master WHERE name='pth_family_v1'").first())return
 await db.batch([
 ...['four_class','annual'].map(product=>"INSERT OR IGNORE INTO pth_cloud_entitlement_eligibility(id,session_id,product) SELECT lower(hex(randomblob(16))),id,'"+product+"' FROM pth_cloud_sessions WHERE programme IN ('chinese-techniques','chinese-pastry')"),
 'CREATE TABLE IF NOT EXISTS pth_people(id TEXT PRIMARY KEY,owner TEXT NOT NULL,name TEXT NOT NULL,kind TEXT NOT NULL,normalized TEXT NOT NULL,UNIQUE(owner,normalized))',
 'CREATE TABLE IF NOT EXISTS pth_binding(pass TEXT PRIMARY KEY,person TEXT NOT NULL)',
 'CREATE TABLE IF NOT EXISTS pth_orders(owner TEXT,k TEXT,items TEXT,total INTEGER,PRIMARY KEY(owner,k))',
 'CREATE TABLE IF NOT EXISTS pth_limits(group_id TEXT PRIMARY KEY,seats INTEGER,actor TEXT)',
 "UPDATE pth_cloud_sessions SET capacity=8,schedule_version=schedule_version+1 WHERE id='2027-01-29-0930-chinese-pastry' AND capacity=2 AND schedule_version=1",
 "CREATE TABLE IF NOT EXISTS pth_family_v1(v INTEGER)"
 ].map(sql=>db.prepare(sql)))
}
export function groupOf(s){return /^A Table for Three/i.test(s.title_en)?'table3':s.programme}
export function standard(g){return g==='table3'?2:g==='holiday-camp'?6:g==='five-day'?5:8}
export async function limits(db,sessions){
 const map=new Map((await db.prepare('SELECT * FROM pth_limits').all()).results.map(x=>[x.group_id,x.seats]))
 for(const s of sessions){s.group=groupOf(s);s.defaultSeats=map.get(s.group)??standard(s.group)}
}
export async function changeLimit(db,d,actor){
 if(actor.role!=='manager')reject('forbidden',403)
 const q=(s,...a)=>db.prepare(s).bind(...a)
 const s=await q('SELECT * FROM pth_cloud_sessions WHERE id=?',d.sessionId).first()
 const n=d.capacity
 if(!s||!Number.isSafeInteger(n)||n<1||n>30)reject('invalid_input',400)
 if(d.defaults){await q('INSERT OR REPLACE INTO pth_limits VALUES(?,?,?)',groupOf(s),n,actor.id).run();return {saved:true}}
 const mid=uuid()
 const r=await db.batch([
 q(`INSERT INTO pth_cloud_schedule_audit(id,session_id,actor,version,from_centre,to_centre,from_capacity,to_capacity,to_status)
 SELECT ?,s.id,?,schedule_version+1,centre_id,centre_id,capacity,?,'open' FROM pth_cloud_sessions s WHERE id=? AND status='open' AND schedule_version=?
 AND NOT EXISTS(SELECT 1 FROM pth_cloud_member_activities WHERE session_id=s.id)
 AND NOT EXISTS(SELECT 1 FROM pth_cloud_bookings WHERE session_id=s.id AND status='waitlisted')
 AND (SELECT count(*) FROM pth_cloud_bookings WHERE session_id=s.id AND status IN ${busy})<=?`,mid,actor.id,n,s.id,d.version,n),
 q('UPDATE pth_cloud_sessions SET capacity=?,schedule_version=schedule_version+1 WHERE id=? AND EXISTS(SELECT 1 FROM pth_cloud_schedule_audit WHERE id=?)',n,s.id,mid)])
 if(!r[1].meta.changes)reject('capacity_conflict')
 return {saved:true}
}
export function wallet(e,now=today()){
 const valid=e.status==='active'&&e.start_date<=now&&(!e.end_date||now<e.end_date)
 const current=e.periods.find(p=>p.start_date<=now&&(!p.end_date||now<p.end_date))
 const past=e.product==='annual'?e.periods.filter(p=>p.end_date<=now&&(p.available||p.late)).slice(0,4):[]
 const rolled=past.filter(p=>p.available)
 const slots=valid?[...(current?.available?[current]:[]),...rolled]:[]
 return {slots,balance:slots.reduce((n,p)=>n+p.available,0),rolled:valid?rolled.length:0,left:4-past.length}
}
export async function family(db,store,actor,d=null){
 if(actor.role!=='guest')reject('forbidden',403)
 const owner=actor.id,q=(sql,...a)=>db.prepare(sql).bind(...a)
 const people=[{id:owner,name:'本人 / Self',kind:'self'},...(await q('SELECT id,name,kind FROM pth_people WHERE owner=? ORDER BY rowid',owner).all()).results]
 if(d?.action==='add'){
  const name=typeof d.name==='string'?d.name.normalize('NFKC').trim().replace(/\s+/g,' '):''
  if(!name||name.length>40||!['helper','other','employer'].includes(d.kind))reject('invalid_input',400)
  const id='demo-'+uuid()
  if(!(await q('INSERT OR IGNORE INTO pth_people VALUES(?,?,?,?,?)',id,owner,name,d.kind,name.toLowerCase()).run()).meta.changes)reject('duplicate_name')
  return {id}
 }
 const passes=(await q("SELECT id,product FROM pth_cloud_entitlements WHERE owner_id=? AND status='active'",owner).all()).results
 if(d?.action==='bind')reject('household_only')
 for(const p of passes){
  const e=await store.credits.summary(p.id)
  Object.assign(p,wallet(e),{start:e.start_date,end:e.end_date})
 }
 if(!d)return {people,passes:passes.map(({slots,...p})=>p)}
 const {sessionId,k,items}=d
 if(!Array.isArray(items)||!items.every(r=>r&&typeof r.person==='string'&&(!r.pass||typeof r.pass==='string'))||!items.length||items.length>30||!/^customer-[a-f0-9-]{36}$/.test(k))reject('invalid_input',400)
 const signature=JSON.stringify([sessionId,items])
 const previous=await q('SELECT * FROM pth_orders WHERE owner=? AND k=?',owner,k).first()
 if(previous){if(previous.items!==signature)reject();return {total:previous.total}}
 const s=await store.session(sessionId)

 const employer=groupOf(s)==='table3'
 const steps=[],seen=new Set()
 let total=0
 for(const item of items){
  const {person,pass}=item
  if(!people.some(p=>p.id===person)||seen.has(person))reject('duplicate')
  if(employer){
   const personKind=people.find(p=>p.id===person).kind
   if(!['employer','self'].includes(personKind)||d.employerConfirmed!==true)reject('employers_only')
   if(pass)reject('credit_unavailable')
  }
  seen.add(person)
  const id=uuid(),mid=uuid()
  steps.push(q(`INSERT INTO pth_cloud_bookings(id,session_id,learner_id,request_key,status,last_mutation)
  VALUES(?,(SELECT s.id FROM pth_cloud_sessions s WHERE s.id=? AND s.status='open' AND NOT EXISTS(SELECT 1 FROM pth_cloud_member_activities WHERE session_id=s.id)
  AND NOT EXISTS(SELECT 1 FROM pth_cloud_bookings WHERE session_id=s.id AND status='waitlisted')
  AND (SELECT count(*) FROM pth_cloud_bookings WHERE session_id=s.id AND status IN ${busy})<s.capacity),?,?, 'requested',?)`,id,s.id,person,uuid(),mid),
  q("INSERT INTO pth_cloud_audit(mutation_id,booking_id,session_id,actor,action,to_status) VALUES(?,?,?,?,?,'requested')",mid,id,s.id,owner,pass?'reserve_credit':'reserve'))
  if(!pass){
   if(employer){
    total+=9900
    steps.push(q("INSERT INTO pth_employer_receipts(id,request_key,learner_id,booking_id) VALUES(?,?,?,?)",uuid(),k+'-'+seen.size,owner,id))
    continue
   }
   if(!paidClasses.includes(s.id))continue
   total+=15800
   steps.push(q("INSERT INTO pth_cloud_payment_attempts(id,request_key,learner_id,product,booking_id,amount_cents,outcome) VALUES(?,?,?,'single',?,15800,'succeeded')",uuid(),k+'-'+seen.size,owner,id))
  }else{
   const p=passes.find(x=>x.id===pass)
   if(!p||!p.balance||s.date<p.start||(p.end&&s.date>=p.end)||p.product==='annual'&&!people.some(l=>l.id===person&&l.kind==='helper'))reject('credit_unavailable')
   const slot=p.slots[0]
   if(--slot.available===0)p.slots.shift()
   p.balance--
   steps.push(q(`INSERT INTO pth_cloud_entitlement_uses(booking_id,entitlement_id,period_id,state,last_mutation)
   VALUES(?,?,(SELECT t.id FROM pth_cloud_entitlement_periods t JOIN pth_cloud_entitlements e ON e.id=t.entitlement_id
   JOIN pth_cloud_entitlement_eligibility g ON g.session_id=? AND g.product=e.product
   WHERE t.id=? AND e.id=? AND e.owner_id=? AND e.status='active'
   AND (e.product='four_class' OR EXISTS(SELECT 1 FROM pth_people l WHERE l.id=? AND l.owner=e.owner_id AND l.kind='helper'))
   AND (SELECT count(*) FROM pth_cloud_entitlement_uses WHERE period_id=t.id AND state<>'released')<t.credit_limit),'held',?)`,id,pass,s.id,slot.id,pass,owner,person,mid),
   q("INSERT INTO pth_cloud_entitlement_audit(mutation_id,entitlement_id,booking_id,session_id,action,detail,actor) VALUES(?,?,?,?,'held',?,?)",mid,pass,id,s.id,slot.id,owner))
  }
 }
 steps.unshift(q('INSERT INTO pth_orders VALUES(?,?,?,?)',owner,k,signature,total))
 try{await db.batch(steps)}catch(err){if(/constraint|unique/i.test(err.message))reject('conflict');throw err}
 return {total}
}

// A pending or confirmed credit-backed seat can move without cancelling/rebuying it.
// The booking id, original contract, credit hold and version history stay together.
export function noticeClear(date,start,now=Date.now()){
 const sg=new Date(now+28800000).toISOString().slice(0,10)
 return date>sg&&Date.parse(date+'T'+start+':00+08:00')-now>=86400000
}
export async function changeSeat(db,store,actor,d){
 if(actor.role!=='guest')reject('forbidden',403)
 const {bookingId,version,person,sessionId,acceptTerms}=d
 const move=sessionId!==undefined
 if(!Number.isSafeInteger(version)||version<1||typeof bookingId!=='string'||
   (move?(typeof sessionId!=='string'||person!==undefined):(typeof person!=='string'||acceptTerms!==true)))reject('invalid_input',400)
 const q=(sql,...args)=>db.prepare(sql).bind(...args)
 const b=await q(`SELECT b.*,u.entitlement_id,s.date,s.start,s.title_en,s.programme
 FROM pth_cloud_bookings b JOIN pth_cloud_entitlement_uses u ON u.booking_id=b.id
 JOIN pth_cloud_entitlements e ON e.id=u.entitlement_id JOIN pth_cloud_sessions s ON s.id=b.session_id
 WHERE b.id=? AND b.version=? AND b.status IN ('requested','confirmed') AND u.state='held' AND e.owner_id=? AND e.status='active'
 AND (b.learner_id=? OR EXISTS(SELECT 1 FROM pth_people WHERE owner=? AND id=b.learner_id))`,bookingId,version,actor.id,actor.id,actor.id).first()
 if(!b||!noticeClear(b.date,b.start))reject('change_unavailable')
 const pass=await store.credits.summary(b.entitlement_id)
 const target=move?await store.session(sessionId):b
 const learner=move?b.learner_id:person
 const dest=move?sessionId:b.session_id
 if((move?dest===b.session_id:learner===b.learner_id)||target.title_en!==b.title_en||
    target.programme!==b.programme||!noticeClear(target.date,target.start)||
    target.date<pass.start_date||target.date>=pass.end_date||today()>=pass.end_date)reject('change_unavailable')
 const mid=uuid(),promotion=uuid(),action=move?'reschedule':'transfer_seat'
 // Validate seats, ownership, waitlists, eligibility and the once-only rule
 // inside the write. Do not skip a queue or affect another account.
 const result=await db.batch([
  q(`UPDATE pth_cloud_bookings SET session_id=?,learner_id=?,version=version+1,last_mutation=?
    WHERE id=? AND version=? AND status=? AND session_id=? AND learner_id=?
    AND EXISTS(SELECT 1 FROM pth_cloud_sessions WHERE id=? AND status='open' AND date=? AND start=?)
    AND EXISTS(SELECT 1 FROM pth_cloud_entitlement_uses u JOIN pth_cloud_entitlements e ON e.id=u.entitlement_id
     JOIN pth_cloud_entitlement_eligibility g ON g.product=e.product AND g.session_id=?
     JOIN pth_people p ON p.owner=e.owner_id AND p.id=?
     WHERE u.booking_id=? AND u.state='held' AND e.owner_id=? AND e.status='active' AND e.id=?
     AND (e.product='four_class' OR p.kind='helper'))
    AND EXISTS(SELECT 1 FROM pth_cloud_sessions s WHERE s.id=? AND s.status='open' AND s.title_en NOT LIKE 'A Table for Three%'
      AND s.date=? AND s.start=? AND NOT EXISTS(SELECT 1 FROM pth_cloud_member_activities WHERE session_id=s.id)
      AND (?=0 OR (SELECT count(*) FROM pth_cloud_bookings WHERE session_id=s.id AND status IN ${busy})<s.capacity))
    AND NOT EXISTS(SELECT 1 FROM pth_cloud_bookings WHERE session_id=? AND learner_id=? AND status<>'cancelled')
    AND (?=0 OR (NOT EXISTS(SELECT 1 FROM pth_cloud_audit WHERE booking_id=? AND action='reschedule')
      AND NOT EXISTS(SELECT 1 FROM pth_cloud_bookings WHERE session_id=? AND status='waitlisted')))`,
    dest,learner,mid,bookingId,version,b.status,b.session_id,b.learner_id,
    b.session_id,b.date,b.start,dest,learner,bookingId,actor.id,pass.id,
    dest,target.date,target.start,Number(move),dest,learner,Number(move),bookingId,dest),
  q(`INSERT INTO pth_cloud_audit(mutation_id,booking_id,session_id,actor,action,from_status,to_status)
   SELECT last_mutation,id,session_id,?,?,status,status FROM pth_cloud_bookings WHERE id=? AND last_mutation=?`,actor.id,action,bookingId,mid),
  q(`INSERT INTO pth_cloud_entitlement_audit(mutation_id,entitlement_id,booking_id,session_id,action,detail,actor)
   SELECT last_mutation,?,id,session_id,?,?,? FROM pth_cloud_bookings WHERE id=? AND last_mutation=?`,
   pass.id,action,JSON.stringify({from:b.session_id,to:dest,oldLearner:b.learner_id,learner,termsAccepted:!move}),actor.id,bookingId,mid),
  // Only a committed date change frees a seat. Transfers keep the same seat.
  ...(move?[
   q(`UPDATE pth_cloud_bookings SET status='requested',version=version+1,last_mutation=?
      WHERE seq=(SELECT w.seq FROM pth_cloud_bookings w JOIN pth_cloud_sessions s ON s.id=w.session_id
        WHERE w.session_id=? AND w.status='waitlisted' AND s.status='open'
        AND EXISTS(SELECT 1 FROM pth_cloud_bookings WHERE id=? AND last_mutation=?)
        AND (SELECT count(*) FROM pth_cloud_bookings WHERE session_id=s.id AND status IN ${busy})<s.capacity
        ORDER BY w.seq LIMIT 1)`,promotion,b.session_id,bookingId,mid),
   q(`INSERT INTO pth_cloud_audit(mutation_id,booking_id,session_id,actor,action,from_status,to_status)
      SELECT last_mutation,id,session_id,?,'waitlist_promoted','waitlisted','requested'
      FROM pth_cloud_bookings WHERE last_mutation=?`,actor.id,promotion),
   // Confirmation uses the current booking date. Retire an old 24h reminder
   // until staff prepare it for the replacement date. There is no dispatcher.
   q(`UPDATE pth_cloud_reminder_outbox SET state='withdrawn' WHERE booking_id=? AND kind='reminder'
      AND state='prepared' AND EXISTS(SELECT 1 FROM pth_cloud_bookings WHERE id=? AND last_mutation=?)`,bookingId,bookingId,mid)
  ]:[])
 ])
 if(!result[0].meta.changes)reject('change_unavailable')
 return {changed:true}
}
