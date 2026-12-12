// Browser-only SQLite adapter. Do not use for production or private customer data.
export let SQL;
export let initialBytes;
export function setDatabaseRuntime(runtime,bytes){SQL=runtime;initialBytes=bytes;}
export class DatabaseSync {
  constructor(){this.db=new SQL.Database(initialBytes||undefined);initialBytes=undefined;globalThis.__reviewDatabase=this.db;}
  exec(sql){this.db.exec(sql);}
  prepare(sql){
    const db=this.db;
    const read=(args,one)=>{const stmt=db.prepare(sql);try{stmt.bind(args.map(v=>v===undefined?null:v));const rows=[];while(stmt.step()){const row=stmt.getAsObject();if(one)return row;rows.push(row);}return one?undefined:rows;}finally{stmt.free();}};
    return {get:(...args)=>read(args,true),all:(...args)=>read(args,false),run:(...args)=>{db.run(sql,args.map(v=>v===undefined?null:v));return {changes:db.getRowsModified()};}};
  }
  close(){this.db.close();}
}
