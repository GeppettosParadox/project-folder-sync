import fs from 'node:fs/promises';
import {createReadStream,constants} from 'node:fs';
import {createHash,randomUUID} from 'node:crypto';
import path from 'node:path';

const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/;
const hashFormat=/^[a-f0-9]{64}$/;
const missing=e=>e.code==='ENOENT';
async function lstatMaybe(p){try{return await fs.lstat(p);}catch(e){if(missing(e))return null;throw e;}}
async function directory(p,create=false){
 let st=await lstatMaybe(p);
 if(!st&&create){await fs.mkdir(p,{mode:0o700});st=await fs.lstat(p);}
 if(!st)return false;
 if(!st.isDirectory()||st.isSymbolicLink()||await fs.realpath(p)!==p)throw Error('Unsafe recovery directory: '+p);
 return true;
}
function parts(rel){
 if(typeof rel!=='string'||!rel||rel.startsWith('/')||rel.split('/').some(p=>!p||p==='.'||p==='..'||p.includes('\\')||(process.platform==='win32'&&p.includes(':'))))throw Error('Invalid backup relative path');
 return rel.split('/');
}
async function fileHash(p){
 const st=await fs.lstat(p);
 if(!st.isFile()||st.isSymbolicLink())throw Error('Backup is not a regular file');
 const h=createHash('sha256');for await(const b of createReadStream(p))h.update(b);
 const after=await fs.lstat(p);
 if(!after.isFile()||after.isSymbolicLink()||after.size!==st.size||after.mtimeMs!==st.mtimeMs||after.ino!==st.ino)throw Error('Backup changed during read');
 return {hash:h.digest('hex'),bytes:st.size,mtime:st.mtime.toISOString()};
}
async function checkedFile(root,rel){
 const names=parts(rel);let dir=root;
 if(!await directory(dir))throw Error('Backup directory unavailable');
 for(const name of names.slice(0,-1)){dir=path.join(dir,name);if(!await directory(dir))throw Error('Backup parent unavailable');}
 const file=path.join(dir,names.at(-1)),st=await fs.lstat(file);
 if(!st.isFile()||st.isSymbolicLink())throw Error('Unsafe backup file');
 return file;
}
export async function writeBackupManifest(stateDir,entry){
 if(!uuid.test(entry.id)||!hashFormat.test(entry.hash))throw Error('Invalid backup manifest');
 parts(entry.rel);
 const index=path.join(stateDir,'backup-index');
 await directory(stateDir);await directory(index,true);
 const file=path.join(index,entry.id+'.json');
 await fs.writeFile(file,JSON.stringify({version:1,...entry}),{flag:'wx',mode:0o600});
}
async function loadManifest(state, id){
 const index=path.join(state,'backup-index');
 if(!await directory(index))return null;
 const p=path.join(index,id+'.json'),st=await lstatMaybe(p);
 if(!st)return null;
 if(!st.isFile()||st.isSymbolicLink()||st.size>65536)throw Error('Invalid backup manifest');
 const m=JSON.parse(await fs.readFile(p,'utf8'));
 if(m.version!==1||m.id!==id||typeof m.rel!=='string'||!hashFormat.test(m.hash)||!Number.isSafeInteger(m.bytes)||m.bytes<0||typeof m.time!=='string'||!['local','cloud'].includes(m.side))throw Error('Invalid backup manifest');
 parts(m.rel);
 return m;
}
async function findLegacy(root){
 const found=[];
 async function walk(dir,prefix=''){
   for(const e of await fs.readdir(dir,{withFileTypes:true})){
     const rel=prefix+e.name;
     if(e.isSymbolicLink())throw Error('Unsafe legacy backup entry');
     if(e.isDirectory()){const next=path.join(dir,e.name);await directory(next);await walk(next,rel+'/');}
     else if(e.isFile()){found.push(rel);if(found.length>1)throw Error('Ambiguous legacy backup');}
     else throw Error('Unsupported backup entry');
   }
 }
 await walk(root);
 if(found.length!==1)throw Error('Incomplete backup');
 return found[0];
}
async function readEntry(state,id){
 if(!uuid.test(id))throw Error('Invalid backup ID');
 const base=path.join(state,'backups'),root=path.join(base,id);
 if(!await directory(state)||!await directory(base)||!await directory(root))throw Error('Backup unavailable');
 const m=await loadManifest(state,id);
 const rel=m?.rel??await findLegacy(root);
 const file=await checkedFile(root,rel);
 const st=await fs.lstat(file);
 if(m&&st.size!==m.bytes)throw Error('Backup size differs from manifest');
 return {id,rel,file,side:m?.side??'unknown',time:m?.time??st.mtime.toISOString(),bytes:st.size,hash:m?.hash??null,legacy:!m,reason:m?.reason??(m?'overwrite':'unknown')};
}
export async function listBackups(state,{q='',side='all',page=1}={}){
 const rows=[],warnings=[];
 if(!await directory(state))return {total:0,page,rows,warnings};
 const base=path.join(state,'backups');
 if(!await directory(base))return {total:0,page,rows,warnings};
 for(const id of await fs.readdir(base)){
   if(!uuid.test(id))continue;
   try{const {file,...row}=await readEntry(state,id);if(row.rel.toLowerCase().includes(q.toLowerCase())&&(side==='all'||row.side===side))rows.push(row);}
   catch(e){warnings.push({id,message:e.message});}
 }
 rows.sort((a,b)=>b.time.localeCompare(a.time)||a.id.localeCompare(b.id));
 return {total:rows.length,page,rows:rows.slice((page-1)*100,page*100),warnings:warnings.slice(0,20),warningCount:warnings.length};
}
export async function recoverCopy(state,id){
 const entry=await readEntry(state,id);
 const before=await fileHash(entry.file);
 if(entry.hash&&entry.hash!==before.hash)throw Error('Backup integrity check failed; no copy recovered');
 // Never write into either linked root. Each recovery uses a new UUID directory.
 const base=path.join(state,'recovered');await directory(base,true);
 const root=path.join(base,randomUUID());await directory(root,true);
 let destDir=root;
 const names=parts(entry.rel);
 try{
   for(const name of names.slice(0,-1)){destDir=path.join(destDir,name);await directory(destDir,true);}
   const dest=path.join(destDir,names.at(-1));
   await fs.copyFile(entry.file,dest,constants.COPYFILE_EXCL);
   const after=await fileHash(dest);
   if(after.hash!==before.hash||(await fileHash(entry.file)).hash!==before.hash)throw Error('Backup changed during recovery');
   return {path:dest,rel:entry.rel,bytes:after.bytes,hash:after.hash,verifiedAgainstOriginal:!!entry.hash};
 }catch(e){await fs.rm(root,{recursive:true,force:true});throw e;}
}
