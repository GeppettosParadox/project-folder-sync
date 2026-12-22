// One shared catalog for the interface, API validation, and sync engine.
// legacy: already excluded by releases 0.1–0.2; recommended: selected on new links.
const rule=(id,label,kind,value,legacy=false,recommended=legacy,except=[])=>({id,label,kind,value,legacy,recommended,except});
export const exclusionGroups=[
 {id:'dependencies',label:'Dependencies',rules:[
  rule('node-modules','node_modules/','directory','node_modules',true),
  rule('venv-dot','.venv/','directory','.venv',true),
  rule('venv','venv/','directory','venv',true),
  rule('vendor','vendor/','directory','vendor'),
  rule('bower','bower_components/','directory','bower_components'),
  rule('packages','packages/','directory','packages'),
  rule('pods','Pods/','directory','pods')
 ]},
 {id:'build',label:'Build outputs',rules:[
  rule('dist','dist/','directory','dist',true),
  rule('build','build/','directory','build',true),
  rule('next','.next/','directory','.next',true),
  rule('out','out/','directory','out',true),
  rule('coverage','coverage/','directory','coverage',true),
  rule('nuxt','.nuxt/','directory','.nuxt'),
  rule('output','.output/','directory','.output'),
  rule('svelte-kit','.svelte-kit/','directory','.svelte-kit'),
  rule('target','target/','directory','target'),
  rule('bin','bin/','directory','bin'),
  rule('obj','obj/','directory','obj')
 ]},
 {id:'cache',label:'Caches & temporary files',rules:[
  rule('cache','.cache/','directory','.cache',true),
  rule('turbo','.turbo/','directory','.turbo',true),
  rule('vite','.vite/','directory','.vite',true),
  rule('pycache','__pycache__/','directory','__pycache__',true),
  rule('pytest','.pytest_cache/','directory','.pytest_cache'),
  rule('mypy','.mypy_cache/','directory','.mypy_cache'),
  rule('ruff','.ruff_cache/','directory','.ruff_cache'),
  rule('parcel','.parcel-cache/','directory','.parcel-cache'),
  rule('gradle','.gradle/','directory','.gradle'),
  rule('npm-cache','.npm/','directory','.npm'),
  rule('pnpm-store','.pnpm-store/','directory','.pnpm-store'),
  rule('logs','*.log','suffix','.log',true),
  rule('temp','*.tmp','suffix','.tmp',true),
  rule('tsbuildinfo','*.tsbuildinfo','suffix','.tsbuildinfo'),
  rule('pyc','*.pyc','suffix','.pyc')
 ]},
 {id:'secrets',label:'Secrets & credentials',rules:[
  rule('env','.env','file','.env',true),
  rule('env-variants','.env.* (except .env.example)','prefix','.env.',true,true,['.env.example']),
  rule('env-example','.env.example','file','.env.example'),
  rule('pem','*.pem','suffix','.pem',false,true),
  rule('key','*.key','suffix','.key',false,true),
  rule('p12','*.p12','suffix','.p12',false,true),
  rule('pfx','*.pfx','suffix','.pfx',false,true),
  rule('credentials','credentials.json','file','credentials.json',false,true),
  rule('service-account','service-account.json','file','service-account.json',false,true),
  rule('npmrc','.npmrc','file','.npmrc'),
  rule('pypirc','.pypirc','file','.pypirc',false,true),
  rule('ssh','.ssh/','directory','.ssh',false,true),
  rule('id-rsa','id_rsa','file','id_rsa',false,true),
  rule('id-ed25519','id_ed25519','file','id_ed25519',false,true)
 ]},
 {id:'metadata',label:'Version control & system files',rules:[
  rule('git','.git/','directory','.git',true),
  rule('svn','.svn/','directory','.svn'),
  rule('hg','.hg/','directory','.hg'),
  rule('ds-store','.DS_Store','file','.ds_store',true),
  rule('thumbs','Thumbs.db','file','thumbs.db',true),
  rule('desktop-ini','desktop.ini','file','desktop.ini')
 ]}
];
export const exclusionRules=exclusionGroups.flatMap(g=>g.rules);
const byId=new Map(exclusionRules.map(r=>[r.id,r]));
export const legacyExclusions=exclusionRules.filter(r=>r.legacy).map(r=>r.id);
export const recommendedExclusions=exclusionRules.filter(r=>r.recommended).map(r=>r.id);
// Missing field means legacy policy. An explicit [] means no selectable exclusions.
export function normalizeExclusions(value){
 if(value===undefined)return [...legacyExclusions];
 if(!Array.isArray(value)||value.length>exclusionRules.length||value.some(id=>typeof id!=='string'||!byId.has(id)))throw Error('Invalid built-in exclusion selection.');
 return [...new Set(value)];
}
export function compileExclusions(value){
 return normalizeExclusions(value).map(id=>byId.get(id));
}
export function matchesRule(rule,name,isDirectory){
 const n=name.toLowerCase();
 if(rule.kind==='directory')return isDirectory&&n===rule.value;
 // Preserve legacy name matching for directories with file-like names.
 if((isDirectory&&!rule.legacy)||rule.except.includes(n))return false;
 if(rule.kind==='file')return n===rule.value;
 if(rule.kind==='suffix')return n.endsWith(rule.value);
 if(rule.kind==='prefix')return n.startsWith(rule.value);
 return false;
}
