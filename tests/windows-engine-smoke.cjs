const E=require('../src/main/engine.cjs'), sharp=require('sharp'), a=require('assert/strict'), fs=require('fs/promises'), path=require('path');
console.log('windows engine starting',process.platform, process.versions.node);
(async()=>{
 const folder=await fs.mkdtemp(path.join(require('os').tmpdir(),'mezo-windows-'));
 try {
 const inPath=path.join(folder,'sample.png');
 await sharp({create:{width:96,height:72,channels:4,background:'#67a24285'}}).png().toFile(inPath);
 const all=await E.capabilities();a.deepEqual(all,['jpeg','png','webp','avif','tiff']);
 const before=await fs.readFile(inPath);const seen=await E.inspect(inPath);a.equal(seen.width,96);
 for(const format of all){ const out=await E.convert(inPath,folder,{format,quality:85,alpha:true,background:'#fff2cd',prefix:'Out-',firstFrame:false});const m=await sharp(path.join(folder,out.name)).metadata();a.equal(m.width,96);a.equal(m.height,72);a.equal(m.hasAlpha,format!=='jpeg');console.log(out.name,m.format,m.width,m.height,m.hasAlpha); }
 a.deepEqual(await fs.readFile(inPath),before);console.log('PASS Windows x64 packaged Sharp/libvips engine');
 } finally { await fs.rm(folder,{recursive:true,force:true}); }
})().catch(e=>{console.error(e);process.exitCode=1;});
