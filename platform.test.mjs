import {test} from 'node:test';
import assert from 'node:assert/strict';
import {dataDirectories,browserCommand,platformInfo} from './platform.mjs';
test('OS-specific state locations preserve legacy profiles',()=>{
 assert.deepEqual(dataDirectories('win32',{LOCALAPPDATA:'C:\\Users\\dev\\AppData\\Local'},'C:\\Users\\dev'),{preferred:'C:\\Users\\dev\\AppData\\Local\\ProjectSync',legacy:'C:\\Users\\dev\\AppData\\Local\\ProjectSync'});
 assert.equal(dataDirectories('darwin',{},'/Users/dev').preferred,'/Users/dev/Library/Application Support/ProjectSync');
 assert.equal(dataDirectories('darwin',{},'/Users/dev').legacy,'/Users/dev/.local/share/ProjectSync');
 assert.equal(dataDirectories('linux',{XDG_DATA_HOME:'/data'},'/home/dev').preferred,'/data/ProjectSync');
 assert.equal(dataDirectories('linux',{XDG_DATA_HOME:'relative'},'/home/dev').preferred,'/home/dev/.local/share/ProjectSync');
});
test('browser opening is platform-specific and headless hosts do not open browsers',()=>{
 const url='http://127.0.0.1:1234/#test';
 assert.deepEqual(browserCommand(url,'win32',{}),['rundll32.exe',['url.dll,FileProtocolHandler',url]]);
 assert.deepEqual(browserCommand(url,'darwin',{}),['open',[url]]);
 assert.deepEqual(browserCommand(url,'linux',{DISPLAY:':0'}),['xdg-open',[url]]);
 assert.equal(browserCommand(url,'linux',{}),null);
 assert.equal(browserCommand(url,'freebsd',{}),null);
 assert.match(platformInfo('darwin').cloudExample,/^\/Users\//);
 assert.match(platformInfo('win32').cloudExample,/^C:\\/);
});
