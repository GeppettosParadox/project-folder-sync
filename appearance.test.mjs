import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {startServer} from './app.mjs';
import {defaultAppearance,validateAppearance} from './appearance.mjs';

test('appearance validates supported values only',()=>{
  assert.deepEqual(validateAppearance(defaultAppearance),defaultAppearance);
  for(const value of [null,[],{}, {...defaultAppearance, theme:'custom'}, {...defaultAppearance,textScale:125}, {...defaultAppearance,accent:'url(test)'}])assert.throws(()=>validateAppearance(value));
});
test('authenticated device appearance persists across local ports without altering sync links',async t=>{
  const root=await fs.mkdtemp(path.join(os.tmpdir(),'pfs-appearance-'));
  let app=await startServer({dataDir:root});
  t.after(async()=>{await app.close();await fs.rm(root,{recursive:true,force:true});});
  const call=async(body,headers={})=>{
    const res=await fetch(app.origin+'/api/appearance',{method:body===undefined?'GET':'POST',headers:{Authorization:'Bearer '+app.token,...(body===undefined?{}:{Origin:app.origin,'Content-Type':'application/json'}),...headers},...(body===undefined?{}:{body:JSON.stringify(body)})});
    return {status:res.status,body:await res.json()};
  };
  assert.equal((await call(undefined,{Authorization:'Bearer wrong'})).status,401);
  assert.deepEqual((await call()).body,defaultAppearance);
  const next={theme:'system',density:'spacious',textScale:'125',accent:'violet'};
  assert.equal((await call(next,{Origin:'https://example.invalid'})).status,403);
  assert.equal((await call({...next,theme:'invalid'})).status,400);
  assert.deepEqual(await call(next),{status:200,body:next});
  assert.deepEqual((await call()).body,next);
  assert.deepEqual(await fs.readdir(root).then(x=>x.sort()),['app.lock','appearance.json']);
  await assert.rejects(startServer({dataDir:root}),{code:'EEXIST',message:/Another instance may be running/});
  await app.close();app=await startServer({dataDir:root});
  assert.deepEqual((await call()).body,next);
  assert.deepEqual((await call(defaultAppearance)).body,defaultAppearance);
});
