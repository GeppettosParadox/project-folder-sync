import fs from 'node:fs/promises';
import path from 'node:path';
import {exclusionGroups,matchesRule} from './web/exclusions.mjs';
const MAX_ENTRIES=100000;
const MAX_DEPTH=100;
const categories=new Map(exclusionGroups.flatMap(g=>g.rules.map(rule=>[rule.id,g.label])));
function groupFor(name,isDir,c){
 const n=name.toLowerCase();
 if(n.startsWith('.project-sync-tmp-'))return 'Internal temporary';
 if(isDir&&c.excludeDirectories.includes(n)||c.excludeFiles.includes(n))return 'Custom exclusions';
 const rule=c.rules.find(r=>matchesRule(r,n,isDir));
 return rule?categories.get(rule.id)??'Other exclusions':null;
}
async function measure(root,c,maxEntries){
 const result={includedBytes:0,excludedBytes:0,includedFiles:0,excludedFiles:0,scannedEntries:0,skippedLinks:0,skippedOther:0,errors:0,limited:false,groups:{}};
 const sum=(key,st)=>{const bucket=result.groups[key]??={bytes:0,files:0};bucket.bytes+=st.size;bucket.files++;};
 const top=await fs.lstat(root);
 if(!top.isDirectory()||top.isSymbolicLink()||await fs.realpath(root)!==root)throw Error('Storage root unavailable or changed.');
 async function walk(dir,inherited=null,depth=0){
   if(result.scannedEntries>=maxEntries||depth>MAX_DEPTH){result.limited=true;return;}
   let entries;
   try{entries=await fs.readdir(dir,{withFileTypes:true});}
   catch{result.errors++;return;}
   for(const e of entries){
     if(result.scannedEntries>=maxEntries){result.limited=true;return;}
     result.scannedEntries++;
     const full=path.join(dir,e.name);
     // Never follow links, including ones inside excluded dependency trees.
     let st;try{st=await fs.lstat(full);}catch{result.errors++;continue;}
     if(st.isSymbolicLink()){result.skippedLinks++;continue;}
     if(e.name.toLowerCase().startsWith('.project-sync-tmp-'))continue;
     const group=inherited||groupFor(e.name,st.isDirectory(),c);
     if(group==='Internal temporary')continue;
     if(st.isDirectory()){
       try{if(await fs.realpath(full)!==full){result.skippedLinks++;continue;}}
       catch{result.errors++;continue;}
       await walk(full,group,depth+1);
     }else if(st.isFile()){
       if(group){result.excludedBytes+=st.size;result.excludedFiles++;sum(group,st);}
       else{result.includedBytes+=st.size;result.includedFiles++;}
     }else result.skippedOther++;
   }
 }
 await walk(root);
 result.totalBytes=result.includedBytes+result.excludedBytes;
 result.partial=!!(result.limited||result.errors||result.skippedLinks||result.skippedOther);
 return result;
}
export async function analyzeStorage(c,{maxEntries=MAX_ENTRIES}={}){
 const local=await measure(c.local,c,maxEntries),cloud=await measure(c.drive,c,maxEntries);
 return {measuredAt:new Date().toISOString(),local,cloud,maxEntries,unit:'logical file bytes'};
}
