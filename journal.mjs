import fs from 'node:fs';
import path from 'node:path';
const LIMIT=4*1024*1024;
const FILES=3;
const logPath=(dir,index=0)=>path.join(dir,index?'activity.'+index+'.jsonl':'activity.jsonl');
function statRegular(file){
 try{const st=fs.lstatSync(file);if(!st.isFile()||st.isSymbolicLink())throw Error('Unsafe activity log path');return st;}
 catch(e){if(e.code==='ENOENT')return null;throw e;}
}
function category(message){
 if(message.startsWith('ERROR'))return 'error';
 if(message.startsWith('COPIED')||message.startsWith('RESOLVED')||message.startsWith('RECOVERED')||message.startsWith('RENAMED')||message.startsWith('REMOVED TO RECOVERY'))return 'change';
 if(message.startsWith('CONFLICT')||message.startsWith('MISSING')||message.startsWith('BLOCKED')||/^(RENAME |REMOVE |PREVIEW (CONFLICT|MISSING|RENAME|REMOVE))/.test(message))return 'review';
 return 'info';
}
export function appendActivity(dir,message,{limit=LIMIT}={}){
 const event={time:new Date().toISOString(),kind:category(message),message:String(message).slice(0,16000)};
 const file=logPath(dir),line=JSON.stringify(event)+'\n';
 const bytes=Buffer.byteLength(line);
 const current=statRegular(file);
 if(current&&current.size+bytes>limit){
   const oldest=logPath(dir,FILES-1);
   if(statRegular(oldest))fs.unlinkSync(oldest);
   for(let i=FILES-2;i>=0;i--){
     const from=logPath(dir,i),to=logPath(dir,i+1);
     if(statRegular(from)){if(statRegular(to))throw Error('Activity rotation destination exists');fs.renameSync(from,to);}
   }
 }
 // A crash may leave a truncated final JSON record. Separate it from the
 // next valid record instead of joining the two into one corrupt line.
 let prefix='';
 const tail=statRegular(file);
 if(tail&&tail.size>0){
   const fd=fs.openSync(file,'r');
   try{const byte=Buffer.alloc(1);fs.readSync(fd,byte,0,1,tail.size-1);if(byte[0]!==10)prefix='\n';}
   finally{fs.closeSync(fd);}
 }
 fs.appendFileSync(file,prefix+line,{encoding:'utf8',mode:0o600});
 return event;
}
export function readActivity(dir,{q='',kind='all',page=1,limit=100}={}){
 const matches=[];
 for(let i=0;i<FILES;i++){
   const file=logPath(dir,i),st=statRegular(file);
   if(!st)continue;
   if(st.size>LIMIT+65536)throw Error('Activity log exceeds safe read limit');
   const lines=fs.readFileSync(file,'utf8').split('\n').reverse();
   for(const line of lines){
     if(!line)continue;
     try{
       const row=JSON.parse(line);
       if(typeof row.time!=='string'||typeof row.message!=='string'||!['error','change','review','info'].includes(row.kind))continue;
       if((kind==='all'||row.kind===kind)&&row.message.toLowerCase().includes(q.toLowerCase()))matches.push(row);
     }catch{/* An interrupted final append must not hide earlier records. */}
   }
 }
 return {total:matches.length,page,rows:matches.slice((page-1)*limit,page*limit)};
}
