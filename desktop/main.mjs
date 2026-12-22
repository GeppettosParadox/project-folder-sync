import {app,BrowserWindow,Menu,Tray,dialog,screen,nativeImage,session} from 'electron';
import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {randomUUID} from 'node:crypto';
import {startServer} from '../app.mjs';
import {restoreWindow} from './window-state.mjs';

const name='Project Folder Sync';
app.setName(name);
if(process.platform==='win32')app.setAppUserModelId('com.projectfoldersync.desktop');
const iconPath=fileURLToPath(new URL('./assets/icon.png',import.meta.url));
let service,win,tray,windowFile,startup,quitting=false,allowQuit=false,closePrompt=false,saveTimer,saveQueue=Promise.resolve();
const icon=nativeImage.createFromPath(iconPath);
const single=app.requestSingleInstanceLock();

function queueWindowSave(){
  if(!win||win.isDestroyed()||!windowFile)return;
  const state={bounds:win.getNormalBounds(),maximized:win.isMaximized()};
  saveQueue=saveQueue.catch(()=>{}).then(async()=>{
    const tmp=windowFile+'.'+randomUUID()+'.tmp';
    try{await fs.mkdir(path.dirname(windowFile),{recursive:true});await fs.writeFile(tmp,JSON.stringify(state),{flag:'wx'});await fs.rename(tmp,windowFile);}
    finally{await fs.rm(tmp,{force:true});}
  }).catch(e=>console.error('Window preferences were not saved:',e.message));
}
function scheduleSave(){clearTimeout(saveTimer);saveTimer=setTimeout(queueWindowSave,250);}
function showWindow(){
  if(quitting||!win||win.isDestroyed())return;
  if(win.isMinimized())win.restore();
  win.show();win.focus();
}
function setupTray(){
  if(icon.isEmpty())return;
  try{
    tray=new Tray(icon.resize({width:24,height:24}));
    tray.setToolTip(name);
    tray.setContextMenu(Menu.buildFromTemplate([
      {label:'Open Project Folder Sync',click:showWindow},
      {label:'Hide window (keep sync running)',click:()=>win?.hide()},
      {type:'separator'},
      {label:'Quit and stop synchronization',click:()=>app.quit()}
    ]));
    tray.on('double-click',showWindow);
  }catch(e){tray?.destroy();tray=undefined;console.error('System tray unavailable:',e.message);}
}
async function requestClose(event){
  if(allowQuit)return;
  event.preventDefault();
  if(quitting||closePrompt)return;
  closePrompt=true;
  try{
    const buttons=tray?['Keep running in tray','Quit and stop sync','Cancel']:['Quit and stop sync','Cancel'];
    const result=await dialog.showMessageBox(win,{type:'question',title:'Close Project Folder Sync?',message:'What would you like to do?',detail:tray?'Keeping the app in the tray allows active synchronization to continue. Quitting waits for current operations to finish.':'Quitting waits for current operations to finish.',buttons,defaultId:0,cancelId:buttons.length-1,noLink:true});
    if(tray&&result.response===0){queueWindowSave();win.hide();}
    else if(result.response===(tray?1:0))app.quit();
  }finally{closePrompt=false;}
}
async function start(){
  windowFile=path.join(app.getPath('userData'),'window-state.json');
  let saved;
  try{saved=JSON.parse(await fs.readFile(windowFile,'utf8'));}catch(e){if(e.code!=='ENOENT')console.error('Ignoring invalid window preferences:',e.message);}
  if(quitting)return;
  service=await startServer();
  if(quitting)return;
  const allowed=new URL(service.origin);
  const localUrl=value=>{try{const u=new URL(value);return u.origin===allowed.origin&&u.pathname==='/';}catch{return false;}};
  const isolated=session.fromPartition('project-folder-sync');
  // Private, in-memory session; no Node access or generic privileged IPC.
  isolated.setPermissionRequestHandler((_wc,permission,callback,details)=>callback(permission==='clipboard-sanitized-write'&&localUrl(details.requestingUrl||_wc.getURL())));
  isolated.setPermissionCheckHandler((_wc,permission,origin)=>permission==='clipboard-sanitized-write'&&localUrl(origin));
  const state=restoreWindow(saved,screen.getAllDisplays().map(d=>d.workArea),screen.getPrimaryDisplay().workArea);
  win=new BrowserWindow({...state.bounds,minWidth:360,minHeight:300,resizable:true,maximizable:true,minimizable:true,show:false,title:name,backgroundColor:'#080b0f',icon:iconPath,webPreferences:{session:isolated,nodeIntegration:false,contextIsolation:true,sandbox:true,webSecurity:true,webviewTag:false}});
  win.webContents.setWindowOpenHandler(()=>({action:'deny'}));
  win.webContents.on('will-navigate',(e,url)=>{if(!localUrl(url))e.preventDefault();});
  win.webContents.on('will-redirect',(e,url)=>{if(!localUrl(url))e.preventDefault();});
  win.webContents.on('will-attach-webview',e=>e.preventDefault());
  // Block external requests even if a renderer is compromised.
  isolated.webRequest.onBeforeRequest({urls:['<all_urls>']},(details,callback)=>{
    let allowedRequest=false;try{allowedRequest=new URL(details.url).origin===allowed.origin;}catch{}
    callback({cancel:!allowedRequest});
  });
  win.on('close',requestClose);
  for(const event of ['resize','move','maximize','unmaximize'])win.on(event,scheduleSave);
  win.once('ready-to-show',()=>{if(state.maximized)win.maximize();showWindow();});
  // Native menus preserve keyboard shortcuts including Ctrl/Cmd + plus/minus/reset.
  const template=[...(process.platform==='darwin'?[{role:'appMenu'}]:[]),
    {label:'File',submenu:[{label:'Quit and stop sync',accelerator:'CmdOrCtrl+Q',click:()=>app.quit()}]},
    {role:'editMenu'},{label:'View',submenu:[{role:'resetZoom'},{role:'zoomIn'},{role:'zoomOut'},{type:'separator'},{role:'togglefullscreen'}]},
    {role:'windowMenu'}];
  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
  setupTray();
  await win.loadURL(service.origin+'/#'+service.token);
  showWindow();
}
if(!single){app.quit();}
else{
  app.on('second-instance',showWindow);
  app.on('activate',showWindow);
  app.on('window-all-closed',()=>{if(!tray)app.quit();});
  app.on('before-quit',event=>{
    if(allowQuit)return;
    event.preventDefault();
    if(quitting)return;
    quitting=true;clearTimeout(saveTimer);queueWindowSave();
    if(tray)tray.setToolTip('Project Folder Sync — stopping…');
    if(win&&!win.isDestroyed())win.setTitle('Project Folder Sync — stopping…');
    (async()=>{
      try{await startup?.catch(()=>{});await service?.close();await saveQueue;}
      catch(e){console.error('Shutdown error:',e.message);dialog.showErrorBox('Shutdown incomplete','The application could not finish cleanly. Check the existing session or lock before restarting. '+e.message);}
      finally{allowQuit=true;tray?.destroy();app.quit();}
    })();
  });
  startup=app.whenReady().then(start);
  startup.catch(e=>{
    if(!quitting){dialog.showErrorBox('Cannot start Project Folder Sync',e.message);app.quit();}
  });
}
