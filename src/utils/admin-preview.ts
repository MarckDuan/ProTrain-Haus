import {readDemoBookings,writeDemoBooking,type DemoBooking} from './demo-bookings';
import {connectedStaging} from './staging-api';
import {initConnectedAdmin} from './connected-admin';
type Session={id:string;date:string;start:string;end:string;titleEn:string;titleZh:string};
const el=(id:string)=>document.getElementById(id)!;
const sessions:Session[]=JSON.parse(el('admin-sessions').textContent||'[]');
const rows=el('admin-records');
const labels:Record<DemoBooking['status'],string>={requested:'Requested 待确认',confirmed:'Confirmed 已确认',attended:'Attended 已出勤',cancelled:'Cancelled 已取消'};
function make<K extends keyof HTMLElementTagNameMap>(tag:K,cl:string,text:string){const e=document.createElement(tag);e.className=cl;e.textContent=text;return e;}
function render(){const data=readDemoBookings().filter(b=>sessions.some(s=>s.id===b.sessionId));el('admin-total').textContent=String(data.length);el('admin-confirmed').textContent=String(data.filter(b=>b.status==='confirmed').length);el('admin-attended').textContent=String(data.filter(b=>b.status==='attended').length);rows.replaceChildren();
 if(!data.length){rows.append(make('p','digital-empty','No demo bookings. Open the customer calendar to create one. 暂无模拟记录，可前往预约端创建。'));return;}
 for(const b of data){const s=sessions.find(s=>s.id===b.sessionId)!;const row=make('article','digital-admin-row','');const info=make('div','','');info.append(make('h3','',s.titleEn),make('p','digital-zh',s.titleZh),make('p','',s.date+' · '+s.start+'–'+s.end),make('p','digital-zh',labels[b.status]));row.append(info);
 const controls=make('div','digital-actions','');const next=b.status==='requested'?'confirmed':b.status==='confirmed'?'attended':null;const options:Array<[DemoBooking['status'],string]>=next?[[next,next==='confirmed'?'Confirm 确认':'Check in 签到'],['cancelled','Cancel 取消']]:[];
 for(const [status,label] of options){const btn=make('button',status==='cancelled'?'digital-secondary':'digital-primary',label);btn.onclick=()=>{writeDemoBooking({...b,status});render()};controls.append(btn);}row.append(controls);rows.append(row);}
}
if(connectedStaging){initConnectedAdmin();}else{el('admin-refresh').onclick=render;window.addEventListener('pageshow',render);render();}
