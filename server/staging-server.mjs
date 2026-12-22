// Local development only. Never expose this server to the public internet.
import { createServer } from 'node:http';
import { readFileSync, mkdirSync, statSync, realpathSync } from 'node:fs';
import { dirname, resolve, extname, sep } from 'node:path';
import { createStaffAuth } from './staff-auth.mjs';
import { openBookingStore, BookingError } from './booking-store.mjs';
const auth=createStaffAuth({legacyToken:process.env.PROTRAIN_STAGING_STAFF_TOKEN,accountsJson:process.env.PROTRAIN_STAGING_STAFF_ACCOUNTS});
const dbFile=resolve(process.env.PROTRAIN_STAGING_DB||'.staging/booking.sqlite');
mkdirSync(dirname(dbFile),{recursive:true});
const store=openBookingStore(dbFile);
const rows=JSON.parse(readFileSync(new URL('../src/data/planned-sessions-2027.json',import.meta.url),'utf8'));
store.importPlannedSessions(rows);
async function json(req){let bytes=0,chunks=[];for await(const chunk of req){bytes+=chunk.length;if(bytes>8192)throw new BookingError('too_large','Request too large',413);chunks.push(chunk);}try{const data=JSON.parse(Buffer.concat(chunks).toString('utf8'));if(!data||Array.isArray(data)||typeof data!=='object')throw new Error();return data;}catch{throw new BookingError('invalid_json','Expected a JSON object');}}
function reply(res,status,data){res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});res.end(JSON.stringify(data));}
function guestView(b){return {id:b.id,session_id:b.session_id,status:b.status,version:b.version};}
const staticRoot=resolve('dist');
const mime={'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.js':'text/javascript; charset=utf-8','.png':'image/png','.webp':'image/webp','.jpg':'image/jpeg','.jpeg':'image/jpeg','.svg':'image/svg+xml','.ico':'image/x-icon'};
function staticPage(req,res,url){
  if(req.method!=='GET'&&req.method!=='HEAD')throw new BookingError('not_found','Not found',404);
  let relative;try{relative=decodeURIComponent(url.pathname).replace(/^\/+/, '');}catch{throw new BookingError('not_found','Not found',404);}
  if(relative.includes('\\')||relative.split('/').some(part=>part==='..'||part.startsWith('.')))throw new BookingError('not_found','Not found',404);
  let filename=resolve(staticRoot,relative);if(filename!==staticRoot&&!filename.startsWith(staticRoot+sep))throw new BookingError('not_found','Not found',404);
  try{if(statSync(filename).isDirectory())filename=resolve(filename,'index.html');const actual=realpathSync(filename),root=realpathSync(staticRoot);if(!actual.startsWith(root+sep)||!statSync(actual).isFile()||!mime[extname(actual)])throw new Error();
    let data=readFileSync(actual);if(extname(actual)==='.html')data=Buffer.from(data.toString('utf8').replace('</head>','<meta name="protrain-local-staging" content="enabled"></head>'));
    res.writeHead(200,{'Content-Type':mime[extname(actual)],'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','X-Robots-Tag':'noindex'});res.end(req.method==='HEAD'?undefined:data);
  }catch{throw new BookingError('not_found','Page not found; build the website first',404);}
}
const server=createServer(async(req,res)=>{
 try{
  const host=req.headers.host||'';
  if(!/^(127\.0\.0\.1|localhost)(:\d+)?$/.test(host))throw new BookingError('local_only','Local test server only',403);
  if(req.headers.origin&&req.headers.origin!=='http://'+host)throw new BookingError('local_only','Cross-origin requests are disabled',403);
  if(['POST','PATCH'].includes(req.method)&&!/^application\/json(?:;|$)/i.test(req.headers['content-type']||''))throw new BookingError('invalid_content_type','JSON content type required',415);
  const url=new URL(req.url,'http://127.0.0.1');const p=url.pathname.split('/').filter(Boolean);
  if(p[0]!=='api')return staticPage(req,res,url);
  if(p[1]!=='staging')throw new BookingError('not_found','Not found',404);
  if(req.method==='GET'&&p[2]==='sessions'&&p.length===3)return reply(res,200,{sessions:store.listSessions()});
  if(req.method==='GET'&&p[2]==='sessions'&&p.length===4)return reply(res,200,store.getSession(decodeURIComponent(p[3])));
  if(req.method==='POST'&&p[2]==='bookings'&&p.length===3){const data=await json(req);if(typeof data.learnerId!=='string'||!/^demo-[a-z0-9-]{1,60}$/.test(data.learnerId))throw new BookingError('demo_only','Only synthetic demo learner IDs are accepted');const r=store.reserve(data);return reply(res,r.replayed?200:201,{...r,booking:guestView(r.booking)});}
  if(p[2]==='guest'&&p[3]==='account'&&p.length===4&&req.method==='GET'){
    const header=req.headers.authorization||'';
    return reply(res,200,store.guestAccount(header.startsWith('Bearer ')?header.slice(7):''));
  }
  if(p[2]==='guest'&&p[3]==='credit-options'&&p.length===4&&req.method==='GET'){
    const header=req.headers.authorization||'';return reply(res,200,store.guestCreditOptions(header.startsWith('Bearer ')?header.slice(7):''));
  }
  if(p[2]==='guest'&&p[3]==='credit-bookings'&&p.length===4&&req.method==='POST'){
    const header=req.headers.authorization||'',data=await json(req);
    const r=store.guestReserveCredit(header.startsWith('Bearer ')?header.slice(7):'',data);
    return reply(res,r.replayed?200:201,{booking:guestView(r.booking),session:r.session,replayed:r.replayed});
  }
  if(p[2]==='guest'&&p[3]==='test-payments'&&p.length===4&&req.method==='POST'){
    const header=req.headers.authorization||'',data=await json(req);
    const result=store.simulateGuestPayment(header.startsWith('Bearer ')?header.slice(7):'',data);
    return reply(res,result.replayed?200:201,result);
  }
  if(p[2]==='guest'&&p[3]==='member-events'&&p.length===4){const header=req.headers.authorization||'',code=header.startsWith('Bearer ')?header.slice(7):'';
    if(req.method==='GET')return reply(res,200,store.guestMemberEvents(code));
    if(req.method==='POST'){const r=store.guestReserveMemberEvent(code,await json(req));return reply(res,r.replayed?200:201,{booking:guestView(r.booking),session:r.session,replayed:r.replayed});}
  }
  if(p[2]==='certificates'&&p[3]==='verify'&&p.length===4&&req.method==='POST'){const data=await json(req);return reply(res,200,store.verifyTestCertificate(data.code));}
  if(p[2]!=='staff')throw new BookingError('not_found','Not found',404);
  if(p[3]==='auth-mode'&&p.length===4&&req.method==='GET')return reply(res,200,{mode:auth.mode});
  if(p[3]==='login'&&p.length===4&&req.method==='POST'){const data=await json(req);return reply(res,200,auth.login(data.username,data.password));}
  const raw=req.headers.authorization||'',identity=auth.authenticate(raw),actor=identity.username;
  if(p[3]==='me'&&p.length===4&&req.method==='GET')return reply(res,200,identity);
  if(p[3]==='logout'&&p.length===4&&req.method==='POST')return reply(res,200,auth.logout(raw));
  const forbidden=()=>{throw new BookingError('forbidden','This staff role cannot perform this operation',403);};
  const allowedCentre=id=>identity.role==='manager'||identity.centreIds.includes(id);
  const requireCentre=sessionId=>{if(!allowedCentre(store.centreFor(sessionId).id))forbidden();};
  if(p[3]==='centres'&&p.length===4&&req.method==='GET')return reply(res,200,{centres:store.listCentres().filter(c=>allowedCentre(c.id))});
  if(p[3]==='sessions'&&p.length===4&&req.method==='GET')return reply(res,200,{sessions:store.listSessions().filter(s=>allowedCentre(s.centre.id))});
  // Instructor access is deliberately narrow: class roster, attendance only.
  if(identity.role==='instructor'){
    if(p[3]==='sessions'&&p[4]&&p[5]==='bookings'&&p.length===6&&req.method==='GET'){requireCentre(decodeURIComponent(p[4]));return reply(res,200,{bookings:store.listBookings(decodeURIComponent(p[4])).map(b=>({id:b.id,session_id:b.session_id,learner_id:b.learner_id,status:b.status,version:b.version}))});}
    if(p[3]==='bookings'&&p[4]&&p[5]==='status'&&p.length===6&&req.method==='PATCH'){const data=await json(req);if(!['attended','no_show'].includes(data.status))forbidden();requireCentre(store.getBooking(decodeURIComponent(p[4])).session_id);const updated=store.changeStatus(decodeURIComponent(p[4]),data.status,data.version,actor);return reply(res,200,{booking:guestView(updated.booking),session:updated.session});}
    forbidden();
  }
  if(p[3]==='sessions'&&p[4]&&p[5]==='centre'&&p.length===6&&req.method==='PATCH'){const data=await json(req);return reply(res,200,store.assignSessionCentre(decodeURIComponent(p[4]),data.centreId,actor));}
  if(p[3]==='guest-access'&&p.length===4&&req.method==='POST'){const data=await json(req);return reply(res,201,store.issueGuestAccess(data.learnerId));}
  if(p[3]==='guest-access'&&p[4]==='revoke'&&p.length===5&&req.method==='POST'){const data=await json(req);return reply(res,200,store.revokeGuestAccess(data.learnerId));}
  if(p[3]==='sessions'&&p[4]&&p[5]==='open'&&req.method==='POST'){const data=await json(req);return reply(res,200,store.setCapacityAndOpen(decodeURIComponent(p[4]),data.capacity,actor));}
  if(p[3]==='sessions'&&p[4]&&p[5]==='certificate-eligibility'&&p.length===6){const id=decodeURIComponent(p[4]);if(req.method==='GET')return reply(res,200,store.getCertificateEligibility(id));if(req.method==='PATCH'){const data=await json(req);return reply(res,200,store.setCertificateEligibility(id,data.enabled,actor));}}
  if(p[3]==='bookings'&&p[4]&&p[5]==='certificate'&&p.length===6&&req.method==='POST'){const data=await json(req);return reply(res,201,store.issueTestCertificate(decodeURIComponent(p[4]),data.reviewed,actor));}
  if(p[3]==='bookings'&&p[4]&&p[5]==='certificate'&&p[6]==='revoke'&&p.length===7&&req.method==='POST')return reply(res,200,store.revokeTestCertificate(decodeURIComponent(p[4]),actor));
  if(p[3]==='sessions'&&p[4]&&p[5]==='member-event'&&p.length===6&&req.method==='PATCH'){const data=await json(req);return reply(res,200,store.setMemberEvent(decodeURIComponent(p[4]),data.enabled,actor));}
  if(p[3]==='sessions'&&p[4]&&p[5]==='notification-previews'&&p.length===6){const id=decodeURIComponent(p[4]);if(req.method==='GET')return reply(res,200,{previews:store.listNotificationPreviews(id)});if(req.method==='POST'){const data=await json(req);return reply(res,200,store.prepareReminderPreviews(id,data.referenceSgt,actor));}}
  if(p[3]==='sessions'&&p[4]&&p[5]==='test-fee'&&p.length===6){const id=decodeURIComponent(p[4]);if(req.method==='GET')return reply(res,200,store.getTestFee(id));if(req.method==='PATCH'){const data=await json(req);return reply(res,200,store.setTestFee(id,data.enabled,actor));}}
  if(p[3]==='sessions'&&p[4]&&p[5]==='bookings'&&req.method==='GET')return reply(res,200,{bookings:store.listBookings(decodeURIComponent(p[4])).map(b=>({...b,entitlement:store.getBookingEntitlement(b.id),test_payment:store.getTestPayment(b.id),certificate:store.certificateView(b.id)}))});
  const synthetic=value=>{if(typeof value!=='string'||!/^demo-[a-z0-9-]{1,60}$/.test(value))throw new BookingError('demo_only','Only synthetic demo IDs are accepted');return value;};
  if(p[3]==='entitlements'&&p.length===4&&req.method==='GET')return reply(res,200,{entitlements:store.listEntitlements()});
  if(p[3]==='entitlements'&&p.length===4&&req.method==='POST'){const data=await json(req);return reply(res,201,store.issueEntitlement({...data,ownerId:synthetic(data.ownerId),reference:synthetic(data.reference)}));}
  if(p[3]==='entitlements'&&p[4]&&p.length===5&&req.method==='GET')return reply(res,200,store.entitlementSummary(decodeURIComponent(p[4])));
  if(p[3]==='entitlements'&&p[4]&&p[5]==='learners'&&req.method==='POST'){const data=await json(req);return reply(res,200,store.authorizeLearner(decodeURIComponent(p[4]),synthetic(data.learnerId)));}
  if(p[3]==='entitlements'&&p[4]&&p[5]==='history'&&req.method==='GET')return reply(res,200,{history:store.listEntitlementHistory(decodeURIComponent(p[4]))});
  if(p[3]==='sessions'&&p[4]&&p[5]==='eligibility'&&req.method==='PATCH'){const data=await json(req);return reply(res,200,store.setSessionEligibility(decodeURIComponent(p[4]),data.product,data.eligible,actor));}
  if(p[3]==='bookings'&&p[4]&&p[5]==='entitlement'&&req.method==='POST'){const data=await json(req);return reply(res,200,store.attachEntitlement(decodeURIComponent(p[4]),data.entitlementId,data.version,actor));}
  if(p[3]==='bookings'&&p[4]&&p[5]==='no-show-credit'&&req.method==='POST'){const data=await json(req);return reply(res,200,store.resolveNoShowCredit(decodeURIComponent(p[4]),data.decision,data.version));}
  if(p[3]==='sessions'&&p[4]&&p[5]==='audit'&&req.method==='GET')return reply(res,200,{audit:store.listAudit(decodeURIComponent(p[4]))});
  if(p[3]==='bookings'&&p[4]&&req.method==='PATCH'){const data=await json(req);if(p[5]==='status')return reply(res,200,store.changeStatus(decodeURIComponent(p[4]),data.status,data.version,actor));if(p[5]==='payment')return reply(res,200,store.changePayment(decodeURIComponent(p[4]),data.paymentStatus,data.version,actor));}
  throw new BookingError('not_found','Not found',404);
 }catch(error){if(error instanceof BookingError)return reply(res,error.status,{error:error.code,message:error.message});console.error('Staging server internal error',error.name);return reply(res,500,{error:'internal_error'});}
});
server.listen(Number(process.env.PORT||3456),'127.0.0.1',()=>console.log('Local-only staging booking service is listening on 127.0.0.1:'+server.address().port));
for(const signal of ['SIGINT','SIGTERM'])process.on(signal,()=>server.close(()=>{store.close();process.exit(0);}));
