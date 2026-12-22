import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {startServer} from './app.mjs';

test('reviewed renames in both directions and opt-in removals preserve recovery copies',async t=>{
 const root=await fs.mkdtemp(path.join(os.tmpdir(),'project-sync-paths-'));
 const local=path.join(root,'local'),drive=path.join(root,'cloud'),dataDir=path.join(root,'state');
 await fs.mkdir(local);await fs.mkdir(drive);
 const app=await startServer({dataDir});
 t.after(async()=>{await app.close();await fs.rm(root,{recursive:true,force:true});});
 const req=async(route,body)=>{
   const res=await fetch(app.origin+'/api/'+route,{method:body===undefined?'GET':'POST',headers:{Authorization:'Bearer '+app.token,...(body===undefined?{}:{Origin:app.origin,'Content-Type':'application/json'})},...(body===undefined?{}:{body:JSON.stringify(body)})});
   return [res.status,await res.json()];
 };
 const config={name:'Paths',local,drive,localMode:'mirror',driveMode:'mirror',intervalSeconds:2};
 const [,pair]=await req('pairs',config),command=(action,body)=>req('pairs/'+pair.id+'/'+action,body);
 const idle=async()=>{for(let i=0;i<200;i++){const p=(await req('pairs'))[1].pairs[0];if(p.status==='idle')return p;await new Promise(r=>setTimeout(r,20));}assert.fail('Timed out');};
 const preview=async()=>{assert.equal((await command('start',{kind:'preview'}))[0],200);const p=await idle();assert.equal(p.previewed,true,p.error);return p;};
 const apply=async()=>{const p=await preview();assert.equal((await command('start',{kind:'once',planId:p.previewId}))[0],200);const r=await idle();assert.equal(r.error,null);};
 const put=(base,rel,content)=>fs.writeFile(path.join(base,rel),content);
 const read=(base,rel)=>fs.readFile(path.join(base,rel),'utf8');
 const absent=(base,rel)=>assert.rejects(fs.access(path.join(base,rel)),{code:'ENOENT'});
 for(const [rel,content] of [['a.txt','a unique'],['b.txt','b unique'],['remove.txt','remove unique'],['changed.txt','change unique'],['dup1.txt','duplicate'],['dup2.txt','duplicate']])await put(local,rel,content);
 await apply();
 // Rename from local; both old and candidate are held even during ordinary apply.
 await fs.rename(path.join(local,'a.txt'),path.join(local,'new-a.txt'));
 let p=await preview();assert.equal(p.counts.rename,1);
 const [,review]=await command('review?filter=rename&q=new-a');assert.equal(review.total,1);
 assert.equal(review.rows[0].newRel,'new-a.txt');assert.equal(review.rows[0].side,'cloud');
 assert.equal((await command('start',{kind:'once',planId:p.previewId}))[0],200);await idle();
 assert.equal(await read(drive,'a.txt'),'a unique');await absent(drive,'new-a.txt');
 p=await preview();
 await put(local,'unrelated.txt','unrelated after preview');
 assert.equal((await command('path-change',{planId:p.previewId,rel:'a.txt',action:'rename'}))[0],400);
 assert.equal(await read(drive,'a.txt'),'a unique');await absent(drive,'new-a.txt');
 p=await preview();
 assert.equal((await command('path-change',{planId:p.previewId,rel:'a.txt',action:'rename'}))[0],200);
 await absent(drive,'a.txt');assert.equal(await read(drive,'new-a.txt'),'a unique');
 assert.equal((await idle()).previewed,false);
 // Reverse direction.
 await fs.rename(path.join(drive,'b.txt'),path.join(drive,'new-b.txt'));
 p=await preview();assert.equal(p.counts.rename,1);
 const [,back]=await command('review?filter=rename');assert.equal(back.rows[0].side,'local');
 assert.equal((await command('path-change',{planId:p.previewId,rel:'b.txt',action:'rename'}))[0],200);
 await absent(local,'b.txt');assert.equal(await read(local,'new-b.txt'),'b unique');
 // Default removal is disabled, regardless of previous baseline.
 await fs.rm(path.join(local,'remove.txt'));
 p=await preview();assert.equal(p.allowRemovals,false);assert.equal(p.counts.remove,0);assert.ok(p.counts.missing>=1);
 assert.equal((await command('path-change',{planId:p.previewId,rel:'remove.txt',action:'remove'}))[0],400);
 assert.equal(await read(drive,'remove.txt'),'remove unique');
 assert.equal((await command('settings',{...config,allowRemovals:true}))[0],200);
 // Changes to the surviving version are never eligible. Duplicate hashes make
 // rename inference ambiguous; the old path is kept and the new file is a copy.
 await fs.rm(path.join(local,'changed.txt'));await put(drive,'changed.txt','remote edit');
 await fs.rename(path.join(local,'dup1.txt'),path.join(local,'new-dup.txt'));
 p=await preview();
 const [,issues]=await command('review?filter=review');
 assert.equal(issues.rows.find(r=>r.rel==='changed.txt').action,'missing');
 assert.equal(issues.rows.find(r=>r.rel==='dup1.txt').action,'missing');
 assert.equal(issues.rows.find(r=>r.rel==='remove.txt').action,'remove');
 // No destructive operation even with option enabled and a normal apply.
 assert.equal((await command('start',{kind:'once',planId:p.previewId}))[0],200);await idle();
 assert.equal(await read(drive,'remove.txt'),'remove unique');assert.equal(await read(drive,'dup1.txt'),'duplicate');
 p=await preview();
 assert.equal((await command('start',{kind:'watch',planId:p.previewId}))[0],200);
 // Wait for a subsequent watch pass, rather than only the approved first pass.
 await new Promise(r=>setTimeout(r,2300));
 const watched=(await req('pairs'))[1].pairs[0];assert.equal(watched.status,'watching');
 assert.equal(await read(drive,'remove.txt'),'remove unique');
 assert.equal((await command('stop',{}))[0],200);await idle();
 p=await preview();
 assert.equal((await command('path-change',{planId:p.previewId,rel:'remove.txt',action:'remove'}))[0],200);
 await absent(drive,'remove.txt');await absent(local,'remove.txt');
 const [,catalog]=await command('backups');const removed=catalog.rows.find(r=>r.rel==='remove.txt');
 assert.equal(removed.reason,'removal');assert.equal(removed.side,'cloud');
 assert.ok(catalog.rows.some(r=>r.rel==='a.txt'&&r.reason==='rename'));
 const [recoverStatus,recovered]=await command('recover',{backupId:removed.id});
 assert.equal(recoverStatus,200);assert.equal(await fs.readFile(recovered.path,'utf8'),'remove unique');
 await absent(local,'remove.txt');await absent(drive,'remove.txt');
});
