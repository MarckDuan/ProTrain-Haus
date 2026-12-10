// Local-only synthetic staff sessions. No production identity provider or real credentials.
import {randomBytes,createHash,scryptSync,timingSafeEqual} from 'node:crypto';
import {BookingError} from './booking-store.mjs';
const hash=value=>createHash('sha256').update(value).digest('hex');
const denied=()=>new BookingError('unauthorized','Staff authorization required',401);
export function createStaffAuth({legacyToken,accountsJson,clock=Date.now}){
 if(legacyToken&&accountsJson)throw new Error('Choose either local account mode or legacy fixture mode; never both.');
 if(legacyToken&&legacyToken.length<24)throw new Error('Local fixture token must be at least 24 characters.');
 const accounts=new Map(),sessions=new Map();
 const mode=legacyToken?'legacy':'accounts';
 if(mode==='accounts'){
  let configured;try{configured=JSON.parse(accountsJson||'[]');}catch{throw new Error('Invalid local staff account configuration.');}
  if(!Array.isArray(configured)||!configured.length||configured.length>30)throw new Error('Configure 1–30 synthetic staff accounts.');
  for(const a of configured){
   if(!a||typeof a.username!=='string'||!/^demo-[a-z0-9-]{1,50}$/.test(a.username)||!['manager','instructor'].includes(a.role)||typeof a.password!=='string'||a.password.length<16||a.password.length>128||accounts.has(a.username))throw new Error('Invalid synthetic staff account configuration.');
   const centreIds=a.role==='instructor'?(a.centreIds??['demo-main']):null;
   if(centreIds!==null&&(!Array.isArray(centreIds)||!centreIds.length||centreIds.length>10||centreIds.some(id=>typeof id!=='string'||!/^demo-[a-z0-9-]{1,50}$/.test(id))))throw new Error('Invalid instructor test centre assignment.');
   const salt=randomBytes(16),digest=scryptSync(a.password,salt,64);accounts.set(a.username,{role:a.role,centreIds:centreIds===null?null:[...new Set(centreIds)],salt,digest});
  }
  if(![...accounts.values()].some(a=>a.role==='manager'))throw new Error('Configure at least one synthetic manager.');
 }
 const dummySalt=randomBytes(16),dummyDigest=randomBytes(64);
 let attempts=[];
 function login(username,password){
  if(mode!=='accounts')throw denied();
  const now=clock();attempts=attempts.filter(t=>t>now-60_000);
  if(attempts.length>=30)throw new BookingError('login_limit','Please wait before trying again',429);
  attempts.push(now);
  if(typeof username!=='string'||typeof password!=='string'||username.length>55||password.length>128)throw denied();
  const a=accounts.get(username),candidate=scryptSync(password,a?.salt||dummySalt,64);
  if(!timingSafeEqual(candidate,a?.digest||dummyDigest)||!a)throw denied();
  for(const [key,session] of sessions)if(session.expiresAt<=now)sessions.delete(key);
  if(sessions.size>=200)throw new BookingError('session_limit','Too many local test sessions',429);
  const token=randomBytes(32).toString('base64url'),expiresAt=now+60*60*1000;
  const session={username,role:a.role,centreIds:a.centreIds,expiresAt};sessions.set(hash(token),session);return {...session,token};
 }
 function authenticate(raw){
  if(typeof raw!=='string'||!raw.startsWith('Bearer '))throw denied();
  const token=raw.slice(7);
  if(mode==='legacy'){const a=Buffer.from(token),b=Buffer.from(legacyToken);if(a.length!==b.length||!timingSafeEqual(a,b))throw denied();return {username:'fixture-manager',role:'manager',centreIds:null,expiresAt:null};}
  if(!/^[A-Za-z0-9_-]{43}$/.test(token))throw denied();
  const key=hash(token),session=sessions.get(key);if(!session||session.expiresAt<=clock()){sessions.delete(key);throw denied();}
  return {...session};
 }
 function logout(raw){authenticate(raw);if(mode==='accounts')sessions.delete(hash(raw.slice(7)));return {closed:true};}
 return {mode,login,authenticate,logout};
}
