// Private synthetic cloud staging only. Never mount this API on the production domain.
// Sites dispatch owns its authentication; no client-supplied staff identity or external delivery.
import planned from '../src/data/planned-sessions-2027.json' with {type:'json'};
import {cloudBookingStore,CloudBookingError} from './staging-store.mjs';
import html from './console.html';
import guide from './review-guide.html';
import guideCSS from './review-guide.css';
import guideJS from './review-guide.guidejs';
import guideLogo from '../public/images/brand/protrain-haus-logo.png';
import guidePhoto from '../public/images/courses/topics/chinese-pastry-dim-sum.webp';
const guideAssets={
 '/review/start/':[guide,'text/html; charset=utf-8'],
 '/review/guide.css':[guideCSS,'text/css; charset=utf-8'],
 '/review/guide.js':[guideJS,'text/javascript; charset=utf-8'],
 '/review/logo.png':[guideLogo,'image/png'],
 '/review/course.webp':[guidePhoto,'image/webp']
};
import {reviewIdentity,reviewCookiePresent,expiredCookie} from './review-identity.mjs';
import {scopedReview} from './scoped-review.mjs';
const headers={'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','X-Robots-Tag':'noindex, nofollow','Referrer-Policy':'no-referrer'};
const json=(body,status=200,extra={})=>Response.json(body,{status,headers:{...headers,...extra}});
async function body(req){
 if(!/^application\/json(?:;|$)/i.test(req.headers.get('content-type')||''))throw new CloudBookingError('json_required','JSON request required',415);
 const length=Number(req.headers.get('content-length')||0);if(length>2048)throw new CloudBookingError('request_too_large','Request too large',413);
 const raw=await req.text();if(new TextEncoder().encode(raw).length>2048)throw new CloudBookingError('request_too_large','Request too large',413);
 try{const data=JSON.parse(raw);if(!data||typeof data!=='object'||Array.isArray(data))throw Error();return data;}catch{throw new CloudBookingError('invalid_json','Expected a JSON object');}
}
export function createHandler(rows=planned){
 return async(request,env)=>{
  try{
   const url=new URL(request.url);
   // Identity is established by Sites and the project is kept owner-private.
   // Deliberately reject service-only calls with no signed-in visitor identity.
   if(!request.headers.get('oai-authenticated-user-id'))return json({error:'owner_sign_in_required',message:'Sign in with the authorized owner account'},401);
   if(request.method==='GET'&&url.pathname==='/')return new Response(html,{headers:{...headers,'Content-Type':'text/html; charset=utf-8','Content-Security-Policy':"default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'"}});
   if(request.method==='GET'&&Object.hasOwn(guideAssets,url.pathname)){
    const [asset,type]=guideAssets[url.pathname];
    return new Response(asset,{headers:{...headers,'Content-Type':type,'Content-Security-Policy':"default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self'; connect-src 'self'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'"}});
   }
   if(!url.pathname.startsWith('/api/'))return json({error:'not_found'},404);
   const store=cloudBookingStore(env.DB),identity=reviewIdentity(env.DB);
   if(request.method==='POST'&&request.headers.get('origin')!==url.origin)return json({error:'same_origin_required',message:'Use the private test console'},403);
   // The outer owner sign-in was verified above. Synthetic review sessions do not
   // replace that boundary. Owner control-plane routes are unavailable while a
   // scoped scenario session is active (including expired cookies).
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
