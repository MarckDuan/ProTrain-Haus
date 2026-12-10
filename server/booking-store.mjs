import { DatabaseSync } from 'node:sqlite';
import { randomUUID, randomBytes, createHash } from 'node:crypto';

export class BookingError extends Error {
  constructor(code, message, status = 400) { super(message); this.code = code; this.status = status; }
}
const validId = (v, label) => {
  if (typeof v !== 'string' || !v.trim() || v.length > 150) throw new BookingError('invalid_input', label + ' is invalid');
  return v.trim();
};

export function openBookingStore(filename = ':memory:') {
  const db = new DatabaseSync(filename);
  db.exec(`
    PRAGMA foreign_keys = ON;
    PRAGMA busy_timeout = 5000;
    CREATE TABLE IF NOT EXISTS sessions (
      id TEXT PRIMARY KEY, date TEXT NOT NULL, start TEXT NOT NULL, end TEXT NOT NULL,
      programme TEXT NOT NULL, title_en TEXT NOT NULL, title_zh TEXT NOT NULL,
      status TEXT NOT NULL CHECK(status IN ('planned','open','cancelled')),
      capacity INTEGER CHECK(capacity >= 1), CHECK(status <> 'open' OR capacity IS NOT NULL)
    );
    CREATE TABLE IF NOT EXISTS bookings (
      id TEXT PRIMARY KEY, session_id TEXT NOT NULL REFERENCES sessions(id),
      learner_id TEXT NOT NULL, request_key TEXT NOT NULL UNIQUE,
      status TEXT NOT NULL CHECK(status IN ('requested','confirmed','waitlisted','cancelled','attended','no_show')),
      payment_status TEXT NOT NULL DEFAULT 'unpaid' CHECK(payment_status IN ('unpaid','paid','refunded','not_required')),
      version INTEGER NOT NULL DEFAULT 1, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
    CREATE UNIQUE INDEX IF NOT EXISTS active_learner_session ON bookings(session_id, learner_id)
      WHERE status IN ('requested','confirmed','waitlisted','attended','no_show');
    CREATE TABLE IF NOT EXISTS audit (
      id INTEGER PRIMARY KEY AUTOINCREMENT, booking_id TEXT REFERENCES bookings(id),
      session_id TEXT NOT NULL REFERENCES sessions(id), action TEXT NOT NULL,
      from_status TEXT, to_status TEXT, actor TEXT NOT NULL,
      at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
    CREATE INDEX IF NOT EXISTS bookings_session_status ON bookings(session_id,status);
    CREATE TABLE IF NOT EXISTS entitlements (
      id TEXT PRIMARY KEY, product TEXT NOT NULL CHECK(product IN ('four_class','annual')),
      owner_id TEXT NOT NULL, start_date TEXT NOT NULL, end_date TEXT,
      reference TEXT NOT NULL UNIQUE, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
    CREATE TABLE IF NOT EXISTS entitlement_learners (
      entitlement_id TEXT NOT NULL REFERENCES entitlements(id), learner_id TEXT NOT NULL,
      PRIMARY KEY(entitlement_id,learner_id)
    );
    CREATE TABLE IF NOT EXISTS entitlement_eligible_sessions (
      session_id TEXT NOT NULL REFERENCES sessions(id), product TEXT NOT NULL CHECK(product IN ('four_class','annual')),
      PRIMARY KEY(session_id,product)
    );
    CREATE TABLE IF NOT EXISTS entitlement_uses (
      booking_id TEXT PRIMARY KEY REFERENCES bookings(id), entitlement_id TEXT NOT NULL REFERENCES entitlements(id),
      period INTEGER NOT NULL, state TEXT NOT NULL CHECK(state IN ('held','redeemed','released','review')),
      updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
    CREATE TABLE IF NOT EXISTS entitlement_history (
      id INTEGER PRIMARY KEY AUTOINCREMENT, entitlement_id TEXT NOT NULL REFERENCES entitlements(id),
      booking_id TEXT REFERENCES bookings(id), action TEXT NOT NULL, detail TEXT NOT NULL,
      at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
    CREATE TABLE IF NOT EXISTS guest_access (
      learner_id TEXT PRIMARY KEY, token_hash TEXT NOT NULL UNIQUE,
      expires_at INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS guest_credit_requests (
      learner_id TEXT NOT NULL, request_key TEXT NOT NULL,
      booking_id TEXT NOT NULL UNIQUE REFERENCES bookings(id),
      entitlement_id TEXT NOT NULL REFERENCES entitlements(id),
      PRIMARY KEY(learner_id,request_key)
    );
    CREATE TABLE IF NOT EXISTS test_fee_sessions (
      session_id TEXT PRIMARY KEY REFERENCES sessions(id), amount_cents INTEGER NOT NULL CHECK(amount_cents=15800)
    );
    CREATE TABLE IF NOT EXISTS test_payment_attempts (
      id TEXT PRIMARY KEY, booking_id TEXT NOT NULL REFERENCES bookings(id),
      request_key TEXT NOT NULL, amount_cents INTEGER NOT NULL CHECK(amount_cents=15800),
      outcome TEXT NOT NULL CHECK(outcome IN ('succeeded','failed')),
      at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      UNIQUE(booking_id,request_key)
    );
    CREATE UNIQUE INDEX IF NOT EXISTS test_payment_one_success ON test_payment_attempts(booking_id) WHERE outcome='succeeded';
    CREATE TABLE IF NOT EXISTS notification_previews (
      id TEXT PRIMARY KEY, booking_id TEXT NOT NULL REFERENCES bookings(id),
      kind TEXT NOT NULL CHECK(kind IN ('confirmation','class_reminder','cancellation')),
      state TEXT NOT NULL CHECK(state IN ('prepared','withdrawn')),
      subject_en TEXT NOT NULL, subject_zh TEXT NOT NULL, body_en TEXT NOT NULL, body_zh TEXT NOT NULL,
      reference_sgt TEXT, actor TEXT NOT NULL, at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      UNIQUE(booking_id,kind)
    );
    CREATE TABLE IF NOT EXISTS member_event_sessions (
      session_id TEXT PRIMARY KEY REFERENCES sessions(id)
    );
    CREATE TABLE IF NOT EXISTS member_event_requests (
      learner_id TEXT NOT NULL, request_key TEXT NOT NULL,
      booking_id TEXT NOT NULL UNIQUE REFERENCES bookings(id),
      entitlement_id TEXT NOT NULL REFERENCES entitlements(id),
      PRIMARY KEY(learner_id,request_key)
    );
    CREATE TABLE IF NOT EXISTS certificate_eligible_sessions (
      session_id TEXT PRIMARY KEY REFERENCES sessions(id)
    );
    CREATE TABLE IF NOT EXISTS test_certificates (
      code TEXT PRIMARY KEY, booking_id TEXT NOT NULL UNIQUE REFERENCES bookings(id),
      state TEXT NOT NULL CHECK(state IN ('issued','revoked')),
      issued_by TEXT NOT NULL, issued_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      revoked_by TEXT, revoked_at TEXT
    );
    CREATE TABLE IF NOT EXISTS centres (
      id TEXT PRIMARY KEY, name_en TEXT NOT NULL, name_zh TEXT NOT NULL
    );
    INSERT OR IGNORE INTO centres(id,name_en,name_zh) VALUES('demo-main','Main test centre','总部测试中心'),('demo-branch','Branch test centre','分中心测试中心');
    CREATE TABLE IF NOT EXISTS session_centres (
      session_id TEXT PRIMARY KEY REFERENCES sessions(id),
      centre_id TEXT NOT NULL REFERENCES centres(id)
    );
    INSERT OR IGNORE INTO session_centres(session_id,centre_id) SELECT id,'demo-main' FROM sessions;
    CREATE INDEX IF NOT EXISTS entitlement_use_index ON entitlement_uses(entitlement_id,period,state);
  `);
  const tx = fn => { db.exec('BEGIN IMMEDIATE'); try { const value = fn(); db.exec('COMMIT');return value; } catch(error) { db.exec('ROLLBACK');throw error; } };
  const session = id => { const row=db.prepare('SELECT * FROM sessions WHERE id=?').get(id); if(!row) throw new BookingError('not_found','Session not found',404); return row; };
  const booking = id => { const row=db.prepare('SELECT * FROM bookings WHERE id=?').get(id); if(!row) throw new BookingError('not_found','Booking not found',404); return row; };
  const counts = id => {const row = db.prepare("SELECT count(*) AS occupied FROM bookings WHERE session_id=? AND status IN ('requested','confirmed','attended','no_show')").get(id); return row.occupied;};
  const audit = (sessionId,bookingId,action,from,to,actor) => db.prepare('INSERT INTO audit(session_id,booking_id,action,from_status,to_status,actor) VALUES(?,?,?,?,?,?)').run(sessionId,bookingId,action,from,to,actor);
  const certificateEnabled=id=>!!db.prepare('SELECT 1 FROM certificate_eligible_sessions WHERE session_id=?').get(id);
  const memberOnly=id=>!!db.prepare('SELECT 1 FROM member_event_sessions WHERE session_id=?').get(id);
  function centreFor(id){session(id);const row=db.prepare('SELECT c.id,c.name_en,c.name_zh FROM session_centres sc JOIN centres c ON c.id=sc.centre_id WHERE sc.session_id=?').get(id);if(!row)throw new BookingError('centre_unassigned','Session has no assigned test centre',409);return row;}
  function listCentres(){return db.prepare('SELECT * FROM centres ORDER BY id').all();}
  function assignSessionCentre(sessionId,centreId,actor='staff'){
    centreId=validId(centreId,'centre id');
    return tx(()=>{const s=session(sessionId),previous=centreFor(s.id);
      if(!db.prepare('SELECT 1 FROM centres WHERE id=?').get(centreId))throw new BookingError('not_found','Test centre not found',404);
      if(previous.id===centreId)return summary(s.id);
      if(s.status!=='planned'||db.prepare('SELECT 1 FROM bookings WHERE session_id=?').get(s.id))throw new BookingError('centre_locked','Only unopened sessions without bookings may change centre',409);
      db.prepare('UPDATE session_centres SET centre_id=? WHERE session_id=?').run(centreId,s.id);
      audit(s.id,null,'centre_assignment',previous.id,centreId,actor);return summary(s.id);
    });
  }
  const summary = id => {const s=session(id);const occupied=counts(id);const waiting=db.prepare("SELECT count(*) AS n FROM bookings WHERE session_id=? AND status='waitlisted'").get(id).n;
    return {...s,centre:centreFor(id),member_only:memberOnly(id),occupied,waiting,remaining:s.status==='open'?Math.max(0,s.capacity-occupied):null};};
  const rules={four_class:{credits:4,priceCents:56800},annual:{credits:12,priceCents:99800}};
  const dateCheck=(value,label)=>{if(typeof value!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(value))throw new BookingError('invalid_date',label+' is invalid');const d=new Date(value+'T00:00:00Z');if(!Number.isFinite(d.getTime())||d.toISOString().slice(0,10)!==value)throw new BookingError('invalid_date',label+' is invalid');return value;};
  const plusMonths=(date,n)=>{const [y,m,d]=date.split('-').map(Number);const first=new Date(Date.UTC(y,m-1+n,1));const max=new Date(Date.UTC(first.getUTCFullYear(),first.getUTCMonth()+1,0)).getUTCDate();first.setUTCDate(Math.min(d,max));return first.toISOString().slice(0,10);};
  const entitlement=id=>{const row=db.prepare('SELECT * FROM entitlements WHERE id=?').get(id);if(!row)throw new BookingError('not_found','Entitlement not found',404);return row;};
  const history=(id,bookingId,action,detail)=>db.prepare('INSERT INTO entitlement_history(entitlement_id,booking_id,action,detail) VALUES(?,?,?,?)').run(id,bookingId,action,detail);
  function issueEntitlement({product,ownerId,startDate,endDate=null,reference}){
    if(!Object.hasOwn(rules,product))throw new BookingError('invalid_product','Unknown product');
    ownerId=validId(ownerId,'owner id');reference=validId(reference,'payment reference');startDate=dateCheck(startDate,'start date');
    if(product==='annual'){if(endDate!==null&&endDate!==plusMonths(startDate,12))throw new BookingError('invalid_date','Annual membership lasts 12 months');endDate=plusMonths(startDate,12);}
    else if(endDate!==null){endDate=dateCheck(endDate,'end date');if(endDate<=startDate)throw new BookingError('invalid_date','End date must follow start date');}
    return tx(()=>{const prior=db.prepare('SELECT * FROM entitlements WHERE reference=?').get(reference);if(prior){if(prior.product!==product||prior.owner_id!==ownerId||prior.start_date!==startDate||prior.end_date!==endDate)throw new BookingError('reference_conflict','Reference used by another entitlement',409);return entitlementSummary(prior.id);}
      const id=randomUUID();db.prepare('INSERT INTO entitlements(id,product,owner_id,start_date,end_date,reference) VALUES(?,?,?,?,?,?)').run(id,product,ownerId,startDate,endDate,reference);
      db.prepare('INSERT INTO entitlement_learners(entitlement_id,learner_id) VALUES(?,?)').run(id,ownerId);history(id,null,'issued','Manual test entitlement issued');return entitlementSummary(id);});
  }
  function authorizeLearner(id,learnerId){learnerId=validId(learnerId,'learner id');return tx(()=>{const e=entitlement(id);if(e.product!=='four_class'&&learnerId!==e.owner_id)throw new BookingError('non_transferable','Annual membership is non-transferable',409);const r=db.prepare('INSERT OR IGNORE INTO entitlement_learners(entitlement_id,learner_id) VALUES(?,?)').run(id,learnerId);if(r.changes)history(id,null,'learner_authorized',learnerId);return entitlementSummary(id);});}
  function setSessionEligibility(id,product,eligible,actor='staff'){if(!Object.hasOwn(rules,product)||typeof eligible!=='boolean')throw new BookingError('invalid_input','Product and eligibility required');return tx(()=>{session(id);if(eligible&&memberOnly(id))throw new BookingError('member_event','Member activities do not use course credits',409);
    if(!eligible&&db.prepare("SELECT 1 FROM entitlement_uses u JOIN entitlements e ON e.id=u.entitlement_id JOIN bookings b ON b.id=u.booking_id WHERE b.session_id=? AND e.product=? AND u.state IN ('held','review') LIMIT 1").get(id,product))throw new BookingError('eligibility_conflict','Existing credit holds require review',409);
    if(eligible)db.prepare('INSERT OR IGNORE INTO entitlement_eligible_sessions(session_id,product) VALUES(?,?)').run(id,product);else db.prepare('DELETE FROM entitlement_eligible_sessions WHERE session_id=? AND product=?').run(id,product);audit(id,null,'entitlement_eligibility',product,String(eligible),actor);return {sessionId:id,product,eligible};});}
  function periodFor(e,date){if(date<e.start_date||(e.end_date&&date>=e.end_date))throw new BookingError('outside_validity','Class outside entitlement validity',409);if(e.product==='four_class')return 0;for(let i=0;i<12;i++)if(date<plusMonths(e.start_date,i+1))return i+1;throw new BookingError('outside_validity','Class outside membership validity',409);}
  function usage(id,period){return db.prepare("SELECT state,count(*) AS n FROM entitlement_uses WHERE entitlement_id=? AND period=? AND state IN ('held','redeemed','review') GROUP BY state").all(id,period).reduce((o,r)=>({...o,[r.state]:r.n}),{held:0,redeemed:0,review:0});}
  function entitlementSummary(id){const e=entitlement(id);const periods=Array.from({length:e.product==='four_class'?1:12},(_,i)=>{const period=e.product==='four_class'?0:i+1,limit=e.product==='four_class'?4:1,u=usage(id,period);return {period,limit,...u,available:limit-u.held-u.redeemed-u.review,start:e.product==='annual'?plusMonths(e.start_date,i):e.start_date,end:e.product==='annual'?plusMonths(e.start_date,i+1):e.end_date};});return {...e,price_cents:rules[e.product].priceCents,authorized_learners:db.prepare('SELECT learner_id FROM entitlement_learners WHERE entitlement_id=? ORDER BY learner_id').all(id).map(r=>r.learner_id),periods,available:periods.reduce((v,p)=>v+p.available,0)};}
  function creditPeriodFor(e,s,learnerId){
    if(!db.prepare('SELECT 1 FROM entitlement_learners WHERE entitlement_id=? AND learner_id=?').get(e.id,learnerId))throw new BookingError('learner_not_authorized','Learner not eligible for this entitlement',409);
    if(!db.prepare('SELECT 1 FROM entitlement_eligible_sessions WHERE session_id=? AND product=?').get(s.id,e.product))throw new BookingError('session_not_eligible','Session has not been designated for this product',409);
    const period=periodFor(e,s.date),u=usage(e.id,period),limit=e.product==='four_class'?4:1;
    if(u.held+u.redeemed+u.review>=limit)throw new BookingError('credit_unavailable','No available credit for this period',409);
    return period;
  }
  function holdCredit(b,e,s,actor){
    const period=creditPeriodFor(e,s,b.learner_id);
    db.prepare("INSERT INTO entitlement_uses(booking_id,entitlement_id,period,state) VALUES(?,?,?,'held')").run(b.id,e.id,period);
    db.prepare("UPDATE bookings SET version=version+1 WHERE id=?").run(b.id);
    history(e.id,b.id,'credit_held',String(period));audit(s.id,b.id,'entitlement_hold',null,'held',actor);
  }
  function attachEntitlement(bookingId,entitlementId,expectedVersion,actor='staff'){if(!Number.isInteger(expectedVersion))throw new BookingError('invalid_version','Expected booking version is required');
    return tx(()=>{const b=booking(bookingId),e=entitlement(entitlementId),s=session(b.session_id);if(b.version!==expectedVersion)throw new BookingError('stale_version','Booking changed; refresh first',409);
      if(!['requested','confirmed'].includes(b.status))throw new BookingError('invalid_booking_state','Only active seat reservations can hold a credit',409);
      if(b.payment_status!=='unpaid')throw new BookingError('payment_conflict','Booking already has a payment record',409);
      if(db.prepare('SELECT 1 FROM entitlement_uses WHERE booking_id=?').get(bookingId))throw new BookingError('already_attached','Entitlement already attached',409);
      holdCredit(b,e,s,actor);return {booking:booking(b.id),entitlement:entitlementSummary(e.id)};});
  }
  function updateCreditForStatus(b,target){const use=db.prepare('SELECT * FROM entitlement_uses WHERE booking_id=?').get(b.id);if(!use||use.state!=='held')return;
    const next=target==='attended'?'redeemed':target==='cancelled'?'released':target==='no_show'?'review':null;if(!next)return;
    db.prepare('UPDATE entitlement_uses SET state=?,updated_at=CURRENT_TIMESTAMP WHERE booking_id=?').run(next,b.id);history(use.entitlement_id,b.id,'credit_'+next,String(use.period));}
  function resolveNoShowCredit(bookingId,decision,expectedVersion){if(!['redeemed','released'].includes(decision)||!Number.isInteger(expectedVersion))throw new BookingError('invalid_input','Explicit resolution and version required');
    return tx(()=>{const b=booking(bookingId),u=db.prepare('SELECT * FROM entitlement_uses WHERE booking_id=?').get(bookingId);if(b.version!==expectedVersion)throw new BookingError('stale_version','Booking changed; refresh first',409);if(b.status!=='no_show'||u?.state!=='review')throw new BookingError('invalid_state','No unresolved no-show credit',409);db.prepare('UPDATE entitlement_uses SET state=?,updated_at=CURRENT_TIMESTAMP WHERE booking_id=?').run(decision,b.id);db.prepare('UPDATE bookings SET version=version+1 WHERE id=?').run(b.id);history(u.entitlement_id,b.id,'no_show_'+decision,String(u.period));return entitlementSummary(u.entitlement_id);});
  }
  // Local test credential: staff verifies the synthetic learner out of band.
  const demoLearner=value=>{if(typeof value!=='string'||!/^demo-[a-z0-9-]{1,60}$/.test(value))throw new BookingError('demo_only','Use a synthetic demo learner ID');return value;};
  const accessHash=code=>createHash('sha256').update(code).digest('hex');
  function issueGuestAccess(learnerId,now=Date.now()){
    learnerId=demoLearner(learnerId);
    return tx(()=>{
      const exists=db.prepare('SELECT 1 FROM bookings WHERE learner_id=? UNION SELECT 1 FROM entitlement_learners WHERE learner_id=? LIMIT 1').get(learnerId,learnerId);
      if(!exists)throw new BookingError('unknown_learner','No test booking or entitlement for this learner',404);
      const code=randomBytes(24).toString('base64url'),expiresAt=now+30*60*1000;
      db.prepare('INSERT INTO guest_access(learner_id,token_hash,expires_at) VALUES(?,?,?) ON CONFLICT(learner_id) DO UPDATE SET token_hash=excluded.token_hash,expires_at=excluded.expires_at').run(learnerId,accessHash(code),expiresAt);
      return {code,expiresAt};
    });
  }
  function revokeGuestAccess(learnerId){learnerId=demoLearner(learnerId);db.prepare('DELETE FROM guest_access WHERE learner_id=?').run(learnerId);return {revoked:true};}
  function guestIdentity(code,now=Date.now()){
    if(typeof code!=='string'||!(/^[A-Za-z0-9_-]{32}$/).test(code))throw new BookingError('guest_access_required','Valid guest access code required',401);
    const row=db.prepare('SELECT learner_id,expires_at FROM guest_access WHERE token_hash=?').get(accessHash(code));
    if(!row||row.expires_at<=now)throw new BookingError('guest_access_required','Access code invalid or expired',401);
    return row;
  }
  const guestSelection=(code,id)=>accessHash('credit-option:'+code+':'+id);
  const learnerEntitlements=learnerId=>db.prepare('SELECT e.* FROM entitlements e JOIN entitlement_learners l ON e.id=l.entitlement_id WHERE l.learner_id=? ORDER BY e.created_at,e.rowid').all(learnerId);
  function guestCreditOptions(code,now=Date.now()){
    const learnerId=guestIdentity(code,now).learner_id;
    const sessions=db.prepare("SELECT * FROM sessions WHERE status='open' ORDER BY date,start,id").all();
    const options=[];
    for(const e of learnerEntitlements(learnerId))for(const s of sessions){
      if(db.prepare("SELECT 1 FROM bookings WHERE session_id=? AND learner_id=? AND status IN ('requested','confirmed','waitlisted','attended','no_show')").get(s.id,learnerId))continue;
      let period;try{period=creditPeriodFor(e,s,learnerId);}catch(error){if(error instanceof BookingError)continue;throw error;}
      const remaining=Math.max(0,s.capacity-counts(s.id));
      options.push({selection:guestSelection(code,e.id),product:e.product,relationship:e.owner_id===learnerId?'owner':'shared',period,start_date:e.start_date,session_id:s.id,date:s.date,start:s.start,end:s.end,title_en:s.title_en,title_zh:s.title_zh,centre:centreFor(s.id),remaining});
    }
    return {options};
  }
  function guestReserveCredit(code,{sessionId,selection,requestKey},now=Date.now()){
    sessionId=validId(sessionId,'session id');requestKey=validId(requestKey,'request key');
    if(typeof selection!=='string'||!/^[a-f0-9]{64}$/.test(selection))throw new BookingError('invalid_selection','Select an available credit option');
    return tx(()=>{
      const learnerId=guestIdentity(code,now).learner_id;
      const e=learnerEntitlements(learnerId).find(r=>guestSelection(code,r.id)===selection);
      if(!e)throw new BookingError('invalid_selection','Select an available credit option',409);
      const previous=db.prepare('SELECT * FROM guest_credit_requests WHERE learner_id=? AND request_key=?').get(learnerId,requestKey);
      if(previous){const b=booking(previous.booking_id);if(b.session_id!==sessionId||previous.entitlement_id!==e.id)throw new BookingError('idempotency_conflict','Request already used for another booking',409);return {booking:b,session:summary(sessionId),replayed:true};}
      const s=session(sessionId);if(s.status!=='open')throw new BookingError('not_open','Registration is not open',409);
      if(memberOnly(s.id))throw new BookingError('member_event','Use verified member activity registration',409);
      if(db.prepare("SELECT 1 FROM bookings WHERE session_id=? AND learner_id=? AND status IN ('requested','confirmed','waitlisted','attended','no_show')").get(s.id,learnerId))throw new BookingError('duplicate_booking','You already have an active booking',409);
      if(counts(s.id)>=s.capacity)throw new BookingError('class_full','Class is full; no seat or credit was reserved',409);
      creditPeriodFor(e,s,learnerId);
      const id=randomUUID();
      db.prepare("INSERT INTO bookings(id,session_id,learner_id,request_key,status) VALUES(?,?,?,?,'requested')").run(id,s.id,learnerId,randomUUID());
      audit(s.id,id,'reserve',null,'requested','verified_guest');
      holdCredit(booking(id),e,s,'verified_guest');
      db.prepare('INSERT INTO guest_credit_requests(learner_id,request_key,booking_id,entitlement_id) VALUES(?,?,?,?)').run(learnerId,requestKey,id,e.id);
      return {booking:booking(id),session:summary(s.id),replayed:false};
    });
  }
  function setTestFee(sessionId,enabled,actor='staff'){
    if(typeof enabled!=='boolean')throw new BookingError('invalid_input','Select whether to enable test payment');
    return tx(()=>{session(sessionId);if(enabled&&memberOnly(sessionId))throw new BookingError('member_event','Member activities use no test payment',409);
      if(enabled)db.prepare('INSERT OR IGNORE INTO test_fee_sessions(session_id,amount_cents) VALUES(?,15800)').run(sessionId);
      else db.prepare('DELETE FROM test_fee_sessions WHERE session_id=?').run(sessionId);
      audit(sessionId,null,'test_fee_configuration',null,enabled?'SGD 158 test':'disabled',actor);
      return getTestFee(sessionId);
    });
  }
  function getTestFee(sessionId){session(sessionId);const fee=db.prepare('SELECT amount_cents FROM test_fee_sessions WHERE session_id=?').get(sessionId);return {enabled:!!fee,amount_cents:fee?.amount_cents??null,currency:'SGD'};}
  function testPaymentView(b){
    const fee=getTestFee(b.session_id);
    const attempts=db.prepare('SELECT id,amount_cents,outcome,at FROM test_payment_attempts WHERE booking_id=? ORDER BY rowid DESC').all(b.id);
    const credit=db.prepare("SELECT 1 FROM entitlement_uses WHERE booking_id=? AND state IN ('held','redeemed','review')").get(b.id);
    return {eligible:fee.enabled&&session(b.session_id).status==='open'&&['requested','confirmed'].includes(b.status)&&b.payment_status==='unpaid'&&!credit,amount_cents:fee.amount_cents,currency:'SGD',attempts};
  }
  function simulateGuestPayment(code,{bookingId,requestKey,outcome},now=Date.now()){
    bookingId=validId(bookingId,'booking id');requestKey=validId(requestKey,'request key');
    if(!['succeeded','failed'].includes(outcome))throw new BookingError('invalid_outcome','Choose a simulated result');
    return tx(()=>{const learnerId=guestIdentity(code,now).learner_id;
      const b=db.prepare('SELECT * FROM bookings WHERE id=? AND learner_id=?').get(bookingId,learnerId);
      if(!b)throw new BookingError('not_found','Booking not found',404);
      const previous=db.prepare('SELECT id,amount_cents,outcome,at FROM test_payment_attempts WHERE booking_id=? AND request_key=?').get(b.id,requestKey);
      if(previous){if(previous.outcome!==outcome)throw new BookingError('idempotency_conflict','Test request already used',409);return {attempt:previous,payment_status:b.payment_status,replayed:true};}
      const view=testPaymentView(b);if(!view.eligible)throw new BookingError('payment_unavailable','Test payment not available for this booking',409);
      const id='test-'+randomUUID();
      db.prepare('INSERT INTO test_payment_attempts(id,booking_id,request_key,amount_cents,outcome) VALUES(?,?,?,?,?)').run(id,b.id,requestKey,view.amount_cents,outcome);
      if(outcome==='succeeded'){db.prepare("UPDATE bookings SET payment_status='paid',version=version+1 WHERE id=?").run(b.id);}
      audit(b.session_id,b.id,'simulated_payment',b.payment_status,outcome==='succeeded'?'paid':'failed','verified_guest');
      return {attempt:db.prepare('SELECT id,amount_cents,outcome,at FROM test_payment_attempts WHERE id=?').get(id),payment_status:booking(b.id).payment_status,replayed:false};
    });
  }
  function previewMessage(b,kind,actor,referenceSgt=null){
    const s=session(b.session_id),when=s.date+' '+s.start+'–'+s.end+' SGT',zh=s.date+' '+s.start+'–'+s.end+'（新加坡时间）';
    const templates={
      confirmation:['Booking confirmed','预约已确认','Your booking for '+s.title_en+' on '+when+' is confirmed.','您预约的'+s.title_zh+'（'+zh+'）已确认。'],
      class_reminder:['Class reminder','上课提醒','Your confirmed class '+s.title_en+' is coming up on '+when+'.','您已确认的课程'+s.title_zh+'将于'+zh+'开始。'],
      cancellation:['Booking cancelled','预约已取消','Your booking for '+s.title_en+' on '+when+' has been cancelled.','您预约的'+s.title_zh+'（'+zh+'）已取消。']
    };
    const [subjectEn,subjectZh,bodyEn,bodyZh]=templates[kind];
    const r=db.prepare("INSERT OR IGNORE INTO notification_previews(id,booking_id,kind,state,subject_en,subject_zh,body_en,body_zh,reference_sgt,actor) VALUES(?,?,?,'prepared',?,?,?,?,?,?)").run(randomUUID(),b.id,kind,subjectEn,subjectZh,bodyEn,bodyZh,referenceSgt,actor);
    return r.changes;
  }
  function singaporeTime(value){
    if(typeof value!=='string'||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value))throw new BookingError('invalid_time','Use a valid Singapore date and time');
    dateCheck(value.slice(0,10),'reference date');
    const [h,m]=value.slice(11).split(':').map(Number);
    if(h>23||m>59)throw new BookingError('invalid_time','Use a valid Singapore date and time');
    const ms=Date.parse(value+':00+08:00');if(!Number.isFinite(ms))throw new BookingError('invalid_time','Use a valid Singapore date and time');return ms;
  }
  function listNotificationPreviews(sessionId){
    session(sessionId);return db.prepare('SELECT n.*,b.learner_id FROM notification_previews n JOIN bookings b ON n.booking_id=b.id WHERE b.session_id=? ORDER BY n.rowid DESC').all(sessionId);
  }
  function prepareReminderPreviews(sessionId,referenceSgt,actor='staff'){
    const at=singaporeTime(referenceSgt);
    return tx(()=>{const s=session(sessionId),start=singaporeTime(s.date+'T'+s.start);
      let created=0;
      if(s.status==='open'&&start>at&&start-at<=24*60*60*1000){for(const b of db.prepare("SELECT * FROM bookings WHERE session_id=? AND status='confirmed' ORDER BY rowid").all(s.id))created+=previewMessage(b,'class_reminder',actor,referenceSgt);}
      return {created,reference_sgt:referenceSgt,within_window:s.status==='open'&&start>at&&start-at<=24*60*60*1000};
    });
  }
  function setMemberEvent(sessionId,enabled,actor='staff'){
    if(typeof enabled!=='boolean')throw new BookingError('invalid_input','Choose member activity status');
    return tx(()=>{const s=session(sessionId);if(memberOnly(sessionId)===enabled)return summary(sessionId);
      if(s.programme!=='special-events')throw new BookingError('not_special_event','Only designated special programme sessions can be member activities',409);
      if(db.prepare('SELECT 1 FROM bookings WHERE session_id=?').get(sessionId))throw new BookingError('booking_exists','Cannot change member-only status after a booking exists',409);
      if(enabled&&(db.prepare('SELECT 1 FROM entitlement_eligible_sessions WHERE session_id=?').get(sessionId)||getTestFee(sessionId).enabled||certificateEnabled(sessionId)))throw new BookingError('product_conflict','Remove course-credit, payment and certificate eligibility before designation',409);
      if(enabled)db.prepare('INSERT INTO member_event_sessions(session_id) VALUES(?)').run(sessionId);
      else db.prepare('DELETE FROM member_event_sessions WHERE session_id=?').run(sessionId);
      audit(s.id,null,'member_event_designation',String(!enabled),String(enabled),actor);return summary(sessionId);
    });
  }
  const memberEntitlement=(learnerId,date)=>db.prepare("SELECT id FROM entitlements WHERE owner_id=? AND product='annual' AND start_date<=? AND end_date>? ORDER BY created_at,rowid LIMIT 1").get(learnerId,date,date);
  function guestMemberEvents(code,now=Date.now()){
    const learnerId=guestIdentity(code,now).learner_id;
    const items=db.prepare("SELECT s.* FROM sessions s JOIN member_event_sessions e ON e.session_id=s.id WHERE s.status='open' ORDER BY s.date,s.start,s.id").all();
    return {events:items.filter(s=>memberEntitlement(learnerId,s.date)&&!db.prepare("SELECT 1 FROM bookings WHERE session_id=? AND learner_id=? AND status IN ('requested','confirmed','waitlisted','attended','no_show')").get(s.id,learnerId)).map(s=>({session_id:s.id,date:s.date,start:s.start,end:s.end,title_en:s.title_en,title_zh:s.title_zh,centre:centreFor(s.id),remaining:Math.max(0,s.capacity-counts(s.id))}))};
  }
  function guestReserveMemberEvent(code,{sessionId,requestKey},now=Date.now()){
    sessionId=validId(sessionId,'session id');requestKey=validId(requestKey,'request key');
    return tx(()=>{const learnerId=guestIdentity(code,now).learner_id;
      const previous=db.prepare('SELECT * FROM member_event_requests WHERE learner_id=? AND request_key=?').get(learnerId,requestKey);
      if(previous){const b=booking(previous.booking_id);if(b.session_id!==sessionId)throw new BookingError('idempotency_conflict','Request already used for another activity',409);return {booking:b,session:summary(sessionId),replayed:true};}
      const s=session(sessionId);if(!memberOnly(s.id)||s.status!=='open')throw new BookingError('not_open','Member activity is not open',409);
      const e=memberEntitlement(learnerId,s.date);if(!e)throw new BookingError('member_required','An annual membership valid on the activity date is required',409);
      if(db.prepare("SELECT 1 FROM bookings WHERE session_id=? AND learner_id=? AND status IN ('requested','confirmed','waitlisted','attended','no_show')").get(s.id,learnerId))throw new BookingError('duplicate_booking','You already have an active registration',409);
      if(counts(s.id)>=s.capacity)throw new BookingError('class_full','Activity is full; no seat was reserved',409);
      const id=randomUUID();
      db.prepare("INSERT INTO bookings(id,session_id,learner_id,request_key,status,payment_status) VALUES(?,?,?,?,'requested','not_required')").run(id,s.id,learnerId,randomUUID());
      db.prepare('INSERT INTO member_event_requests(learner_id,request_key,booking_id,entitlement_id) VALUES(?,?,?,?)').run(learnerId,requestKey,id,e.id);
      audit(s.id,id,'member_event_reserve',null,'requested','verified_guest');return {booking:booking(id),session:summary(s.id),replayed:false};
    });
  }
  function setCertificateEligibility(sessionId,enabled,actor='staff'){
    if(typeof enabled!=='boolean')throw new BookingError('invalid_input','Choose test certificate eligibility');
    return tx(()=>{const s=session(sessionId);if(enabled&&memberOnly(s.id))throw new BookingError('member_event','Member activities cannot issue training attendance records',409);
      if(enabled)db.prepare('INSERT OR IGNORE INTO certificate_eligible_sessions(session_id) VALUES(?)').run(s.id);
      else db.prepare('DELETE FROM certificate_eligible_sessions WHERE session_id=?').run(s.id);
      audit(s.id,null,'certificate_eligibility',null,String(enabled),actor);return {enabled};
    });
  }
  function certificateView(bookingId){
    const b=booking(bookingId),row=db.prepare('SELECT code,state,issued_at,revoked_at FROM test_certificates WHERE booking_id=?').get(b.id);
    return row||null;
  }
  function issueTestCertificate(bookingId,reviewed,actor='staff'){
    if(reviewed!==true)throw new BookingError('review_required','Explicit review of attendance is required');
    return tx(()=>{const b=booking(bookingId),s=session(b.session_id);
      const prior=certificateView(b.id);if(prior)return prior;
      if(b.status!=='attended'||!certificateEnabled(s.id)||memberOnly(s.id))throw new BookingError('not_eligible','Only reviewed attended bookings in designated training sessions qualify',409);
      const code='PTH-TEST-'+randomBytes(12).toString('hex').toUpperCase();
      db.prepare("INSERT INTO test_certificates(code,booking_id,state,issued_by) VALUES(?,?,'issued',?)").run(code,b.id,actor);
      audit(s.id,b.id,'test_certificate_issued',null,'issued',actor);return certificateView(b.id);
    });
  }
  function revokeTestCertificate(bookingId,actor='staff'){
    return tx(()=>{const b=booking(bookingId),prior=certificateView(b.id);if(!prior)throw new BookingError('not_found','Test certificate not found',404);
      if(prior.state==='issued'){db.prepare("UPDATE test_certificates SET state='revoked',revoked_by=?,revoked_at=CURRENT_TIMESTAMP WHERE booking_id=?").run(actor,b.id);audit(b.session_id,b.id,'test_certificate_revoked','issued','revoked',actor);}
      return certificateView(b.id);
    });
  }
  function verifyTestCertificate(code){
    if(typeof code!=='string'||!/^PTH-TEST-[0-9A-F]{24}$/.test(code.trim().toUpperCase()))return {status:'not_found'};
    const row=db.prepare('SELECT c.state,c.issued_at,s.title_en,s.title_zh,s.date FROM test_certificates c JOIN bookings b ON b.id=c.booking_id JOIN sessions s ON s.id=b.session_id WHERE c.code=?').get(code.trim().toUpperCase());
    if(!row)return {status:'not_found'};
    if(row.state==='revoked')return {status:'revoked'};
    return {status:'verified',record_type:'test_attendance_only',title_en:row.title_en,title_zh:row.title_zh,course_date:row.date,issued_at:row.issued_at};
  }
  function guestAccount(code,now=Date.now()){
    const identity=guestIdentity(code,now),learnerId=identity.learner_id;
    const bookings=db.prepare('SELECT b.id,b.status,b.payment_status,b.session_id,b.version,s.date,s.start,s.end,s.title_en,s.title_zh FROM bookings b JOIN sessions s ON s.id=b.session_id WHERE b.learner_id=? ORDER BY s.date,s.start,b.created_at').all(learnerId).map(b=>{
      const use=db.prepare('SELECT period,state FROM entitlement_uses WHERE booking_id=?').get(b.id);
      return {...b,centre:centreFor(b.session_id),certificate:certificateView(b.id),member_event:memberOnly(b.session_id),credit:use||null,test_payment:testPaymentView(b),notification_previews:db.prepare('SELECT kind,state,subject_en,subject_zh,body_en,body_zh FROM notification_previews WHERE booking_id=? ORDER BY rowid').all(b.id)};
    });
    const entitlements=db.prepare('SELECT entitlement_id FROM entitlement_learners WHERE learner_id=? ORDER BY entitlement_id').all(learnerId).map(r=>{
      const e=entitlementSummary(r.entitlement_id);
      return {product:e.product,relationship:e.owner_id===learnerId?'owner':'shared',start_date:e.start_date,end_date:e.end_date,periods:e.periods,available:e.available};
    });
    return {bookings,entitlements,expiresAt:identity.expires_at};
  }
  function importPlannedSessions(rows) {
    return tx(()=>{const insert=db.prepare('INSERT OR IGNORE INTO sessions(id,date,start,end,programme,title_en,title_zh,status) VALUES(?,?,?,?,?,?,?,\'planned\')');
      for(const r of rows)insert.run(r.id,r.date,r.start,r.end,r.programme,r.titleEn,r.titleZh);
      db.exec("INSERT OR IGNORE INTO session_centres(session_id,centre_id) SELECT id,'demo-main' FROM sessions");
      return db.prepare('SELECT count(*) AS n FROM sessions').get().n;});
  }
  function setCapacityAndOpen(id,capacity,actor='staff') {
    validId(id,'session id');if(!Number.isInteger(capacity)||capacity<1||capacity>1000)throw new BookingError('invalid_capacity','Capacity must be an integer from 1 to 1000');
    return tx(()=>{const s=session(id);if(s.status==='cancelled')throw new BookingError('invalid_state','Cancelled session cannot be opened',409);if(capacity<counts(id))throw new BookingError('capacity_conflict','Capacity is below active reservations',409);
      db.prepare("UPDATE sessions SET capacity=?,status='open' WHERE id=?").run(capacity,id);
      audit(id,null,'open_session',s.status,'open',actor);
      promote(id,actor);return summary(id);});
  }
  function promote(id,actor) {
    const s=session(id);if(s.status!=='open')return [];
    const promoted=[];let available=s.capacity-counts(id);
    while(available>0){const next=db.prepare("SELECT * FROM bookings WHERE session_id=? AND status='waitlisted' ORDER BY created_at,rowid LIMIT 1").get(id);if(!next)break;
      db.prepare("UPDATE bookings SET status='requested',version=version+1 WHERE id=?").run(next.id);
      audit(id,next.id,'waitlist_promoted','waitlisted','requested',actor);promoted.push(next.id);available--;}
    return promoted;
  }
  function reserve({sessionId,learnerId,requestKey}) {
    sessionId=validId(sessionId,'session id');learnerId=validId(learnerId,'learner id');requestKey=validId(requestKey,'request key');
    return tx(()=>{
      const previous=db.prepare('SELECT * FROM bookings WHERE request_key=?').get(requestKey);
      if(previous){if(previous.session_id!==sessionId||previous.learner_id!==learnerId)throw new BookingError('idempotency_conflict','Request key was used for another booking',409);return {booking:previous,session:summary(sessionId),replayed:true};}
      const s=session(sessionId);if(s.status!=='open')throw new BookingError('not_open','Registration is not open',409);
      if(memberOnly(s.id))throw new BookingError('member_event','Use verified member activity registration',409);
      const duplicate=db.prepare("SELECT id FROM bookings WHERE session_id=? AND learner_id=? AND status IN ('requested','confirmed','waitlisted','attended','no_show')").get(sessionId,learnerId);
      if(duplicate)throw new BookingError('duplicate_booking','Learner already has an active booking',409);
      const state=counts(sessionId)<s.capacity?'requested':'waitlisted';const id=randomUUID();
      db.prepare('INSERT INTO bookings(id,session_id,learner_id,request_key,status) VALUES(?,?,?,?,?)').run(id,sessionId,learnerId,requestKey,state);
      audit(sessionId,id,'reserve',null,state,'guest');
      return {booking:booking(id),session:summary(sessionId),replayed:false};
    });
  }
  function changeStatus(id,target,expectedVersion,actor='staff') {
    validId(id,'booking id');if(!Number.isInteger(expectedVersion))throw new BookingError('invalid_version','Expected booking version is required');
    const allowed={requested:['confirmed','cancelled'],confirmed:['attended','no_show','cancelled'],waitlisted:['cancelled'],cancelled:[],attended:[],no_show:[]};
    return tx(()=>{const b=booking(id);if(b.version!==expectedVersion)throw new BookingError('stale_version','Booking changed; refresh first',409);
      if(!allowed[b.status].includes(target))throw new BookingError('invalid_transition','Cannot change '+b.status+' to '+target,409);
      db.prepare('UPDATE bookings SET status=?,version=version+1 WHERE id=?').run(target,id);
      updateCreditForStatus(b,target);
      if(target==='confirmed')previewMessage(b,'confirmation',actor);
      if(target==='cancelled'){
        db.prepare("UPDATE notification_previews SET state='withdrawn' WHERE booking_id=? AND kind IN ('confirmation','class_reminder') AND state='prepared'").run(b.id);
        previewMessage(b,'cancellation',actor);
      }
      if(['attended','no_show'].includes(target))db.prepare("UPDATE notification_previews SET state='withdrawn' WHERE booking_id=? AND kind='class_reminder' AND state='prepared'").run(b.id);
      audit(b.session_id,id,'change_status',b.status,target,actor);
      const promoted=target==='cancelled'?promote(b.session_id,actor):[];
      return {booking:booking(id),session:summary(b.session_id),promoted};
    });
  }
  function changePayment(id,target,expectedVersion,actor='staff') {
    validId(id,'booking id');if(!Number.isInteger(expectedVersion))throw new BookingError('invalid_version','Expected booking version is required');
    const allowed={unpaid:['paid','not_required'],paid:['refunded'],refunded:[],not_required:[]};
    return tx(()=>{const b=booking(id);if(b.version!==expectedVersion)throw new BookingError('stale_version','Booking changed; refresh first',409);
      if(db.prepare("SELECT 1 FROM entitlement_uses WHERE booking_id=? AND state IN ('held','redeemed','review')").get(b.id))throw new BookingError('entitlement_payment_conflict','Booking uses an entitlement; separate payment not permitted',409);
      if(!allowed[b.payment_status].includes(target))throw new BookingError('invalid_payment_transition','Invalid payment status transition',409);
      db.prepare('UPDATE bookings SET payment_status=?,version=version+1 WHERE id=?').run(target,id);
      audit(b.session_id,id,'change_payment',b.payment_status,target,actor);
      return booking(id);});
  }
  return {
    importPlannedSessions,setCapacityAndOpen,reserve,changeStatus,changePayment,
    listCentres,assignSessionCentre,centreFor,
    issueEntitlement,authorizeLearner,setSessionEligibility,attachEntitlement,resolveNoShowCredit,entitlementSummary,
    issueGuestAccess,revokeGuestAccess,guestAccount,guestCreditOptions,guestReserveCredit,
    setTestFee,getTestFee,simulateGuestPayment,getTestPayment:id=>testPaymentView(booking(id)),
    listNotificationPreviews,prepareReminderPreviews,
    setMemberEvent,guestMemberEvents,guestReserveMemberEvent,
    setCertificateEligibility,getCertificateEligibility:id=>{session(id);return {enabled:certificateEnabled(id)};},certificateView,issueTestCertificate,revokeTestCertificate,verifyTestCertificate,
    listEntitlements:()=>db.prepare('SELECT id FROM entitlements ORDER BY created_at,rowid').all().map(r=>entitlementSummary(r.id)),
    listEntitlementHistory:id=>{entitlement(id);return db.prepare('SELECT * FROM entitlement_history WHERE entitlement_id=? ORDER BY id').all(id);},
    getBookingEntitlement:bookingId=>{booking(bookingId);return db.prepare('SELECT * FROM entitlement_uses WHERE booking_id=?').get(bookingId)||null;},
    getSession:summary,getBooking:booking,
    listSessions:()=>db.prepare('SELECT id FROM sessions ORDER BY date,start').all().map(r=>summary(r.id)),
    listBookings:sessionId=>{session(sessionId);return db.prepare('SELECT * FROM bookings WHERE session_id=? ORDER BY created_at,rowid').all(sessionId);},
    listAudit:sessionId=>{session(sessionId);return db.prepare('SELECT * FROM audit WHERE session_id=? ORDER BY id').all(sessionId);},
    close:()=>db.close()
  };
}
