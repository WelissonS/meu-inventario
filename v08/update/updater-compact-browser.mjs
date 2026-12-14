import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createRequire} from 'node:module';
import {applyLayout} from '../layout/mi08-layout.mjs';
import {applyPolish} from '../layout/mi08-polish.mjs';
const require=createRequire(new URL('../../mobile/package.json',import.meta.url));
const {chromium}=require('playwright-core');
const html=applyPolish(applyLayout(await readFile(new URL('../../index.html',import.meta.url),'utf8')));
const fixture=html.slice(0,html.indexOf('<script>'))+'</body></html>';
const source=await readFile(new URL('./android/update-ui.js',import.meta.url),'utf8');
const browser=await chromium.launch({executablePath:process.env.CHROME_BIN||'/usr/bin/google-chrome',headless:true,args:['--no-sandbox']});
try{
 for(const [width,height] of [[360,640],[412,915],[800,1280],[800,480],[1280,800]]){
  const page=await browser.newPage({viewport:{width,height},isMobile:true,hasTouch:true,deviceScaleFactor:1});
  await page.route('**/*',r=>r.abort());
  await page.setContent(fixture);
  await page.addStyleTag({content:':root{--inventory-native-top:24px;--inventory-native-bottom:24px}'});
  await page.evaluate(()=>{
   window.db={schemaVersion:1,items:[]};window.localSessionHeld07=false;
   window.localGate07={checkCurrent:()=>({status:'current_matches'}),getConfirmedRaw:()=>JSON.stringify(db)};
   window.__inventoryNativeBoot={primaryStorage:'sqlite'};
   window.testOffer={ok:true,action:'offer',versionName:'0.8.102',versionCode:1102,bytes:6291456,notes:Array.from({length:20},(_,i)=>'Ajustes '+i+': Descrição longa das melhorias desta versão. '.repeat(3))};
   window.testBytes=0;window.testFinish=null;
   window.Capacitor={Plugins:{InventoryUpdate:{check:async()=>testOffer,progress:async()=>({bytes:testBytes,total:testOffer.bytes}),download:()=>new Promise(resolve=>window.testFinish=resolve)},InventoryGoogle:{automaticTrialState:async()=>({ok:true,busy:false})}}};
  });
  await page.addScriptTag({content:source});
  await page.locator('#native-update-prompt').waitFor();
  const geometry=()=>page.evaluate(()=>{
   const r=s=>{const n=document.querySelector(s),b=n.getBoundingClientRect();return {top:b.top,bottom:b.bottom,height:b.height,scroll:n.scrollHeight,client:n.clientHeight,overflow:getComputedStyle(n).overflowY}};
   return {page:r('.mu-page'),content:r('.mu-content'),notes:r('.mu-notes'),identity:r('.mu-identity'),bottom:r('.mu-bottom'),preserve:r('.mu-preserve'),buttons:r('.mu-buttons'),root:window.scrollY};
  });
  for(const theme of ['dark','light']){
   await page.evaluate(t=>document.body.classList.toggle('light',t==='light'),theme);
   await page.locator('.mu-notes').focus();
   const frame=await page.locator('.mu-notes').evaluate(n=>({border:getComputedStyle(n).borderTopWidth,outline:getComputedStyle(n).outlineStyle,shadow:getComputedStyle(n).boxShadow}));
   assert.deepEqual(frame,{border:'0px',outline:'none',shadow:'none'});
   const g=await geometry();
   assert.ok(g.identity.top>=24,width+' top safe area');
   assert.ok(g.buttons.bottom<=height-24-10,width+' bottom safe area');
   assert.ok(g.notes.height>35,width+' readable notes');
   assert.equal(g.notes.overflow,'auto');assert.equal(g.content.overflow,'hidden');
   assert.ok(g.notes.scroll>g.notes.client,width+' long notes scroll');
   assert.ok(g.preserve.bottom<=g.bottom.top+1,width+' no footer overlap');
   assert.equal(g.root,0);
  }
  const before=await geometry();
  const session=await page.context().newCDPSession(page);
  const rect=await page.locator('.mu-notes').boundingBox();
  const x=Math.round(rect.x+rect.width/2),y=Math.round(rect.y+rect.height-10),end=Math.round(rect.y+8);
  await session.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]});
  for(let i=1;i<=10;i++){await session.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x,y:Math.round(y+(end-y)*i/10)}]});await page.waitForTimeout(20)}
  await session.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  await page.waitForFunction(()=>document.querySelector('.mu-notes').scrollTop>0);
  const after=await geometry();assert.equal(before.buttons.top,after.buttons.top);
  await session.detach();
  await page.getByRole('button',{name:'Atualizar agora',exact:true}).click();
  await page.waitForFunction(()=>typeof window.testFinish==='function');
  assert.equal(await page.locator('.mu-progress-head strong').textContent(),'0%');
  await page.evaluate(()=>{window.testBytes=3145728});
  await page.waitForFunction(()=>document.querySelector('.mu-progress-head strong').textContent==='50%');
  assert.equal(await page.locator('.mu-bytes').textContent(),'3,00 MB de 6,00 MB');
  await page.evaluate(()=>{window.testBytes=testOffer.bytes});
  await page.waitForFunction(()=>document.querySelector('.mu-progress-head strong').textContent==='100%');
  assert.match(await page.locator('.mu-progress-head span').textContent(),/Conferindo/);
  assert.equal(await page.getByRole('button',{name:'Atualizar agora',exact:true}).isDisabled(),true);
  await page.evaluate(()=>window.testFinish({ok:true,ready:true}));
  await page.getByRole('button',{name:'Instalar agora',exact:true}).waitFor();
  assert.match(await page.locator('.mu-status').textContent(),/APK verificado/);
  const ready=await geometry();assert.ok(ready.buttons.bottom<=height-34,width+' ready safe bottom');assert.ok(ready.notes.height>20,width+' notes remain accessible during progress');
  await page.getByRole('button',{name:'Instalar depois',exact:true}).click();
  assert.equal(await page.locator('#native-update-prompt').count(),0);
  await page.close();
  console.log('Compact updater safe margins, swipe and real-byte progress passed: '+width+'x'+height);
 }
 const short=await browser.newPage({viewport:{width:412,height:915},isMobile:true,hasTouch:true,deviceScaleFactor:1});
 await short.route('**/*',r=>r.abort());await short.setContent(fixture);
 await short.addStyleTag({content:':root{--inventory-native-top:24px;--inventory-native-bottom:24px}'});
 await short.evaluate(()=>{
  window.db={schemaVersion:1,items:[]};window.localSessionHeld07=false;window.localGate07={checkCurrent:()=>({status:'current_matches'}),getConfirmedRaw:()=>JSON.stringify(db)};window.__inventoryNativeBoot={primaryStorage:'sqlite'};
  window.Capacitor={Plugins:{InventoryUpdate:{check:async()=>({ok:true,action:'ready',versionName:'0.8.102',versionCode:1102,bytes:6291456,notes:['Ajustes: Uma pequena melhoria.']})}}};
 });
 await short.addScriptTag({content:source});await short.locator('#native-update-prompt').waitFor();
 const small=await short.evaluate(()=>{const n=document.querySelector('.mu-notes'),p=document.querySelector('.mu-preserve').getBoundingClientRect(),b=document.querySelector('.mu-bottom').getBoundingClientRect();return {scroll:n.scrollHeight,client:n.clientHeight,gap:b.top-p.bottom,bottom:b.bottom,percent:document.querySelector('.mu-progress-head strong').textContent}});
 assert.ok(small.scroll<=small.client+1);assert.ok(small.gap>=12&&small.gap<=25);assert.ok(small.bottom<850);assert.equal(small.percent,'100%');
 await short.close();console.log('Compact updater short notes and already verified APK passed');
}finally{await browser.close()}
