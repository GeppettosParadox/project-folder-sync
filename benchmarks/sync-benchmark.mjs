/**
 * Project Folder Sync v0.11 engine benchmark.
 * Run from the repository after placing this file in benchmarks/:
 *   node benchmarks/sync-benchmark.mjs > benchmarks/latest.json
 * Optional: PFS_SOURCE_DIR=/path/to/source node benchmarks/sync-benchmark.mjs
 * Uses disposable OS temp folders only; never touches a saved project.
 */
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {performance} from 'node:perf_hooks';
import assert from 'node:assert/strict';
const dir=process.env.PFS_SOURCE_DIR?path.resolve(process.env.PFS_SOURCE_DIR):path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const {loadConfig,loadState,runPass}=await import(pathToFileURL(path.join(dir,'sync.mjs')).href);
const {analyzeStorage}=await import(pathToFileURL(path.join(dir,'analytics.mjs')).href);
const {version}=JSON.parse(await fs.readFile(path.join(dir,'package.json'),'utf8'));
const scenarios=[
 {name:'small-source',files:100,bytesPerFile:4096,excludedFiles:200,excludedBytesPerFile:8192},
 {name:'medium-source',files:500,bytesPerFile:4096,excludedFiles:200,excludedBytesPerFile:8192},
 {name:'large-assets',files:8,bytesPerFile:2*1024*1024,excludedFiles:200,excludedBytesPerFile:8192}
];
const iterations=3, rows=[];
const noop=()=>{};
async function timed(name,fn,record){
 const start=performance.now();const result=await fn();record[name]=+(performance.now()-start).toFixed(3);return result;
}
const root=await fs.mkdtemp(path.join(os.tmpdir(),'pfs-benchmark-'));
try{
 for(const s of scenarios)for(let iteration=1;iteration<=iterations;iteration++){
  const trial=path.join(root,s.name+'-'+iteration),local=path.join(trial,'local'),drive=path.join(trial,'cloud'),configDir=path.join(trial,'config');
  await Promise.all([fs.mkdir(local,{recursive:true}),fs.mkdir(drive,{recursive:true}),fs.mkdir(configDir,{recursive:true})]);
  await fs.mkdir(path.join(local,'node_modules'));
  const name=i=>'file-'+String(i).padStart(5,'0')+'.bin';
  for(let i=0;i<s.files;i++){const b=Buffer.alloc(s.bytesPerFile,i%251);b.writeUInt32LE(i);await fs.writeFile(path.join(local,name(i)),b);}
  for(let i=0;i<s.excludedFiles;i++)await fs.writeFile(path.join(local,'node_modules',name(i)),Buffer.alloc(s.excludedBytesPerFile,42));
  const configFile=path.join(configDir,'config.json');
  await fs.writeFile(configFile,JSON.stringify({local,drive,localMode:'mirror',driveMode:'mirror',builtInExclusions:['node-modules'],intervalSeconds:10,detectRenames:true,allowRemovals:false}));
  const c=await loadConfig(configFile);await fs.mkdir(c.stateDir);
  const times={},state=await loadState(c);
  const first=await timed('previewMs',()=>runPass(c,state,false,noop),times);
  assert.equal(first.counts['to-drive'],s.files);assert.equal((await fs.readdir(drive)).length,0);
  const initial=await timed('initialApplyMs',()=>runPass(c,state,true,noop,first.plan.fingerprint),times);
  assert.equal(initial.state.size,s.files);
  await assert.rejects(fs.stat(path.join(drive,'node_modules')),{code:'ENOENT'});
  const same=await timed('unchangedPreviewMs',()=>runPass(c,initial.state,false,noop),times);assert.equal(same.counts.equal,s.files);
  const changed=Math.max(1,Math.floor(s.files/10));
  for(let i=0;i<changed;i++){
    const b=Buffer.alloc(s.bytesPerFile,253);b.writeUInt32LE(i);
    await fs.writeFile(path.join(i%2===0?local:drive,name(i)),b);
  }
  const delta=await timed('deltaPreviewMs',()=>runPass(c,initial.state,false,noop),times);
  assert.equal(delta.counts['to-local']+delta.counts['to-drive'],changed);
  const applied=await timed('deltaApplyMs',()=>runPass(c,initial.state,true,noop,delta.plan.fingerprint),times);
  assert.equal(applied.state.size,s.files);
  assert.equal((await fs.readdir(path.join(c.stateDir,'backup-index'))).length,changed);
  const stats=await timed('analyticsMs',()=>analyzeStorage(c),times);
  assert.equal(stats.local.excludedBytes,s.excludedFiles*s.excludedBytesPerFile);assert.equal(stats.cloud.excludedBytes,0);assert.equal(stats.local.includedBytes,s.files*s.bytesPerFile);
  const verify=await runPass(c,await loadState(c),false,noop);assert.equal(verify.counts.equal,s.files);
  rows.push({scenario:s.name,iteration,files:s.files,bytesPerFile:s.bytesPerFile,excludedFiles:s.excludedFiles,excludedBytes:s.excludedFiles*s.excludedBytesPerFile,changedFiles:changed,...times});
  await fs.rm(trial,{recursive:true,force:true});
 }
 const read=async p=>{try{return (await fs.readFile(p,'utf8')).trim();}catch{return null;}};
 const result={version,measuredAt:new Date().toISOString(),host:{platform:process.platform,arch:process.arch,node:process.version,osRelease:os.release(),cpu:os.cpus()[0]?.model,logicalCpus:os.cpus().length,totalMemoryBytes:os.totalmem(),cpuQuota:await read('/sys/fs/cgroup/cpu.max'),memoryLimit:await read('/sys/fs/cgroup/memory.max'),temporaryDirectory:os.tmpdir()},iterations,method:'Wall clock around direct engine calls; fixture setup, independent verification and cleanup excluded. Apply includes full re-scan, copying and state saves; delta includes verified backups. No HTTP, UI, cloud client or persistent journal.',rows};
 console.log(JSON.stringify(result,null,2));
}finally{await fs.rm(root,{recursive:true,force:true});}
