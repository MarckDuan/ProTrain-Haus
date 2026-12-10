import {api,loadSessions,bookingLabels,paymentLabels,type ServerSession,type ServerBooking,type ServerBookingStatus,type PaymentStatus} from './staging-api';
type Audit={action:string;from_status:string|null;to_status:string|null;actor:string;at:string};
const el=<T extends HTMLElement=HTMLElement>(id:string)=>document.getElementById(id) as T;
function make<K extends keyof HTMLElementTagNameMap>(tag:K,cls='',text=''){const e=document.createElement(tag);e.className=cls;e.textContent=text;return e;}
export function initConnectedAdmin(){
 el('demo-admin-ui').hidden=true;el('connected-admin-ui').hidden=false;el('admin-mode-note').textContent='CONNECTED LOCAL STAGING · 隔离数据库联动测试，禁止真实客户资料';
 el('admin-intro-copy').textContent='Manage class availability, registration, payment records and attendance in the isolated test database. 在隔离测试数据库中管理名额、报名、付款记录与出勤。';
 let token='',sessions:ServerSession[]=[],selected='',busy=false,authenticated=false,latestRequest=0;
 const choice=el<HTMLSelectElement>('staff-session'),filter=el<HTMLInputElement>('staff-search'),capacity=el<HTMLInputElement>('staff-capacity'),feedback=el('staff-feedback'),records=el('staff-bookings');
 function message(text:string){feedback.textContent=text;}
 function disconnect(){token='';authenticated=false;latestRequest++;el('staff-workspace').hidden=true;el('staff-logout').hidden=true;el('staff-login').hidden=false;records.replaceChildren();el('staff-audit').replaceChildren();message('Disconnected · 已退出');}
 const staffApi=<T>(path:string,method='GET',body?:unknown)=>api<T>(path,{method,body,token});
 function populate(){const key=filter.value.trim().toLowerCase(),matching=sessions.filter(s=>(s.date+' '+s.title_en+' '+s.title_zh).toLowerCase().includes(key));choice.replaceChildren();for(const s of matching){const op=make('option','',s.date+' · '+s.title_en+' · '+s.title_zh+(s.status==='open'?' [Open]':''));op.value=s.id;choice.append(op);}if(!matching.some(s=>s.id===selected))selected=matching[0]?.id||'';choice.value=selected;}
 async function refresh(){const serial=++latestRequest;try{const list=await loadSessions();if(serial!==latestRequest||!authenticated)return;sessions=list;populate();await loadSelected();}catch(e){message(e instanceof Error?e.message:'Could not load data');}}
 async function loadSelected(){const serial=++latestRequest;if(!selected){el('staff-session-summary').textContent='No matching sessions · 暂无场次';records.replaceChildren();el('staff-audit').replaceChildren();for(const id of ['staff-occupied','staff-remaining','staff-waiting','staff-attended'])el(id).textContent='—';return;}
  const id=encodeURIComponent(selected);try{const [s,list,audit]=await Promise.all([api<ServerSession>('/sessions/'+id),staffApi<{bookings:ServerBooking[]}>('/staff/sessions/'+id+'/bookings'),staffApi<{audit:Audit[]}>('/staff/sessions/'+id+'/audit')]);if(serial!==latestRequest||!authenticated)return;
   el('staff-session-summary').textContent=s.date+' · '+s.start+'–'+s.end+' ｜ '+(s.status==='open'?'Open for testing 测试报名已开放':s.status==='cancelled'?'Cancelled 已取消':'Not open 尚未开放');
   capacity.value=s.capacity==null?'':String(s.capacity);el('staff-occupied').textContent=String(s.occupied);el('staff-remaining').textContent=s.remaining==null?'—':String(s.remaining);el('staff-waiting').textContent=String(s.waiting);el('staff-attended').textContent=String(list.bookings.filter(b=>b.status==='attended').length);
   records.replaceChildren();if(!list.bookings.length)records.append(make('p','digital-empty','No bookings yet · 暂无报名'));
   for(const b of list.bookings){const row=make('article','digital-admin-row'),info=make('div');info.append(make('h3','',b.learner_id),make('p','digital-zh',bookingLabels[b.status]),make('p','digital-zh',paymentLabels[b.payment_status]),make('p','digital-zh','Receipt 回执：'+b.id));row.append(info);const controls=make('div','digital-actions');
    const actions:Partial<Record<ServerBookingStatus,[ServerBookingStatus,string][]>>={requested:[['confirmed','Confirm 确认'],['cancelled','Cancel 取消']],confirmed:[['attended','Check in 签到'],['no_show','No show 缺席'],['cancelled','Cancel 取消']],waitlisted:[['cancelled','Cancel 取消']]};
    for(const [to,label] of actions[b.status]||[])controls.append(actionButton(label,()=>staffApi('/staff/bookings/'+encodeURIComponent(b.id)+'/status','PATCH',{status:to,version:b.version})));
    const payments:Partial<Record<PaymentStatus,[PaymentStatus,string][]>>={unpaid:[['paid','Mark paid 标记已付款'],['not_required','No payment 无需付款']],paid:[['refunded','Mark refunded 标记退款']]};
    for(const [to,label] of payments[b.payment_status]||[])controls.append(actionButton(label,()=>staffApi('/staff/bookings/'+encodeURIComponent(b.id)+'/payment','PATCH',{paymentStatus:to,version:b.version})));
    row.append(controls);records.append(row);
   }
   const history=el('staff-audit');history.replaceChildren();for(const a of audit.audit.slice(-10).reverse())history.append(make('p','digital-zh',new Date(a.at.replace(' ','T')+'Z').toLocaleString('en-SG',{timeZone:'Asia/Singapore',dateStyle:'short',timeStyle:'short'})+' SGT · '+a.action+' · '+(a.from_status||'—')+' → '+(a.to_status||'—')));
  }catch(e){if(serial===latestRequest)message(e instanceof Error?e.message:'Could not load staff data');}}
 function actionButton(label:string,fn:()=>Promise<unknown>){const b=make('button','digital-secondary',label);b.type='button';b.onclick=()=>void run(fn);return b;}
 async function run(fn:()=>Promise<unknown>){if(busy||!authenticated)return;busy=true;try{await fn();message('Saved to test database · 已保存至测试数据库');await refresh();}catch(e){message(e instanceof Error?e.message:'Update failed');await refresh();}finally{busy=false;}}
 el<HTMLFormElement>('staff-login').onsubmit=async event=>{event.preventDefault();token=el<HTMLInputElement>('staff-token').value;el<HTMLInputElement>('staff-token').value='';try{const available=await loadSessions();if(!available.length)throw new Error('No sessions');await staffApi('/staff/sessions/'+encodeURIComponent(available[0].id)+'/bookings');authenticated=true;el('staff-workspace').hidden=false;el('staff-login').hidden=true;el('staff-logout').hidden=false;message('Connected · 已连接');await refresh();}catch{token='';message('Access denied or database unavailable · 权限码无效或数据库未连接');}};
 el('staff-logout').onclick=disconnect;el('staff-refresh').onclick=()=>void refresh();filter.oninput=()=>{populate();void loadSelected()};choice.onchange=()=>{selected=choice.value;void loadSelected()};
 el<HTMLFormElement>('staff-open-form').onsubmit=event=>{event.preventDefault();if(selected)void run(()=>staffApi('/staff/sessions/'+encodeURIComponent(selected)+'/open','POST',{capacity:Number(capacity.value)}));};
}
