// Private synthetic cloud staging only. Never mount this API on the production domain.
// Sites dispatch owns its authentication; no client-supplied staff identity or external delivery.
import {setupFamily} from './family.mjs';
import planned from '../src/data/planned-sessions-2027.json' with {type:'json'};
import {cloudBookingStore,CloudBookingError} from './staging-store.mjs';
import html from './console.html';
import guide from './review-guide.html';
import guideCSS from './review-guide.css';
import guideJS from './review-guide.guidejs';
import customerSetup from './customer-setup.html';
import customerSetupJS from './customer-setup.guidejs';
import customerClasses from './customer-classes.html';
import customerCSS from './customer-classes.css';
import customerJS from './customer-classes.guidejs';
import {programmes} from '../src/data/programmes.ts';
const programmeBySlug=new Map(programmes.map(p=>[p.slug,p]));
import brandAssets from './dist/brand-assets.mjs';
const guideAssets={
 '/review/customer-setup/':[customerSetup,'text/html; charset=utf-8'],
 '/review/customer-setup.js':[customerSetupJS,'text/javascript; charset=utf-8'],
 '/classes/':[customerClasses,'text/html; charset=utf-8'],
 '/classes/styles.css':[customerCSS,'text/css; charset=utf-8'],
 '/classes/catalogue.js':[customerJS,'text/javascript; charset=utf-8'],
 '/review/start/':[guide,'text/html; charset=utf-8'],
 '/review/guide.css':[guideCSS,'text/css; charset=utf-8'],
 '/review/guide.js':[guideJS,'text/javascript; charset=utf-8']
};
import {reviewIdentity,reviewCookiePresent,expiredCookie} from './review-identity.mjs';
import {scopedReview} from './scoped-review.mjs';
const headers={'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','X-Robots-Tag':'noindex, nofollow','Referrer-Policy':'no-referrer'};
const json=(body,status=200,extra={})=>Response.json(body,{status,headers:{...headers,...extra}});
async function body(req){
 if(!/^application\/json(?:;|$)/i.test(req.headers.get('content-type')||''))throw new CloudBookingError('json_required','JSON request required',415);
 const length=Number(req.headers.get('content-length')||0);if(length>10000)throw new CloudBookingError('request_too_large','Request too large',413);
 const raw=await req.text();if(new TextEncoder().encode(raw).length>10000)throw new CloudBookingError('request_too_large','Request too large',413);
 try{const data=JSON.parse(raw);if(!data||typeof data!=='object'||Array.isArray(data))throw Error();return data;}catch{throw new CloudBookingError('invalid_json','Expected a JSON object');}
}
export function createHandler(rows=planned){
 return async(request,env)=>{
  try{
   const url=new URL(request.url);
   // Identity is established by Sites and the project is kept owner-private.
   // Deliberately reject service-only calls with no signed-in visitor identity.
   if(!request.headers.get('oai-authenticated-user-id'))return json({error:'owner_sign_in_required',message:'Sign in with the authorized owner account'},401);
   if(request.method==='GET'&&url.pathname==='/review/engineering/')return new Response(html,{headers:{...headers,'Content-Type':'text/html; charset=utf-8','Content-Security-Policy':"default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'"}});
   if(request.method==='GET'&&Object.hasOwn(guideAssets,url.pathname)){
    const [asset,type]=guideAssets[url.pathname];
    return new Response(asset,{headers:{...headers,'Content-Type':type,'Content-Security-Policy':"default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self'; connect-src 'self'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'"}});
   }
   if(request.method==='GET'){
    if(url.pathname==='/classes')return new Response(null,{status:308,headers:{...headers,Location:'/classes/'+url.search}});
    const aliases={'/review/logo.png':'/images/brand/protrain-haus-logo.png','/review/course.webp':'/images/courses/topics/chinese-pastry-dim-sum.webp'};
    const tasks={'/preview/account/':'/classes/?view=account','/preview/certificates/':'/classes/?view=certificates','/preview/admin/':'/review/start/?task=manager'};
    if(Object.hasOwn(tasks,url.pathname))return new Response(null,{status:302,headers:{...headers,Location:tasks[url.pathname]}});
    const path=Object.hasOwn(aliases,url.pathname)?aliases[url.pathname]:url.pathname;
    if(Object.hasOwn(brandAssets,path)){
     const [mime,encoding,data]=brandAssets[path];
     const bytes=Uint8Array.from(atob(data),c=>c.charCodeAt(0));
     const stream=encoding==='gzip'?new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip')):bytes;
     return new Response(stream,{headers:{...headers,'Content-Type':mime,'Content-Security-Policy':"default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'"}});
    }
    // Canonical trailing slash on the retained Astro routes only.
    if(!path.endsWith('/')&&Object.hasOwn(brandAssets,path+'/'))return new Response(null,{status:308,headers:{...headers,Location:path+'/'+url.search}});
   }
   if(!url.pathname.startsWith('/api/'))return json({error:'not_found'},404);
   const store=cloudBookingStore(env.DB),identity=reviewIdentity(env.DB);
   if(request.method==='POST'&&request.headers.get('origin')!==url.origin)return json({error:'same_origin_required',message:'Use the private test console'},403);
   await setupFamily(env.DB);
   // The outer owner sign-in was verified above. Synthetic review sessions do not
   // replace that boundary. Owner control-plane routes are unavailable while a
   // scoped scenario session is active (including expired cookies).
   if(url.pathname==='/api/customer/classes'&&request.method==='GET'){
    // Publishing is a staff action. A customer read neither seeds nor changes stock.
    const {results}=await env.DB.prepare(`SELECT s.id,s.date,s.start,s.end,s.programme,s.title_en,s.title_zh,c.name_en AS centre,
     MAX(0,s.capacity-(SELECT COUNT(*) FROM pth_cloud_bookings b WHERE b.session_id=s.id AND b.status IN ('requested','confirmed','attended','no_show'))) AS remaining,
     (SELECT COUNT(*) FROM pth_cloud_bookings b WHERE b.session_id=s.id AND b.status='waitlisted') AS waiting,
     EXISTS(SELECT 1 FROM pth_cloud_member_activities a WHERE a.session_id=s.id) AS activity,
     (SELECT group_concat(product) FROM pth_cloud_entitlement_eligibility e WHERE e.session_id=s.id) AS credit_products
     FROM pth_cloud_sessions s LEFT JOIN pth_cloud_centres c ON c.id=s.centre_id
     WHERE s.status='open' AND s.capacity IS NOT NULL
     ORDER BY s.date,s.start,s.id`).all();
    const initialized=results.length>0||await env.DB.prepare('SELECT 1 AS ready FROM pth_cloud_sessions LIMIT 1').first();
    // Show a small, explicitly unbookable programme sample even before a staff
    // member prepares the isolated slots. Do not invent images, prices or seats.
    const examples=initialized?[]:rows.filter(s=>programmeBySlug.get(s.programme)?.image).filter(
     (s,i,all)=>all.findIndex(x=>x.programme===s.programme)===i
    ).slice(0,3).map(s=>({id:s.id,date:s.date,start:s.start,end:s.end,titleEn:s.titleEn,titleZh:s.titleZh,
     image:programmeBySlug.get(s.programme).image,price:programmeBySlug.get(s.programme).price??null}));
    return json({examples,sessions:results.map(s=>{
     const p=programmeBySlug.get(s.programme);
     const employersOnly=/^A Table for Three/i.test(s.title_en),fixedDemoFee=employersOnly||s.id==='2027-01-29-0930-chinese-pastry';
     return {id:s.id,date:s.date,start:s.start,end:s.end,titleEn:s.title_en,titleZh:s.title_zh,
      centre:s.centre,remaining:s.waiting?0:s.remaining,image:p?.image??null,employersOnly,price:employersOnly?'S$99':fixedDemoFee?'S$158':p?.price??null,
      checkoutEnabled:fixedDemoFee&&!s.activity,activity:Boolean(s.activity),creditProducts:employersOnly?[]:s.credit_products?.split(',')??[]};
    })});
   }
   if(url.pathname==='/api/review/customer-setup'&&request.method==='POST'){
    // This control plane is deliberately separate from the customer UI.
    // The hosting audience must remain owner-only; do not expose it to visitors.
    if(reviewCookiePresent(request))return json({error:'end_review_first'},403);
    if(Object.keys(await body(request)).length)return json({error:'invalid_input'},400);
    await store.seed(rows);
    for(const product of ['four_class','annual'])await store.credits.designate({sessionId:'2027-01-29-0930-chinese-pastry',product},'demo-owner-setup');
    return json({prepared:true});
   }
   if(url.pathname==='/api/customer/session'&&request.method==='POST'){
    // Only the independently authenticated owner of this private Site can
    // start the fixed synthetic customer journey; never accept identity input.
    const data=await body(request);
    if(Object.keys(data).length)return json({error:'invalid_input'},400);
    if(reviewCookiePresent(request)){
     let actor;
     try{actor=await identity.current(request);}catch(error){
      if(!(error instanceof CloudBookingError)||error.status!==401)throw error;
     }
     if(actor?.role==='guest')return json({ready:true});
     if(actor)return json({error:'staff_session_active'},409);
    }
    const {code}=await identity.issue('demo-review-ordinary','guest','demo-customer-flow');
    const {cookie}=await identity.redeem(code);
    return json({ready:true},200,{'Set-Cookie':cookie});
   }
   if(url.pathname==='/api/review/logout'&&request.method==='POST'){
    try{await identity.logout(request);}catch(e){if(!(e instanceof CloudBookingError)||e.status!==401)throw e;}
    return json({ended:true},200,{'Set-Cookie':expiredCookie()});
   }
   if(url.pathname==='/api/review/issue'&&request.method==='POST'){
    if(reviewCookiePresent(request))return json({error:'end_review_first'},403);
    const data=await body(request);return json(await identity.issue(data.actorId,data.kind),201);
   }
   if(url.pathname==='/api/review/redeem'&&request.method==='POST'){
    if(reviewCookiePresent(request))return json({error:'end_review_first'},403);
    const data=await body(request),result=await identity.redeem(data.code);return json({actor:result.actor},200,{'Set-Cookie':result.cookie});
   }
   if(url.pathname==='/api/review/calendar'&&request.method==='GET'){
    // Only class metadata, never learner/staff/payment/booking identifiers. No writes on view.
    const result=await env.DB.prepare("SELECT s.id,s.status,s.capacity,c.name_en AS centre_name_en,c.name_zh AS centre_name_zh,EXISTS(SELECT 1 FROM pth_cloud_member_activities a WHERE a.session_id=s.id) AS member_activity,CASE WHEN s.capacity IS NULL THEN NULL ELSE MAX(0,s.capacity-(SELECT COUNT(*) FROM pth_cloud_bookings b WHERE b.session_id=s.id AND b.status IN ('requested','confirmed','attended','no_show'))) END AS remaining FROM pth_cloud_sessions s LEFT JOIN pth_cloud_centres c ON c.id=s.centre_id ORDER BY s.date,s.start").all();
    return json({sessions:result.results});
   }
   if(url.pathname.startsWith('/api/scoped/')){
    const actor=await identity.current(request);
    return json(await scopedReview({req:request,url,db:env.DB,store,actor,identity,body}));
   }
   if(reviewCookiePresent(request))return json({error:'scoped_review_only',message:'Continue using scoped review routes or end the review session'},403);
   if(request.method==='GET'){
    if(url.pathname==='/api/credits')return json(await store.credits.summary(url.searchParams.get('entitlementId')));
    if(url.pathname==='/api/overview')return json(await store.overview());
    if(url.pathname==='/api/roster'){const id=url.searchParams.get('sessionId');return json({session:await store.session(id),bookings:await store.bookings(id)});}
   }
   if(request.method==='POST'){
    if(request.headers.get('origin')!==url.origin)return json({error:'same_origin_required',message:'Use the private test console'},403);
    const data=await body(request);
    if(url.pathname==='/api/seed')return json(await store.seed(rows));
    if(url.pathname==='/api/reserve'){const result=await store.reserve(data);return json(result,result.replayed?200:201);}
    if(url.pathname==='/api/credits/issue'){const r=await store.credits.issue(data);return json(r,r.replayed?200:201);}
    if(url.pathname==='/api/credits/authorize')return json(await store.credits.authorize(data));
    if(url.pathname==='/api/credits/designate')return json(await store.credits.designate(data));
    if(url.pathname==='/api/credits/reserve'){const r=await store.credits.reserve(data);return json(r,r.replayed?200:201);}
    if(url.pathname==='/api/credits/review')return json(await store.credits.resolveReview(data));
    if(url.pathname==='/api/status')return json(await store.changeStatus(data));
   }
   return json({error:'not_found'},404);
  }catch(error){
   if(error instanceof CloudBookingError)return json({error:error.code,message:error.message},error.status);
   // Never expose SQL, identifiers, credentials or stack traces.
   console.error('Cloud synthetic staging operation failed',error?.name||'Error');
   return json({error:'internal_error',message:'Test database operation failed'},500);
  }
 };
}
export default {fetch:createHandler()};
