// Read-only source-derived route table for the private browser demo; no HTTP server exposed.
import {BookingError} from '../server/booking-store.mjs';
function guestView(b){return {id:b.id,session_id:b.session_id,status:b.status,version:b.version};}
function reply(_res,status,data){return new Response(JSON.stringify(data),{status,headers:{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'}});}
async function json(req){if(typeof req.body!=='string'||new TextEncoder().encode(req.body).length>8192)throw new BookingError('invalid_json','Expected a JSON object');try{const d=JSON.parse(req.body);if(!d||Array.isArray(d)||typeof d!=='object')throw Error();return d;}catch{throw new BookingError('invalid_json','Expected a JSON object');}}
export async function routeReview(store,auth,url,init){
 const hdr=new Headers(init.headers||{}),req={method:init.method||'GET',headers:{authorization:hdr.get('Authorization')||''},body:init.body},res=null,p=url.pathname.split('/').filter(Boolean);
 try{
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

 }catch(error){if(error instanceof BookingError)return reply(res,error.status,{error:error.code,message:error.message});console.error('Browser review error',error.name);return reply(res,500,{error:'internal_error',message:'Test operation failed'});}
}
