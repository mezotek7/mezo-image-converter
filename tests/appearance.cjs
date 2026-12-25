'use strict';
const {_electron:electron,expect}=require('@playwright/test');
const fs=require('node:fs/promises'),path=require('node:path'),os=require('node:os'),assert=require('node:assert/strict');
(async()=>{
 const screenshots=path.resolve(process.env.MEZO_SCREENSHOTS_DIR||'artifacts/screenshots');await fs.mkdir(screenshots,{recursive:true});
 const tmp=await fs.mkdtemp(path.join(os.tmpdir(),'mezo-design-'));const label=process.argv[2]||'after';
 let app;
 try{
  await fs.writeFile(path.join(tmp,'prefs.json'),JSON.stringify({lang:'ar',theme:'light'}));
  app=await electron.launch({executablePath:require('electron'),args:[path.resolve('.'),`--user-data-dir=${tmp}`,'--no-sandbox']});
  const w=await app.firstWindow();await expect(w.locator('html')).toHaveAttribute('dir','rtl');
  await expect(w.getByRole('heading',{name:'حوّل صورك. وخليها عندك.'})).toBeVisible();
  await w.evaluate(()=>document.fonts.ready);
  if(label==='after'){
   const info=await w.evaluate(()=>({font:getComputedStyle(document.querySelector('.hero h1')).fontFamily,loaded:document.fonts.check('700 32px Cairo','تغيير المقاس'),bg:getComputedStyle(document.body).backgroundColor,top:getComputedStyle(document.querySelector('.top')).backgroundColor}));
   assert.match(info.font,/Cairo/);assert.equal(info.loaded,true);assert.equal(info.bg,'rgb(239, 228, 210)');assert.equal(info.top,'rgb(248, 239, 222)');
  }
  await w.mouse.move(1,1);await w.screenshot({path:path.join(screenshots,`Mezo-Arabic-Light-${label}.png`)});
  if(label==='after'){
   await w.getByRole('button',{name:'حول البرنامج',exact:true}).click();await expect(w.getByText('© 2026 Hussein Gramon')).toBeVisible();
   await w.getByRole('button',{name:'داكن',exact:true}).click();await expect(w.locator('html')).toHaveAttribute('data-theme','dark');await w.screenshot({path:path.join(screenshots,'Mezo-About-Dark.png')});
  }
  console.log(`Checked Arabic light ${label}.`);
 }finally{if(app)await app.close();await fs.rm(tmp,{recursive:true,force:true});}
})().catch(e=>{console.error(e);process.exitCode=1;});
