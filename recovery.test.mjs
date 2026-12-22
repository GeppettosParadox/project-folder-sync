import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {randomUUID} from 'node:crypto';
import {startServer} from './app.mjs';
import {appendActivity,readActivity} from './journal.mjs';

test('bounded persistent journal handles incomplete records and filters',async t=>{
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),'project-sync-journal-'));
 t.after(()=>fs.rm(dir,{recursive:true,force:true}));
 appendActivity(dir,'COPIED first.txt');await fs.appendFile(path.join(dir,'activity.jsonl'),'{partial');
 appendActivity(dir,'ERROR second.txt');
 assert.deepEqual(readActivity(dir).rows.map(r=>r.message),['ERROR second.txt','COPIED first.txt']);
 assert.equal(readActivity(dir,{kind:'change',q:'first'}).total,1);
 for(let i=0;i<30;i++)appendActivity(dir,'COPIED '+i+'.txt',{limit:250});
 const logs=(await fs.readdir(dir)).filter(n=>n.startsWith('activity'));
 assert.equal(logs.length,3);
 const rows=readActivity(dir).rows;assert.equal(rows[0].message,'COPIED 29.txt');assert.ok(rows.length<30);
});

test('recovery catalog, verified non-destructive copies, tamper rejection and restart history',async t=>{
 const root=await fs.mkdtemp(path.join(os.tmpdir(),'project-sync-recovery-'));
 const local=path.join(root,'local'),drive=path.join(root,'cloud'),dataDir=path.join(root,'state');
 await fs.mkdir(local);await fs.mkdir(drive);
 let app=await startServer({dataDir});
 t.after(async()=>{await app.close();await fs.rm(root,{recursive:true,force:true});});
 const req=async(route,body)=>{
   const res=await fetch(app.origin+'/api/'+route,{method:body===undefined?'GET':'POST',headers:{Authorization:'Bearer '+app.token,...(body===undefined?{}:{Origin:app.origin,'Content-Type':'application/json'})},...(body===undefined?{}:{body:JSON.stringify(body)})});
   return [res.status,await res.json()];
 };
 const [,pair]=await req('pairs',{name:'Recovery test',local,drive,localMode:'mirror',driveMode:'mirror',intervalSeconds:2});
 const route='pairs/'+pair.id+'/';
 const command=(action,body)=>req(route+action,body);
 const idle=async()=>{for(let i=0;i<200;i++){const p=(await req('pairs'))[1].pairs.find(x=>x.id===pair.id);if(p.status==='idle')return p;await new Promise(r=>setTimeout(r,20));}assert.fail('Timed out');};
 const apply=async()=>{assert.equal((await command('start',{kind:'preview'}))[0],200);const preview=await idle();assert.equal(preview.previewed,true,preview.error);assert.equal((await command('start',{kind:'once',planId:preview.previewId}))[0],200);assert.equal((await idle()).error,null);};
 await fs.writeFile(path.join(local,'a.txt'),'old version');await apply();
 await fs.writeFile(path.join(local,'a.txt'),'new version');await apply();
 const [status,catalog]=await command('backups?side=cloud&q=a.txt');
 assert.equal(status,200);assert.equal(catalog.total,1);const entry=catalog.rows[0];
 assert.equal(entry.side,'cloud');assert.equal(entry.legacy,false);assert.match(entry.hash,/^[a-f0-9]{64}$/);
 // Existing source and destination stay on the new version.
 const [recoveryStatus,recovered]=await command('recover',{backupId:entry.id});
 assert.equal(recoveryStatus,200);assert.equal(recovered.verifiedAgainstOriginal,true);
 assert.equal(await fs.readFile(recovered.path,'utf8'),'old version');
 assert.equal(await fs.readFile(path.join(local,'a.txt'),'utf8'),'new version');
 assert.equal(await fs.readFile(path.join(drive,'a.txt'),'utf8'),'new version');
 assert.ok(recovered.path.includes(path.join('.project-sync-state','recovered')));
 const [,again]=await command('recover',{backupId:entry.id});assert.notEqual(again.path,recovered.path);
 const state=path.join(dataDir,pair.id,'.project-sync-state');
 const legacyId=randomUUID();const oldDir=path.join(state,'backups',legacyId);await fs.mkdir(oldDir);await fs.writeFile(path.join(oldDir,'old.txt'),'legacy');
 const [,legacy]=await command('backups?side=unknown');assert.equal(legacy.total,1);assert.equal(legacy.rows[0].legacy,true);
 const [oldStatus,oldCopy]=await command('recover',{backupId:legacyId});assert.equal(oldStatus,200);assert.equal(oldCopy.verifiedAgainstOriginal,false);
 // Same byte count, different content: metadata size check is insufficient;
 // recovery must independently hash and reject this version.
 await fs.writeFile(path.join(state,'backups',entry.id,'a.txt'),'bad version');
 const [badStatus,bad]=await command('recover',{backupId:entry.id});assert.equal(badStatus,400);assert.match(bad.error,/integrity check failed/);
 assert.equal((await command('recover',{backupId:'../../escape'}))[0],400);
 const [,history]=await command('history?kind=change&q=RECOVERED');assert.equal(history.total,3);
 await app.close();app=await startServer({dataDir});
 const restored=await idle();assert.ok(restored.events.some(e=>e.message.startsWith('RECOVERED')));
 const [,errors]=await command('history?kind=error&q=integrity');assert.equal(errors.total,1);
 assert.equal((await command('archive',{}))[0],200);
 assert.equal((await command('backups'))[0],200);
});
