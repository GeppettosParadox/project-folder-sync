import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {portableComponent,loadConfig,loadState,runPass} from './sync.mjs';
import {startServer} from './app.mjs';

async function fixture(t,cleanup=true){
 const root=await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(),'pfs-release-')));
 const local=path.join(root,'local'),drive=path.join(root,'cloud'),data=path.join(root,'data');
 await fs.mkdir(local);await fs.mkdir(drive);
 if(cleanup)t.after(()=>fs.rm(root,{recursive:true,force:true}));
 return {root,local,drive,data};
}
test('portable paths reject reserved Windows names and aliases on all platforms',async t=>{
 for(const name of ['','..','file:stream','a\\b','a/b','NUL.txt','COM1','LPT².log','trailing.','space ','a?b','a\u0000b'])assert.equal(portableComponent(name),false,name);
 for(const name of ['src','.env.example','README.md','COM10.txt','café'])assert.equal(portableComponent(name),true,name);
 if(process.platform==='win32')return;
 const {root,local,drive}=await fixture(t);
 const config=path.join(root,'config.json');await fs.writeFile(config,JSON.stringify({local,drive}));
 await fs.writeFile(path.join(local,'NUL.txt'),'preserved');await fs.writeFile(path.join(local,'okay.txt'),'copy');
 const c=await loadConfig(config);await fs.mkdir(c.stateDir);
 const plan=await runPass(c,new Map(),true,()=>{});
 assert.equal(plan.plan.rows.find(r=>r.rel==='NUL.txt').action,'blocked');
 await assert.rejects(fs.access(path.join(drive,'NUL.txt')),{code:'ENOENT'});
 assert.equal(await fs.readFile(path.join(drive,'okay.txt'),'utf8'),'copy');
});
test('unchanged synchronization does not rewrite the baseline',async t=>{
 const {root,local,drive}=await fixture(t);
 const config=path.join(root,'config.json');await fs.writeFile(config,JSON.stringify({local,drive}));
 const c=await loadConfig(config);await fs.mkdir(c.stateDir);
 await fs.writeFile(path.join(local,'file.txt'),'hello');
 await runPass(c,new Map(),true,()=>{});
 const baseline=path.join(c.stateDir,'state.json');
 const old=new Date('2020-01-01T00:00:00Z');await fs.utimes(baseline,old,old);
 const before=await fs.stat(baseline);
 await runPass(c,await loadState(c),true,()=>{});
 assert.equal((await fs.stat(baseline)).mtimeMs,before.mtimeMs);
});
test('watch stops on unavailable root and requires a fresh preview',async t=>{
 const {root,local,drive,data}=await fixture(t,false);
 const app=await startServer({dataDir:data});
 t.after(async()=>{await app.close();await fs.rm(root,{recursive:true,force:true});});
 const req=async(route,body)=>{
  const res=await fetch(app.origin+'/api/'+route,{method:body===undefined?'GET':'POST',headers:{Authorization:'Bearer '+app.token,...(body===undefined?{}:{Origin:app.origin,'Content-Type':'application/json'})},...(body===undefined?{}:{body:JSON.stringify(body)})});return [res.status,await res.json()];
 };
 const [,p]=await req('pairs',{name:'watch',local,drive,localMode:'mirror',driveMode:'mirror',intervalSeconds:2});
 const route='pairs/'+p.id+'/start';
 const current=async()=>((await req('pairs'))[1].pairs[0]);
 async function wait(fn){for(let i=0;i<300;i++){const x=await current();if(fn(x))return x;await new Promise(r=>setTimeout(r,25));}assert.fail('Timed out');}
 await fs.writeFile(path.join(local,'a.txt'),'first');
 assert.equal((await req(route,{kind:'preview'}))[0],200);
 const preview=await wait(x=>x.status==='idle'&&x.previewed);
 assert.equal((await req(route,{kind:'watch',planId:preview.previewId}))[0],200);
 await wait(x=>x.status==='watching'&&x.counts!==null);
 await fs.rename(drive,path.join(root,'offline'));
 const stopped=await wait(x=>x.status==='idle'&&!!x.error);
 assert.equal(stopped.previewed,false);
 await fs.rename(path.join(root,'offline'),drive);
 await fs.writeFile(path.join(local,'a.txt'),'second');
 assert.equal((await req(route,{kind:'watch',planId:preview.previewId}))[0],400);
 assert.equal(await fs.readFile(path.join(drive,'a.txt'),'utf8'),'first');
 await app.close();
});
test('existing instance lock reports recorded PID without deleting it',async t=>{
 const {data}=await fixture(t);await fs.mkdir(data);
 const lock=path.join(data,'app.lock');await fs.writeFile(lock,'12345');
 await assert.rejects(startServer({dataDir:data}),/recorded PID: 12345/);
 assert.equal(await fs.readFile(lock,'utf8'),'12345');
});
