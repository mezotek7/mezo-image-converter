'use strict';
const {app,BrowserWindow,ipcMain,dialog,shell,session}=require('electron');
const path=require('node:path'), fs=require('node:fs/promises');
const {pathToFileURL}=require('node:url');
const {randomUUID}=require('node:crypto');
const {availableParallelism}=require('node:os');
const {extensions,capabilities,inspect,convert,codeFor,bad}=require('./engine.cjs');
const page=path.join(__dirname,'../../dist/index.html'), url=pathToFileURL(page).href;
const icon=path.join(__dirname,'../../build/icon.png');
const max=1000;
let window, output='', busy=false, importing=false, cancel=false, formats=[], settings, history=[];
let prefsWrite=Promise.resolve();
const rows=new Map(), sources=new Map();
const parallel=Math.max(1,Math.min(2,Math.floor(availableParallelism()/4)));
const settingsPath=()=>path.join(app.getPath('userData'),'prefs.json');
const statsPath=()=>path.join(app.getPath('userData'),'history.json');
async function readJson(file,fallback){try{return JSON.parse(await fs.readFile(file,'utf8'));}catch{return fallback;}}
async function store(file,data){const tmp=`${file}.${randomUUID()}.tmp`; try{await fs.writeFile(tmp,JSON.stringify(data),{mode:0o600});await fs.rename(tmp,file);}finally{await fs.rm(tmp,{force:true}).catch(()=>{});}}
const send=(event,data)=>{if(window&&!window.isDestroyed())window.webContents.send(event,data);};
async function pool(items,fn){let i=0;await Promise.all(Array.from({length:Math.min(items.length,parallel)},async()=>{while(i<items.length)await fn(items[i++]);}));}
function cleanSettings(o){return {lang:o?.lang==='ar'?'ar':'en',theme:o?.theme==='dark'?'dark':'light'};}
const idle=()=>!busy&&!importing;
function route(name,fn){ipcMain.handle(name,async(e,...args)=>{
 if(!window||e.sender!==window.webContents||e.senderFrame?.url!==url||e.senderFrame!==e.sender.mainFrame) return {error:'permission'};
 try{return await fn(...args);}catch(err){console.error(name,err.message);return {error:codeFor(err)};}
});}
function validPath(p){return typeof p==='string'&&p.length<=32767&&path.isAbsolute(p)&&!p.includes('\0')&&!(process.platform==='win32'&&/^\\\\[.?]\\/.test(p));}
async function walk(root,items,result,depth=0){
 if(items.length>=max||result.scanned>=12000||depth>24){result.truncated=true;return;}
 if(!validPath(root)){result.skipped++;return;}
 result.scanned++;
 try{
   const s=await fs.lstat(root);
   if(s.isSymbolicLink()){result.skipped++;return;}
   if(s.isFile()){
    if(items.length>=max){result.truncated=true;return;}
    if(extensions.has(path.extname(root).toLowerCase()))items.push(root);else result.skipped++;
   }else if(s.isDirectory()){
     const d=await fs.opendir(root);
     for await(const entry of d){
      if(items.length>=max||result.scanned>=12000){result.truncated=true;break;}
      await walk(path.join(root,entry.name),items,result,depth+1);
     }
   }else result.skipped++;
 }catch{result.skipped++;}
}
async function importFiles(list){
 if(!idle())throw bad('busy');
 importing=true;
 const summary={added:0,skipped:0,invalid:0,truncated:false,scanned:0};
 try{
  const files=[];
  for(const f of list)await walk(f,files,summary);
  const jobs=[];
  for(const file of files){
   const key=process.platform==='win32'?file.toLowerCase():file;
   if(sources.has(key)){summary.skipped++;continue;}
   if(rows.size>=max){summary.truncated=true;break;}
   const r={id:randomUUID(),name:path.basename(file),status:'inspecting'};
   sources.set(key,r.id);rows.set(r.id,{file,key,row:r});jobs.push(rows.get(r.id));
  }
  for(let i=0;i<jobs.length;i+=36)send('rows',jobs.slice(i,i+36).map(v=>v.row));
  await pool(jobs,async item=>{
   try{Object.assign(item.row,await inspect(item.file),{status:'ready'});summary.added++;}
   catch(err){Object.assign(item.row,{status:'failed',error:codeFor(err)});summary.invalid++;}
   send('rows',[item.row]);
  });
  return summary;
 }finally{importing=false;}
}
const integer=(v,lo,hi)=>Number.isInteger(v)&&v>=lo&&v<=hi;
function options(o){
 if(!o||!formats.includes(o.format)||!integer(o.quality,1,100)||!/^#[0-9a-f]{6}$/i.test(o.background)||typeof o.prefix!=='string'||o.prefix.length>40)throw bad('invalid');
 const mode=o.mode??'convert';
 if(!['convert','compress','resize'].includes(mode))throw bad('invalid');
 const base={mode,format:o.format,quality:o.quality,background:o.background,prefix:o.prefix,alpha:o.alpha===true,metadata:o.metadata===true,icc:o.icc===true,firstFrame:o.firstFrame===true};
 if(mode==='compress'){
  if(!integer(o.targetKiB,0,96*1024))throw bad('invalid');
  if(o.lossless===true&&!['webp','avif','png','tiff'].includes(o.format))throw bad('invalid');
  if(o.targetKiB&&(!['jpeg','webp','avif'].includes(o.format)||o.lossless===true))throw bad('invalid');
  return {...base,lossless:o.lossless===true,targetBytes:o.targetKiB*1024};
 }
 if(mode==='resize'){
  const r=o.resize;
  if(!r||!['pixels','percent'].includes(r.dimMode)||!['inside','contain','cover','fill'].includes(r.fit)||!integer(r.width,1,16000)||!integer(r.height,1,16000)||!integer(r.percent,1,500)||!integer(r.dpi,0,1200))throw bad('invalid');
  if(r.dpi&&!['jpeg','png','tiff'].includes(o.format))throw bad('invalid');
  return {...base,resize:{dimMode:r.dimMode,fit:r.fit,width:r.width,height:r.height,percent:r.percent,keepRatio:r.keepRatio===true,dpi:r.dpi}};
 }
 return base;
}

async function start(o,retry=false){
 if(!idle())throw bad('busy');
 const opts=options(o);
 if(!output)throw bad('noOutput');
 const dir=output;
 const selected=[...rows.values()].filter(a=>retry ? ['failed','cancelled'].includes(a.row.status):['ready','done','cancelled'].includes(a.row.status));
 if(!selected.length)throw bad('noImages');
 busy=true; cancel=false;
 let done=0,failed=0,stopped=0, bytes=0;
 const started=Date.now();
 try{
  for(const item of selected){Object.assign(item.row,{status:'queued',error:undefined,result:undefined});}
  for(let i=0;i<selected.length;i+=36)send('rows',selected.slice(i,i+36).map(v=>v.row));
  send('progress',{total:selected.length,done,failed,stopped});
  await pool(selected,async item=>{
   try{
    if(cancel)throw bad('cancelled');
    item.row.status='working';send('rows',[item.row]);
    if(!item.row.format)Object.assign(item.row,await inspect(item.file));
    const result=await convert(item.file,dir,opts,()=>cancel);
    Object.assign(item.row,{status:'done',result:{...result,mode:opts.mode}});done++;bytes+=result.size;
   }catch(err){const code=codeFor(err);Object.assign(item.row,{status:code==='cancelled'?'cancelled':'failed',error:code});if(code==='cancelled')stopped++;else failed++;}
   send('rows',[item.row]);send('progress',{total:selected.length,done,failed,stopped});
  });
  const record={started,mode:opts.mode,format:opts.format,done,failed,stopped,bytes};
  history=[record,...history].slice(0,30); await store(statsPath(),history).catch(e=>console.error('History',e.message));
  return record;
 }finally{busy=false;}
}
async function space(){if(!output)return null;try{const x=await fs.statfs(output);return x.bavail*x.bsize;}catch{return null;}}
async function launch(){
  window=new BrowserWindow({width:1240,height:830,minWidth:765,minHeight:625,show:false,backgroundColor:settings.theme==='dark'?'#191d18':'#efe4d2',icon,webPreferences:{preload:path.join(__dirname,'../preload/index.cjs'),contextIsolation:true,nodeIntegration:false,sandbox:true,webSecurity:true,spellcheck:false,devTools:!app.isPackaged}});
  window.webContents.setWindowOpenHandler(()=>({action:'deny'}));
  window.webContents.on('will-navigate',e=>e.preventDefault());
  window.webContents.on('will-attach-webview',e=>e.preventDefault());
  window.setMenuBarVisibility(false);
  window.on('close',e=>{if(busy||importing){e.preventDefault();if(busy)cancel=true;}});
  window.on('closed',()=>{window=null;});
  window.once('ready-to-show',()=>window.show());
  await window.loadFile(page);
}
if(!app.requestSingleInstanceLock()){app.quit();}else{
 app.on('second-instance',()=>{if(window){if(window.isMinimized())window.restore();window.focus();}});
 app.on('window-all-closed',()=>app.quit());
 app.whenReady().then(async()=>{
  session.defaultSession.setPermissionRequestHandler((_w,_p,cb)=>cb(false));
  session.defaultSession.setPermissionCheckHandler(()=>false);
  session.defaultSession.webRequest.onBeforeRequest({urls:['http://*/*','https://*/*','ws://*/*','wss://*/*']},(_d,cb)=>cb({cancel:true}));
  const defaults={lang:app.getLocale().startsWith('ar')?'ar':'en',theme:'light'};
  settings=cleanSettings(await readJson(settingsPath(),defaults));
  const old=await readJson(statsPath(),[]); if(Array.isArray(old))history=old.filter(x=>x&&typeof x.started==='number'&&typeof x.done==='number').slice(0,30);
  formats=await capabilities();
  route('init',()=>({version:app.getVersion(),settings,formats,history,parallel}));
  route('prefs',async v=>{settings=cleanSettings(v);const snapshot=settings;const write=prefsWrite.then(()=>store(settingsPath(),snapshot));prefsWrite=write.catch(()=>{});await write;return {ok:true};});
  route('forget-history',async()=>{if(!idle())throw bad('busy');await store(statsPath(),[]);history=[];return {ok:true};});
  route('pick',async type=>{
   if(!idle())throw bad('busy');
   if(!['folder','files'].includes(type))throw bad('invalid');
   const {filePaths}=await dialog.showOpenDialog(window,type==='folder'?{properties:['openDirectory']}:{properties:['openFile','multiSelections'],filters:[{name:'Images',extensions:[...extensions].map(e=>e.slice(1))}]});
   return filePaths.length?importFiles(filePaths):null;
  });
  route('drop',paths=>{if(!Array.isArray(paths)||paths.length>max||!paths.every(validPath))throw bad('invalid');return importFiles(paths);});
  route('output',async()=>{if(!idle())throw bad('busy');const {filePaths}=await dialog.showOpenDialog(window,{properties:['openDirectory','createDirectory']});if(!filePaths.length)return null;output=await fs.realpath(filePaths[0]);return {output,space:await space()};});
  route('space',()=>space());
  route('open-output',async()=>{if(!output)throw bad('noOutput');if(await shell.openPath(output))throw bad('permission');return {ok:true};});
  route('remove',ids=>{if(!idle())throw bad('busy'); if(!Array.isArray(ids)||ids.length>max||!ids.every(i=>typeof i==='string'&&i.length===36))throw bad('invalid');for(const id of ids){const item=rows.get(id);if(item){rows.delete(id);sources.delete(item.key);}}return {ok:true};});
  route('start',start);
  route('cancel',()=>{if(busy)cancel=true;return {ok:true};});
  await launch();
 }).catch(error=>{console.error(error);dialog.showErrorBox('Mezo Image Converter','Could not start / تعذّر التشغيل');app.quit();});
}
