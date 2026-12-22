import fs from 'node:fs/promises';
import { createReadStream, constants } from 'node:fs';
import { createHash, randomUUID } from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {readReviewedText,compareText} from './diff.mjs';
import {writeBackupManifest} from './recovery.mjs';
import {compileExclusions,matchesRule} from './web/exclusions.mjs';
const TEMP_PREFIX = '.project-sync-tmp-';
const sleep = ms => new Promise(resolve => setTimeout(resolve,ms));
const missing = e => e.code === 'ENOENT';
export const within = (parent, child) => {
  // Conservatively treat macOS paths as case-insensitive for overlap checks.
  if(process.platform==='darwin'){parent=parent.toLowerCase();child=child.toLowerCase();}
  const rel = path.relative(parent, child);
  return rel === '' || (!rel.startsWith('..'+path.sep) && rel !== '..' && !path.isAbsolute(rel));
};
const lower = s => s.toLowerCase();
// Conservative Windows-compatible component rules apply on every platform.
// Otherwise a Mac/Linux source could create aliases or device paths on Windows.
export const portableComponent = name => typeof name==='string' && !!name &&
  !/[<>:"/\\|?*\x00-\x1f]/.test(name) && !/[ .]$/.test(name) &&
  !/^(?:con|prn|aux|nul|com[1-9¹²³]|lpt[1-9¹²³])(?:\.|$)/i.test(name);
async function statMaybe(p) { try { return await fs.lstat(p); } catch(e) { if(missing(e)) return null; throw e; } }
async function hash(p) {
  const st = await statMaybe(p);
  if (!st) return null;
  if (!st.isFile() || st.isSymbolicLink()) throw Error('Not a regular file: '+p);
  const h = createHash('sha256');
  for await (const chunk of createReadStream(p)) h.update(chunk);
  const after = await statMaybe(p);
  if (!after?.isFile() || after.isSymbolicLink() || after.size !== st.size || after.mtimeMs !== st.mtimeMs || after.ino !== st.ino)
    throw Error('File changed while reading: '+p);
  return h.digest('hex');
}
function isExcluded(name, isDirectory, config) {
  const n = lower(name);
  if(n.startsWith(TEMP_PREFIX)) return true;
  if(isDirectory && config.excludeDirectories.includes(n)) return true;
  return config.excludeFiles.includes(n) || config.rules.some(rule=>matchesRule(rule,n,isDirectory));
}
async function rootCheck(root) {
  const st = await fs.lstat(root);
  if(!st.isDirectory() || st.isSymbolicLink() || await fs.realpath(root) !== root)
    throw Error('Root is unavailable or changed: '+root);
}
async function scan(root, config) {
  await rootCheck(root);
  const files = new Map(), names = new Set(), directories=new Set();
  async function walk(dir, prefix='') {
    for(const entry of await fs.readdir(dir,{withFileTypes:true})) {
      const rel = prefix+entry.name;
      if(isExcluded(entry.name,entry.isDirectory()||entry.isSymbolicLink(),config) || (entry.isSymbolicLink()&&isExcluded(entry.name,false,config))) continue;
      if(entry.isSymbolicLink()) throw Error('Symbolic link/junction must be excluded: '+path.join(dir,entry.name));
      names.add(rel);
      if(entry.isDirectory()) {directories.add(rel);await walk(path.join(dir,entry.name),rel+'/');}
      else if(entry.isFile()) {
        const value = await hash(path.join(dir,entry.name));
        if(value === null) throw Error('File disappeared while scanning: '+rel);
        files.set(rel,value);
      } else throw Error('Unsupported file type: '+rel);
    }
  }
  await walk(root);
  return {files,names,directories};
}
async function safePath(root, rel, createParents=false) {
  await rootCheck(root);
  const parts = rel.split('/');
  if(parts.some(p=>!portableComponent(p))) throw Error('Unsafe relative path: '+rel);
  let dir = root;
  for(const p of parts.slice(0,-1)) {
    dir = path.join(dir,p);
    let st = await statMaybe(dir);
    if(!st && createParents) { await fs.mkdir(dir); st = await fs.lstat(dir); }
    if(!st) return null;
    if(!st.isDirectory() || st.isSymbolicLink()) throw Error('Unsafe parent: '+dir);
  }
  return path.join(dir,parts.at(-1));
}
async function backupVerified(file,rel,expected,stateDir,side,reason='overwrite'){
  // Backup files are created before any removal or replacement, and the
  // original hash is recorded before the project path can be changed.
  const id=randomUUID();
  const backup=path.join(stateDir,'backups',id,...rel.split('/'));
  await fs.mkdir(path.dirname(backup),{recursive:true});
  await fs.copyFile(file,backup,constants.COPYFILE_EXCL);
  if(await hash(backup)!==expected)throw Error('File changed during backup: '+rel);
  await writeBackupManifest(stateDir,{id,rel,side,reason,time:new Date().toISOString(),hash:expected,bytes:(await fs.stat(backup)).size});
  return {id,backup};
}
async function copyVerified(sourceRoot,destRoot,rel,expectedSource,expectedDest,stateDir,destSide) {
  const src = await safePath(sourceRoot,rel);
  if(!src || await hash(src) !== expectedSource) throw Error('Source changed: '+rel);
  const dst = await safePath(destRoot,rel,true);
  if(await hash(dst) !== expectedDest) throw Error('Destination changed: '+rel);
  const tmp = path.join(path.dirname(dst),TEMP_PREFIX+randomUUID());
  try {
    await fs.copyFile(src,tmp,constants.COPYFILE_EXCL);
    if(await hash(tmp)!==expectedSource || await hash(src)!==expectedSource)
      throw Error('Source changed during copy: '+rel);
    if(expectedDest !== null) {
      await backupVerified(dst,rel,expectedDest,stateDir,destSide);
    }
    if(await safePath(destRoot,rel)!==dst || await hash(dst)!==expectedDest)
      throw Error('Destination changed during copy: '+rel);
    if(expectedDest === null) await fs.copyFile(tmp,dst,constants.COPYFILE_EXCL);
    else await fs.rename(tmp,dst);
    if(await hash(dst)!==expectedSource) throw Error('Destination verification failed: '+rel);
  } finally { await fs.rm(tmp,{force:true}); }
}
export function decide(local, drive, base) {
  if(local === drive) return 'equal';
  if(base === undefined) {
    if(local === null) return 'to-local';
    if(drive === null) return 'to-drive';
    return 'conflict';
  }
  if(local === null || drive === null) return 'missing';
  if(local === base) return 'to-local';
  if(drive === base) return 'to-drive';
  return 'conflict';
}
export async function loadConfig(configFile,{metadataOnly=false}={}) {
  const file = await fs.realpath(configFile);
  const config = JSON.parse(await fs.readFile(file,'utf8'));
  const absolute = v => {
    if(typeof v !== 'string' || !v.trim() || !path.isAbsolute(v)) throw Error('Configure two existing absolute folder paths.');
    return path.resolve(v);
  };
  const local = await fs.realpath(absolute(config.local));
  const drive = await fs.realpath(absolute(config.drive));
  if(config.canonicalRoots && (local!==config.local || drive!==config.drive)) throw Error('Linked folder now resolves to a different location; relink it before syncing.');
  if(within(local,drive)||within(drive,local)) throw Error('The two roots must be separate and cannot contain each other.');
  if([local,drive].some(root=>root===path.parse(root).root)) throw Error('Do not synchronize an entire volume.');
  const stateDir = path.join(path.dirname(file),'.project-sync-state');
  if([local,drive].some(root=>within(root,stateDir)||within(stateDir,root))) throw Error('Keep the script/config/state outside both sync folders.');
  const names = v => {
    if(v!==undefined && (!Array.isArray(v)||v.some(x=>typeof x!=='string'||!x.trim()||x.includes('/')||x.includes('\\')))) throw Error('Exclusions must be arrays of single file or directory names.');
    return [...new Set((v??[]).map(x=>lower(x.trim())))];
  };
  const localMode = config.localMode ?? 'mirror';
  const driveMode = config.driveMode ?? 'mirror';
  if(!['mirror','stream'].includes(localMode)||!['mirror','stream'].includes(driveMode)) throw Error('Invalid storage mode.');
  if(localMode==='stream') throw Error('Local on-demand streaming requires an operating-system-specific file provider. No scan or writes performed.');
  if(!metadataOnly && driveMode==='stream' && config.allowHydration!==true) throw Error('Cloud drive stream mode may download all included files during a scan. Explicitly enable allowHydration to proceed.');
  const seconds = config.intervalSeconds ?? 10;
  if(!Number.isFinite(seconds)||seconds<2||seconds>86400) throw Error('intervalSeconds must be at least 2.');
  return {local,drive,stateDir,seconds,localMode,driveMode,detectRenames:config.detectRenames!==false,allowRemovals:config.allowRemovals===true,rules:compileExclusions(config.builtInExclusions),excludeDirectories:names(config.excludeDirectories),excludeFiles:names(config.excludeFiles)};
}
export async function loadState(c) {
  const file=path.join(c.stateDir,'state.json');
  let data;
  try { data=JSON.parse(await fs.readFile(file,'utf8')); }
  catch(e) { if(missing(e)) return new Map(); throw e; }
  if(data.version!==1 || data.local!==c.local || data.drive!==c.drive || !data.files || Array.isArray(data.files) || typeof data.files!=='object')
    throw Error('State belongs to a different pair or is invalid. Do not delete it without reviewing pending changes.');
  const entries=Object.entries(data.files);
  if(entries.some(([k,v])=>typeof v!=='string'||!/^[a-f0-9]{64}$/.test(v))) throw Error('Invalid state hashes.');
  return new Map(entries);
}
async function saveState(c, state) {
  const file=path.join(c.stateDir,'state.json');
  const tmp=path.join(c.stateDir,'state-'+randomUUID()+'.tmp');
  try {
    await fs.writeFile(tmp,JSON.stringify({version:1,local:c.local,drive:c.drive,files:Object.fromEntries(state)},null,2),{flag:'wx'});
    await fs.rename(tmp,file);
  } finally { await fs.rm(tmp,{force:true}); }
}
export async function buildPlan(c,state) {
  const a=await scan(c.local,c), b=await scan(c.drive,c);
  const spellings=new Map(), ambiguous=new Set(), typeConflicts=new Set();
  for(const n of [...a.names,...b.names]) {
    const k=lower(n);
    if(spellings.has(k)&&spellings.get(k)!==n) ambiguous.add(k);
    else spellings.set(k,n);
  }
  for(const name of a.files.keys())if(b.directories.has(name))typeConflicts.add(name);
  for(const name of b.files.keys())if(a.directories.has(name))typeConflicts.add(name);
  const counts={equal:0,'to-local':0,'to-drive':0,conflict:0,missing:0,blocked:0,rename:0,remove:0,'rename-target':0};
  const rows=[];
  for(const rel of [...new Set([...a.files.keys(),...b.files.keys(),...state.keys()])].sort()) {
    const parts=rel.split('/');
    if(parts.some((p,i)=>isExcluded(p,i<parts.length-1,c)))continue;
    const local=a.files.get(rel)??null,drive=b.files.get(rel)??null,base=state.get(rel)??null;
    const prefixes=parts.map((_,i)=>parts.slice(0,i+1).join('/'));
    const caseCollision=prefixes.some(n=>ambiguous.has(lower(n)));
    const typeCollision=prefixes.some(n=>typeConflicts.has(n));
    const invalidName=parts.some(p=>!portableComponent(p));
    const action=invalidName||caseCollision||typeCollision?'blocked':decide(local,drive,state.get(rel));
    const reason=invalidName?'nonportable file or directory name':caseCollision?'case collision':typeCollision?'file/directory collision':action==='conflict'?(base===null?'different initial versions':'both sides changed'):action==='missing'?'previously synced file missing':'';
    rows.push({rel,action,local,drive,base,reason});
  }
  // Strict rename inference: one old baseline path, one unchanged surviving
  // old copy, and one previously untracked, identical new path on the side
  // that lost the old path. Duplicate content makes inference ambiguous.
  const countsByHash=values=>{const m=new Map();for(const value of values)m.set(value,(m.get(value)||0)+1);return m;};
  const seenLocal=countsByHash(a.files.values()),seenDrive=countsByHash(b.files.values()),seenBase=countsByHash(state.values());
  const fresh=new Map();
  for(const row of rows){
    if(row.base===null&&(row.action==='to-local'||row.action==='to-drive')){
      const h=row.local??row.drive;
      const key=row.action+':'+h;
      if(!fresh.has(key))fresh.set(key,[]);
      fresh.get(key).push(row);
    }
  }
  for(const row of rows){
    if(row.action!=='missing')continue;
    const surviving=row.local??row.drive;
    if(surviving!==row.base){row.reason='missing on one side; surviving file changed';continue;}
    const side=row.local===null?'cloud':'local';
    const direction=side==='cloud'?'to-drive':'to-local';
    const candidates=fresh.get(direction+':'+row.base)||[];
    if(c.detectRenames&&candidates.length===1&&seenLocal.get(row.base)===1&&seenDrive.get(row.base)===1&&seenBase.get(row.base)===1){
      const target=candidates[0];
      // Exclude old/new path-prefix collisions, which require manual moves.
      const old=lower(row.rel),next=lower(target.rel);
      if(old!==next&&!old.startsWith(next+'/')&&!next.startsWith(old+'/')){
        row.action='rename';row.side=side;row.newRel=target.rel;
        row.reason='unique identical-content rename candidate; explicit approval required';
        target.action='rename-target';target.reason='paired with '+row.rel;
        continue;
      }
    }
    if(c.detectRenames&&candidates.length){row.reason='possible rename is ambiguous; old path preserved';continue;}
    if(c.allowRemovals){row.action='remove';row.side=side;row.reason='unchanged surviving version; explicit recoverable removal required';}
  }
  for(const row of rows)counts[row.action]++;
  // Include the whole included namespace and baseline, not just pending copy
  // rows. Any changed tracked file or path shape invalidates an approved plan.
  const fingerprint=createHash('sha256').update(JSON.stringify([rows,[...a.directories].sort(),[...b.directories].sort(),c.detectRenames,c.allowRemovals])).digest('hex');
  return {rows,counts,fingerprint};
}
export async function executePlan(c,state,plan,log=console.log) {
  const next=new Map(state);
  let dirty=false;
  for(const row of plan.rows){
    const {rel,action,local,drive}=row;
    if(action==='equal'){
      if(local!==null){if(next.get(rel)!==local){next.set(rel,local);dirty=true;}}
      else if(next.delete(rel))dirty=true;
      continue;
    }
    if(action==='rename-target')continue;
    if(action==='blocked'){log('BLOCKED ('+row.reason+') '+rel);continue;}
    log(action.toUpperCase()+' '+rel);
    if(action==='to-local'||action==='to-drive'){
      if(action==='to-local')await copyVerified(c.drive,c.local,rel,drive,local,c.stateDir,'local');
      else await copyVerified(c.local,c.drive,rel,local,drive,c.stateDir,'cloud');
      log('COPIED '+rel);
      next.set(rel,action==='to-local'?drive:local);
      await saveState(c,next);dirty=false;
    }
  }
  if(dirty)await saveState(c,next);
  return next;
}
export async function runPass(c,state,apply,log=console.log,expectedFingerprint=null){
  const plan=await buildPlan(c,state);
  if(expectedFingerprint!==null&&expectedFingerprint!==plan.fingerprint)
    throw Error('The files or baseline changed after preview. Run a new preview; no planned copies were applied.');
  if(!apply){
    for(const row of plan.rows){
      if(row.action==='blocked')log('BLOCKED ('+row.reason+') '+row.rel);
      else if(row.action!=='equal'&&row.action!=='rename-target')log('PREVIEW '+row.action.toUpperCase()+' '+row.rel+(row.newRel?' → '+row.newRel:''));
    }
    return {counts:plan.counts,state,plan};
  }
  const next=await executePlan(c,state,plan,log);
  return {counts:plan.counts,state:next,plan};
}
async function verifyAbsent(root,rel){
 const p=await safePath(root,rel);
 if(p&&await statMaybe(p))throw Error('Previously missing path reappeared: '+rel);
}
async function removeWithRecovery(c,row,sourceRoot,destRoot,verifyNew=async()=>{}){
 const original=await safePath(destRoot,row.rel);
 if(!original||await hash(original)!==row.base)throw Error('Surviving file changed: '+row.rel);
 const {id,backup}=await backupVerified(original,row.rel,row.base,c.stateDir,row.side,row.action==='rename'?'rename':'removal');
 await verifyAbsent(sourceRoot,row.rel);
 await verifyNew();
 if(await safePath(destRoot,row.rel)!==original||await hash(original)!==row.base)throw Error('Surviving file changed before removal: '+row.rel);
 // Stage on the same filesystem first. If anything changes or a crash
 // interrupts this operation, leave the staging file intact for inspection.
 const staged=path.join(path.dirname(original),TEMP_PREFIX+randomUUID());
 await fs.rename(original,staged);
 try{
   await verifyAbsent(sourceRoot,row.rel);
   await verifyNew();
   if(await hash(staged)!==row.base||await hash(backup)!==row.base)throw Error('Staged bytes differ from verified backup.');
   await fs.unlink(staged);
 }catch(e){throw Error('Removal interrupted; inspect preserved staging path '+staged+' and recovery backup '+id+': '+e.message);}
 return id;
}
export async function applyPathChange(c,state,expectedFingerprint,rel,action,log=console.log){
 if(!['rename','remove'].includes(action))throw Error('Invalid reviewed path action.');
 const plan=await buildPlan(c,state);
 if(plan.fingerprint!==expectedFingerprint)throw Error('Files changed since preview. Run a new preview before applying this path change.');
 const row=plan.rows.find(r=>r.rel===rel&&r.action===action);
 if(!row)throw Error('This item is not an eligible reviewed path change.');
 if(action==='remove'&&!c.allowRemovals)throw Error('Reviewed removals are disabled.');
 const destRoot=row.side==='local'?c.local:c.drive,sourceRoot=row.side==='local'?c.drive:c.local;
 await verifyAbsent(sourceRoot,row.rel);
 if(action==='rename'){
   if(!c.detectRenames)throw Error('Rename detection is disabled.');
   const target=await safePath(sourceRoot,row.newRel);
   if(!target||await hash(target)!==row.base)throw Error('Renamed source changed.');
   // Copy first, never overwrite a destination. If a later step fails the
   // new copy remains and the original is either present or recoverable.
   await copyVerified(sourceRoot,destRoot,row.newRel,row.base,null,c.stateDir,row.side);
   await verifyAbsent(sourceRoot,row.rel);
   if(await hash(target)!==row.base)throw Error('Renamed source changed before old-path removal.');
 }
 const verifyNew=async()=>{if(action==='rename'){const a=await safePath(sourceRoot,row.newRel),b=await safePath(destRoot,row.newRel);if(!a||!b||await hash(a)!==row.base||await hash(b)!==row.base)throw Error('Renamed version changed before old-path removal.');}};
 const backupId=await removeWithRecovery(c,row,sourceRoot,destRoot,verifyNew);
 const next=new Map(state);
 next.delete(row.rel);
 if(action==='rename')next.set(row.newRel,row.base);
 await saveState(c,next);
 log((action==='rename'?'RENAMED ':'REMOVED TO RECOVERY ')+row.rel+(row.newRel?' → '+row.newRel:'')+' (backup '+backupId+')');
 return {backupId};
}
export async function compareConflict(c,row){
 if(row.action!=='conflict'||!row.local||!row.drive)throw Error('Compare a reviewed two-file conflict.');
 const parts=row.rel.split('/');
 if(parts.some((part,i)=>isExcluded(part,i<parts.length-1,c)))throw Error('File is excluded by current settings.');
 const local=await safePath(c.local,row.rel),cloud=await safePath(c.drive,row.rel);
 if(!local||!cloud)throw Error('File missing since preview.');
 const a=await readReviewedText(local,row.local),b=await readReviewedText(cloud,row.drive);
 if(!a.supported||!b.supported)return {supported:false,reason:!a.supported?'Local: '+a.reason:'Cloud: '+b.reason};
 return compareText(a.text,b.text);
}
export async function resolveConflict(c,state,expectedFingerprint,rel,winner,log=console.log){
  if(!['local','cloud'].includes(winner))throw Error('Choose Local or Cloud.');
  const plan=await buildPlan(c,state);
  if(plan.fingerprint!==expectedFingerprint)throw Error('Files changed since preview. Run a new preview before resolving.');
  const row=plan.rows.find(r=>r.rel===rel&&r.action==='conflict');
  if(!row||row.local===null||row.drive===null)throw Error('This item is not a resolvable two-file conflict.');
  const source=winner==='local'?c.local:c.drive,dest=winner==='local'?c.drive:c.local;
  const sourceHash=winner==='local'?row.local:row.drive,destHash=winner==='local'?row.drive:row.local;
  await copyVerified(source,dest,row.rel,sourceHash,destHash,c.stateDir,winner==='local'?'cloud':'local');
  const next=new Map(state);next.set(row.rel,sourceHash);await saveState(c,next);
  log('RESOLVED using '+winner+' version: '+row.rel);
}
async function main() {
  const args=process.argv.slice(2);
  if(args.includes('--help')) { console.log('node sync.mjs [--config config.json] [--apply] [--watch]'); return; }
  const ix=args.indexOf('--config');
  if(ix>=0 && (!args[ix+1] || args[ix+1].startsWith('--'))) throw Error('--config requires a path');
  const configFile=ix<0?path.join(path.dirname(fileURLToPath(import.meta.url)),'config.json'):args[ix+1];
  const flags=args.filter((_,i)=>ix<0||i!==ix&&i!==ix+1);
  if(flags.some(x=>!['--apply','--watch'].includes(x))) throw Error('Unknown argument; use --help.');
  const apply=flags.includes('--apply'), watch=flags.includes('--watch');
  const c=await loadConfig(configFile);
  let lock, stop=false;
  const interrupt=()=>{stop=true;};
  process.on('SIGINT',interrupt); process.on('SIGTERM',interrupt);
  try {
    if(apply) {
      await fs.mkdir(c.stateDir,{recursive:true});
      if(await fs.realpath(c.stateDir)!==c.stateDir) throw Error('State directory cannot be a link.');
      lock=await fs.open(path.join(c.stateDir,'run.lock'),'wx');
      await lock.writeFile(String(process.pid));
    }
    let state=await loadState(c);
    console.log(apply?'APPLY MODE — deletions disabled':'DRY RUN — no synchronized files or state will be written');
    let last='';
    do {
      try {
        // Reload after every pass, including partial failures.
        if(apply) state=await loadState(c);
        const messages=[];
        const result=await runPass(c,state,apply,m=>messages.push(m));
        state=result.state;
        const output=[...messages,JSON.stringify(result.counts)].join('\n');
        if(!watch||output!==last) console.log(output);
        last=output;
      } catch(e) {
        console.error('PASS STOPPED:',e.message);
        throw e;
      }
      if(!watch||stop) break;
      for(let i=0;i<c.seconds*10&&!stop;i++) await sleep(100);
    } while(!stop);
  } finally {
    if(lock) { await lock.close(); await fs.rm(path.join(c.stateDir,'run.lock'),{force:true}); }
    process.off('SIGINT',interrupt); process.off('SIGTERM',interrupt);
  }
}
if(process.argv[1] && path.resolve(process.argv[1])===fileURLToPath(import.meta.url)) main().catch(e=>{console.error(e.message);process.exitCode=1;});
