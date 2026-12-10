import type { Programme } from '../data/programmes';
import { readDemoBookings, writeDemoBooking } from './demo-bookings';
import { connectedStaging,loadSessions,api,bookingLabels,type ServerSession,type GuestReceipt } from './staging-api';
type Session={id:string;date:string;start:string;end:string;programme:string;titleEn:string;titleZh:string;status:'planned'};
const el=<T extends HTMLElement>(id:string)=>document.getElementById(id) as T;
const sessions:Session[]=JSON.parse(el('course-data').textContent||'[]');
const programmes:Programme[]=JSON.parse(el('programme-data').textContent||'[]');
const search=el<HTMLInputElement>('course-search'), select=el<HTMLSelectElement>('course-programme'), month=el<HTMLSelectElement>('course-month');
const results=el('course-results'), grid=el('month-grid'), days=el('calendar-days'), dialog=el<HTMLDialogElement>('booking-dialog');
let pickedDay:number|null=null;let calendarMode=false;
let liveSessions=new Map<string,ServerSession>();let liveReady=false;
const receipts=new Map<string,GuestReceipt>();
const plannedBookings=new Set(readDemoBookings().filter(b=>b.status!=='cancelled').map(b=>b.sessionId));
const url=new URL(location.href); const p=url.searchParams.get('programme');
if(p&&programmes.some(x=>x.slug===p))select.value=p;
const m=url.searchParams.get('month');if(m&&/^([1-9]|1[0-2])$/.test(m))month.value=m;
function node<K extends keyof HTMLElementTagNameMap>(tag:K,cls?:string,text?:string){const n=document.createElement(tag);if(cls)n.className=cls;if(text)n.textContent=text;return n;}
function filtered(){const key=search.value.trim().toLowerCase();return sessions.filter(s=>Number(s.date.slice(5,7))===Number(month.value)&&(!select.value||s.programme===select.value)&&(!key||[s.titleEn,s.titleZh,programmes.find(p=>p.slug===s.programme)?.titleEn,programmes.find(p=>p.slug===s.programme)?.titleZh].join(' ').toLowerCase().includes(key)));}
function dateLabel(s:Session){return new Date(s.date+'T00:00:00Z').toLocaleDateString('en-SG',{weekday:'short',day:'numeric',month:'short',year:'numeric',timeZone:'UTC'});}
function render(){
 const all=filtered(),matches=all.filter(s=>pickedDay===null||Number(s.date.slice(8))===pickedDay);
 el('course-count').textContent=matches.length+(matches.length===1?' planned session':' planned sessions')+' · 计划场次';
 results.replaceChildren();
 if(!matches.length){results.append(node('p','digital-empty','No planned classes for this selection. 当前筛选条件下暂无计划课程。')); }
 for(const s of matches){
  const p=programmes.find(x=>x.slug===s.programme);
  const card=node('article','digital-session');
  const dd=node('div','digital-date');dd.append(node('span','',new Date(s.date+'T00:00:00Z').toLocaleString('en',{weekday:'short',timeZone:'UTC'})),node('strong','',s.date.slice(8)),node('small','',new Date(s.date+'T00:00:00Z').toLocaleString('en',{month:'short',timeZone:'UTC'})));card.append(dd);
  if(p?.image){const im=node('img','digital-session-image');im.src=p.image;im.alt='';im.loading='lazy';card.append(im);}
  const body=node('div','digital-session-body');body.append(node('p','eyebrow',p?.titleEn||''),node('h3','',s.titleEn),node('p','digital-zh',s.titleZh),node('p','digital-session-time',s.start+'–'+s.end+' · Singapore time'));card.append(body);
  const actions=node('div','digital-session-action');const live=liveSessions.get(s.id);if(connectedStaging&&liveReady&&live)body.append(node('p','digital-zh',live.centre.name_en+' · '+live.centre.name_zh));
  if(connectedStaging&&liveReady&&live?.member_only){actions.append(node('p','digital-zh',live.status==='open'?(live.remaining?'Annual members only · 年度会员专属':'Annual members only · Full 已满'):'Member activity not open · 会员活动尚未开放'));const link=node('a','digital-primary','Member access 会员报名');link.href='/preview/account/';actions.append(link);const detail=node('a','digital-link','Programme 课程详情 →');detail.href='/programmes/'+s.programme+'/';actions.append(detail);card.append(actions);results.append(card);continue;}
  const state=connectedStaging?(liveReady?(live?.status==='open'?(live.remaining===0?'Full · 候补开放':live.remaining+' seats · 剩余名额'):live?.status==='cancelled'?'Cancelled 已取消':'Not open · 尚未开放'):'Loading status · 读取中'):'Planned · 计划排期';
  actions.append(node('p','digital-zh',state));
  const btn=node('button','digital-primary',connectedStaging?(receipts.has(s.id)?'View receipt 查看回执':live?.status==='open'&&live.remaining===0?'Join waitlist 加入候补':'Book 预约'):plannedBookings.has(s.id)?'View demo 模拟记录':'Preview booking 预约演示');btn.type='button';
  btn.disabled=connectedStaging&&(!liveReady||(!receipts.has(s.id)&&live?.status!=='open'));btn.addEventListener('click',()=>connectedStaging?openConnected(s):open(s));actions.append(btn);
  const detail=node('a','digital-link','Programme 课程详情 →');detail.href='/programmes/'+s.programme+'/';actions.append(detail);card.append(actions);results.append(card);
 }
 if(calendarMode)renderCalendar(all);
}
function renderCalendar(all:Session[]){days.replaceChildren();for(const d of ['Mon','Tue','Wed','Thu','Fri','Sat','Sun'])days.append(node('span','digital-dow',d));const mn=Number(month.value);const offset=(new Date(Date.UTC(2027,mn-1,1)).getUTCDay()+6)%7;const total=new Date(Date.UTC(2027,mn,0)).getUTCDate();for(let i=0;i<offset;i++)days.append(node('span','digital-blank'));for(let d=1;d<=total;d++){const count=all.filter(s=>Number(s.date.slice(8))===d).length;const b=node('button','digital-day',String(d));b.type='button';b.disabled=!count;b.setAttribute('aria-label',d+' '+new Date(Date.UTC(2027,mn-1,1)).toLocaleString('en',{month:'long',timeZone:'UTC'})+', '+count+' planned sessions');if(count){b.classList.add('has-session');b.append(node('small','',String(count)));b.onclick=()=>{pickedDay=d;render()};}if(pickedDay===d)b.classList.add('selected');days.append(b)}}
function mode(calendar:boolean){calendarMode=calendar;pickedDay=null;grid.hidden=!calendar;el('view-list').setAttribute('aria-pressed',String(!calendar));el('view-calendar').setAttribute('aria-pressed',String(calendar));render()}
function open(s:Session){const b=el('booking-body');b.replaceChildren(node('h2','',s.titleEn),node('p','digital-zh',s.titleZh),node('p','',dateLabel(s)+' · '+s.start+'–'+s.end),node('p','digital-preview','This is a demonstration. No customer information, actual reservation or payment is collected. 仅演示，不收集客户资料、不生成真实预约或付款。'));
 if(plannedBookings.has(s.id)){b.append(node('p','digital-confirmed','Demo reservation recorded · 模拟预约已记录'));}else{const button=node('button','digital-primary','Confirm demo booking 确认模拟预约');button.type='button';button.onclick=()=>{plannedBookings.add(s.id);writeDemoBooking({sessionId:s.id,status:'requested'});open(s);render()};b.append(button);}
 if(!dialog.open)dialog.showModal();
}
async function refreshLive(){try{liveSessions=new Map((await loadSessions()).map(s=>[s.id,s]));liveReady=true;el('calendar-mode-note').textContent='Connected local staging · 数据库联动测试，仅虚拟学员，非正式预约';}
 catch{liveReady=false;el('calendar-mode-note').textContent='Test database unavailable · 测试数据库暂不可用，请刷新重试';}render();}
function openConnected(s:Session){const b=el('booking-body');b.replaceChildren(node('h2','',s.titleEn),node('p','digital-zh',s.titleZh),node('p','',dateLabel(s)+' · '+s.start+'–'+s.end),node('p','digital-preview','Local database test only. Use synthetic demo learner IDs; do not enter real customer details. 仅限虚拟学员测试。'));
 const existing=receipts.get(s.id);
 if(existing){b.append(node('p','digital-confirmed',bookingLabels[existing.status]),node('p','digital-zh','Receipt 回执：'+existing.id));}
 else{const label=node('label','digital-zh','Demo learner ID 虚拟学员编号');const input=node('input');input.type='text';input.value='demo-'+crypto.randomUUID().slice(0,8);input.maxLength=65;input.id='demo-learner-id';input.autocomplete='off';label.append(input);b.append(label);
 const status=node('p','digital-zh');status.setAttribute('aria-live','polite');b.append(status);
 const key=crypto.randomUUID(),button=node('button','digital-primary','Submit test booking 提交测试预约');button.type='button';
 button.onclick=async()=>{button.disabled=true;status.textContent='Submitting · 提交中';try{const r=await api<{booking:GuestReceipt}>('/bookings',{method:'POST',body:{sessionId:s.id,learnerId:input.value.trim(),requestKey:key}});receipts.set(s.id,r.booking);await refreshLive();openConnected(s);}catch(e){status.textContent=e instanceof Error?e.message:'Request failed';button.disabled=false;}};b.append(button);}
 if(!dialog.open)dialog.showModal();}
el('view-list').onclick=()=>mode(false);el('view-calendar').onclick=()=>mode(true);el('clear-date').onclick=()=>{pickedDay=null;render()};
for(const control of [select,month])control.addEventListener('change',()=>{pickedDay=null;render()});
search.addEventListener('input',()=>{pickedDay=null;render()});el('close-booking').onclick=()=>dialog.close();render();
if(connectedStaging){el('booking-title').textContent='CONNECTED LOCAL STAGING · 数据库测试';el('calendar-list-title').textContent='Course sessions 课程场次';el('calendar-data-note').textContent='All data is isolated test data; no real reservations, payments or customer information. 所有数据仅供隔离测试。';void refreshLive();window.addEventListener('pageshow',()=>void refreshLive());}
