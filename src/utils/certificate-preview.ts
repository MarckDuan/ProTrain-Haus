import {api,connectedStaging} from './staging-api';
type Verification={status:'not_found'|'revoked'|'verified';record_type?:'test_attendance_only';title_en?:string;title_zh?:string;course_date?:string;issued_at?:string};
const el=<T extends HTMLElement=HTMLElement>(id:string)=>document.getElementById(id) as T;
function make<K extends keyof HTMLElementTagNameMap>(tag:K,text:string){const node=document.createElement(tag);node.textContent=text;return node;}
if(connectedStaging){
 el('certificate-static').hidden=true;el('certificate-connected').hidden=false;
 const form=el<HTMLFormElement>('certificate-form'),input=el<HTMLInputElement>('certificate-code'),result=el('certificate-result');let serial=0;
 form.onsubmit=async event=>{event.preventDefault();const request=++serial,code=input.value.trim();result.hidden=false;result.textContent='Checking · 查询中';
  try{const data=await api<Verification>('/certificates/verify',{method:'POST',body:{code}});if(request!==serial)return;
   const heading=data.status==='verified'?'Verified test record · 测试记录有效':data.status==='revoked'?'Revoked test record · 测试记录已撤销':'No matching test record · 未找到测试记录';
   result.replaceChildren(make('h3',heading));
   if(data.status==='verified'){result.append(make('p','Issuer: ProTrain Haus · TEST ONLY'),make('p',(data.title_en||'')+' · '+(data.title_zh||'')),make('p','Course date 课程日期：'+data.course_date),make('p','Attendance record only — not a professional qualification; holder identity is not verified. 仅出勤记录，不代表专业资格，也不验证持有人身份。'));}
   result.focus({preventScroll:true});
  }catch{if(request===serial)result.textContent='Test service unavailable · 测试服务暂不可用';}
 };
 input.oninput=()=>{serial++;result.hidden=true;result.replaceChildren();};
 window.addEventListener('pagehide',()=>{serial++;input.value='';result.hidden=true;result.replaceChildren();});
}
