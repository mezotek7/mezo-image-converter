'use strict';
const {test}=require('node:test'), A=require('node:assert/strict'),sharp=require('sharp'),fs=require('node:fs/promises'),os=require('node:os'),path=require('node:path');
const E=require('../src/main/engine.cjs');
const def={format:'png',quality:84,alpha:true,background:'#fff2cd',prefix:'',firstFrame:false};
async function workspace(t){const d=await fs.mkdtemp(path.join(os.tmpdir(),'mezo-test-'));t.after(()=>fs.rm(d,{force:true,recursive:true}));return d;}
const fresh=(w=320,h=180)=>sharp({create:{width:w,height:h,channels:4,background:{r:19,g:78,b:233,alpha:.4}}});
test('codec round trips and format/dimensions',async t=>{
 const d=await workspace(t);
 A.deepEqual(await E.capabilities(),['jpeg','png','webp','avif','tiff']);
 const makers={jpg:p=>p.jpeg(),png:p=>p.png(),webp:p=>p.webp(),avif:p=>p.avif(),tiff:p=>p.tiff(),gif:p=>p.gif()};
 for(const [from,to] of [['jpg','png'],['png','jpeg'],['png','webp'],['jpg','avif'],['webp','jpeg'],['tiff','png'],['png','tiff'],['avif','png'],['gif','png']]){
  const a=path.join(d,`${from}-${to}.${from}`);await makers[from](fresh()).toFile(a);
  const item=await E.inspect(a);A.equal(item.width,320);A.equal(item.height,180);A.ok(item.thumb.startsWith('data:image/webp;'));
  const out=await E.convert(a,d,{...def,format:to});
  const outPath=path.join(d,out.name), m=await sharp(outPath).metadata();await sharp(outPath).raw().toBuffer();
  A.equal(m.format,to==='avif'?'heif':to);A.equal(m.width,320);A.equal(m.height,180);A.equal((await fs.stat(outPath)).size,out.size);
 }
});
test('existing paths are never overwritten incl. concurrent same names; Arabic names',async t=>{
 const base=await workspace(t);const d=path.join(base,'نتائج');await fs.mkdir(d);const a=path.join(d,'صورة.png');await fs.writeFile(a,await fresh().png().toBuffer());const input=await fs.readFile(a);
 const a1=E.convert(a,d,def), a2=E.convert(a,d,def);const written=(await Promise.all([a1,a2])).map(x=>x.name).sort();
 A.deepEqual(written,['صورة (1).png','صورة (2).png']); A.deepEqual(await fs.readFile(a),input);
 A.equal((await fs.readdir(d)).length,3);
});
test('flatten color, alpha, ICC opt-in and EXIF orientation',async t=>{
 const d=await workspace(t);const p=path.join(d,'alpha.png');await sharp({create:{width:30,height:18,channels:4,background:'#00000000'}}).png().toFile(p);
 const a=await E.convert(p,d,def), b=await E.convert(p,d,{...def,format:'jpeg'});
 A.equal((await sharp(path.join(d,a.name)).metadata()).hasAlpha,true);
 const rgb=(await sharp(path.join(d,b.name)).raw().toBuffer()).subarray(0,3);A.ok(rgb.every((v,i)=>Math.abs(v-[255,242,205][i])<5));
 const j=path.join(d,'rotate.jpg');await fresh(40,12).jpeg().withMetadata({orientation:6,icc:'srgb'}).toFile(j);
 A.equal((await E.inspect(j)).width,12);const c=await E.convert(j,d,{...def,icc:true,format:'jpeg'});const info=await sharp(path.join(d,c.name)).metadata();A.ok(info.icc);A.equal(info.orientation,undefined);A.equal(info.width,12);A.equal(info.height,40);
});
test('invalid images, disguised input, large limit and cooperative cancellation',async t=>{
 const d=await workspace(t);const damaged=path.join(d,'damaged.png');await fs.writeFile(damaged,Buffer.from([137,80,78,71,13,10,26,10]));await A.rejects(E.inspect(damaged),{mezo:'corrupt'});
 const disguised=path.join(d,'svg.png');await fs.writeFile(disguised,'<svg xmlns="http://www.w3.org/2000/svg"/>');await A.rejects(E.inspect(disguised),{mezo:'unsupported'});
 const huge=path.join(d,'huge.gif');await fs.writeFile(huge,'');await fs.truncate(huge,E.MAX_BYTES+1);await A.rejects(E.inspect(huge),{mezo:'limit'});
 const valid=path.join(d,'input.png');await fresh(4100,2500).png().toFile(valid);let i=0;await A.rejects(E.convert(valid,d,def,()=>++i>=2),{mezo:'cancelled'});
 A.equal((await fs.readdir(d)).some(x=>x.startsWith('.mezo-')),false);A.equal((await fs.readdir(d)).some(x=>x.includes('(1)')),false);
});
test('animate only with explicit consent',async t=>{
 const d=await workspace(t);const a=path.join(d,'animated.gif');const pixels=Buffer.from([255,0,0,255,255,0,0,255,0,0,255,255,0,0,255,255]);
 await sharp(pixels,{raw:{width:2,height:2,channels:4,pageHeight:1}}).gif({delay:[80,100]}).toFile(a);
 A.equal((await E.inspect(a)).pages,2);await A.rejects(E.convert(a,d,def),{mezo:'frames'});
 const o=await E.convert(a,d,{...def,firstFrame:true});A.equal((await sharp(path.join(d,o.name)).metadata()).height,1);
});
test('resize Fit, Fill canvas, Crop, Stretch, locked width and percentage',async t=>{
 const d=await workspace(t); const a=path.join(d,'input.png');const source=await fresh(320,180).png().toBuffer();await fs.writeFile(a,source);
 let index=0;
 for(const [set,expected] of [[{},[100,56]], [{fit:'contain'},[100,100]], [{fit:'cover'},[100,100]], [{fit:'fill'},[100,100]], [{keepRatio:true},[100,56]], [{dimMode:'percent'},[80,45]]]){
  const o=await E.convert(a,d,{...def,resize:{dimMode:'pixels',width:100,height:100,percent:25,fit:'inside',keepRatio:false,dpi:0,...set},prefix:`${++index}-`});
  const m=await sharp(path.join(d,o.name)).metadata();A.deepEqual([m.width,m.height],expected);A.equal(o.originalSize,source.length);A.equal(m.hasAlpha,true);
  if(set.fit==='contain'){const b=await sharp(path.join(d,o.name)).raw().toBuffer();A.deepEqual([...b.subarray(0,4)],[255,242,205,255]);}
 }
 const originalMeta=path.join(d,'input-meta.jpg');await fresh().jpeg().withExif({IFD0:{Artist:'Never copy me'},IFD3:{GPSLatitudeRef:'N',GPSLatitude:'1/1 2/1 3/1'}}).toFile(originalMeta);
 const j=await E.convert(originalMeta,d,{...def,format:'jpeg',resize:{dimMode:'pixels',width:100,height:100,percent:25,fit:'inside',keepRatio:false,dpi:300}});
 const jm=await sharp(path.join(d,j.name)).metadata();A.equal(jm.density,300);A.ok(jm.exif);A.equal(jm.exif.includes(Buffer.from('Never copy me')),false);A.deepEqual([jm.width,jm.height],[100,56]);
 await A.rejects(E.convert(a,d,{...def,resize:{dimMode:'pixels',width:16000,height:16000,fit:'fill',keepRatio:false,dpi:0}}),{mezo:'limit'});
 A.deepEqual(await fs.readFile(a),source);
});
test('target compression verifies actual bytes and does not export if unattainable',async t=>{
 const d=await workspace(t);const a=path.join(d,'in.png');let seed=120;
 const data=Buffer.alloc(320*240*3);for(let i=0;i<data.length;i++){seed^=seed<<13;seed^=seed>>>17;seed^=seed<<5;data[i]=seed&255;}
 await sharp(data,{raw:{width:320,height:240,channels:3}}).png().toFile(a);
 const first=await E.convert(a,d,{...def,format:'jpeg',quality:93,prefix:'maximum-'});
 const max=Math.round(first.size*.65);
 const reduced=await E.convert(a,d,{...def,format:'jpeg',quality:93,targetBytes:max,prefix:'target-'});
 A.ok(reduced.quality<93);A.ok(reduced.size<=max);A.equal((await fs.stat(path.join(d,reduced.name))).size,reduced.size);
 const meta=await sharp(path.join(d,reduced.name)).metadata();A.deepEqual([meta.width,meta.height],[320,240]);
 await A.rejects(E.convert(a,d,{...def,format:'jpeg',targetBytes:1,prefix:'impossible-'}),{mezo:'targetMiss'});
 A.ok(!(await fs.readdir(d)).some(f=>f.startsWith('impossible-')||f.startsWith('.mezo-')));
});
test('lossless mode retains opaque pixels',async t=>{
 const d=await workspace(t);const a=path.join(d,'flat.png');
 const pattern=Buffer.alloc(72*36*3);for(let i=0;i<pattern.length;i++)pattern[i]=(i*11+i%7)%246;
 await sharp(pattern,{raw:{width:72,height:36,channels:3}}).png().toFile(a);
 for(const format of ['webp','avif']){const w=await E.convert(a,d,{...def,format,lossless:true});
 A.deepEqual(await sharp(path.join(d,w.name)).raw().toBuffer(),pattern,format);}
});
