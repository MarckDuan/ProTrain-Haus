/* Hosted private calendar only. No localStorage, personal data, demo receipt or direct mutation. */
'use strict';
const el=id=>document.getElementById(id);
const sessions=JSON.parse(el('course-data').textContent||'[]'),programmes=JSON.parse(el('programme-data').textContent||'[]');
const search=el('course-search'),select=el('course-programme'),month=el('course-month'),results=el('course-results'),grid=el('month-grid'),days=el('calendar-days');
const params=new URL(location.href).searchParams;
let live=new Map(),ready=false,pickedDay=null,calendarMode=false;
if(programmes.some(x=>x.slug===params.get('programme')))select.value=params.get('programme');
if(/^([1-9]|1[0-2])$/.test(params.get('month')||''))month.value=params.get('month');
function node(tag,cls,text){const n=document.createElement(tag);if(cls)n.className=cls;if(text)n.textContent=text;return n;}
function link(cls,text,href){const a=node('a',cls,text);a.href=href;return a;}
function filtered(){const key=search.value.trim().toLowerCase();return sessions.filter(s=>Number(s.date.slice(5,7))===Number(month.value)&&(!select.value||s.programme===select.value)&&(!key||[s.titleEn,s.titleZh,programmes.find(p=>p.slug===s.programme)?.titleEn,programmes.find(p=>p.slug===s.programme)?.titleZh].join(' ').toLowerCase().includes(key)));}
function render(){
 const all=filtered(),matches=all.filter(s=>pickedDay===null||Number(s.date.slice(8))===pickedDay);
 el('course-count').textContent=matches.length+(matches.length===1?' planned session':' planned sessions')+' · 计划场次';
 results.replaceChildren();
 if(!matches.length)results.append(node('p','digital-empty','No planned classes for this selection. 当前筛选条件下暂无计划课程。'));
 for(const s of matches){
  const p=programmes.find(x=>x.slug===s.programme),l=live.get(s.id),card=node('article','digital-session');
  const date=new Date(s.date+'T00:00:00Z'),dd=node('div','digital-date');dd.append(node('span','',date.toLocaleString('en',{weekday:'short',timeZone:'UTC'})),node('strong','',s.date.slice(8)),node('small','',date.toLocaleString('en',{month:'short',timeZone:'UTC'})));card.append(dd);
  if(p?.image){const im=node('img','digital-session-image');im.src=p.image;im.alt='';im.loading='lazy';card.append(im);}
  const body=node('div','digital-session-body');body.append(node('p','eyebrow',p?.titleEn||''),node('h3','',s.titleEn),node('p','digital-zh',s.titleZh),node('p','digital-session-time',s.start+'–'+s.end+' · Singapore time'));
  if(l?.status==='open')body.append(node('p','digital-zh',l.centre_name_en+' · '+l.centre_name_zh));card.append(body);
  const action=node('div','digital-session-action'),state=!ready?'Status unavailable · 名额待读取':l?.status==='open'?l.member_activity?(l.remaining?'Annual members only · 年度会员专属':'Member activity full · 会员活动已满'):(l.remaining?l.remaining+(l.remaining===1?' test seat':' test seats')+' · 测试名额':'Full · 候补开放'):l?.status==='cancelled'?'Cancelled · 已取消':'Planned, not open · 尚未开放';
  action.append(node('p','digital-zh',state));
  if(ready&&l?.status==='open'&&(!l.member_activity||l.remaining>0)){
   action.append(link('digital-primary',l.member_activity?'Member activity · 会员报名':l.remaining?'Book test class · 测试预约':'Join test waitlist · 测试候补','/review/start/?task=booking&class='+encodeURIComponent(s.id)));
  }
  action.append(link('digital-link','Programme 课程详情 →','/programmes/'+s.programme+'/'));card.append(action);results.append(card);
 }
 if(calendarMode)renderCalendar(all);
}
function renderCalendar(all){days.replaceChildren();for(const d of ['Mon','Tue','Wed','Thu','Fri','Sat','Sun'])days.append(node('span','digital-dow',d));
 const mn=Number(month.value),offset=(new Date(Date.UTC(2027,mn-1,1)).getUTCDay()+6)%7,total=new Date(Date.UTC(2027,mn,0)).getUTCDate();
 for(let i=0;i<offset;i++)days.append(node('span','digital-blank'));
 for(let d=1;d<=total;d++){const count=all.filter(s=>Number(s.date.slice(8))===d).length,b=node('button','digital-day',String(d));b.type='button';b.disabled=!count;b.setAttribute('aria-label',d+' '+new Date(Date.UTC(2027,mn-1,1)).toLocaleString('en',{month:'long',timeZone:'UTC'})+', '+count+' planned sessions');if(count){b.classList.add('has-session');b.append(node('small','',String(count)));b.onclick=()=>{pickedDay=d;render()};}if(pickedDay===d)b.classList.add('selected');days.append(b);}
}
function mode(value){calendarMode=value;pickedDay=null;grid.hidden=!value;el('view-list').setAttribute('aria-pressed',String(!value));el('view-calendar').setAttribute('aria-pressed',String(value));render();}
async function refresh(){
 try{const r=await fetch('/api/review/calendar',{cache:'no-store',credentials:'same-origin'});if(!r.ok)throw Error();const data=await r.json();live=new Map(data.sessions.map(s=>[s.id,s]));ready=true;
 el('calendar-mode-note').textContent=data.sessions.length?'Shared cloud test calendar · 隔离云端测试实时名额，不是正式预约':'Planning calendar only. Prepare test classes in the review guide first. · 暂无测试开放课程，请先进入体验准备示例。';
 }catch{ready=false;el('calendar-mode-note').textContent='Test status unavailable · 测试名额暂不可用，请刷新。';}render();
}
const row=node('div','cloud-calendar-actions');row.append(link('digital-primary','Open booking & operations guide · 进入预约与管理体验','/review/start/'),link('digital-secondary','Membership & pricing · 课程价格','/courses/pricing/'));el('calendar-mode-note').insertAdjacentElement('afterend',row);
el('view-list').onclick=()=>mode(false);el('view-calendar').onclick=()=>mode(true);el('clear-date').onclick=()=>{pickedDay=null;render()};for(const c of [select,month])c.addEventListener('change',()=>{pickedDay=null;render()});search.addEventListener('input',()=>{pickedDay=null;render()});
el('calendar-list-title').textContent='Course sessions · 课程场次';render();void refresh();window.addEventListener('pageshow',()=>void refresh());document.addEventListener('visibilitychange',()=>{if(!document.hidden)void refresh();});
