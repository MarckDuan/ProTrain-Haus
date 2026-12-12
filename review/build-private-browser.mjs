// Build an isolated, static, synthetic-data owner review. Never run from or publish to production.
// Usage: npm ci; npm ci --prefix review; node review/build-private-browser.mjs /absolute/empty/output
import {cpSync,existsSync,mkdirSync,mkdtempSync,readFileSync,readdirSync,rmSync,symlinkSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {dirname,join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
const root=resolve(dirname(fileURLToPath(import.meta.url)),'..');
const out=process.argv[2]&&resolve(process.argv[2]);
if(!out||existsSync(out)||out===root||out.startsWith(root+'/'))throw Error('Provide an absolute new output directory outside the repository');
const tmp=mkdtempSync(join(tmpdir(),'protrain-owner-review-'));
function run(cmd,args){const r=spawnSync(cmd,args,{cwd:tmp,stdio:'inherit',env:{...process.env,PUBLIC_WHATSAPP_NUMBER:'',ASTRO_TELEMETRY_DISABLED:'1'}});if(r.status!==0)throw Error(cmd+' failed');}
function patch(path,fn){const p=join(tmp,path),before=readFileSync(p,'utf8'),after=fn(before);if(before===after)throw Error('Expected source pattern missing: '+path);writeFileSync(p,after);}
function exactReplace(s,a,b){if(!s.includes(a))throw Error('Review compatibility pattern changed: '+a);return s.replace(a,b);}
try{
 for(const path of ['src','server','public','astro.config.mjs','package.json','tsconfig.json'])cpSync(join(root,path),join(tmp,path),{recursive:true});
 mkdirSync(join(tmp,'review'));
 for(const path of ['browser-sqlite.mjs','browser-crypto.mjs','browser-bridge.mjs','seed-browser.mjs','browser-routes.mjs','guide.css','owner-start.html'])cpSync(join(root,'review',path),join(tmp,'review',path));
 symlinkSync(join(root,'node_modules'),join(tmp,'node_modules'),'dir');
 symlinkSync(join(root,'review','node_modules'),join(tmp,'review','node_modules'),'dir');
 patch('src/utils/staging-api.ts',s=>exactReplace(s,`export const connectedStaging = ['127.0.0.1','localhost'].includes(location.hostname)
  && document.querySelector('meta[name="protrain-local-staging"][content="enabled"]')!==null;`,`export const connectedStaging = (window as Window & {__protrainReview?:boolean}).__protrainReview===true
 && document.querySelector('meta[name="protrain-browser-review"][content="enabled"]')!==null;`));
 patch('src/utils/calendar-preview.ts',s=>exactReplace(exactReplace(s,'Connected local staging · 数据库联动测试，仅虚拟学员，非正式预约','Private browser review · 本浏览器虚拟数据库测试，非正式预约'),"input.value='demo-'+crypto.randomUUID().slice(0,8)","input.value='demo-review-family'").replaceAll('CONNECTED LOCAL STAGING','PRIVATE BROWSER REVIEW').replaceAll('Local database test only.','Private browser database test only.'));
 patch('src/utils/connected-admin.ts',s=>exactReplace(s,'CONNECTED LOCAL STAGING','PRIVATE BROWSER REVIEW'));
 run('npm',['run','build']);
 const dist=join(tmp,'dist'),assets=join(dist,'review-assets');mkdirSync(assets,{recursive:true});
 run(join(root,'review','node_modules','.bin','esbuild'),['review/browser-bridge.mjs','--bundle','--platform=browser','--format=iife','--minify','--alias:node:sqlite=./review/browser-sqlite.mjs','--alias:node:crypto=./review/browser-crypto.mjs','--outfile='+join(assets,'bridge.js')]);
 cpSync(join(root,'review/node_modules/sql.js/dist/sql-wasm-browser.wasm'),join(assets,'sql-wasm-browser.wasm'));
 cpSync(join(root,'review/guide.css'),join(assets,'guide.css'));
 mkdirSync(join(assets,'licenses'));
 cpSync(join(root,'review/node_modules/sql.js/LICENSE'),join(assets,'licenses/sql.js.txt'));
 cpSync(join(root,'review/node_modules/@noble/hashes/LICENSE'),join(assets,'licenses/noble-hashes.txt'));
 const replacements=[['Connected local staging','Private browser review'],['CONNECTED LOCAL STAGING','PRIVATE BROWSER REVIEW'],['Local test environment','Browser-only test environment'],['connected local testing','connected browser-only review'],['connected local test environment','browser-only test environment'],['仅本地测试','仅浏览器测试'],['本地联动测试环境','浏览器联动测试环境']];
 let count=0;for(const ent of readdirSync(dist,{recursive:true,withFileTypes:true})){
  if(ent.isFile()&&ent.name==='index.html'){
    const p=join(ent.parentPath,ent.name);let s=readFileSync(p,'utf8');
    s=exactReplace(s,'</head>','<meta name="protrain-browser-review" content="enabled"><meta name="robots" content="noindex,nofollow"><link rel="stylesheet" href="/review-assets/guide.css"><script src="/review-assets/bridge.js"></script></head>');
    for(const [a,b] of replacements)s=s.replaceAll(a,b);
    writeFileSync(p,s);count++;
  }
 }
 if(count!==38)throw Error('Route count changed; review expected routes before packaging');
 mkdirSync(join(dist,'review','start'),{recursive:true});cpSync(join(root,'review','owner-start.html'),join(dist,'review','start','index.html'));
 writeFileSync(join(assets,'release.json'),JSON.stringify({mode:'private-browser-only-synthetic-review',routes:count,bookingStoreSha256:createHash('sha256').update(readFileSync(join(root,'server/booking-store.mjs'))).digest('hex'),realCustomerData:false,actualPayments:false,externalNotifications:false},null,2)+'\n');
 cpSync(dist,out,{recursive:true});console.log('Private browser review built:',out);
}finally{rmSync(tmp,{recursive:true,force:true});}
