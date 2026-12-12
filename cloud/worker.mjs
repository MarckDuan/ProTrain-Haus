// Private synthetic cloud staging only. Never mount this API on the production domain.
// Sites dispatch owns its authentication; no client-supplied staff identity or external delivery.
import planned from '../src/data/planned-sessions-2027.json' with {type:'json'};
import {cloudBookingStore,CloudBookingError} from './staging-store.mjs';
import html from './console.html';
const headers={'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','X-Robots-Tag':'noindex, nofollow','Referrer-Policy':'no-referrer'};
const json=(body,status=200)=>Response.json(body,{status,headers});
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
   if(!url.pathname.startsWith('/api/'))return json({error:'not_found'},404);
   const store=cloudBookingStore(env.DB);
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
