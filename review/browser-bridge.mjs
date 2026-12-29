import initSqlJs from 'sql.js';
import {setDatabaseRuntime} from './browser-sqlite.mjs';
import {openBookingStore} from '../server/booking-store.mjs';
import {createStaffAuth} from '../server/staff-auth.mjs';
import {seedBrowser} from './seed-browser.mjs';
import {routeReview} from './browser-routes.mjs';
const key='protrain-private-review-v2';
const nativeFetch=window.fetch.bind(window);
const encode=b=>{let s='';for(let i=0;i<b.length;i+=8192)s+=String.fromCharCode(...b.subarray(i,i+8192));return btoa(s);};
const decode=s=>Uint8Array.from(atob(s),v=>v.charCodeAt(0));
let statePromise,queue=Promise.resolve();
function loadState(){
 if(statePromise)return statePromise;
 statePromise=(async()=>{
  const SQL=await initSqlJs({locateFile:f=>'/review-assets/'+f});
  let saved;try{saved=JSON.parse(sessionStorage.getItem(key)||'null');}catch{}
  setDatabaseRuntime(SQL,saved?.db?decode(saved.db):undefined);
  const store=openBookingStore(':memory:');
  const fixture=saved?.fixture||seedBrowser(store);
  const auth=createStaffAuth({accountsJson:JSON.stringify(fixture.accounts)});
  const persist=()=>{try{sessionStorage.setItem(key,JSON.stringify({db:encode(globalThis.__reviewDatabase.export()),fixture}));}catch{document.documentElement.dataset.reviewStorageError='true';}
    // sql.js export resets connection pragmas; restore foreign keys for subsequent transactions.
    globalThis.__reviewDatabase.run('PRAGMA foreign_keys=ON;');
  };
  persist();return {store,fixture,auth,persist};
 })();return statePromise;
}
window.__protrainReview=true;
window.fetch=async function(input,init={}){
 const u=new URL(typeof input==='string'?input:input.url||String(input),location.href);
 if(u.origin!==location.origin||!u.pathname.startsWith('/api/staging/'))return nativeFetch(input,init);
 const job=queue.then(async()=>{const s=await loadState();const r=await routeReview(s.store,s.auth,u,init);if(!['GET','HEAD'].includes(init.method||'GET'))s.persist();return r;});queue=job.catch(()=>{});return job;
};
function makeButton(parent,label,handler){const b=document.createElement('button');b.type='button';b.textContent=label;b.addEventListener('click',handler);parent.append(b);return b;}
function initGuide(){
 const path=location.pathname,mode=new URL(location.href).searchParams.get('guide')||'',guided=['booking','member','staff','branch','certificate'].includes(mode);
 if(guided)document.body.classList.add('review-guided');
 const guide=document.createElement('aside');guide.className='review-guide';guide.setAttribute('aria-label','私人验收测试');
 guide.innerHTML='<div class="review-guide-inner"><p><strong>私人验收 · 虚拟数据</strong><span>不是正式官网；不产生真实预约、收款或发送消息。</span></p><nav aria-label="测试入口"><a class="review-guide-return" href="/review/start/">返回体验首页</a><a href="/">原网站首页</a></nav><p class="review-guide-intro"></p><div class="review-guide-actions"></div><p class="review-guide-status" role="status"></p></div>';document.body.prepend(guide);
 const actions=guide.querySelector('.review-guide-actions'),status=guide.querySelector('.review-guide-status'),intro=guide.querySelector('.review-guide-intro');
 const wait=async(test,ms=12000)=>{const end=Date.now()+ms;while(!test()){if(Date.now()>end)throw Error('Review UI not ready');await new Promise(r=>setTimeout(r,60));}};
 const run=async(fn)=>{try{status.textContent='正在准备体验数据，请稍等…';await fn(await loadState());status.textContent='已准备好。请按下方提示体验。';}catch(e){status.textContent='测试数据暂未准备好，请点击重试；无需填写代码。';console.error(e);}};
 const fill=(id,value)=>{const el=document.getElementById(id);if(!el)throw Error('Field missing');el.value=value;el.dispatchEvent(new Event('input',{bubbles:true}));};
 const visible=id=>{const x=document.getElementById(id);return !!x&&!x.hidden&&!!x.getClientRects().length;};
 const navigate=(label,href)=>{const a=document.createElement('a');a.href=href;a.textContent=label;actions.append(a);};
 const manual=()=>{const b=makeButton(actions,'手动测试模式',()=>{document.body.classList.remove('review-guided');document.querySelectorAll('.review-hide-for-guided').forEach(e=>e.classList.remove('review-hide-for-guided'));status.textContent='手动模式仅供技术人员验证。无需填真实资料。';});b.className='review-advanced';};
 if(path.startsWith('/preview/account')){
  intro.textContent='客户体验：先查看剩余课时及报名记录，再用课时预约课程。访问码是测试用临时身份验证，你无需填写。';
  const login=async(which)=>run(async s=>{await wait(()=>!!document.querySelector('#guest-login button')?.form);const info=s.store.issueGuestAccess(which==='friend'?s.fixture.friend:s.fixture.learner);if(which==='friend')s.fixture.friendAccess=info;else s.fixture.guest=info;s.persist();fill('guest-code',info.code);document.querySelector('#guest-login button').click();await wait(()=>visible('guest-records'));});
  makeButton(actions,'一键体验客户',()=>login('family'));
  makeButton(actions,'体验共享课包用户',()=>login('friend'));
  if(mode==='member'){navigate('下一步：后台核对报名','/preview/admin/?guide=staff');const panel=document.querySelector('#guest-connected > .digital-panel');panel?.classList.add('review-hide-for-guided');manual();void login('family');}
 }else if(path.startsWith('/preview/admin')){
  intro.textContent=mode==='branch'?'分中心老师体验：只能看到指定中心的课程名单及出勤操作。':'工作人员体验：先选课程，查看报名名单，再确认、取消或签到。日常处理报名不需要先研究会员规则。';
  const staff=async(name)=>run(async s=>{
    if(visible('staff-logout')){document.getElementById('staff-logout').click();await wait(()=>!visible('staff-workspace'));}
    const a=s.fixture.accounts.find(a=>a.username===name);await wait(()=>{const form=document.getElementById('staff-account-login');return form&&!form.hidden;});
    fill('staff-username',a.username);fill('staff-password',a.password);document.querySelector('#staff-account-login button').click();
    await wait(()=>visible('staff-workspace')&&document.getElementById('staff-session').options.length>0&&!document.getElementById('staff-workspace').disabled);
    if(mode==='staff'){const select=document.getElementById('staff-session');if([...select.options].some(o=>o.value==='2027-01-29-0930-chinese-pastry')){select.value='2027-01-29-0930-chinese-pastry';select.dispatchEvent(new Event('change',{bubbles:true}));await wait(()=>document.getElementById('staff-session-summary').textContent.includes('Chinese Pastry #4'));}}
  });
  makeButton(actions,'一键体验管理员',()=>staff('demo-review-manager'));makeButton(actions,'体验分中心老师',()=>staff('demo-review-branch-teacher'));
  if(mode==='staff'||mode==='branch'){manual();navigate('查看报名名单','#staff-roster-section');void staff(mode==='branch'?'demo-review-branch-teacher':'demo-review-manager');}
 }else if(path.startsWith('/preview/certificates')){
  intro.textContent='证书体验：这里验证的是虚拟出勤记录，非真实资格证书。系统已准备测试编号，无需手动输入。';
  const verify=()=>run(async s=>{fill('certificate-code',s.fixture.certificateCode);document.querySelector('#certificate-form button').click();await wait(()=>document.getElementById('certificate-result').textContent.trim().length>0);});
  makeButton(actions,'一键验证测试证书',verify);if(mode==='certificate'){manual();void verify();}
 }else if(path.startsWith('/calendar')){
  intro.textContent=mode==='booking'?'第一步｜选择 1 月 29 日中式面点 #4（示例开放场次），点击预约并提交。虚拟学员编号已自动填写。':'课程日历：可按日期查看，只有标为开放的测试场次可以预约。若想按步骤体验，请返回体验首页。';
  navigate('下一步：我的课程与课时','/preview/account/?guide=member');
 }else{
  intro.textContent='这里保留官网原有设计及完整页面。若要体验预约和后台，请从体验首页开始。';
  navigate('开始体验订课','/calendar/?month=1&programme=chinese-pastry&guide=booking');
 }
 const reset=makeButton(actions,'重置测试数据',()=>{if(confirm('清除本浏览器的虚拟测试记录，恢复初始样本？')){sessionStorage.removeItem(key);location.reload();}});reset.className='review-reset';
 if(guided){
  const details=document.createElement('details');details.className='review-tools';const summary=document.createElement('summary');summary.textContent='更多测试选项';details.append(summary);const controls=document.createElement('div');controls.className='review-guide-actions';details.append(controls);
  for(const b of [...actions.querySelectorAll('button')])controls.append(b);
  guide.querySelector('.review-guide-inner').append(details);
 }

 // Route customer and certificate links into the guided sample; manual routes are retained for QA.
 for(const a of document.querySelectorAll('main a[href="/preview/account/"]'))a.href='/preview/account/?guide=member';
 for(const a of document.querySelectorAll('main a[href="/preview/certificates/"]'))a.href='/preview/certificates/?guide=certificate';
 document.addEventListener('click',e=>{const a=e.target.closest('a[href]');if(!a)return;try{const u=new URL(a.href,location.href);if(u.origin!==location.origin){e.preventDefault();status.textContent='独立验收版不打开外部服务。';}}catch{e.preventDefault();}},true);
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',initGuide,{once:true});else initGuide();
