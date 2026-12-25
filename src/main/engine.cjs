'use strict';
const sharp = require('sharp');
const fs = require('node:fs/promises');
const path = require('node:path');
const {randomUUID} = require('node:crypto');
const {availableParallelism} = require('node:os');
const MAX_PIXELS=45_000_000, MAX_BYTES=96*1024*1024;
const extensions=new Set(['.jpg','.jpeg','.png','.webp','.avif','.gif','.tiff','.tif']);
const formats=['jpeg','png','webp','avif','tiff'];
const inputSet=new Set(['jpeg','png','webp','gif','tiff','heif']);
sharp.concurrency(Math.max(1,Math.min(2,availableParallelism())));
sharp.cache({memory:48,files:0,items:30});
const bad = code => Object.assign(new Error(code),{mezo:code});
function codeFor(err){
  if(err?.mezo) return err.mezo;
  if(['EACCES','EPERM','EROFS'].includes(err?.code)) return 'permission';
  if(['ENOSPC','EDQUOT'].includes(err?.code)) return 'space';
  if(['ENOENT','ENOTDIR'].includes(err?.code)) return 'missing';
  if(['ENOTSUP','EOPNOTSUPP','EXDEV','EMLINK'].includes(err?.code)) return 'filesystem';
  if(/pixel limit|exceeds.*limit|too large/i.test(err?.message||'')) return 'limit';
  return 'failed';
}
function encode(p,fmt,quality=85,lossless=false){
  if(fmt==='jpeg') return p.jpeg({quality,mozjpeg:true});
  if(fmt==='png') return p.png({compressionLevel:9});
  if(fmt==='webp') return p.webp({quality,lossless,effort:4});
  if(fmt==='avif') return p.avif({quality,lossless,effort:3});
  if(fmt==='tiff') return p.tiff({compression:'lzw'});
  throw bad('unsupported');
}
async function capabilities(){
  const available=[];
  for(const fmt of formats){
    try{
      const data=await encode(sharp({create:{width:16,height:12,channels:4,background:'#66764a88'}}),fmt).toBuffer();
      const b=await sharp(data).raw().toBuffer({resolveWithObject:true});
      if(b.info.width===16 && b.info.height===12) available.push(fmt);
    }catch(err){console.error('Codec check',fmt,err.message);}
  }
  return available;
}
function sniff(b){
 if(b[0]===255&&b[1]===216&&b[2]===255) return 'jpeg';
 if(b.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]))) return 'png';
 if(b.toString('ascii',0,4)==='RIFF' && b.toString('ascii',8,12)==='WEBP') return 'webp';
 if(['GIF87a','GIF89a'].includes(b.toString('ascii',0,6))) return 'gif';
 if(['49492a00','4d4d002a'].includes(b.subarray(0,4).toString('hex'))) return 'tiff';
 if(b.toString('ascii',4,8)==='ftyp' && ['avif','avis'].includes(b.toString('ascii',8,12))) return 'heif';
 throw bad('unsupported');
}
function pngFrames(bytes){
 for(let i=8;i+12<=bytes.length;){
  const len=bytes.readUInt32BE(i), kind=bytes.toString('ascii',i+4,i+8);
  if(len>bytes.length-i-12)break;
  if(kind==='acTL' && len===8) return bytes.readUInt32BE(i+8);
  if(kind==='IDAT'||kind==='IEND')break;
  i+=len+12;
 }
 return 1;
}
async function source(file){
 const h=await fs.open(file,'r');
 try {
  const stat=await h.stat();
  if(!stat.isFile()) throw bad('unsupported');
  if(stat.size>MAX_BYTES) throw bad('limit');
  // Bounded snapshot prevents a changed file from being reopened by the decoder.
  const bytes=Buffer.alloc(stat.size);
  let offset=0;
  while(offset<bytes.length){const {bytesRead}=await h.read(bytes,offset,bytes.length-offset,offset);if(!bytesRead)throw bad('changed');offset+=bytesRead;}
  if((await h.stat()).size!==stat.size)throw bad('changed');
  const expected=sniff(bytes);
  const engine=()=>sharp(bytes,{limitInputPixels:MAX_PIXELS,failOn:'warning',pages:1}).timeout({seconds:35});
  let m;
  try { m=await engine().metadata(); } catch(e){ throw bad(codeFor(e)==='limit'?'limit':'corrupt'); }
  if(!inputSet.has(m.format)||m.format!==expected||(m.format==='heif'&&m.compression!=='av1'))throw bad('unsupported');
  if(!m.width||!m.height||m.width*(m.pageHeight||m.height)>MAX_PIXELS)throw bad('limit');
  return {stat,engine,m,pages:Math.max(m.pages||1,expected==='png'?pngFrames(bytes):1)};
 }finally{await h.close();}
}
async function inspect(file){
 const {stat,engine,m,pages}=await source(file);
 let thumb;
 try { thumb=await engine().autoOrient().resize(112,112,{fit:'inside',withoutEnlargement:true}).toColourspace('srgb').webp({quality:68}).toBuffer(); }
 catch(e){throw bad(codeFor(e)==='limit'?'limit':'corrupt');}
 return {size:stat.size,width:m.autoOrient?.width??m.width,height:m.autoOrient?.height??m.height,format:m.format==='heif'?'avif':m.format,pages,alpha:!!m.hasAlpha,thumb:`data:image/webp;base64,${thumb.toString('base64')}`};
}
function cleanStem(text){
 const s=[...text.replace(/[<>:"/\\|?*\x00-\x1f\u202a-\u202e\u2066-\u2069]/g,'_').replace(/[. ]+$/g,'').trim()].slice(0,80).join('').replace(/[. ]+$/g,'');
 return !s||/^(CON|PRN|AUX|NUL|COM[1-9¹²³]|LPT[1-9¹²³])(?:\.|$)/i.test(s)?`image${s?'-'+s:''}`:s;
}
function geometry(source,resize){
 if(!resize)return null;
 const {m}=source, w=m.autoOrient?.width??m.width,h=m.autoOrient?.height??m.height;
 let x=resize.width,y=resize.keepRatio?null:resize.height;
 let dx=x,dy=y,fit=resize.fit;
 if(resize.dimMode==='percent'){
   dx=x=Math.max(1,Math.round(w*resize.percent/100));dy=y=Math.max(1,Math.round(h*resize.percent/100));fit='fill';
 }else if(resize.keepRatio){
   dy=Math.max(1,Math.round(h*x/w));fit='inside';
 }
 if(dx>16000||dy>16000||dx*dy>MAX_PIXELS)throw bad('limit');
 return {width:x,height:y,fit};
}
async function convert(file,dir,options,isCancelled=()=>false){
 const obj=await source(file), {engine,pages,stat}=obj;
 if(pages>1&&!options.firstFrame)throw bad('frames');
 const check=()=>{if(isCancelled())throw bad('cancelled');};
 check();
 const resize=geometry(obj,options.resize);
 const pipeline=()=>{
  let p=engine().autoOrient();
  if(resize)p=p.resize(resize.width,resize.height,{fit:resize.fit,background:options.background});
  if(options.format==='jpeg'||!options.alpha)p=p.flatten({background:options.background});
  if(options.metadata)p=p.keepExif().keepXmp().keepIptc();
  if(options.icc)p=p.keepIccProfile();
  return p;
 };
 const stem=cleanStem((options.prefix||'')+path.parse(file).name);
 const ext=options.format==='jpeg'?'jpg':options.format;
 const temp=path.join(dir,`.mezo-${randomUUID()}.tmp`), trial=`${temp}.candidate`, stage=`${temp}.stage`;
 const density=options.resize?.dpi;
 const encoding=()=>density?(options.metadata?pipeline():sharp(stage,{limitInputPixels:MAX_PIXELS,failOn:'warning'}).timeout({seconds:35})).withDensity(density):pipeline();
 try{
  // Sharp's withDensity keeps metadata, so strip the original metadata first
  // via a lossless intermediate when preservation is not selected.
  if(density&&!options.metadata){await pipeline().png({compressionLevel:1}).toFile(stage);check();}
  let quality=options.quality;
  let info=await encode(encoding(),options.format,quality,options.lossless).toFile(temp);
  if(options.targetBytes&&info.size>options.targetBytes){
   if(quality<=1)throw bad('targetMiss');
   check();
   let candidate=await encode(encoding(),options.format,1).toFile(trial);
   if(candidate.size>options.targetBytes)throw bad('targetMiss');
   await fs.rename(trial,temp);info=candidate;
   let lo=1,hi=quality;
   while(hi-lo>1){
    check();
    const mid=(lo+hi)>>1;
    candidate=await encode(encoding(),options.format,mid).toFile(trial);
    if(candidate.size<=options.targetBytes){await fs.rename(trial,temp);info=candidate;lo=mid;}
    else hi=mid;
   }
   quality=lo;
  }
  check();
  for(let i=0;i<10000;i++){
   check();
   const name=`${stem}${i?` (${i})`:''}.${ext}`;
   try{await fs.link(temp,path.join(dir,name));return {name,size:info.size,width:info.width,height:info.height,originalSize:stat.size,quality};}
   catch(e){if(e.code!=='EEXIST')throw e;}
  }
  throw bad('collision');
 }finally{await Promise.all([temp,trial,stage].map(p=>fs.rm(p,{force:true}).catch(()=>{})));}
}

module.exports={extensions,formats,capabilities,inspect,convert,codeFor,bad,MAX_PIXELS,MAX_BYTES};
