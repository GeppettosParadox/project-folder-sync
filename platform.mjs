import path from 'node:path';
import os from 'node:os';
import fs from 'node:fs/promises';

// Use explicit path implementations so the platform choices can be tested
// on a single host, without writing to any real user configuration.
export function dataDirectories(platform=process.platform,env=process.env,home=os.homedir()){
 const p=platform==='win32'?path.win32:path.posix;
 const oldBase=env.LOCALAPPDATA||p.join(home,'.local','share');
 const legacy=p.join(oldBase,'ProjectSync');
 let base;
 if(platform==='win32')base=env.LOCALAPPDATA||p.join(home,'AppData','Local');
 else if(platform==='darwin')base=p.join(home,'Library','Application Support');
 else base=env.XDG_DATA_HOME&&p.isAbsolute(env.XDG_DATA_HOME)?env.XDG_DATA_HOME:p.join(home,'.local','share');
 return {preferred:p.join(base,'ProjectSync'),legacy};
}
export async function defaultDataDir(){
 const {preferred,legacy}=dataDirectories();
 if(preferred!==legacy){
  // Keep existing installations on their old directory rather than creating a
  // new empty profile. Do not migrate or combine profiles automatically.
  try{if((await fs.stat(legacy)).isDirectory())return legacy;}catch(e){if(e.code!=='ENOENT')throw e;}
 }
 return preferred;
}
export function browserCommand(url,platform=process.platform,env=process.env){
 if(platform==='win32')return ['rundll32.exe',['url.dll,FileProtocolHandler',url]];
 if(platform==='darwin')return ['open',[url]];
 if(platform==='linux'&&(env.DISPLAY||env.WAYLAND_DISPLAY))return ['xdg-open',[url]];
 return null;
}
export function platformInfo(platform=process.platform){
 if(platform==='win32')return {name:'Windows',localExample:'C:\\Development\\Projects',cloudExample:'C:\\CloudStorage\\Projects'};
 if(platform==='darwin')return {name:'macOS',localExample:'/Users/you/Development/Projects',cloudExample:'/Users/you/CloudStorage/Projects'};
 if(platform==='linux')return {name:'Linux',localExample:'/home/you/Development/Projects',cloudExample:'/home/you/CloudStorage/Projects'};
 return {name:'Other OS',localExample:'/path/to/local/projects',cloudExample:'/path/to/cloud/projects'};
}
