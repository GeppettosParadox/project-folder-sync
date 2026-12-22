import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {compareText,MAX_LINES} from './diff.mjs';
import {analyzeStorage} from './analytics.mjs';
import {loadConfig} from './sync.mjs';
import {startServer} from './app.mjs';

test('bounded line alignment preserves line numbers, whitespace and EOL differences',()=>{
 const diff=compareText('a\nold\nc\n','a\nnew\nc\nextra\n');
 assert.deepEqual(diff.counts,{equal:2,changed:1,localOnly:0,cloudOnly:1});
 assert.equal(diff.rows[1].local.text,'old');assert.equal(diff.rows[1].cloud.num,2);
 assert.equal(diff.rows[3].cloud.text,'extra');assert.equal(diff.rows[3].local,null);
 const ending=compareText('one\r\nlast\n','one\nlast');assert.equal(ending.counts.changed,2);
 assert.equal(ending.rows[0].local.eol,'CRLF');assert.equal(ending.rows[1].cloud.eol,'none');
 assert.equal(compareText('','').rows.length,0);
 assert.equal(compareText('a\n'.repeat(MAX_LINES+1),'a').supported,false);
});

test('metadata analytics counts excluded subtrees once, skips symlinks and reports limits',async t=>{
 const root=await fs.mkdtemp(path.join(os.tmpdir(),'project-sync-analytics-'));
 t.after(()=>fs.rm(root,{recursive:true,force:true}));
 const local=path.join(root,'local'),drive=path.join(root,'cloud'),file=path.join(root,'config.json');
 await fs.mkdir(local);await fs.mkdir(drive);
 const put=async(base,rel,content)=>{const p=path.join(base,rel);await fs.mkdir(path.dirname(p),{recursive:true});await fs.writeFile(p,content);};
 await put(local,'src/app.js','1234');
 await put(local,'nested/node_modules/pkg/.env','1234567890');
 await put(local,'nested/node_modules/pkg/x.js','12');
 await put(local,'.env','secret');
 await put(local,'custom/thing','123');
 await put(local,'.project-sync-tmp-abandoned','1234567890');
 await put(drive,'src/app.js','1234');await put(drive,'dist/output.js','12345');
 const config={local,drive,excludeDirectories:['custom'],driveMode:'stream',allowHydration:false};
 await fs.writeFile(file,JSON.stringify(config));const c=await loadConfig(file,{metadataOnly:true});
 let symlink=false;
 try{await fs.symlink(root,path.join(local,'nested/node_modules/link'),'dir');symlink=true;}catch{}
 const result=await analyzeStorage(c);
 assert.equal(result.local.includedBytes,4);
 assert.equal(result.local.excludedBytes,21);
 assert.deepEqual(result.local.groups.Dependencies,{bytes:12,files:2});
 assert.deepEqual(result.local.groups['Secrets & credentials'],{bytes:6,files:1});
 assert.equal(result.cloud.excludedBytes,5);
 assert.equal(result.local.skippedLinks,symlink?1:0);
 assert.equal(result.local.partial,symlink);
 assert.equal((await analyzeStorage(c,{maxEntries:1})).local.partial,true);
 // Unchecking exclusions moves matching bytes to included counts.
 await fs.writeFile(file,JSON.stringify({...config,builtInExclusions:[]}));
 const changed=await analyzeStorage(await loadConfig(file,{metadataOnly:true}));
 assert.equal(changed.local.excludedBytes,3);assert.equal(changed.local.includedBytes,22);
});

test('comparison API only reads reviewed conflicts and rejects stale or binary versions; analytics is read-only',async t=>{
 const root=await fs.mkdtemp(path.join(os.tmpdir(),'project-sync-insights-'));
 const local=path.join(root,'local'),drive=path.join(root,'cloud'),dataDir=path.join(root,'state');
 await fs.mkdir(local);await fs.mkdir(drive);const app=await startServer({dataDir});
 t.after(async()=>{await app.close();await fs.rm(root,{recursive:true,force:true});});
 const req=async(route,body)=>{const res=await fetch(app.origin+'/api/'+route,{method:body===undefined?'GET':'POST',headers:{Authorization:'Bearer '+app.token,...(body===undefined?{}:{Origin:app.origin,'Content-Type':'application/json'})},...(body===undefined?{}:{body:JSON.stringify(body)})});return [res.status,await res.json()];};
 const [,pair]=await req('pairs',{name:'Insights',local,drive,localMode:'mirror',driveMode:'mirror',intervalSeconds:2});
 const command=(action,body)=>req('pairs/'+pair.id+'/'+action,body);
 await fs.writeFile(path.join(local,'a.js'),'same\nlocal\n');await fs.writeFile(path.join(drive,'a.js'),'same\ncloud\n');
 await fs.writeFile(path.join(local,'.env'),'this is secret');await fs.writeFile(path.join(drive,'.env'),'different secret');
 await fs.writeFile(path.join(local,'bin.dat'),Buffer.from([0,1,2]));await fs.writeFile(path.join(drive,'bin.dat'),Buffer.from([0,1,3]));
 await fs.writeFile(path.join(local,'large.txt'),'x'.repeat(131073));await fs.writeFile(path.join(drive,'large.txt'),'y'.repeat(131073));
 await fs.writeFile(path.join(local,'only.txt'),'only local');
 const query=(rel,planId)=>'compare?'+new URLSearchParams({rel,planId});
 assert.equal((await command(query('a.js','fake')))[0],400);
 assert.equal((await command('start',{kind:'preview'}))[0],200);
 let p;for(let i=0;i<200;i++){p=(await req('pairs'))[1].pairs[0];if(p.status==='idle')break;await new Promise(r=>setTimeout(r,20));}
 assert.equal(p.previewed,true,p.error);
 const [status,diff]=await command(query('a.js',p.previewId));assert.equal(status,200);assert.equal(diff.counts.changed,1);assert.equal(diff.rows[1].local.text,'local');
 assert.equal((await command(query('.env',p.previewId)))[0],400);
 assert.equal((await command(query('../secret',p.previewId)))[0],400);
 assert.equal((await command(query('only.txt',p.previewId)))[0],400);
 assert.equal((await command(query('bin.dat',p.previewId)))[1].supported,false);
 assert.equal((await command(query('large.txt',p.previewId)))[1].supported,false);
 await fs.writeFile(path.join(local,'a.js'),'edited');
 assert.equal((await command(query('a.js',p.previewId)))[0],400);
 const [analyticsStatus,analytics]=await command('analytics');assert.equal(analyticsStatus,200);assert.equal(analytics.local.excludedBytes,14);assert.equal(analytics.cloud.excludedBytes,16);
 await assert.rejects(fs.access(path.join(drive,'only.txt')),{code:'ENOENT'});
 assert.equal(await fs.readFile(path.join(local,'a.js'),'utf8'),'edited');
});
