import React,{useCallback,useEffect,useRef,useState} from 'react';
import {createRoot} from 'react-dom/client';
import {ArrowRightLeft, ArrowUpRight, CircleHelp, Clock3, Combine, FolderOpen, House, ImagePlus, Images, Info, Layers, LockKeyhole, Moon, ScanLine, Search, Settings2, Sun, Trash2, X} from 'lucide-react';
import icon from '../../build/icon.png';
import type {Err,Format,ImportOutcome,Job,Operation,Options,Progress,Resize,Row,Settings} from '../shared/types';
import {displayFormat} from '../shared/types';
import {errorKeys,strings} from './strings';
import type {Key} from './strings';
import './style.css';
const nav=[{k:'home',Icon:House},{k:'convert',Icon:ArrowRightLeft},{k:'batch',Icon:Layers},{k:'compress',Icon:Combine},{k:'resize',Icon:ScanLine},{k:'history',Icon:Clock3},{k:'settings',Icon:Settings2},{k:'about',Icon:Info}] as const;
type Page=typeof nav[number]['k']|'help';
const def:Options={format:'jpeg',quality:85,background:'#ffffff',alpha:true,metadata:false,icc:false,firstFrame:false,prefix:'',lossless:false,targetKiB:0,resize:{dimMode:'pixels',width:1920,height:1080,percent:50,fit:'inside',keepRatio:false,dpi:0}};
const work=['convert','batch','resize','compress'];
const presets=[[1920,1080],[1280,720],[1080,1080],[1080,1350],[1080,1920],[1200,628]] as const;
const fitLabels={inside:['fitInside','fitInsideNote'],contain:['fitContain','fitContainNote'],cover:['fitCover','fitCoverNote'],fill:['fitStretch','fitStretchNote']} as const;
const isError=(v:unknown):v is Err=>!!v&&typeof v==='object'&&'error' in v;
const errKey=(code:string)=>errorKeys[code]||'failedError';
function App(){
 const [settings,setSettings]=useState<Settings>({lang:'en',theme:'light'}), [version,setVersion]=useState(''),[formats,setFormats]=useState<Format[]>([]),[history,setHistory]=useState<Job[]>([]);
 const [page,setPage]=useState<Page>('home'),[rows,setRows]=useState<Row[]>([]),[search,setSearch]=useState(''),[opts,setOpts]=useState(def),[output,setOutput]=useState(''),[space,setSpace]=useState<number|null>(null);
 const [busy,setBusy]=useState(false),[importing,setImporting]=useState(false),[drag,setDrag]=useState(false),[stopping,setStopping]=useState(false),[progress,setProgress]=useState<Progress|null>(null);
 const [alert,setAlert]=useState<{key:Key;danger:boolean;summary?:ImportOutcome}|null>(null);
 const dragDepth=useRef(0),searchRef=useRef<HTMLInputElement>(null),scrollRef=useRef<HTMLElement>(null);
 const t=strings[settings.lang], n=(v:number)=>new Intl.NumberFormat(settings.lang).format(v);
 const bytes=(s:number)=>s<1024?`${n(s)} B`:s<1024**2?`${n(Math.round(s/1024))} KiB`:s<1024**3?`${n(Math.round(s/1024**2*10)/10)} MiB`:`${n(Math.round(s/1024**3*10)/10)} GiB`;
 const tell=(key:Key,danger=false)=>setAlert({key,danger});
 const go=useCallback((p:Page)=>{setPage(p);scrollRef.current?.scrollTo(0,0);},[]);
 const api=window.mezo;
 useEffect(()=>{
  const unsubRows=api.onRows(update=>setRows(old=>{const map=new Map(old.map(x=>[x.id,x]));for(const item of update)map.set(item.id,item);return [...map.values()];}));
  const unsubProgress=api.onProgress(setProgress);
  void api.init().then(v=>{if(isError(v)){tell('startError',true);return;}setVersion(v.version);setSettings(v.settings);setFormats(v.formats);setHistory(v.history);if(v.formats[0])setOpts({...def,format:v.formats[0]});}).catch(()=>tell('startError',true));
  return()=>{unsubRows();unsubProgress();};
 },[]);
 useEffect(()=>{document.documentElement.dir=settings.lang==='ar'?'rtl':'ltr';document.documentElement.lang=settings.lang;document.documentElement.dataset.theme=settings.theme;},[settings]);
 useEffect(()=>{const input=(e:KeyboardEvent)=>{if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='f'){e.preventDefault();searchRef.current?.focus();}};window.addEventListener('keydown',input);return()=>window.removeEventListener('keydown',input);},[]);
 const lock=busy||importing, isWork=work.includes(page);
 const operation:Operation=page==='compress'||page==='resize'?page:'convert';
 const compressed=page==='compress', resized=page==='resize';
 const lossyCapable=['jpeg','webp','avif'].includes(opts.format);
 const supportsLossless=['webp','avif'].includes(opts.format);
 const supportsDpi=['jpeg','png','tiff'].includes(opts.format);
 const isLossless=compressed&&supportsLossless&&opts.lossless;
 const presetValue=opts.resize.keepRatio?'':presets.some(([x,y])=>x===opts.resize.width&&y===opts.resize.height)?`${opts.resize.width}x${opts.resize.height}`:'';
 let focus=rows.filter(r=>r.name.toLocaleLowerCase().includes(search.trim().toLocaleLowerCase()));
 const hasReady=rows.some(r=>['ready','done','cancelled'].includes(r.status)), hasRetry=rows.some(r=>['failed','cancelled'].includes(r.status));
 const done=history.reduce((sum,v)=>sum+v.done,0), totalSize=history.reduce((sum,v)=>sum+v.bytes,0);
 const setOpt=<K extends keyof Options>(k:K,v:Options[K])=>setOpts(o=>({...o,[k]:v}));
 const setSize=<K extends keyof Resize>(k:K,v:Resize[K])=>setOpts(o=>({...o,resize:{...o.resize,[k]:v}}));
 async function persist(s:Settings){setSettings(s);const v=await api.prefs(s);if(isError(v))tell(errKey(v.error),true);}
 function handle(v:unknown){if(isError(v)){tell(errKey(v.error),true);return false;}return true;}
 async function add(picker:'files'|'folder'|File[]){
  if(lock||!version)return;
  setImporting(true);setAlert(null);
  try{const v=typeof picker==='string'?await api.pick(picker):await api.drop(picker);if(v&&handle(v)&&!isError(v))setAlert({key:v.truncated?'scanLimit':'files',danger:false,summary:v});}
  catch{tell('failedError',true);}finally{setImporting(false);}
 }
 async function choose(){const v=await api.output();if(v&&handle(v)&&!isError(v)){setOutput(v.output);setSpace(v.space);}}
 async function run(retry=false){
  if(lock)return;
  if(!output){tell('noOutput',true);return;}
  if(operation==='convert')go('batch');setAlert(null);setBusy(true);setProgress(null);setStopping(false);
  try{const r=await api.start({...opts,mode:operation,lossless:isLossless,targetKiB:compressed&&lossyCapable&&!isLossless?opts.targetKiB:0,resize:{...opts.resize,dpi:supportsDpi?opts.resize.dpi:0}},retry);if(handle(r)&&!isError(r)){setHistory(old=>[r,...old].slice(0,30));tell('jobFinished');}const s=await api.space();if(!isError(s))setSpace(s);}
  catch{tell('failedError',true);}finally{setBusy(false);setStopping(false);}
 }
 async function remove(ids:string[]){const v=await api.remove(ids);if(handle(v))setRows(old=>old.filter(x=>!ids.includes(x.id)));}
 function drop(e:React.DragEvent){e.preventDefault();dragDepth.current=0;setDrag(false);if(e.dataTransfer.files.length)void add(Array.from(e.dataTransfer.files));}
 function buttons(){return <div className="buttons"><button className="primary" onClick={()=>void add('files')} disabled={lock||!version}><ImagePlus size={18}/>{t.add}</button><button onClick={()=>void add('folder')} disabled={lock||!version}><FolderOpen size={18}/>{t.addFolder}</button></div>;}
 function jobs(list:Job[]){return list.length?<div className="jobs">{list.map((j,i)=><div className="job" key={`${j.started}-${i}`}><span className="job-icon"><Clock3 size={19}/></span><div><strong><bdi>{displayFormat(j.format)}</bdi> · {t[j.mode??'convert']}</strong><div className="note">{new Intl.DateTimeFormat(settings.lang,{dateStyle:'medium',timeStyle:'short'}).format(j.started)}</div></div><span className="note job-count"><bdi>{n(j.done)}</bdi> {t.doneLabel} · <bdi>{n(j.failed)}</bdi> {t.failedLabel} · <bdi>{n(j.stopped)}</bdi> {t.stoppedLabel}</span><strong><bdi>{bytes(j.bytes)}</bdi></strong></div>)}</div>:<p className="note">{t.noJobs}</p>;}
 const percent=progress?Math.floor((progress.done+progress.failed+progress.stopped)*100/Math.max(1,progress.total)):0;
 return <div className="app" onDragEnter={e=>{if(!e.dataTransfer.types.includes('Files'))return;e.preventDefault();dragDepth.current++;if(!lock)setDrag(true);}} onDragOver={e=>{if(e.dataTransfer.types.includes('Files')){e.preventDefault();e.dataTransfer.dropEffect=lock?'none':'copy';}}} onDragLeave={e=>{if(e.dataTransfer.types.includes('Files')&&--dragDepth.current<=0){dragDepth.current=0;setDrag(false);}}} onDrop={drop}>
  <aside className="sidebar"><div className="brand"><img src={icon} alt=""/><div><strong dir="ltr">Mezo Image<br/>Converter</strong><span>{t.localTools}</span></div></div><div className="nav-label">{t.workspace}</div>
  <nav aria-label={t.workspace}>{nav.map(({k,Icon},i)=><React.Fragment key={k}>{i===5&&<div className="nav-label section">{t.system}</div>}<button className={page===k?'active':''} aria-current={page===k?'page':undefined} onClick={()=>go(k)}><Icon size={18}/>{t[k]}</button></React.Fragment>)}</nav>
  <div className="privacy"><LockKeyhole size={16}/><div><b>{t.offline}</b><small>{t.updatedTrial}</small></div></div></aside>
  <div className="right"><header className="top"><strong>{t[page]}</strong><div className="top-actions"><label className="search"><Search size={16}/><input ref={searchRef} aria-label={t.search} placeholder={t.search} value={search} onChange={e=>{setSearch(e.target.value);if(!isWork)go('convert');}}/><kbd>Ctrl F</kbd></label><button className="icon" aria-label={settings.theme==='light'?t.dark:t.light} title={settings.theme==='light'?t.dark:t.light} onClick={()=>void persist({...settings,theme:settings.theme==='light'?'dark':'light'})}>{settings.theme==='light'?<Moon size={18}/>:<Sun size={18}/>}</button><button className="locale" aria-label={t.lang} onClick={()=>void persist({...settings,lang:settings.lang==='en'?'ar':'en'})}>{settings.lang==='en'?'عربي':'EN'}</button><button className="icon" aria-label={t.help} title={t.help} onClick={()=>go('help')}><CircleHelp size={19}/></button></div></header>
  <main ref={scrollRef}>
  {alert&&!(alert.key==='jobFinished'&&isWork)&&<div className={`alert ${alert.danger?'danger':''}`} role="status"><span>{alert.summary&&alert.key==='files'?`${t.files}: ${n(alert.summary.added)} · ${t.failedLabel}: ${n(alert.summary.invalid)}`:t[alert.key]}{alert.summary&&alert.key==='files'&&alert.summary.skipped?` · ${n(alert.summary.skipped)} ${settings.lang==='ar'?'تم تجاوزها':'skipped'}`:''}</span><button className="icon" aria-label={t.dismiss} onClick={()=>setAlert(null)}><X size={17}/></button></div>}
  {page==='home'&&<><section className="hero"><div className="eyebrow"><span/>{t.localTools}</div><h1>{t.hero}</h1><p>{t.heroDesc}</p><div className="hero-art" aria-hidden="true"><div className="art-back"/><div className="art-mid"/><div className="art-front"><Images size={63} strokeWidth={1.15}/></div><div className="spark">✦</div></div></section>
  <section className={`drop ${drag?'drag':''}`} aria-label={t.drop}><div className="drop-icon"><ImagePlus size={25}/></div><h2>{drag?t.dropActive:t.drop}</h2><p>{t.dropDesc}</p>{buttons()}</section>
  <div className="stats">{[[t.pending,n(rows.length)],[t.converted,n(done)],[t.saved,bytes(totalSize)]].map(([k,v])=><div className="stat" key={k}><bdi>{v}</bdi><span>{k}</span></div>)}</div>
  <div className="halves"><section className="panel"><div className="panel-head"><h2>{t.recent}</h2><button className="text-btn" onClick={()=>{setSearch('');go('convert');}}>{t.allFiles}<ArrowUpRight size={15}/></button></div>{rows.length?<div className="recent">{rows.slice(-4).reverse().map(r=><div className="recent-image" key={r.id}>{r.thumb?<img src={r.thumb} alt=""/>:<Images size={20}/>}<bdi title={r.name}>{r.name}</bdi></div>)}</div>:<p className="note">{t.noRecent}</p>}</section><section className="panel"><h2>{t.recentJobs}</h2>{jobs(history.slice(0,2))}</section></div></>}
  {isWork&&<><div className="heading"><div><h1>{t[page]}</h1><p>{t[compressed?'compressDesc':resized?'resizeDesc':page==='batch'?'batchDesc':'convertDesc']}</p></div>{buttons()}</div>
  {(progress||busy)&&<section className="panel progress" aria-live="polite"><div className="panel-head"><strong>{stopping?t.stopping:busy?t.processing:t.jobFinished}</strong><bdi>{percent}%</bdi></div><progress max={100} value={percent}/><div className="counts">{([[t.doneLabel,progress?.done??0],[t.failedLabel,progress?.failed??0],[t.stoppedLabel,progress?.stopped??0],[t.leftLabel,(progress?.total??0)-(progress?.done??0)-(progress?.failed??0)-(progress?.stopped??0)]] as const).map(([k,v])=><span key={k}>{k}: <bdi>{n(v)}</bdi></span>)}</div></section>}
  <div className="work-grid"><section className="panel file-panel"><div className="panel-head"><h2>{t.files} <span className="chip light"><bdi>{n(rows.length)}</bdi></span></h2>{rows.length>0&&<button className="text-btn" disabled={lock} onClick={()=>{if(window.confirm(t.allClear))void remove(rows.map(r=>r.id));}}><Trash2 size={15}/>{t.clear}</button>}</div>
  {!rows.length?<div className={`empty ${drag?'drag':''}`}><Images size={32}/><h3>{t.empty}</h3><p>{t.emptyDesc}</p></div>:focus.length?<div className="file-list" aria-label={t.files}>{focus.map(r=><div className="file-row" key={r.id} data-state={r.status}><div className="preview">{r.thumb?<img src={r.thumb} alt="" loading="lazy"/>:<Images size={20}/>}</div><div className="file-info"><strong title={r.name}><bdi dir="ltr">{r.name}</bdi></strong><div className="note">{r.format&&<bdi>{displayFormat(r.format)} · {r.width} × {r.height} · {bytes(r.size!)}</bdi>}{r.error&&r.status!=='cancelled'&&<div className="inline-error">{t[errKey(r.error)]}</div>}{r.result&&<><small className="result" title={r.result.name}><bdi dir="ltr">{r.result.name}</bdi> · <bdi>{r.result.width} × {r.result.height}</bdi> · <bdi>{bytes(r.result.size)}</bdi></small>{compressed&&r.result.mode==='compress'&&<div className="comparison"><span>{t.before} <bdi>{bytes(r.result.originalSize)}</bdi></span><span>{t.after} <bdi>{bytes(r.result.size)}</bdi></span><span>{r.result.size===r.result.originalSize?t.same:<><bdi>{n(Math.round(Math.abs(1-r.result.size/Math.max(1,r.result.originalSize))*100))}%</bdi> {t[r.result.size<r.result.originalSize?'saving':'larger']}</>}</span></div>}</>}</div></div><span className={`chip ${r.status}`}>{t[r.status]}</span><button className="icon" aria-label={`${t.remove} ${r.name}`} title={t.remove} disabled={lock} onClick={()=>void remove([r.id])}><X size={16}/></button></div>)}</div>:<p className="note">{t.noMatch}</p>}</section>
  <section className="panel output"><h2><Settings2 size={18}/>{t.options}</h2><div className="output-actions">{busy?<button className="primary" disabled={stopping} onClick={()=>{setStopping(true);void api.cancel().then(handle);}}>{t.cancel}</button>:<button className="primary" disabled={!formats.length||!hasReady||importing} onClick={()=>void run()}><ArrowRightLeft size={17}/>{t[resized?'resizeAll':compressed?'compressAll':'convertAll']}</button>}{hasRetry&&!busy&&<button disabled={importing||!formats.length} onClick={()=>void run(true)}>{t.retry}</button>}{output&&<button disabled={busy} onClick={()=>void api.openOutput().then(handle)}><FolderOpen size={17}/>{t.open}</button>}</div><label className="field">{t.format}<select value={opts.format} onChange={e=>setOpt('format',e.target.value as Format)} disabled={lock||!formats.length}>{formats.map(f=><option value={f} key={f}>{displayFormat(f)}</option>)}</select></label>{!formats.length&&<p className="note">{t.unverified}</p>}
  {compressed&&supportsLossless&&<label className="field">{t.encodeMode}<select value={isLossless?'lossless':'lossy'} disabled={lock} onChange={e=>setOpt('lossless',e.target.value==='lossless')}><option value="lossy">{t.lossy}</option><option value="lossless">{t.lossless}</option></select></label>}
  {lossyCapable&&!isLossless?<label className="range field"><span>{t.quality}<bdi>{opts.quality}%</bdi></span><input type="range" min="1" max="100" value={opts.quality} onChange={e=>setOpt('quality',Number(e.target.value))} disabled={lock}/></label>:<small className="note">{t.losslessDefault}</small>}
  {compressed&&lossyCapable&&!isLossless&&<label className="field">{t.target}<input type="number" min="0" max="98304" value={opts.targetKiB||''} placeholder={t.prefixHint} disabled={lock} onChange={e=>setOpt('targetKiB',Math.max(0,Math.min(98304,Math.round(Number(e.target.value)))))} /><small>{t.targetNote}</small></label>}
  {resized&&<div className="resize-fields"><label className="field">{t.sizeMode}<select value={opts.resize.dimMode} disabled={lock} onChange={e=>setSize('dimMode',e.target.value==='percent'?'percent':'pixels')}><option value="pixels">{t.pixels}</option><option value="percent">{t.percentage}</option></select></label>
  {opts.resize.dimMode==='percent'?<label className="field">{t.percent}<input type="number" min="1" max="500" value={opts.resize.percent||''} disabled={lock} onChange={e=>setSize('percent',Math.max(0,Math.min(500,Math.round(Number(e.target.value)))))} /></label>:<>
  <label className="field">{t.preset}<select value={presetValue} disabled={lock} onChange={e=>{if(e.target.value){const [width,height]=e.target.value.split('x').map(Number);setOpts(o=>({...o,resize:{...o.resize,width,height,keepRatio:false}}));}else setSize('width',0);}}><option value="">{t.custom}</option>{presets.map(([w,h])=><option key={`${w}x${h}`} value={`${w}x${h}`}>{w} × {h}</option>)}</select></label>
  <div className="dimension-pair">{(['width','height'] as const).map(k=><label className="field" key={k}>{t[k]}<input type="number" min="1" max="16000" value={k==='height'&&opts.resize.keepRatio?'':opts.resize[k]||''} disabled={lock||(k==='height'&&opts.resize.keepRatio)} onChange={e=>setSize(k,Math.max(0,Math.min(16000,Math.round(Number(e.target.value)))))} /></label>)}</div>
  <label className="check"><input type="checkbox" checked={opts.resize.keepRatio} disabled={lock} onChange={e=>setSize('keepRatio',e.target.checked)} />{t.keepRatio}</label>
  {!opts.resize.keepRatio&&<label className="field">{t.fitMode}<select value={opts.resize.fit} disabled={lock} onChange={e=>setSize('fit',e.target.value as Resize['fit'])}>{Object.entries(fitLabels).map(([k,[label]])=><option key={k} value={k}>{t[label]}</option>)}</select><small>{t[fitLabels[opts.resize.fit][1]]}</small></label>}</>}
  {supportsDpi&&<label className="field">{t.dpi}<input type="number" min="0" max="1200" value={opts.resize.dpi||''} placeholder={t.prefixHint} disabled={lock} onChange={e=>setSize('dpi',Math.max(0,Math.min(1200,Math.round(Number(e.target.value)))))} /><small>{t.dpiNote}</small></label>}</div>}
  <div className="field">{t.directory}<button className="dir-btn" disabled={lock} onClick={()=>void choose()}><FolderOpen size={17}/>{t.change}</button><div className="path" dir="auto" title={output}>{output||t.choosePrompt}</div></div>
  {opts.format==='jpeg'&&rows.some(r=>r.alpha)&&<div className="warning">{t.jpegAlert}</div>}
  {(opts.format==='jpeg'||!opts.alpha||(resized&&opts.resize.dimMode==='pixels'&&!opts.resize.keepRatio&&opts.resize.fit==='contain'))&&<label className="color field"><span>{t.background}</span><input type="color" value={opts.background} onChange={e=>setOpt('background',e.target.value)} disabled={lock}/></label>}
  <details><summary>{t.advanced}</summary><fieldset disabled={lock}><label className="field">{t.prefix}<input value={opts.prefix} maxLength={40} placeholder={t.prefixHint} onChange={e=>setOpt('prefix',e.target.value)}/></label>{([['alpha','keepAlpha'],['metadata','keepMeta'],['icc','keepICC'],['firstFrame','firstFrame']] as const).filter(([k])=>k!=='alpha'||opts.format!=='jpeg').map(([k,label])=><label className="check" key={k}><input type="checkbox" checked={opts[k]} onChange={e=>setOpt(k,e.target.checked)}/>{t[label]}</label>)}</fieldset></details>
  <small className="note">{t.sameName}</small></section></div></>}
  {page==='history'&&<section className="panel standalone"><div className="panel-head"><h1>{t.history}</h1><button disabled={lock||!history.length} onClick={()=>{if(window.confirm(t.historyConfirm))void api.forgetHistory().then(v=>{if(handle(v)){setHistory([]);tell('cleared');}});}}><Trash2 size={17}/>{t.clearHistory}</button></div><p className="note">{t.historyDesc}</p>{jobs(history)}</section>}
  {page==='settings'&&<section className="panel standalone"><h1>{t.settings}</h1><label className="setting"><span>{t.lang}</span><select value={settings.lang} onChange={e=>void persist({...settings,lang:e.target.value==='ar'?'ar':'en'})}><option value="en">English</option><option value="ar">العربية</option></select></label><label className="setting"><span>{t.theme}</span><select value={settings.theme} onChange={e=>void persist({...settings,theme:e.target.value==='dark'?'dark':'light'})}><option value="light">{t.light}</option><option value="dark">{t.dark}</option></select></label></section>}
  {page==='about'&&<section className="panel standalone"><div className="about-head"><img src={icon} alt=""/><div><h1><bdi>{t.appName}</bdi></h1><div>{t.version} <bdi>{version}</bdi> · {t.updatedTrial}</div></div></div><p>{t.aboutDesc}</p><p dir="ltr" className="copyright">{t.copyright}</p></section>}
  {page==='help'&&<section className="panel standalone"><h1>{t.help}</h1><ol><li>{t.guide1}</li><li>{t.guide2}</li><li>{t.guide3}</li></ol><h2>{t.supported}</h2><p><bdi>{formats.map(displayFormat).join(' · ')}</bdi></p><p>{t.unavailable}</p><p>{t.limits}</p></section>}
  </main>
  <footer className="footer"><span><i className={lock?'amber':''}/>{importing?t.importing:busy?t.processing:t.idle}</span><span><bdi>{n(rows.length)}</bdi> {t.items}</span>{space!==null&&<span><bdi>{bytes(space)}</bdi> {t.available}</span>}<span className="footer-ver" dir="ltr">v{version||'…'}</span></footer>
  </div>{drag&&<div className="overlay" aria-hidden="true"><ImagePlus size={52}/><strong>{t.dropActive}</strong></div>}
 </div>;
}
createRoot(document.getElementById('root')!).render(<App/>);
