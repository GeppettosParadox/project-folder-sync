import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {startServer} from './app.mjs';

test('authenticated multi-project manager and safe mode changes',async t=>{
 const root=await fs.mkdtemp(path.join(os.tmpdir(),'project-sync-app-'));
 const data=path.join(root,'app-data'), local=path.join(root,'local'), drive=path.join(root,'drive'), local2=path.join(root,'local2'),drive2=path.join(root,'drive2');
 for(const d of [local,drive,local2,drive2])await fs.mkdir(d);
 let app=await startServer({dataDir:data});
 t.after(async()=>{await app.close();await fs.rm(root,{recursive:true,force:true});});
 const req=async(route,body,opts={})=>{
   const res=await fetch(app.origin+'/api/'+route,{method:body===undefined?'GET':'POST',headers:{Authorization:'Bearer '+app.token,...(body===undefined?{}:{Origin:app.origin,'Content-Type':'application/json'}),...opts.headers},...(body===undefined?{}:{body:JSON.stringify(body)})});
   return {status:res.status,data:await res.json()};
 };
 const config={name:'Primary',local,drive,localMode:'mirror',driveMode:'mirror',allowHydration:false,intervalSeconds:2,excludeDirectories:[],excludeFiles:[]};
 assert.equal((await fetch(app.origin+'/api/pairs')).status,401);
 assert.equal((await req('pairs',config,{headers:{Origin:'https://evil.invalid'}})).status,403);
 const home=await fetch(app.origin+'/');assert.equal(home.status,200);
 const markup=await home.text();assert.match(markup,/Cloud drive folder/);assert.doesNotMatch(markup,/Google Drive/);
 const ui=await (await fetch(app.origin+'/ui.js')).text();assert.match(ui,/To cloud/);assert.doesNotMatch(ui,/Google Drive/);
 await assert.rejects(startServer({dataDir:data}),{code:'EEXIST'});
 const added=await req('pairs',config);assert.equal(added.status,201);const id=added.data.id;
 const command=async(action,body={})=>{
   if(action==='start'&&body.kind!=='preview'){
     const pair=(await req('pairs')).data.pairs.find(p=>p.id===id);body={...body,planId:pair.previewId};
   }
   return req('pairs/'+id+'/'+action,body);
 };
 assert.equal((await req('pairs',{...config,name:'Duplicate'})).status,400);
 assert.equal((await req('pairs',{...config,name:'Second',local:local2,drive:drive2})).status,201);
 assert.equal((await command('start',{kind:'once'})).status,400);
 await fs.writeFile(path.join(local,'main.ts'),'hello');
 await fs.mkdir(path.join(local,'node_modules'));await fs.writeFile(path.join(local,'node_modules','test.js'),'excluded');
 async function waitFor(predicate){
   for(let i=0;i<200;i++){const p=(await req('pairs')).data.pairs.find(p=>p.id===id);if(predicate(p))return p;await new Promise(r=>setTimeout(r,20));}
   assert.fail('Timed out waiting for project');
 }
 assert.equal((await command('start',{kind:'preview'})).status,200);
 const preview=await waitFor(p=>p.status==='idle');assert.equal(preview.previewed,true);assert.equal(preview.counts['to-drive'],1);
 await assert.rejects(fs.stat(path.join(drive,'main.ts')),{code:'ENOENT'});
 assert.equal((await command('start',{kind:'once'})).status,200);
 await waitFor(p=>p.status==='idle');
 assert.equal(await fs.readFile(path.join(drive,'main.ts'),'utf8'),'hello');
 await assert.rejects(fs.stat(path.join(drive,'node_modules')),{code:'ENOENT'});
 assert.equal((await command('settings',{...config,localMode:'stream'})).status,200);
 assert.equal((await command('start',{kind:'preview'})).status,400);
 assert.equal((await command('settings',{...config,driveMode:'stream'})).status,200);
 assert.equal((await command('start',{kind:'preview'})).status,400);
 assert.equal((await command('settings',{...config,driveMode:'stream',allowHydration:true})).status,200);
 assert.equal((await command('start',{kind:'preview'})).status,200);await waitFor(p=>p.status==='idle');
 assert.equal((await command('start',{kind:'watch'})).status,200);
 await waitFor(p=>p.status==='watching'&&p.counts!==null);
 await fs.writeFile(path.join(drive,'new.md'),'from drive');
 await waitFor(p=>p.events.some(e=>e.message==='COPIED new.md'));
 assert.equal(await fs.readFile(path.join(local,'new.md'),'utf8'),'from drive');
 assert.equal((await command('settings',config)).status,400);
 assert.equal((await command('stop')).status,200);await waitFor(p=>p.status==='idle');
 const archived=await command('archive');assert.equal(archived.data.archived,true);
 assert.equal((await req('pairs',{...config,name:'Relink'})).status,201);
 await app.close();app=await startServer({dataDir:data});
 const saved=(await req('pairs')).data.pairs;assert.equal(saved.length,3);
 assert.equal(saved.find(p=>p.id===id).archived,true);
 assert.equal(saved.find(p=>p.id===id).driveMode,'stream');
});
