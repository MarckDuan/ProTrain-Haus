import {api,connectedStaging,bookingLabels,paymentLabels,type ServerBookingStatus,type PaymentStatus,type CreditState,type Entitlement} from './staging-api';
type GuestBooking={id:string;date:string;start:string;end:string;title_en:string;title_zh:string;status:ServerBookingStatus;payment_status:PaymentStatus;credit:{period:number;state:CreditState}|null};
type GuestEntitlement=Pick<Entitlement,'product'|'start_date'|'end_date'|'periods'|'available'>&{relationship:'owner'|'shared'};
type GuestAccount={bookings:GuestBooking[];entitlements:GuestEntitlement[];expiresAt:number};
const el=<T extends HTMLElement=HTMLElement>(id:string)=>document.getElementById(id) as T;
function make<K extends keyof HTMLElementTagNameMap>(tag:K,cls='',text=''){const node=document.createElement(tag);node.className=cls;node.textContent=text;return node;}
const creditLabels:Record<CreditState,string>={held:'Held 已锁定',redeemed:'Redeemed 已核销',released:'Released 已返还',review:'Under review 待审核'};
if(connectedStaging){
 el('guest-static').hidden=true;el('guest-connected').hidden=false;
 let code='',serial=0,expiryTimer=0;
 const feedback=el('guest-feedback'),login=el<HTMLFormElement>('guest-login');
 function clear(message:string){window.clearTimeout(expiryTimer);serial++;code='';el<HTMLInputElement>('guest-code').value='';login.hidden=false;el('guest-actions').hidden=true;el('guest-records').hidden=true;el('guest-bookings').replaceChildren();el('guest-entitlements').replaceChildren();feedback.textContent=message;}
 function render(data:GuestAccount){
  const bookings=el('guest-bookings'),credits=el('guest-entitlements');bookings.replaceChildren();credits.replaceChildren();
  if(!data.bookings.length)bookings.append(make('p','digital-empty','No bookings yet · 暂无报名'));
  for(const b of data.bookings){const row=make('article','digital-admin-row'),info=make('div');info.append(make('h3','',b.title_en+' · '+b.title_zh),make('p','digital-zh',b.date+' · '+b.start+'–'+b.end+' SGT'),make('p','digital-zh',bookingLabels[b.status]),make('p','digital-zh',b.credit?'Course credit 课时：'+creditLabels[b.credit.state]:paymentLabels[b.payment_status]),make('p','digital-zh','Receipt 回执：'+b.id));row.append(info);bookings.append(row);}
  if(!data.entitlements.length)credits.append(make('p','digital-empty','No course credits yet · 暂无课时'));
  for(const e of data.entitlements){const row=make('article','digital-admin-row'),info=make('div');
   info.append(make('h3','',e.product==='four_class'?'4-class package 四节课套餐':'Annual membership 年度会员'),make('p','digital-zh',e.relationship==='shared'?'Shared access · 获授权的共享套餐':'Your entitlement · 本人权益'),make('p','digital-zh',e.start_date+' – '+(e.end_date||'No expiry configured 暂未设置到期日')));
   if(e.product==='four_class'){const p=e.periods[0];info.append(make('p','digital-zh',p.available+' of 4 available 可用 · '+p.held+' held 已锁定 · '+p.redeemed+' redeemed 已核销 · '+p.review+' review 待审核'));}
   else{const grid=make('div','entitlement-months');for(const p of e.periods)grid.append(make('p','digital-zh','M'+p.period+' · '+p.start+' – '+p.end+' · '+(p.redeemed?'Redeemed 已核销':p.held?'Held 已锁定':p.review?'Review 待审核':'Unused 未使用')));info.append(grid);}
   row.append(info);credits.append(row);
  }
 }
 async function refresh(){const request=++serial;feedback.textContent='Loading · 查询中';try{const data=await api<GuestAccount>('/guest/account',{token:code});if(request!==serial)return;render(data);window.clearTimeout(expiryTimer);expiryTimer=window.setTimeout(()=>clear('Access expired · 访问码已过期'),Math.max(0,data.expiresAt-Date.now()));login.hidden=true;el('guest-actions').hidden=false;el('guest-records').hidden=false;feedback.textContent='Private test records · 仅本人测试记录';}catch{if(request===serial)clear('Access code invalid, expired or service unavailable · 访问码无效、已过期或服务未连接');}}
 login.onsubmit=event=>{event.preventDefault();code=el<HTMLInputElement>('guest-code').value.trim();el<HTMLInputElement>('guest-code').value='';void refresh();};
 el('guest-refresh').onclick=()=>void refresh();el('guest-logout').onclick=()=>clear('Private view closed · 已退出查询');
 window.addEventListener('pagehide',()=>clear(''));
}
