'use strict';
const {_electron:electron,expect}=require('@playwright/test');
const A=require('node:assert/strict'),fs=require('node:fs/promises'),path=require('node:path'),os=require('node:os'),sharp=require('sharp');
(async()=>{
 const screenshots=path.resolve(process.env.MEZO_SCREENSHOTS_DIR||'artifacts/screenshots');await fs.mkdir(screenshots,{recursive:true});
 const tmp=await fs.mkdtemp(path.join(os.tmpdir(),'mezo-phase5-')), out=path.join(tmp,'out');await fs.mkdir(out);
 const source=path.join(tmp,'Noise.png');const raw=Buffer.alloc(320*240*3);let seed=120;
 for(let i=0;i<raw.length;i++){seed^=seed<<13;seed^=seed>>>17;seed^=seed<<5;raw[i]=seed&255;}
 await sharp(raw,{raw:{width:320,height:240,channels:3}}).png().toFile(source);
 const app=await electron.launch({executablePath:require('electron'),args:[path.resolve('.'),`--user-data-dir=${tmp}/prefs`,'--no-sandbox','--lang=en-US']});
 const select=(paths)=>app.evaluate(({dialog},v)=>{dialog.showOpenDialog=async()=>({canceled:false,filePaths:v});},paths);
 try{
  const w=await app.firstWindow();
  await expect(w.locator('.footer-ver')).toHaveText(`v${require('../package.json').version}`);await select([source]);await w.getByRole('button',{name:'Add images',exact:true}).click();await expect(w.locator('.recent-image bdi')).toHaveText('Noise.png');
  await w.getByRole('button',{name:'Compress',exact:true}).click();await select([out]);await w.getByRole('button',{name:'Choose folder'}).click();
  await w.getByRole('spinbutton',{name:/Maximum size per image/}).fill('37');await w.getByRole('button',{name:'Compress images',exact:true}).click();
  await expect(w.locator('.comparison')).toContainText('smaller');const jpg=path.join(out,'Noise.jpg');A.ok((await fs.stat(jpg)).size<=37*1024);const j=await sharp(jpg).metadata();A.deepEqual([j.width,j.height],[320,240]);
  await w.screenshot({path:path.join(screenshots,'Mezo-Compress.png')});
  await w.getByRole('button',{name:'Resize',exact:true}).click();await w.getByRole('combobox',{name:'Format',exact:true}).selectOption('png');await w.getByRole('combobox',{name:'Size preset'}).selectOption('1080x1350');
  await w.getByRole('combobox',{name:/Fit mode/}).selectOption('cover');await w.getByRole('spinbutton',{name:/Print density/}).fill('300');await w.getByRole('button',{name:'Resize images',exact:true}).click();
  await expect(w.locator('.result')).toContainText('1080 × 1350');const resized=await sharp(path.join(out,'Noise.png')).metadata();A.deepEqual([resized.width,resized.height],[1080,1350]);A.ok(resized.density>=299&&resized.density<=301);
  await w.getByRole('combobox',{name:'Sizing method'}).selectOption('percent');await w.getByRole('spinbutton',{name:/Scale/}).fill('50');await w.getByRole('button',{name:'Resize images',exact:true}).click();
  await expect(w.locator('.result')).toContainText('160 × 120');const small=await sharp(path.join(out,'Noise (1).png')).metadata();A.deepEqual([small.width,small.height],[160,120]);
  await w.getByRole('button',{name:'Language',exact:true}).click();await expect(w.locator('html')).toHaveAttribute('dir','rtl');await w.getByRole('button',{name:'داكن',exact:true}).click();await expect(w.locator('html')).toHaveAttribute('data-theme','dark');
  await w.evaluate(()=>document.querySelector('main').scrollTop=0);await w.screenshot({path:path.join(screenshots,'Mezo-Resize-RTL.png')});
  A.equal((await fs.readdir(out)).length,3); A.equal((await sharp(source).metadata()).width,320);
  console.log('PASS phase 5 Electron UI: verified target-size JPG, before/after, 1080x1350 crop with 300 DPI, 50% resize, original unchanged, Arabic RTL/dark.');
 }finally{await app.close();await fs.rm(tmp,{force:true,recursive:true});}
})().catch(e=>{console.error(e);process.exitCode=1;});
