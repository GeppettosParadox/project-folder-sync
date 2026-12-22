import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import { randomBytes, randomUUID, timingSafeEqual } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { spawn } from 'node:child_process';
import { loadConfig, loadState, runPass, resolveConflict, compareConflict, applyPathChange, within } from './sync.mjs';
import { normalizeExclusions } from './web/exclusions.mjs';
import {defaultDataDir,browserCommand,platformInfo} from './platform.mjs';
import {appendActivity,readActivity} from './journal.mjs';
import {listBackups,recoverCopy} from './recovery.mjs';
import {analyzeStorage} from './analytics.mjs';
import {defaultAppearance,validateAppearance} from './appearance.mjs';

const source=path.dirname(fileURLToPath(import.meta.url));
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const modes=['mirror','stream'];
const idPattern=/^[a-f0-9-]{36}$/;
function overlap(a,b){return within(a,b)||within(b,a);}
function validateSettings(input,previous,previousSettings={}){
  if(!input || typeof input!=='object') throw Error('Missing settings.');
  const name=typeof input.name==='string'?input.name.trim():'';
  if(!name||name.length>100) throw Error('Provide a project name (1–100 characters).');
  if(!modes.includes(input.localMode)||!modes.includes(input.driveMode)) throw Error('Select valid storage modes.');
  const seconds=Number(input.intervalSeconds);
  if(!Number.isInteger(seconds)||seconds<2||seconds>3600) throw Error('Scan interval must be between 2 and 3600 seconds.');
  function names(v){
    if(!Array.isArray(v)||v.length>200||v.some(x=>typeof x!=='string'||!x.trim()||x.length>255||/[\\/]/.test(x)||x==='.'||x==='..')) throw Error('Exclusions must be simple file or directory names.');
    return [...new Set(v.map(s=>s.trim()))];
  }
  for(const key of ['detectRenames','allowRemovals'])if(input[key]!==undefined&&typeof input[key]!=='boolean')throw Error('Invalid path change settings.');
  return {name,detectRenames:input.detectRenames??previousSettings.detectRenames??true,allowRemovals:input.allowRemovals??previousSettings.allowRemovals??false,localMode:input.localMode,driveMode:input.driveMode,allowHydration:input.allowHydration===true,intervalSeconds:seconds,builtInExclusions:normalizeExclusions(input.builtInExclusions===undefined?previous:input.builtInExclusions),excludeDirectories:names(input.excludeDirectories??[]),excludeFiles:names(input.excludeFiles??[])};
}
async function writeJSON(file,obj){
  const tmp=file+'.'+randomUUID()+'.tmp';
  try{await fs.writeFile(tmp,JSON.stringify(obj,null,2),{flag:'wx'}); await fs.rename(tmp,file);}
  finally{await fs.rm(tmp,{force:true});}
}
async function canonicalDir(value){
  if(typeof value!=='string'||!path.isAbsolute(value)) throw Error('Both folders must have absolute paths.');
  const result=await fs.realpath(value);
  if(!(await fs.stat(result)).isDirectory() || result===path.parse(result).root) throw Error('Select an existing project directory, not a volume.');
  return result;
}
class Manager {
  constructor(data){this.data=data;this.pairs=new Map();this.busy=false;}
  async init(){
    for(const name of await fs.readdir(this.data)){
      if(!idPattern.test(name))continue;
      const file=path.join(this.data,name,'config.json');
      let config;
      try{config=JSON.parse(await fs.readFile(file,'utf8'));if(!config||typeof config.local!=='string'||typeof config.drive!=='string'||!path.isAbsolute(config.local)||!path.isAbsolute(config.drive))throw Error('Missing absolute project folders');}
      catch(e){throw Error('Cannot read linked project configuration: '+file+'. Repair or restore this file before restarting; no projects were started. '+e.message);}
      const p={id:name,file,config,status:'idle',events:[],counts:null,last:null,previewed:false,stop:false,error:null};
      try{p.events=readActivity(path.dirname(file),{limit:200}).rows.reverse();}catch(e){p.journalError=e.message;}
      this.pairs.set(name,p);
    }
  }
  view(p){return {id:p.id,...p.config,status:p.status,counts:p.counts,last:p.last,events:p.events,previewed:p.previewed,error:p.error,journalError:p.journalError??null,previewId:p.previewed?p.plan?.id:null,reviewId:p.plan?.id??null};}
  list(){return [...this.pairs.values()].map(p=>this.view(p));}
  get(id){const p=this.pairs.get(id);if(!p)throw Error('Project not found.');return p;}
  async mutate(fn){
    if(this.busy)throw Error('Another configuration change is in progress.');
    this.busy=true;try{return await fn();}finally{this.busy=false;}
  }
  async add(input){return this.mutate(async()=>{
    const settings=validateSettings(input);
    const local=await canonicalDir(input.local),drive=await canonicalDir(input.drive);
    if(overlap(local,drive))throw Error('Folders cannot overlap.');
    for(const root of [local,drive]){
      if(overlap(root,this.data)||overlap(root,source))throw Error('Project folders cannot overlap application code or state.');
      for(const p of this.pairs.values())if(!p.config.archived && [p.config.local,p.config.drive].some(existing=>overlap(root,existing)))throw Error('This folder overlaps another linked project: '+p.config.name);
    }
    const id=randomUUID(), dir=path.join(this.data,id), file=path.join(dir,'config.json');
    const config={...settings,local,drive,canonicalRoots:true,archived:false};
    await fs.mkdir(dir);
    try{await writeJSON(file,config);}
    catch(e){await fs.rm(dir,{recursive:true,force:true});throw e;}
    const p={id,file,config,status:'idle',events:[],counts:null,last:null,previewed:false,stop:false,error:null};
    this.pairs.set(id,p);this.log(p,'Project linked');return this.view(p);
  });}
  async edit(id,input){return this.mutate(async()=>{
    const p=this.get(id);if(p.status!=='idle'||p.config.archived)throw Error('Stop synchronization before changing settings.');
    const config={...p.config,...validateSettings(input,p.config.builtInExclusions,p.config)};
    await writeJSON(p.file,config);p.config=config;p.previewed=false;p.plan=null;p.counts=null;p.error=null;this.log(p,'Settings updated');
    return this.view(p);
  });}
  async archive(id){return this.mutate(async()=>{
    const p=this.get(id);if(p.status!=='idle')throw Error('Stop synchronization first.');
    const config={...p.config,archived:true};
    await writeJSON(p.file,config);p.config=config;p.previewed=false;p.plan=null;this.log(p,'Project archived');return this.view(p);
  });}
  log(p,message){
    let event;
    try{event=appendActivity(path.dirname(p.file),message);p.journalError=null;}
    catch(e){p.journalError='Activity history could not be saved: '+e.message;event={time:new Date().toISOString(),kind:'info',message};}
    p.events.push(event);
    if(p.events.length>200)p.events.shift();
  }
  history(id,url){
    const p=this.get(id);
    const page=Math.max(1,Number.parseInt(url.searchParams.get('page')||'1',10)||1);
    return readActivity(path.dirname(p.file),{page,q:(url.searchParams.get('q')||'').slice(0,500),kind:url.searchParams.get('kind')||'all'});
  }
  async backups(id,url){
    const p=this.get(id),page=Math.max(1,Number.parseInt(url.searchParams.get('page')||'1',10)||1);
    return listBackups(path.join(path.dirname(p.file),'.project-sync-state'),{page,q:(url.searchParams.get('q')||'').slice(0,500),side:url.searchParams.get('side')||'all'});
  }
  async recover(id,input){
    const p=this.get(id);
    if(this.busy||p.status!=='idle')throw Error('Stop synchronization before recovering a copy.');
    p.status='syncing';p.error=null;
    try{
      const result=await recoverCopy(path.join(path.dirname(p.file),'.project-sync-state'),input.backupId);
      this.log(p,'RECOVERED '+result.rel+' to a separate folder');
      return result;
    }catch(e){p.error=e.message;this.log(p,'ERROR recovery: '+e.message);throw e;}
    finally{p.status='idle';}
  }
  async compare(id,url){
    const p=this.get(id),plan=p.plan;
    if(this.busy||p.status!=='idle'||p.config.archived||!p.previewed||!plan||plan.id!==url.searchParams.get('planId'))throw Error('Run a current preview to compare conflicting files.');
    const row=plan.rows.find(r=>r.rel===url.searchParams.get('rel')&&r.action==='conflict');
    if(!row)throw Error('File is not a reviewed conflict.');
    const c=await loadConfig(p.file);
    const result=await compareConflict(c,row);
    if(p.plan?.id!==plan.id||!p.previewed||p.status!=='idle')throw Error('Preview changed. Compare again.');
    return {rel:row.rel,planId:plan.id,...result};
  }
  async analytics(id){
    const p=this.get(id);
    if(this.busy||p.status!=='idle'||p.config.archived)throw Error('Stop synchronization before measuring storage.');
    p.status='analyzing';
    try{
      const c=await loadConfig(p.file,{metadataOnly:true});
      for(const root of [c.local,c.drive])if(overlap(root,this.data)||overlap(root,source))throw Error('Linked folder overlaps application state.');
      return await analyzeStorage(c);
    }finally{p.status='idle';}
  }
  review(id,url){
    const p=this.get(id),plan=p.plan;
    if(!plan)throw Error('Run a preview to review files.');
    const filter=url.searchParams.get('filter')||'all';
    const q=(url.searchParams.get('q')||'').toLowerCase().slice(0,500);
    const page=Math.max(1,Number.parseInt(url.searchParams.get('page')||'1',10)||1);
    const rows=plan.rows.filter(r=>r.action!=='equal'&&r.action!=='rename-target'&& (filter==='all'||(filter==='review'?['conflict','missing','blocked','rename','remove'].includes(r.action):r.action===filter))&&(r.rel.toLowerCase().includes(q)||r.newRel?.toLowerCase().includes(q)));
    return {id:plan.id,actionable:p.previewed&&p.status==='idle',counts:plan.counts,total:rows.length,page,rows:rows.slice((page-1)*100,page*100)};
  }
  async resolve(id,input,pathChange=false){
    const p=this.get(id);
    if(this.busy||p.status!=='idle'||p.config.archived||!p.previewed||!p.plan||p.plan.id!==input.planId)throw Error('Run a new preview before resolving a conflict.');
    if(typeof input.rel!=='string'||(pathChange?!['rename','remove'].includes(input.action):!['local','cloud'].includes(input.winner)))throw Error('Invalid reviewed action.');
    const approved=p.plan;
    p.status='syncing';p.previewed=false;p.error=null;
    let c,lock;
    try{
      c=await loadConfig(p.file);
      for(const root of [c.local,c.drive])if(overlap(root,this.data)||overlap(root,source))throw Error('Linked folder overlaps application state.');
      await fs.mkdir(c.stateDir,{recursive:true});
      if(await fs.realpath(c.stateDir)!==c.stateDir)throw Error('Invalid state folder.');
      lock=await fs.open(path.join(c.stateDir,'run.lock'),'wx');
      await lock.writeFile(String(process.pid));
      if(pathChange)await applyPathChange(c,await loadState(c),approved.fingerprint,input.rel,input.action,m=>this.log(p,m));
      else await resolveConflict(c,await loadState(c),approved.fingerprint,input.rel,input.winner,m=>this.log(p,m));
      p.plan=null;p.counts=null;
    }catch(e){p.error=e.message;throw e;}
    finally{
      try{if(lock){await lock.close();await fs.rm(path.join(c.stateDir,'run.lock'),{force:true});}}
      catch(e){p.error='Could not release project lock: '+e.message;}
      p.status='idle';
    }
    return this.view(p);
  }
  async start(id,kind,planId){
    const p=this.get(id);
    if(this.busy||p.status!=='idle'||p.config.archived)throw Error('Project is busy or archived.');
    if(!['preview','once','watch'].includes(kind))throw Error('Invalid operation.');
    if(kind!=='preview'&&(!p.previewed||!p.plan||p.plan.id!==planId))throw Error('Run a successful preview and approve that plan before applying changes.');
    let expected=kind==='preview'?null:p.plan.fingerprint;
    p.status=kind==='watch'?'watching':kind==='once'?'syncing':'previewing';
    p.stop=false;p.error=null;p.counts=null;
    p.previewed=false;
    let lock,c;
    try{
      c=await loadConfig(p.file);
      for(const root of [c.local,c.drive])if(overlap(root,this.data)||overlap(root,source))throw Error('Linked folder overlaps application state.');
      await fs.mkdir(c.stateDir,{recursive:true});
      if(await fs.realpath(c.stateDir)!==c.stateDir)throw Error('Invalid state folder.');
      lock=await fs.open(path.join(c.stateDir,'run.lock'),'wx');
      await lock.writeFile(String(process.pid));
    }catch(e){
      if(lock){await lock.close();await fs.rm(path.join(c.stateDir,'run.lock'),{force:true});}
      p.error=e.message;p.status='idle';p.previewed=false;throw e;
    }
    p.task=(async()=>{
      try{
        do{
          try{
            const state=await loadState(c);
            const r=await runPass(c,state,kind!=='preview',m=>this.log(p,m),expected);
            expected=null;
            p.plan={...r.plan,id:randomUUID()};
            p.counts=r.counts;p.last=new Date().toISOString();p.error=null;
            if(kind==='preview')p.previewed=true;
            this.log(p,(kind==='preview'?'Preview':'Sync pass')+' complete');
          }catch(e){p.error=e.message;p.previewed=false;this.log(p,'ERROR '+e.message);break;}
          if(kind!=='watch'||p.stop)break;
          for(let i=0;i<c.seconds*10&&!p.stop;i++)await sleep(100);
        }while(!p.stop);
      }finally{
        try{await lock.close();await fs.rm(path.join(c.stateDir,'run.lock'),{force:true});}
        catch(e){p.error='Could not release project lock: '+e.message;}
        p.status='idle';p.stop=false;
      }
    })();
    return this.view(p);
  }
  stop(id){const p=this.get(id);if(p.status==='analyzing')throw Error('Storage scan is in progress. Wait for this scan to finish.');if(p.status!=='idle'){p.stop=true;p.status='stopping';}return this.view(p);}
  async shutdown(){for(const p of this.pairs.values())p.stop=true;await Promise.allSettled([...this.pairs.values()].map(p=>p.task));}
}
export async function startServer({dataDir,port=0}={}){
  const configured=dataDir??await defaultDataDir();
  await fs.mkdir(configured,{recursive:true});
  const data=await fs.realpath(configured);
  const lockPath=path.join(data,'app.lock');
  let lock;
  try{lock=await fs.open(lockPath,'wx');}
  catch(e){
    if(e.code==='EEXIST'){
      let owner='unknown';
      try{const st=await fs.lstat(lockPath);if(st.isFile()&&!st.isSymbolicLink()&&st.size<64){const candidate=(await fs.readFile(lockPath,'utf8')).trim();if(/^\d+$/.test(candidate))owner=candidate;}}catch{}
      e.message='Another instance may be running, or a previous session left a lock (recorded PID: '+owner+'). Stop the existing instance with Ctrl+C or Quit first. Never delete a live lock. See the README for safe recovery. Lock: '+lockPath;
    }
    throw e;
  }
  const appearanceFile=path.join(data,'appearance.json');
  let server,mgr;
  try{
    await lock.writeFile(String(process.pid));
    mgr=new Manager(data);await mgr.init();
    const token=randomBytes(32).toString('hex');
    let origin;
    function reply(res,status,object){
      res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});
      res.end(JSON.stringify(object));
    }
    server=http.createServer(async(req,res)=>{
      try{
        if(req.headers.host!==new URL(origin).host) return reply(res,403,{error:'Invalid host'});
        if(req.headers.origin && req.headers.origin!==origin)return reply(res,403,{error:'Invalid origin'});
        const url=new URL(req.url,origin);
        if(!url.pathname.startsWith('/api/')){
          const assets={'/':'index.html','/style.css':'style.css','/ui.js':'ui.js','/exclusions.mjs':'exclusions.mjs'};
          if(req.method!=='GET'||!Object.hasOwn(assets,url.pathname))return reply(res,404,{error:'Not found'});
          const asset=assets[url.pathname];const ext=path.extname(asset);
          res.writeHead(200,{'Content-Type':{'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.js':'text/javascript; charset=utf-8','.mjs':'text/javascript; charset=utf-8'}[ext],'Content-Security-Policy':"default-src 'self'; script-src 'self'; style-src 'self'; connect-src 'self'; img-src 'self' data:; frame-ancestors 'none'; base-uri 'none'; form-action 'self'",'Cache-Control':'no-store','Referrer-Policy':'no-referrer','X-Content-Type-Options':'nosniff'});
          res.end(await fs.readFile(path.join(source,'web',asset)));return;
        }
        const supplied=Buffer.from(req.headers.authorization??'');
        const expected=Buffer.from('Bearer '+token);
        if(supplied.length!==expected.length||!timingSafeEqual(supplied,expected))return reply(res,401,{error:'Invalid session. Reopen the URL printed by the launcher.'});
        if(req.method==='GET'&&url.pathname==='/api/appearance'){
          let saved;try{saved=JSON.parse(await fs.readFile(appearanceFile,'utf8'));}catch(e){if(e.code!=='ENOENT')throw e;}
          return reply(res,200,saved===undefined?defaultAppearance:validateAppearance(saved));
        }
        if(req.method==='GET'&&url.pathname==='/api/pairs')return reply(res,200,{pairs:mgr.list(),data,platform:platformInfo()});
        const reviewMatch=/^\/api\/pairs\/([a-f0-9-]{36})\/review$/.exec(url.pathname);
        if(req.method==='GET'&&reviewMatch)return reply(res,200,mgr.review(reviewMatch[1],url));
        const inspectMatch=/^\/api\/pairs\/([a-f0-9-]{36})\/(compare|analytics)$/.exec(url.pathname);
        if(req.method==='GET'&&inspectMatch)return reply(res,200,inspectMatch[2]==='compare'?await mgr.compare(inspectMatch[1],url):await mgr.analytics(inspectMatch[1]));
        const libraryMatch=/^\/api\/pairs\/([a-f0-9-]{36})\/(history|backups)$/.exec(url.pathname);
        if(req.method==='GET'&&libraryMatch)return reply(res,200,libraryMatch[2]==='history'?mgr.history(libraryMatch[1],url):await mgr.backups(libraryMatch[1],url));
        if(req.method!=='POST')return reply(res,404,{error:'Not found'});
        if(req.headers.origin!==origin || !String(req.headers['content-type']).startsWith('application/json'))return reply(res,403,{error:'Invalid request origin or content type'});
        let body='';for await(const chunk of req){body+=chunk;if(Buffer.byteLength(body)>65536)return reply(res,413,{error:'Request is too large'});}
        const input=JSON.parse(body||'{}');
        if(url.pathname==='/api/appearance'){
          const settings=validateAppearance(input);await writeJSON(appearanceFile,settings);return reply(res,200,settings);
        }
        if(url.pathname==='/api/pairs')return reply(res,201,await mgr.add(input));
        const match=/^\/api\/pairs\/([a-f0-9-]{36})\/(settings|archive|start|stop|resolve|recover|path-change)$/.exec(url.pathname);
        if(!match)return reply(res,404,{error:'Not found'});
        const [,id,action]=match;
        const result=action==='settings'?await mgr.edit(id,input):action==='archive'?await mgr.archive(id):action==='start'?await mgr.start(id,input.kind,input.planId):action==='resolve'?await mgr.resolve(id,input):action==='path-change'?await mgr.resolve(id,input,true):action==='recover'?await mgr.recover(id,input):mgr.stop(id);
        return reply(res,200,result);
      }catch(e){if(!res.headersSent)reply(res,400,{error:e.message});else res.end();}
    });
    await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(port,'127.0.0.1',resolve);});
    origin='http://127.0.0.1:'+server.address().port;
    let closed=false;
    return {origin,token,close:async()=>{
      if(closed)return;closed=true;
      await new Promise(resolve=>server.close(resolve));await mgr.shutdown();
      await lock.close();await fs.rm(lockPath,{force:true});
    }};
  }catch(e){if(server?.listening)server.close();await lock.close();await fs.rm(lockPath,{force:true});throw e;}
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  try{
    const app=await startServer();
    const url=app.origin+'/#'+app.token;
    console.log('Project Folder Sync is running. Open this private URL in your browser:\n'+url+'\nKeep this window open. Ctrl+C stops the app after current operations finish.');
    if(!process.argv.includes('--no-browser')){
      const command=browserCommand(url);
      if(command){
        const [program,args]=command;
        const opener=spawn(program,args,{stdio:'ignore',windowsHide:true});
        opener.on('error',()=>console.log('Open the printed URL manually.'));
        opener.unref();
      }
    }
    let stopping=false;const stop=async()=>{if(stopping)return;stopping=true;console.log('Stopping...');try{await app.close();}catch(e){console.error(e.message);process.exitCode=1;}};
    process.on('SIGINT',stop);process.on('SIGTERM',stop);
  }catch(e){console.error('Cannot start Project Folder Sync:',e.message);process.exitCode=1;}
}
