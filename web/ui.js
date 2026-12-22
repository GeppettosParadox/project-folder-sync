import {exclusionGroups,exclusionRules,normalizeExclusions,recommendedExclusions} from './exclusions.mjs';
const $=id=>document.getElementById(id);
const fragment=location.hash.slice(1);
if(/^[a-f0-9]{64}$/.test(fragment)){sessionStorage.setItem('projectSyncToken',fragment);history.replaceState(null,'',location.pathname);}
const token=sessionStorage.getItem('projectSyncToken')||'';
let pairs=[],editing=null,refreshing=false,snapshot='',actionInFlight=false;
function el(tag,cls,text){const x=document.createElement(tag);if(cls)x.className=cls;if(text!==undefined)x.textContent=text;return x;}
function button(text,fn,primary=false,disabled=false){const b=el('button',primary?'primary':'secondary',text);b.type='button';b.disabled=disabled;b.addEventListener('click',fn);return b;}
async function request(route,body){
  const res=await fetch('/api/'+route,{method:body===undefined?'GET':'POST',headers:{Authorization:'Bearer '+token,...(body===undefined?{}:{'Content-Type':'application/json'})},...(body===undefined?{}:{body:JSON.stringify(body)})});
  const result=await res.json();if(!res.ok)throw Error(result.error||'Request failed');return result;
}
function notify(message){$('notice').textContent=message;$('notice').hidden=!message;}
function metric(label,n,warn=false){const x=el('div','metric'+(warn?' warn':''));x.append(el('span','',label),el('strong','',n));return x;}
function endpoint(label,p,mode){const x=el('div','endpoint'),head=el('div','endpoint-top');head.append(el('span','',label),el('span','badge '+(mode==='mirror'?'mirror':'stream'),mode==='mirror'?'Mirror':'Stream'));x.append(head,el('div','path',p));return x;}
function reviewCount(p){const c=p.counts||{};return (c.conflict||0)+(c.missing||0)+(c.blocked||0)+(c.rename||0)+(c.remove||0);}
function stateLabel(p){return {idle:p.error?'Needs attention':p.previewed?'Ready':'Not previewed',watching:'Watching',syncing:'Syncing',previewing:'Previewing',stopping:'Stopping',analyzing:'Measuring storage'}[p.status]||p.status;}
function activityFeed(projects){
  const target=$('workspace-activity');target.replaceChildren();
  const events=projects.flatMap(p=>p.events.map(e=>({...e,project:p}))).sort((a,b)=>new Date(b.time)-new Date(a.time)).slice(0,12);
  if(!events.length){target.append(el('p','activity-empty muted','No recent activity. Preview a linked project to get started.'));return;}
  for(const e of events){
    const item=el('div','activity-item'),body=el('div','activity-body');
    const kind={error:'danger',review:'warn',change:'good',info:'transfer'}[e.kind]||'transfer';
    const icon=el('span','activity-icon '+kind,kind==='danger'||kind==='warn'?'!':kind==='good'?'✓':'⇄');icon.setAttribute('aria-hidden','true');
    const time=el('time','activity-time',new Date(e.time).toLocaleString());time.dateTime=new Date(e.time).toISOString();
    body.append(time,el('p','activity-message',e.message),el('span','activity-project',e.project.name));
    item.append(icon,body);target.append(item);
  }
}
function render(){
  const active=pairs.filter(p=>!p.archived),archived=pairs.filter(p=>p.archived);
  $('total').textContent=active.length;$('active').textContent=active.filter(p=>p.status!=='idle').length;$('review').textContent=active.reduce((n,p)=>n+reviewCount(p),0);
  $('review').classList.toggle('attention',active.some(p=>reviewCount(p)>0));
  $('active').classList.toggle('running',active.some(p=>p.status!=='idle'));
  activityFeed(active);
  const query=$('project-search').value.trim().toLowerCase(),visible=active.filter(p=>[p.name,p.local,p.drive].some(v=>v.toLowerCase().includes(query)));
  const list=$('list');const expanded=new Set([...list.querySelectorAll('details[open]')].map(d=>d.dataset.id));
  const focus=document.activeElement;const focusId=focus?.dataset?.focus;
  list.replaceChildren();
  if(!active.length){const x=el('div','empty');x.append(el('span','folder-icon','⇄'),el('h2','','No linked projects'),el('p','muted','Connect a local project folder with a cloud drive folder.'),button('Link your first project',()=>openEditor(),true));list.append(x);}
  if(active.length&&!visible.length)list.append(el('p','empty muted','No projects match your search.'));
  for(const p of visible){
    const busy=p.status!=='idle', unavailable=p.localMode==='stream'||(p.driveMode==='stream'&&!p.allowHydration);
    const card=el('article','project'),head=el('div','project-head'),name=el('div','project-title');
    name.append(el('div','folder-icon','▤'),el('h3','',p.name));
    head.append(name,el('span','badge '+(p.error?'danger':reviewCount(p)||unavailable?'warn':busy?'transfer':p.previewed?'good':''),unavailable?'Setup required':stateLabel(p)));card.append(head);
    const pair=el('div','pair');pair.append(endpoint('Local workspace',p.local,p.localMode),el('span','arrow','⇄'),endpoint('Cloud drive folder',p.drive,p.driveMode));card.append(pair);
    const c=p.counts||{},counts=el('div','counts');counts.append(metric('Matching',c.equal??'—'),metric('To local',c['to-local']??'—'),metric('To cloud',c['to-drive']??'—'),metric('Need review',p.counts?reviewCount(p):'—',reviewCount(p)>0));card.append(counts);
    const info=p.localMode==='stream'?'Local streaming is not implemented. Select Mirror to sync.':p.driveMode==='stream'&&!p.allowHydration?'Acknowledge potential cloud downloads in Settings.':p.last?'Last completed pass: '+new Date(p.last).toLocaleString()+(p.previewed?' · Review plan before apply':''):'Run a preview before applying any changes.';
    card.append(el('p','statusline',info));
    if(p.error)card.append(el('p','errorbox',p.error));
    if(p.journalError)card.append(el('p','errorbox',p.journalError));
    if(p.events.length){const d=el('details');d.dataset.id=p.id;d.open=expanded.has(p.id);d.append(el('summary','','Recent activity ('+p.events.length+')'));const log=el('div','log');for(const e of p.events.slice().reverse()){const row=el('div','log-entry');row.append(el('time','',new Date(e.time).toLocaleTimeString()),el('span','',e.message));log.append(row);}d.append(log);card.append(d);}
    const row=el('div','project-actions');
    const controls=[button('Preview',()=>act(p,'start',{kind:'preview'}),false,busy||unavailable),button('Sync once',()=>approveApply(p,'once'),false,busy||unavailable||!p.previewed),button('Start watching',()=>approveApply(p,'watch'),true,busy||unavailable||!p.previewed),button('Stop',()=>act(p,'stop',{}),false,!busy||p.status==='stopping'||p.status==='analyzing'),button('Settings',()=>openEditor(p),false,busy),button('Archive',()=>archivePair(p),false,busy),button('Review files',()=>openReview(p),false,!p.reviewId),button('Activity & recovery',()=>openLibrary(p),false,false),button('Storage analytics',()=>openAnalytics(p),false,busy||p.localMode==='stream')];
    controls.forEach((b,i)=>{if(i===5)b.classList.add('archive-action');b.dataset.focus=p.id+'-'+i;row.append(b);});card.append(row);list.append(card);
  }
  $('archive-count').textContent=archived.length;$('archive').hidden=!archived.length;$('archived').replaceChildren();
  for(const p of archived){const x=el('div','archived-item');x.append(el('strong','',p.name),el('span','',p.local+' ⇄ '+p.drive),button('Activity & recovery',()=>openLibrary(p)));$('archived').append(x);}
  if(focusId){[...list.querySelectorAll('button')].find(b=>b.dataset.focus===focusId)?.focus({preventScroll:true});}
}
async function refresh(){
  if(refreshing)return;refreshing=true;
  try{
    const result=await request('pairs');
    if(result.platform){$('local').placeholder=result.platform.localExample;$('drive').placeholder=result.platform.cloudExample;}
    $('connection').classList.add('online');$('connection').lastChild.textContent='Local service connected';
    const newSnapshot=JSON.stringify(result.pairs);if(newSnapshot!==snapshot){pairs=result.pairs;snapshot=newSnapshot;render();}
  }catch(e){$('connection').classList.remove('online');$('connection').lastChild.textContent='Disconnected';notify(e.message);}
  finally{refreshing=false;}
}
async function act(p,action,body){
  if(actionInFlight)return;actionInFlight=true;
  try{await request('pairs/'+p.id+'/'+action,body);notify('');await refresh();}
  catch(e){notify(e.message);await refresh();}
  finally{actionInFlight=false;}
}
function ask(title,message,label){
  const d=$('confirm');$('confirm-title').textContent=title;$('confirm-text').textContent=message;$('confirm-button').textContent=label;
  return new Promise(resolve=>{d.addEventListener('close',()=>resolve(d.returnValue==='confirm'),{once:true});d.returnValue='cancel';d.showModal();});
}
async function approveApply(p,kind){
  if(await ask(kind==='once'?'Apply synchronization?':'Start continuous synchronization?',kind==='once'?'The reviewed plan will be checked against current file hashes before copying. If files changed, apply stops and requires a new preview. Conflicts and path changes requiring review are preserved.':'The initial pass will be checked against the reviewed plan. Later passes automatically sync safe one-sided changes. Conflicts and path changes requiring review are preserved.','Apply'))await act(p,'start',{kind,planId:p.previewId});
}
let reviewProject=null,reviewPage=1,reviewRequest=0;
const reviewColors={'to-local':'stream','to-drive':'transfer',conflict:'conflict',missing:'warn',blocked:'danger',rename:'rename',remove:'danger'};
const actionLabels={'to-local':'Copy to local','to-drive':'Copy to cloud',conflict:'Conflict',missing:'Missing',blocked:'Blocked',rename:'Possible rename',remove:'Removal candidate'};
function openReview(p){
  reviewProject=p;reviewPage=1;$('review-filter').value='all';$('review-search').value='';$('review-title').textContent=p.name+' · File review';$('review-dialog').showModal();loadReview();
}
async function loadReview(){
  const p=reviewProject;if(!p)return;
  const seq=++reviewRequest;
  $('review-error').textContent='';$('review-apply').disabled=true;
  $('review-prev').disabled=true;$('review-next').disabled=true;$('review-rows').replaceChildren(el('p','muted','Loading…'));
  try{
    const query=new URLSearchParams({filter:$('review-filter').value,q:$('review-search').value,page:String(reviewPage)});
    const result=await request('pairs/'+p.id+'/review?'+query);
    if(seq!==reviewRequest)return;
    const applicable=result.actionable&&result.id===p.previewId;
    $('review-subtitle').textContent=applicable?'Preview · no project files have been copied':'Last observed plan · run Preview for current actions';
    $('review-summary').textContent=result.total+' matching changes · '+result.counts.conflict+' conflicts · '+result.counts.missing+' missing · '+result.counts.blocked+' blocked · '+(result.counts.rename||0)+' renames · '+(result.counts.remove||0)+' removals';
    const rows=$('review-rows');rows.replaceChildren();
    if(!result.rows.length)rows.append(el('p','muted','No matching changes.'));
    for(const r of result.rows){
      const x=el('article','review-row'),top=el('div','review-row-top');
      top.append(el('span','review-path',r.rel),el('span','badge '+reviewColors[r.action],actionLabels[r.action]));x.append(top);
      if(r.reason)x.append(el('p','muted small',r.reason));
      if(r.newRel)x.append(el('p','review-path','→ '+r.newRel));
      if(r.side)x.append(el('p','muted small','Affected side: '+r.side));
      const hashes=el('div','review-hashes');
      for(const [name,hash] of [['Local',r.local],['Cloud',r.drive],['Baseline',r.base]]){const cell=el('div','');cell.append(el('span','muted small',name),el('code','',hash?hash.slice(0,12):'—'));if(hash)cell.title=hash;hashes.append(cell);}
      x.append(hashes);
      if(r.action==='conflict'&&applicable){const actions=el('div','review-resolve');actions.append(button('Compare versions',()=>openCompare(p,r,result.id),true),button('Keep local',()=>resolveRow(p,r,'local',result.id)),button('Keep cloud',()=>resolveRow(p,r,'cloud',result.id)));x.append(actions);}
      if(applicable&&['rename','remove'].includes(r.action)){const actions=el('div','review-resolve');actions.append(button(r.action==='rename'?'Approve rename':'Remove to recovery',()=>approvePathChange(p,r,result.id)));x.append(actions);}
      rows.append(x);
    }
    $('review-prev').disabled=reviewPage<=1;$('review-next').disabled=reviewPage*100>=result.total;
    $('review-page').textContent='Page '+reviewPage+' of '+Math.max(1,Math.ceil(result.total/100));$('review-apply').disabled=!applicable;
  }catch(e){if(seq===reviewRequest){$('review-rows').replaceChildren();$('review-error').textContent=e.message;}}
}
let comparison=null,comparisonContext=null,comparisonRequest=0;
async function openCompare(p,r,planId){
  comparison=null;comparisonContext={p,r,planId};
  const seq=++comparisonRequest;
  $('compare-title').textContent=r.rel;$('compare-summary').textContent='Reading reviewed versions…';$('compare-error').textContent='';
  $('compare-rows').replaceChildren();$('compare-changes').checked=false;$('compare-local').disabled=true;$('compare-cloud').disabled=true;
  $('compare-dialog').showModal();
  try{
    const query=new URLSearchParams({rel:r.rel,planId});
    const result=await request('pairs/'+p.id+'/compare?'+query);
    if(seq!==comparisonRequest)return;
    comparison=result;renderCompare();
    // Binary/large files still permit the already-reviewed explicit version
    // choice, but do not display a misleading text diff.
    $('compare-local').disabled=false;$('compare-cloud').disabled=false;
  }catch(e){if(seq===comparisonRequest){$('compare-error').textContent=e.message;$('compare-summary').textContent='Comparison unavailable';}}
}
function renderCompare(){
  const r=comparison;if(!r)return;
  const box=$('compare-rows');box.replaceChildren();
  if(!r.supported){$('compare-summary').textContent=r.reason;return;}
  $('compare-summary').textContent=r.counts.changed+' changed · '+r.counts.localOnly+' local-only · '+r.counts.cloudOnly+' cloud-only · '+r.counts.equal+' matching';
  const heading=el('div','diff-line diff-heading');heading.append(el('strong','','Local'),el('strong','','Cloud'));box.append(heading);
  for(const row of r.rows){
    if($('compare-changes').checked&&row.kind==='equal')continue;
    const line=el('div','diff-line diff-'+row.kind);
    for(const side of ['local','cloud']){
      const value=row[side],cell=el('div','diff-cell'+(!value?' diff-empty':''));
      if(value){cell.append(el('span','line-number',String(value.num)),el('code','diff-code',value.text));if(row.kind!=='equal')cell.append(el('span','line-ending',value.eol==='none'?'EOF':value.eol));}
      else cell.append(el('span','line-number','—'));
      line.append(cell);
    }
    box.append(line);
  }
}
$('compare-close').addEventListener('click',()=>{$('compare-dialog').close();comparisonRequest++;});
$('compare-changes').addEventListener('change',renderCompare);
function chooseCompared(winner){
  const ctx=comparisonContext;if(!ctx)return;
  $('compare-dialog').close();resolveRow(ctx.p,ctx.r,winner,ctx.planId);
}
$('compare-local').addEventListener('click',()=>chooseCompared('local'));
$('compare-cloud').addEventListener('click',()=>chooseCompared('cloud'));
let analyticsProject=null,analyticsRunning=false;
function openAnalytics(p){
 if(analyticsRunning){notify('A storage measurement is already running.');return;}
 analyticsProject=p;$('analytics-title').textContent=p.name;$('analytics-info').textContent='Run a metadata scan to measure both folders.';
 $('analytics-error').textContent='';$('analytics-results').replaceChildren();$('analytics-scan').disabled=analyticsRunning;$('analytics-dialog').showModal();
}
function renderAnalytics(result){
 const box=$('analytics-results');box.replaceChildren();
 for(const [title,data] of [['Local workspace',result.local],['Cloud drive folder',result.cloud]]){
   const section=el('section','analytics-card'),head=el('div','review-row-top');
   head.append(el('h3','',title),el('span','badge '+(data.partial?'warn':'good'),data.partial?'Partial scan':'Scan complete'));section.append(head);
   const figures=el('div','analytics-figures');
   for(const [name,bytes,count] of [['Included',data.includedBytes,data.includedFiles],['Excluded',data.excludedBytes,data.excludedFiles]]){
     const f=el('div','');f.append(el('span','muted small',name),el('strong','',formatBytes(bytes)),el('span','muted small',count.toLocaleString()+' files'));figures.append(f);
   }
   section.append(figures);
   const pct=data.totalBytes?data.excludedBytes/data.totalBytes*100:0;
   const bar=el('progress','storage-meter');bar.max=100;bar.value=pct;bar.setAttribute('aria-label','Excluded share of measured logical bytes');section.append(bar,el('p','muted small',pct.toFixed(1)+'% of measured bytes excluded'));
   const groups=Object.entries(data.groups).sort((a,b)=>b[1].bytes-a[1].bytes);
   for(const [name,value] of groups){const item=el('div','analytics-group');item.append(el('span','',name),el('span','',formatBytes(value.bytes)+' · '+value.files+' files'));section.append(item);}
   if(data.partial)section.append(el('p','warning',data.skippedLinks+' links skipped · '+data.skippedOther+' special entries · '+data.errors+' read errors'+(data.limited?' · scan limit reached':'')));
   if(title==='Cloud drive folder'&&data.excludedFiles)section.append(el('p','muted small','Excluded files already present in the cloud folder are retained; they are not deleted by Project Folder Sync.'));
   box.append(section);
 }
}
$('analytics-close').addEventListener('click',()=>$('analytics-dialog').close());
$('analytics-scan').addEventListener('click',async()=>{
 if(analyticsRunning||!analyticsProject)return;
 analyticsRunning=true;$('analytics-scan').disabled=true;$('analytics-error').textContent='';$('analytics-info').textContent='Measuring file metadata…';$('analytics-results').replaceChildren();
 const p=analyticsProject;
 try{const result=await request('pairs/'+p.id+'/analytics');$('analytics-info').textContent='Measured '+new Date(result.measuredAt).toLocaleString()+' · logical file bytes';renderAnalytics(result);}
 catch(e){$('analytics-error').textContent=e.message;$('analytics-info').textContent='Measurement unavailable.';}
 finally{analyticsRunning=false;$('analytics-scan').disabled=false;await refresh();}
});
async function approvePathChange(p,r,planId){
 const message=r.action==='rename'?'Copy the renamed version to '+r.side+' at '+r.newRel+', then back up and remove the old path '+r.rel+'?':'Back up and remove '+r.rel+' from the '+r.side+' folder?';
 const extra=' The backup remains in local recovery storage. If this is a cloud-connected folder, its client may propagate the path change to other devices. A new preview is required afterward.';
 if(!await ask(r.action==='rename'?'Approve file rename?':'Approve recoverable removal?',message+extra,r.action==='rename'?'Approve rename':'Remove to recovery'))return;
 $('review-dialog').close();await act(p,'path-change',{planId,rel:r.rel,action:r.action});
}
async function resolveRow(p,r,winner,planId){
  if(!await ask('Resolve conflict?', 'Use the '+winner+' version of '+r.rel+' for both folders? The replaced version will be backed up. The preview must still match current files.','Resolve'))return;
  $('review-dialog').close();await act(p,'resolve',{planId,rel:r.rel,winner});
}
$('review-close').addEventListener('click',()=>$('review-dialog').close());
$('review-filter').addEventListener('change',()=>{reviewPage=1;loadReview();});
$('review-search').addEventListener('input',()=>{reviewPage=1;loadReview();});
$('review-prev').addEventListener('click',()=>{reviewPage--;loadReview();});
$('review-next').addEventListener('click',()=>{reviewPage++;loadReview();});
$('review-apply').addEventListener('click',()=>{const p=reviewProject;$('review-dialog').close();if(p)approveApply(p,'once');});
let libraryProject=null,libraryKind='history',libraryPage=1,libraryRequest=0;
function openLibrary(p){
  libraryProject=p;$('library-title').textContent=p.name+' · Activity & recovery';
  $('library-search').value='';$('library-result').hidden=true;
  $('library-dialog').showModal();selectLibrary('history');
}
function selectLibrary(kind){
  libraryKind=kind;libraryPage=1;
  $('history-tab').setAttribute('aria-pressed',String(kind==='history'));
  $('backups-tab').setAttribute('aria-pressed',String(kind==='backups'));
  $('library-subtitle').textContent=kind==='history'?'Recent persisted activity, retained in a bounded local journal.':'Recover verified copies into a separate folder without overwriting synced files.';
  $('library-filter').replaceChildren();
  const options=kind==='history'?[['all','All events'],['change','File changes'],['review','Needs review'],['error','Errors'],['info','Other activity']]:[['all','All versions'],['local','Local versions'],['cloud','Cloud versions'],['unknown','Older backups']];
  for(const [value,label] of options){const o=el('option','',label);o.value=value;$('library-filter').append(o);}
  loadLibrary();
}
function formatBytes(bytes){const units=['B','KiB','MiB','GiB','TiB'];let i=0;while(bytes>=1024&&i<units.length-1){bytes/=1024;i++;}return (i?bytes.toFixed(1):bytes)+' '+units[i];}
async function loadLibrary(){
  const p=libraryProject;if(!p)return;
  const seq=++libraryRequest,kind=libraryKind;
  $('library-error').textContent='';$('library-warning').hidden=true;$('library-prev').disabled=true;$('library-next').disabled=true;
  $('library-rows').replaceChildren(el('p','muted','Loading…'));
  try{
    const query=new URLSearchParams({page:String(libraryPage),q:$('library-search').value,[kind==='history'?'kind':'side']:$('library-filter').value});
    const result=await request('pairs/'+p.id+'/'+kind+'?'+query);
    if(seq!==libraryRequest)return;
    $('library-summary').textContent=result.total+(kind==='history'?' events':' recovery versions');
    const rows=$('library-rows');rows.replaceChildren();
    if(!result.rows.length)rows.append(el('p','muted',kind==='history'?'No matching activity.':'No matching backups.'));
    for(const r of result.rows){
      const x=el('article','review-row'),top=el('div','review-row-top');
      if(kind==='history'){
        top.append(el('span','review-path',r.message),el('span','badge '+(r.kind==='error'?'danger':r.kind==='review'?'warn':r.kind==='change'?'good':''),r.kind));
        x.append(top,el('time','muted small',new Date(r.time).toLocaleString()));
      }else{
        top.append(el('span','review-path',r.rel),el('span','badge '+(r.legacy?'warn':'good'),r.legacy?'Legacy backup':r.side==='local'?'Local version':'Cloud version'));
        x.append(top,el('div','muted small',new Date(r.time).toLocaleString()+' · '+formatBytes(r.bytes)+' · '+(r.reason==='removal'?'Removed file':r.reason==='rename'?'Old renamed path':r.reason==='overwrite'?'Replaced version':'Legacy version')),el('div','muted small',r.hash?'Recorded SHA-256: '+r.hash.slice(0,16)+'…':'No original checksum recorded'));
        const actions=el('div','review-resolve');
        actions.append(button('Recover copy',()=>recoverVersion(p,r),false,false));x.append(actions);
      }
      rows.append(x);
    }
    if(result.warningCount){$('library-warning').hidden=false;$('library-warning').textContent=result.warningCount+' backup(s) could not be indexed. '+(result.warnings?.[0]?.message||'');}
    $('library-prev').disabled=libraryPage<=1;$('library-next').disabled=libraryPage*100>=result.total;
    $('library-page').textContent='Page '+libraryPage+' of '+Math.max(1,Math.ceil(result.total/100));
  }catch(e){if(seq===libraryRequest){$('library-rows').replaceChildren();$('library-error').textContent=e.message;}}
}
async function recoverVersion(p,r){
  if(!await ask('Recover a separate copy?','Create a new copy of '+r.rel+' in the application recovery folder. Neither linked folder will be modified.'+(r.legacy?' This older backup has no recorded original hash.':'') ,'Recover'))return;
  if(actionInFlight)return;actionInFlight=true;
  try{
    const result=await request('pairs/'+p.id+'/recover',{backupId:r.id});
    $('library-result').hidden=false;$('library-result').replaceChildren(el('strong','','Recovered copy saved'),el('p','review-path',result.path),el('p','muted small',result.verifiedAgainstOriginal?'Verified against recorded SHA-256.':'Copied and verified against the current legacy backup; original integrity is unknown.'),button('Copy path',async()=>{try{await navigator.clipboard.writeText(result.path);}catch(e){$('library-error').textContent='Clipboard unavailable. Select and copy the displayed path.';}}));
    await refresh();await loadLibrary();
  }catch(e){$('library-error').textContent=e.message;}
  finally{actionInFlight=false;}
}
$('library-close').addEventListener('click',()=>$('library-dialog').close());
$('history-tab').addEventListener('click',()=>selectLibrary('history'));
$('backups-tab').addEventListener('click',()=>selectLibrary('backups'));
$('library-filter').addEventListener('change',()=>{libraryPage=1;loadLibrary();});
$('library-search').addEventListener('input',()=>{libraryPage=1;loadLibrary();});
$('library-prev').addEventListener('click',()=>{libraryPage--;loadLibrary();});
$('library-next').addEventListener('click',()=>{libraryPage++;loadLibrary();});
async function archivePair(p){
  if(await ask('Archive this link?','This stops managing the folder pair and preserves its configuration, baseline and backups. No project files are deleted. To change folder paths, create a new link after reviewing both copies.','Archive'))await act(p,'archive',{});
}
function modeUpdate(){
  const local=document.querySelector('[name=localMode]:checked').value,drive=document.querySelector('[name=driveMode]:checked').value;
  $('hydration').hidden=drive!=='stream';
  $('mode-warning').hidden=false;
  $('mode-warning').textContent=local==='stream'?'True local streaming needs an operating-system-specific file provider and is not available yet. This link may be saved, but syncing is disabled.':drive==='stream'?'Configure on-demand access in your cloud storage client first. This app does not change provider settings. A full scan may download included files.':'Configure local/offline availability in your cloud storage client first. This app does not change provider settings.';
}
const ruleInputs=new Map(),groupInputs=new Map();
function updateExclusionSummary(){
  const selected=new Set([...ruleInputs].filter(([,input])=>input.checked).map(([id])=>id));
  $('exclusion-count').textContent=selected.size+' / '+exclusionRules.length+' excluded';
  for(const group of exclusionGroups){
    const {input,count}=groupInputs.get(group.id);
    const n=group.rules.filter(r=>selected.has(r.id)).length;
    input.checked=n===group.rules.length;
    input.indeterminate=n>0&&n<group.rules.length;
    count.textContent=n+' of '+group.rules.length+' excluded';
  }
  $('secret-warning').hidden=!exclusionGroups.find(g=>g.id==='secrets').rules.some(r=>r.recommended&&!selected.has(r.id));
}
function setExclusions(ids){
  const selected=new Set(ids);for(const [id,input] of ruleInputs)input.checked=selected.has(id);
  updateExclusionSummary();
}
function buildExclusionGroups(){
  for(const group of exclusionGroups){
    const section=el('details','exclusion-group');section.open=group.id==='dependencies';
    const summary=el('summary','group-summary'),title=el('span','',group.label),count=el('span','group-count');
    summary.append(title,count);section.append(summary);
    const all=el('label','rule-all'),input=el('input');input.type='checkbox';
    input.setAttribute('aria-label','Exclude all '+group.label.toLowerCase());
    all.append(input,el('span','','Exclude all in '+group.label.toLowerCase()));section.append(all);
    const grid=el('div','rule-grid');
    for(const rule of group.rules){
      const label=el('label','rule-choice'),box=el('input');box.type='checkbox';box.dataset.rule=rule.id;
      label.append(box,el('span','rule-name',rule.label));grid.append(label);
      ruleInputs.set(rule.id,box);box.addEventListener('change',updateExclusionSummary);
    }
    section.append(grid);$('exclusion-groups').append(section);groupInputs.set(group.id,{input,count});
    input.addEventListener('change',()=>{for(const rule of group.rules)ruleInputs.get(rule.id).checked=input.checked;updateExclusionSummary();});
  }
  $('exclude-all').addEventListener('click',()=>setExclusions(exclusionRules.map(r=>r.id)));
  $('exclude-none').addEventListener('click',()=>setExclusions([]));
  $('exclude-recommended').addEventListener('click',()=>setExclusions(recommendedExclusions));
}
buildExclusionGroups();
function openEditor(p=null){
  editing=p;const f=$('form');f.reset();setExclusions(p?normalizeExclusions(p.builtInExclusions):recommendedExclusions);$('exclusion-section').open=false;$('form-title').textContent=p?'Project settings':'Link a project';$('form-caption').textContent=p?'To change paths, archive this link and create a new one.':'Choose two existing folders.';
  $('name').value=p?.name||'';$('local').value=p?.local||'';$('drive').value=p?.drive||'';$('local').disabled=!!p;$('drive').disabled=!!p;
  for(const [name,value] of [['localMode',p?.localMode||'mirror'],['driveMode',p?.driveMode||'mirror']])document.querySelector('[name='+name+'][value='+value+']').checked=true;
  $('allowHydration').checked=p?.allowHydration||false;$('detect-renames').checked=p?.detectRenames!==false;$('allow-removals').checked=p?.allowRemovals===true;$('interval').value=p?.intervalSeconds||10;
  $('dirs').value=(p?.excludeDirectories||[]).join('\n');$('files').value=(p?.excludeFiles||[]).join('\n');$('form-error').textContent='';modeUpdate();$('editor').showModal();
}
$('new').addEventListener('click',()=>openEditor());$('close').addEventListener('click',()=>$('editor').close());$('cancel').addEventListener('click',()=>$('editor').close());
document.querySelectorAll('[name=localMode],[name=driveMode]').forEach(x=>x.addEventListener('change',modeUpdate));
$('form').addEventListener('submit',async e=>{
  e.preventDefault();$('save').disabled=true;$('form-error').textContent='';
  const names=id=>$(id).value.split('\n').map(s=>s.trim()).filter(Boolean);
  const input={name:$('name').value,local:$('local').value,drive:$('drive').value,localMode:document.querySelector('[name=localMode]:checked').value,driveMode:document.querySelector('[name=driveMode]:checked').value,allowHydration:$('allowHydration').checked,detectRenames:$('detect-renames').checked,allowRemovals:$('allow-removals').checked,intervalSeconds:Number($('interval').value),builtInExclusions:[...ruleInputs].filter(([,input])=>input.checked).map(([id])=>id),excludeDirectories:names('dirs'),excludeFiles:names('files')};
  try{await request(editing?'pairs/'+editing.id+'/settings':'pairs',input);$('editor').close();notify('');await refresh();}
  catch(e){$('form-error').textContent=e.message;}finally{$('save').disabled=false;}
});
refresh();setInterval(refresh,1500);

$('project-search').addEventListener('input',render);

// Appearance is stored in the authenticated local service, not browser
// localStorage: each startup gets a different local port.
const appearanceDefaults={theme:'dark',density:'comfortable',textScale:'100',accent:'blue'};
let savedAppearance={...appearanceDefaults};
const systemTheme=matchMedia('(prefers-color-scheme: light)');
function applyAppearance(settings){
  const root=document.documentElement;
  root.dataset.theme=settings.theme==='system'?(systemTheme.matches?'light':'dark'):settings.theme;
  root.dataset.density=settings.density;root.dataset.scale=settings.textScale;root.dataset.accent=settings.accent;
}
function appearanceFields(settings){
  $('theme').value=settings.theme;$('density').value=settings.density;$('text-scale').value=settings.textScale;$('accent').value=settings.accent;
}
function readAppearanceFields(){
  return {theme:$('theme').value,density:$('density').value,textScale:$('text-scale').value,accent:$('accent').value};
}
async function loadAppearance(){
  try{savedAppearance=await request('appearance');applyAppearance(savedAppearance);}
  catch(e){$('appearance-error').textContent='Could not load saved appearance: '+e.message;}
}
const initialAppearance=loadAppearance();
$('appearance-open').addEventListener('click',async()=>{
  await initialAppearance;
  appearanceFields(savedAppearance);$('appearance-dialog').showModal();
});
for(const id of ['theme','density','text-scale','accent']){
  $(id).addEventListener('change',()=>applyAppearance(readAppearanceFields()));
}
$('appearance-reset').addEventListener('click',()=>{appearanceFields(appearanceDefaults);applyAppearance(appearanceDefaults);});
$('appearance-close').addEventListener('click',()=>$('appearance-dialog').close());
$('appearance-dialog').addEventListener('close',()=>applyAppearance(savedAppearance));
systemTheme.addEventListener('change',()=>applyAppearance($('appearance-dialog').open?readAppearanceFields():savedAppearance));
$('appearance-form').addEventListener('submit',async e=>{
  e.preventDefault();$('appearance-save').disabled=true;$('appearance-error').textContent='';
  try{savedAppearance=await request('appearance',readAppearanceFields());applyAppearance(savedAppearance);$('appearance-dialog').close();}
  catch(err){$('appearance-error').textContent=err.message;}
  finally{$('appearance-save').disabled=false;}
});
