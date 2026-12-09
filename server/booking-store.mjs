import { DatabaseSync } from 'node:sqlite';
import { randomUUID } from 'node:crypto';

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
  `);
  const tx = fn => { db.exec('BEGIN IMMEDIATE'); try { const value = fn(); db.exec('COMMIT');return value; } catch(error) { db.exec('ROLLBACK');throw error; } };
  const session = id => { const row=db.prepare('SELECT * FROM sessions WHERE id=?').get(id); if(!row) throw new BookingError('not_found','Session not found',404); return row; };
  const booking = id => { const row=db.prepare('SELECT * FROM bookings WHERE id=?').get(id); if(!row) throw new BookingError('not_found','Booking not found',404); return row; };
  const counts = id => {const row = db.prepare("SELECT count(*) AS occupied FROM bookings WHERE session_id=? AND status IN ('requested','confirmed','attended','no_show')").get(id); return row.occupied;};
  const audit = (sessionId,bookingId,action,from,to,actor) => db.prepare('INSERT INTO audit(session_id,booking_id,action,from_status,to_status,actor) VALUES(?,?,?,?,?,?)').run(sessionId,bookingId,action,from,to,actor);
  const summary = id => {const s=session(id);const occupied=counts(id);const waiting=db.prepare("SELECT count(*) AS n FROM bookings WHERE session_id=? AND status='waitlisted'").get(id).n;
    return {...s,occupied,waiting,remaining:s.status==='open'?Math.max(0,s.capacity-occupied):null};};
  function importPlannedSessions(rows) {
    return tx(()=>{const insert=db.prepare('INSERT OR IGNORE INTO sessions(id,date,start,end,programme,title_en,title_zh,status) VALUES(?,?,?,?,?,?,?,\'planned\')');
      for(const r of rows)insert.run(r.id,r.date,r.start,r.end,r.programme,r.titleEn,r.titleZh);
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
      audit(b.session_id,id,'change_status',b.status,target,actor);
      const promoted=target==='cancelled'?promote(b.session_id,actor):[];
      return {booking:booking(id),session:summary(b.session_id),promoted};
    });
  }
  function changePayment(id,target,expectedVersion,actor='staff') {
    validId(id,'booking id');if(!Number.isInteger(expectedVersion))throw new BookingError('invalid_version','Expected booking version is required');
    const allowed={unpaid:['paid','not_required'],paid:['refunded'],refunded:[],not_required:[]};
    return tx(()=>{const b=booking(id);if(b.version!==expectedVersion)throw new BookingError('stale_version','Booking changed; refresh first',409);
      if(!allowed[b.payment_status].includes(target))throw new BookingError('invalid_payment_transition','Invalid payment status transition',409);
      db.prepare('UPDATE bookings SET payment_status=?,version=version+1 WHERE id=?').run(target,id);
      audit(b.session_id,id,'change_payment',b.payment_status,target,actor);
      return booking(id);});
  }
  return {
    importPlannedSessions,setCapacityAndOpen,reserve,changeStatus,changePayment,
    getSession:summary,getBooking:booking,
    listSessions:()=>db.prepare('SELECT id FROM sessions ORDER BY date,start').all().map(r=>summary(r.id)),
    listBookings:sessionId=>{session(sessionId);return db.prepare('SELECT * FROM bookings WHERE session_id=? ORDER BY created_at,rowid').all(sessionId);},
    listAudit:sessionId=>{session(sessionId);return db.prepare('SELECT * FROM audit WHERE session_id=? ORDER BY id').all(sessionId);},
    close:()=>db.close()
  };
}
