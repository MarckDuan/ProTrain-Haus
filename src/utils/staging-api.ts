// Only the loopback staging server injects this marker. Netlify and offline reviews remain demos.
export const connectedStaging = ['127.0.0.1','localhost'].includes(location.hostname)
  && document.querySelector('meta[name="protrain-local-staging"][content="enabled"]')!==null;
export interface TestCentre {id:string;name_en:string;name_zh:string}
export interface ServerSession { id:string; date:string; start:string; end:string; programme:string;title_en:string;title_zh:string;status:'planned'|'open'|'cancelled';capacity:number|null;centre:TestCentre;member_only:boolean;occupied:number;waiting:number;remaining:number|null }
export type ServerBookingStatus='requested'|'confirmed'|'waitlisted'|'cancelled'|'attended'|'no_show';
export type PaymentStatus='unpaid'|'paid'|'refunded'|'not_required';
export type Product='four_class'|'annual';
export type CreditState='held'|'redeemed'|'released'|'review';
export interface Entitlement {id:string;product:Product;owner_id:string;start_date:string;end_date:string|null;authorized_learners:string[];available:number;periods:{period:number;start:string;end:string|null;limit:number;held:number;redeemed:number;review:number;available:number}[]}
export interface NotificationPreview {kind:'confirmation'|'class_reminder'|'cancellation';state:'prepared'|'withdrawn';subject_en:string;subject_zh:string;body_en:string;body_zh:string}
export interface TestPayment {eligible:boolean;amount_cents:number|null;currency:'SGD';attempts:{id:string;amount_cents:number;outcome:'succeeded'|'failed';at:string}[]}
export interface TestCertificate {code:string;state:'issued'|'revoked';issued_at:string;revoked_at:string|null}
export interface ServerBooking { id:string;session_id:string;learner_id:string;status:ServerBookingStatus;payment_status:PaymentStatus;version:number;certificate?:TestCertificate|null;test_payment?:TestPayment;entitlement?:{entitlement_id:string;period:number;state:CreditState}|null }
export interface GuestReceipt {id:string;session_id:string;status:ServerBookingStatus;version:number}
export const bookingLabels:Record<ServerBookingStatus,string>={requested:'Requested 待确认',confirmed:'Confirmed 已确认',waitlisted:'Waitlisted 候补',cancelled:'Cancelled 已取消',attended:'Attended 已出勤',no_show:'No show 缺席'};
export const paymentLabels:Record<PaymentStatus,string>={unpaid:'Unpaid 未付款',paid:'Paid 已付款',refunded:'Refunded 已退款',not_required:'Not required 无需付款'};
export class StagingApiError extends Error {constructor(message:string,public status:number){super(message)}}
export async function api<T>(path:string,options:{method?:string;body?:unknown;token?:string}={}):Promise<T>{
 if(!connectedStaging)throw new Error('Connected staging is unavailable.');
 const response=await fetch('/api/staging'+path,{method:options.method||'GET',cache:'no-store',headers:{...(options.body?{'Content-Type':'application/json'}:{}),...(options.token?{Authorization:'Bearer '+options.token}:{})},...(options.body?{body:JSON.stringify(options.body)}:{})});
 const data=await response.json();if(!response.ok)throw new StagingApiError(data.message||'Request failed',response.status);return data as T;
}
export const loadSessions=()=>api<{sessions:ServerSession[]}>('/sessions').then(r=>r.sessions);
