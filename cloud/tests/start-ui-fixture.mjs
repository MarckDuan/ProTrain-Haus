// Local isolated Miniflare browser-test fixture, never a hosted server.
import {Miniflare} from 'miniflare';
import {mkdtempSync,readFileSync,readdirSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
const root=resolve(import.meta.dirname,'..'),folder=mkdtempSync(join(tmpdir(),'pth-cloud-ui-'));
const mf=new Miniflare({host:'127.0.0.1',port:0,modules:true,scriptPath:join(root,'dist/server/index.js'),compatibilityDate:'2026-07-30',d1Databases:{DB:'protrain-cloud-local-ui'},d1Persist:folder});
try{
 const db=await mf.getD1Database('DB');
 for(const file of readdirSync(join(root,'drizzle')).filter(x=>x.endsWith('.sql')).sort()){
  await db.batch(readFileSync(join(root,'drizzle',file),'utf8').split('--> statement-breakpoint').map(s=>s.trim()).filter(Boolean).map(s=>db.prepare(s)));
 }
 console.log('REVIEW_URL='+String(await mf.ready));
}catch(e){await mf.dispose();rmSync(folder,{recursive:true,force:true});throw e;}
let closed=false;
const stop=async()=>{if(closed)return;closed=true;await mf.dispose();rmSync(folder,{recursive:true,force:true});};
for(const signal of ['SIGINT','SIGTERM'])process.on(signal,()=>{void stop();});
