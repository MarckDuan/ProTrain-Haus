import {DatabaseSync} from 'node:sqlite'
import {readdirSync,readFileSync} from 'node:fs'
import worker from './dist/server/index.js'
const sql=new DatabaseSync(':memory:')
const dir=import.meta.dirname+'/drizzle/'
for(const f of readdirSync(dir).filter(x=>x.endsWith('.sql')).sort())sql.exec(readFileSync(dir+f,'utf8'))
export const DB={prepare(s){
 const st={get:(...a)=>sql.prepare(s).get(...a),all:(...a)=>sql.prepare(s).all(...a),run:(...a)=>sql.prepare(s).run(...a)}
 return {bind(...a){this.a=a;return this},first(){return st.get(...this.a||[])??null},all(){return {results:st.all(...this.a||[]),meta:{changes:sql.prepare('select changes() n').get().n}}},run(){return {meta:st.run(...this.a||[])}}}
},batch(arr){sql.exec('BEGIN');try{const res=arr.map(x=>x.all());sql.exec('COMMIT');return res}catch(e){sql.exec('ROLLBACK');throw e}}}
export const handle=r=>worker.fetch(r,{DB})
export async function request(path,d,cookie=''){
 const origin='https://demo.local'
 const r=await handle(new Request(origin+'/api/'+path,{headers:{origin,cookie,'oai-authenticated-user-id':'fixture','content-type':'application/json'},method:d?'POST':'GET',body:JSON.stringify(d)}))
 const data=await r.json()
 if(!r.ok)throw Error(data.error)
 return {...data,cookie:r.headers.get('set-cookie')?.split(';')[0]}
}
await request('review/customer-setup',{})
