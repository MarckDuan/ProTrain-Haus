import initSqlJs from 'sql.js';
import {setDatabaseRuntime} from './browser-sqlite.mjs';
import {openBookingStore} from '../server/booking-store.mjs';
import {createStaffAuth} from '../server/staff-auth.mjs';
import {seedBrowser} from './seed-browser.mjs';
import {routeReview} from './browser-routes.mjs';
const key='protrain-private-review-b85c405-v1';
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
 const guide=document.createElement('aside');guide.className='review-guide';guide.setAttribute('aria-label','私人验收测试');guide.innerHTML='<div class="review-guide-inner"><p><strong>私人验收测试 · PRIVATE REVIEW</strong><span>仅虚拟数据；数据保存在当前浏览器会话，不会提交真实预约、收款或发送消息。</span></p><nav aria-label="测试入口"><a href="/">首页</a><a href="/programmes/">课程</a><a href="/calendar/">日历预约</a><a href="/courses/pricing/">价格</a><a href="/preview/account/">客户查询</a><a href="/preview/admin/">管理后台</a><a href="/preview/certificates/">证书</a></nav><div class="review-guide-actions"></div><p class="review-guide-status" role="status"></p></div>';document.body.prepend(guide);
 const actions=guide.querySelector('.review-guide-actions'),status=guide.querySelector('.review-guide-status');
 const run=async(fn)=>{try{status.textContent='正在准备测试…';await fn(await loadState());status.textContent='已准备，可直接操作下方功能。';}catch(e){status.textContent='测试数据暂时无法准备，请刷新后重试。';console.error(e);}};
 const fill=(id,value)=>{const el=document.getElementById(id);if(!el)throw Error('Field missing');el.value=value;el.dispatchEvent(new Event('input',{bubbles:true}));};
 if(location.pathname.startsWith('/preview/account')){
  makeButton(actions,'一键体验客户',()=>run(s=>{s.fixture.guest=s.store.issueGuestAccess(s.fixture.learner);s.persist();fill('guest-code',s.fixture.guest.code);document.querySelector('#guest-login button').click();}));
  makeButton(actions,'体验共享课包用户',()=>run(s=>{s.fixture.friendAccess=s.store.issueGuestAccess(s.fixture.friend);s.persist();fill('guest-code',s.fixture.friendAccess.code);document.querySelector('#guest-login button').click();}));
 }else if(location.pathname.startsWith('/preview/admin')){
  for(const [name,label] of [['demo-review-manager','一键体验管理员'],['demo-review-branch-teacher','体验分中心老师']])makeButton(actions,label,()=>run(s=>{const a=s.fixture.accounts.find(a=>a.username===name);fill('staff-username',a.username);fill('staff-password',a.password);document.querySelector('#staff-account-login button').click();}));
 }else if(location.pathname.startsWith('/preview/certificates')){
  makeButton(actions,'一键验证测试证书',()=>run(s=>{fill('certificate-code',s.fixture.certificateCode);document.querySelector('#certificate-form button').click();}));
 }else {
  const a=document.createElement('a');a.href='/calendar/';a.textContent='开始体验订课';actions.append(a);
 }
 makeButton(actions,'重置测试数据',()=>{if(confirm('清除本浏览器的虚拟测试记录，恢复初始样本？')){sessionStorage.removeItem(key);location.reload();}});
 // This preview never navigates to external messaging or real checkout.
 document.addEventListener('click',e=>{const a=e.target.closest('a[href]');if(!a)return;try{const u=new URL(a.href,location.href);if(u.origin!==location.origin){e.preventDefault();status.textContent='独立验收版不打开外部服务。';}}catch{e.preventDefault();}},true);
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',initGuide,{once:true});else initGuide();
