import {api,connectedStaging,StagingApiError,bookingLabels,paymentLabels,type ServerBookingStatus,type PaymentStatus,type CreditState,type Entitlement} from './staging-api';
type GuestBooking={id:string;date:string;start:string;end:string;title_en:string;title_zh:string;status:ServerBookingStatus;payment_status:PaymentStatus;credit:{period:number;state:CreditState}|null};
type GuestEntitlement=Pick<Entitlement,'product'|'start_date'|'end_date'|'periods'|'available'>&{relationship:'owner'|'shared'};
type CreditOption={selection:string;product:'four_class'|'annual';relationship:'owner'|'shared';period:number;start_date:string;session_id:string;date:string;start:string;end:string;title_en:string;title_zh:string;remaining:number};
type GuestAccount={bookings:GuestBooking[];entitlements:GuestEntitlement[];expiresAt:number};
const el=<T extends HTMLElement=HTMLElement>(id:string)=>document.getElementById(id) as T;
function make<K extends keyof HTMLElementTagNameMap>(tag:K,cls='',text=''){const node=document.createElement(tag);node.className=cls;node.textContent=text;return node;}
const creditLabels:Record<CreditState,string>={held:'Held 已锁定',redeemed:'Redeemed 已核销',released:'Released 已返还',review:'Under review 待审核'};
if(connectedStaging){
 el('guest-static').hidden=true;el('guest-connected').hidden=false;
 let code='',serial=0,expiryTimer=0,busy=false,options:CreditOption[]=[],requestKey='',requestChoice='';
 const creditForm=el<HTMLFormElement>('guest-credit-form'),creditSelect=el<HTMLSelectElement>('guest-credit-select'),creditFeedback=el('guest-credit-feedback'),creditSubmit=el<HTMLButtonElement>('guest-credit-submit');
 const feedback=el('guest-feedback'),login=el<HTMLFormElement>('guest-login');
 function clear(message:string){window.clearTimeout(expiryTimer);serial++;code='';el<HTMLInputElement>('guest-code').value='';login.hidden=false;el('guest-actions').hidden=true;el('guest-records').hidden=true;el('guest-bookings').replaceChildren();el('guest-entitlements').replaceChildren();options=[];creditSelect.replaceChildren();creditFeedback.textContent='';el('guest-credit-detail').textContent='';requestChoice='';requestKey='';feedback.textContent=message;}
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
 function showChoice(){const o=options[Number(creditSelect.value)];creditSubmit.disabled=busy||!o||o.remaining<1;el('guest-credit-detail').textContent=o?(o.title_en+' · '+o.title_zh+' | '+o.date+' '+o.start+'–'+o.end+' SGT | '+(o.product==='annual'?'Annual M'+o.period+' 年度会员':'4-class package 四节套餐')+(o.relationship==='shared'?' · Shared 共享':'')+' · '+o.start_date+' | '+(o.remaining?o.remaining+' seats remaining 剩余名额 '+o.remaining+' · 1 credit will be held 将锁定1节课时':'Class full · 已满，未锁定课时')):'';}
 function renderOptions(list:CreditOption[]){const prior=options[Number(creditSelect.value)];options=list;creditSelect.replaceChildren();let selected=-1;for(const [i,o] of list.entries()){const product=o.product==='annual'?'Annual M'+o.period+' 年度会员':'4-class 四节套餐';const text=o.date+' · '+o.start+' · '+o.title_en+' / '+o.title_zh+' · '+product+(o.relationship==='shared'?' (shared 共享)':'')+' · '+o.start_date+(o.remaining?'':' · Full 已满');const opt=make('option','',text);opt.value=String(i);creditSelect.append(opt);if(prior?.selection===o.selection&&prior?.session_id===o.session_id)selected=i;}if(selected<0)selected=list.findIndex(o=>o.remaining>0);creditSelect.value=String(selected>=0?selected:0);creditForm.hidden=!list.length;el('guest-credit-empty').hidden=!!list.length;showChoice();}
 async function refresh(){const request=++serial;feedback.textContent='Loading · 查询中';try{const [data,eligible]=await Promise.all([api<GuestAccount>('/guest/account',{token:code}),api<{options:CreditOption[]}>('/guest/credit-options',{token:code})]);if(request!==serial)return;render(data);renderOptions(eligible.options);window.clearTimeout(expiryTimer);expiryTimer=window.setTimeout(()=>clear('Access expired · 访问码已过期'),Math.max(0,data.expiresAt-Date.now()));login.hidden=true;el('guest-actions').hidden=false;el('guest-records').hidden=false;feedback.textContent='Private test records · 仅本人测试记录';}catch{if(request===serial)clear('Access code invalid, expired or service unavailable · 访问码无效、已过期或服务未连接');}}
 creditSelect.onchange=()=>{creditFeedback.textContent='';showChoice();};
 creditForm.onsubmit=async event=>{event.preventDefault();const o=options[Number(creditSelect.value)];if(busy||!code||!o||o.remaining<1)return;const choice=o.selection+':'+o.session_id;if(choice!==requestChoice||!requestKey){requestChoice=choice;requestKey=crypto.randomUUID();}
  busy=true;showChoice();creditSelect.disabled=true;const activeCode=code;creditFeedback.textContent='Reserving · 预约中';
  try{const result=await api<{booking:{id:string;status:ServerBookingStatus}}>('/guest/credit-bookings',{method:'POST',body:{sessionId:o.session_id,selection:o.selection,requestKey},token:activeCode});if(code!==activeCode)return;requestKey='';requestChoice='';await refresh();if(code===activeCode)creditFeedback.textContent=(result.booking.status==='requested'?'Reservation requested · 预约已提交，名额与课时已锁定，等待确认。':'Reservation status · 预约状态：'+bookingLabels[result.booking.status])+' Receipt 回执：'+result.booking.id;}
  catch(error){if(code!==activeCode)return;if(error instanceof StagingApiError&&error.status===401){clear('Access expired or revoked · 访问码已过期或撤销');return;}if(error instanceof StagingApiError&&error.status===409){await refresh();if(code===activeCode)creditFeedback.textContent='Availability changed or already booked · 名额或课时有变动，或已预约，请查看最新记录。';}else creditFeedback.textContent='Request not confirmed. Retry the same selection or refresh your records · 未收到确认，请重试同一选项或刷新记录。';}
  finally{busy=false;creditSelect.disabled=false;showChoice();}
 };
 login.onsubmit=event=>{event.preventDefault();code=el<HTMLInputElement>('guest-code').value.trim();el<HTMLInputElement>('guest-code').value='';void refresh();};
 el('guest-refresh').onclick=()=>void refresh();el('guest-logout').onclick=()=>clear('Private view closed · 已退出查询');
 window.addEventListener('pagehide',()=>clear(''));
}
