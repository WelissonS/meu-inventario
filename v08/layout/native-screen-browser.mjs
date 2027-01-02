// Browser checks use real APK CSS and chat markup, synthetic inventory only.
import assert from 'node:assert/strict';
import {readFile,mkdtemp,rm} from 'node:fs/promises';
import {createServer} from 'node:https';
import {execFileSync} from 'node:child_process';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createRequire} from 'node:module';
import {applyLayout} from './mi08-layout.mjs';
import {mountProductAi08} from './product-ai-ui.mjs';
import {createLinkPhotoPolicy08,mountLinkGallery08} from './link-photo-policy.mjs';
import {applyPolish,productQuickActions} from './mi08-polish.mjs';
const require=createRequire(new URL('../../mobile/package.json',import.meta.url));
const {chromium}=require('playwright-core');
const html=applyPolish(applyLayout(await readFile(new URL('../../index.html',import.meta.url),'utf8')));
const source=html.slice(html.indexOf('<script>')+8,html.lastIndexOf('</script>'));
const begin=source.indexOf('function chatPage07(){'),end=source.indexOf(' const feed=',begin);
const markup=JSON.parse(source.slice(source.indexOf('main.innerHTML=',begin)+15,end).trim().replace(/;$/,''));
const fixture=html.slice(0,html.indexOf('<script>'))+'</body></html>';
const navStart=source.lastIndexOf('function fixNav(){'),navEnd=source.indexOf('function menu(',navStart);
const navSource=source.slice(navStart,navEnd);
const browser=await chromium.launch({executablePath:process.env.CHROME_BIN||'/usr/bin/google-chrome',headless:true,args:['--no-sandbox']});
try{
 for(const [width,height] of [[360,740],[412,915],[800,1280],[1280,800],[800,480]]){
  const page=await browser.newPage({viewport:{width,height},hasTouch:true,isMobile:true,deviceScaleFactor:1});
  await page.route('**/*',route=>route.abort());
  await page.setContent(fixture);
  await page.addStyleTag({content:'body{padding-top:max(env(safe-area-inset-top,0px),var(--inventory-native-top,0px))} :root{--inventory-native-top:26px;--inventory-native-bottom:28px}'});
  await page.evaluate(({markup,navSource})=>{
   document.querySelector('header').innerHTML='<h1>Meu Inventário</h1>';
   new Function('view','$','ico',navSource+';fixNav();')('Início',s=>document.querySelector(s),()=>'<svg class="ico" viewBox="0 0 24 24"><path d="M4 12h16"/></svg>');
   document.querySelector('#main').innerHTML=markup;
   document.querySelector('#chat-prompts07').innerHTML='<button>Meu estoque</button><button>Vencimentos</button>';
   document.querySelector('#chat-mode-note07').textContent='Consultas simples do estoque ficam no aparelho. Outras perguntas usam a IA protegida, com confirmação.';
  },{markup,navSource});
  const tabs=await page.locator('#nav .bar05 button').evaluateAll(bs=>bs.map(b=>({label:b.textContent.trim(),width:b.getBoundingClientRect().width,active:b.classList.contains('active')})));
  assert.deepEqual(tabs.map(b=>b.label),['Início','Produtos','Alertas','Ajustes']);
  assert.ok(tabs[0].active&&tabs.slice(1).every(b=>!b.active));
  assert.ok(Math.max(...tabs.map(b=>b.width))-Math.min(...tabs.map(b=>b.width))<=1,'four equal-width navigation buttons');
  for(const theme of ['dark','light']){
   await page.evaluate(t=>document.body.classList.toggle('light',t==='light'),theme);
   const before=await page.evaluate(()=>{
    const r=s=>{const b=document.querySelector(s).getBoundingClientRect();return {top:b.top,bottom:b.bottom,height:b.height}};
    const scroll=document.querySelector('.mi08-chat-scroll');
    return {head:r('header'),main:r('#main'),nav:r('#nav'),composer:r('.chat07-composer'),scroll:r('.mi08-chat-scroll'),scrollWidth:document.documentElement.scrollWidth,scrollHeight:document.documentElement.scrollHeight,scrollbar:getComputedStyle(scroll).scrollbarWidth,innerHeight};
   });
   const label=width+'x'+height+' '+theme;
   assert.ok(before.head.top>=25,label+' system status inset');
   assert.ok(before.composer.bottom<=before.nav.top+1,label+' composer above nav');
   assert.ok(before.scroll.bottom<=before.composer.top+1,label+' no overlap');
   assert.ok(before.nav.bottom<=height-27&&before.nav.bottom>=height-29,label+' exactly one system navigation inset');
   assert.equal(await page.locator('#nav').evaluate(e=>getComputedStyle(e).paddingBottom),'6px',label+' no duplicated bottom inset');
   assert.ok(before.scrollWidth<=width+1&&before.scrollHeight<=height+1,label+' root not scrolling');
   assert.equal(before.scrollbar,'none');
   await page.evaluate(()=>{
    const feed=document.querySelector('#chat-feed07');feed.innerHTML='<article class="chat07-msg assistant">Welcome</article>'+Array.from({length:30},(_,i)=>'<article class="chat07-msg user">Question '+i+'</article><article class="chat07-msg assistant">Response '+i+'</article>').join('');
    const scroll=document.querySelector('.mi08-chat-scroll');scroll.scrollTop=scroll.scrollHeight;
   });
   const after=await page.evaluate(()=>({nav:document.querySelector('#nav').getBoundingClientRect().top,composer:document.querySelector('.chat07-composer').getBoundingClientRect().top,offset:document.querySelector('.mi08-chat-scroll').scrollTop,root:window.scrollY}));
   assert.ok(after.offset>0,label+' long chat remains scrollable');
   assert.ok(Math.abs(after.nav-before.nav.top)<1&&Math.abs(after.composer-before.composer.top)<1,label+' fixed shell');
   assert.equal(after.root,0,label+' document does not move');
   await page.evaluate(()=>document.querySelector('#chat-feed07').replaceChildren());
  }
  await page.evaluate(()=>{document.querySelector('#main').innerHTML='<div class="home05"><h2>Estoque</h2><div>10 unidades</div></div>'});
  assert.equal(await page.evaluate(()=>document.querySelector('#main').scrollHeight<=document.querySelector('#main').clientHeight+1),true,width+' short home fits');
  await page.evaluate(()=>{document.querySelector('#main').innerHTML='<div class="filters05">Filtros</div><div id="results">'+Array.from({length:50},()=>'<div class="pc05">Produto experimental</div>').join('')+'</div>';document.querySelector('#main').scrollTop=9999});
  assert.ok(await page.evaluate(()=>document.querySelector('#main').scrollTop>0&&window.scrollY===0),width+' long products scroll only inside main');
  // Real compositor-dispatched finger swipes starting on a settings row.
  await page.evaluate(()=>{
   const main=document.querySelector('#main');
   main.innerHTML='<h2>Ajustes</h2>'+Array.from({length:4},(_,group)=>'<h3>Seção '+group+'</h3><div class="list05 mi08-settings-cards">'+Array.from({length:8},(_,i)=>'<button class="srow05 btnrow05"><span class="tx"><strong>Opção '+i+'</strong><small>Descrição da configuração</small></span></button>').join('')+'</div>').join('');
   main.scrollTop=0;
  });
  const session=await page.context().newCDPSession(page);
  const pos=await page.evaluate(()=>{
   const main=document.querySelector('#main').getBoundingClientRect();
   const rows=[...document.querySelectorAll('.mi08-settings-cards button')].map(e=>e.getBoundingClientRect());
   const row=rows.find(r=>r.top>main.top+100&&r.bottom<main.bottom-8)||rows.find(r=>r.top>main.top+20&&r.bottom<main.bottom);
   return {x:Math.round(row.left+Math.min(40,row.width/2)),y:Math.round(row.top+row.height/2),end:Math.round(main.top+8),nav:document.querySelector('#nav').getBoundingClientRect().top,head:document.querySelector('header').getBoundingClientRect().top};
  });
  await session.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:pos.x,y:pos.y}]});
  for(let i=1;i<=12;i++){await session.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:pos.x,y:Math.round(pos.y+(pos.end-pos.y)*i/12)}]});await page.waitForTimeout(18)}
  await session.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  await page.waitForFunction(()=>document.querySelector('#main').scrollTop>25,{},{timeout:3000});
  const gesture=await page.evaluate(()=>({nav:document.querySelector('#nav').getBoundingClientRect().top,head:document.querySelector('header').getBoundingClientRect().top,scroll:document.querySelector('#main').scrollTop,root:window.scrollY}));
  assert.ok(gesture.scroll>25&&gesture.root===0,width+' actual touch gesture scrolls settings');
  assert.ok(Math.abs(gesture.nav-pos.nav)<1&&Math.abs(gesture.head-pos.head)<1,width+' swipe does not move shell');
  await session.detach();
  console.log('Native touch swipe passed: '+width+'x'+height);
  // Real form and modal layout with reserved Android system bar space.
  for(const theme of ['dark','light']){
   await page.evaluate(t=>{
    document.body.classList.toggle('light',t==='light');
    const d=document.querySelector('#dlg');
    d.innerHTML='<button class="close" aria-label="Fechar">×</button><button class="back">Voltar</button><h2>Cadastro manual</h2><form id="addf">'+Array.from({length:24},(_,i)=>'<label>Campo '+i+'</label><input value="Teste '+i+'">').join('')+'<div class="form-footer"><button class="primary full" type="submit">Salvar cadastro</button></div></form>';
    d.showModal();d.scrollTop=0;
   },theme);
   const geometry=await page.evaluate(()=>{
    const d=document.querySelector('#dlg'),f=d.querySelector('.form-footer'),b=f.querySelector('button');
    const r=e=>{const a=e.getBoundingClientRect();return {top:a.top,bottom:a.bottom,left:a.left,right:a.right}};
    return {dialog:r(d),footer:r(b),back:r(d.querySelector('.back')),height:innerHeight,overflow:d.scrollHeight>d.clientHeight,border:getComputedStyle(d).borderTopWidth};
   });
   assert.ok(geometry.dialog.top>=25&&geometry.dialog.bottom<=height-27,width+' safe dialog bounds '+JSON.stringify(geometry));
   assert.ok(geometry.footer.bottom<=height-27&&geometry.footer.top>=26,width+' save button inside system bars '+JSON.stringify(geometry));
   assert.ok(geometry.overflow,width+' long dialog scrolls');
   assert.equal(geometry.border,'0px');
   await page.evaluate(()=>{const d=document.querySelector('#dlg');d.scrollTop=d.scrollHeight;});
   const after=await page.evaluate(()=>{const d=document.querySelector('#dlg'),b=d.querySelector('.form-footer button').getBoundingClientRect(),back=d.querySelector('.back').getBoundingClientRect();return {scroll:d.scrollTop,bottom:b.bottom,top:b.top,backTop:back.top,root:window.scrollY}});
   assert.ok(after.scroll>0&&after.root===0&&after.bottom<=height-27&&after.top>=26,width+' form scroll remains inside safe area '+JSON.stringify(after));
   assert.ok(after.backTop>=25,width+' back remains visible');
   await page.evaluate(()=>{const d=document.createElement('dialog');d.id='dlg06';d.innerHTML='<h2>Escolher foto</h2>'+Array.from({length:60},()=>'<p>Conteúdo de teste</p>').join('');document.body.append(d);d.showModal()});
   const child=await page.evaluate(()=>{const d=document.querySelector('#dlg06'),r=d.getBoundingClientRect();return {top:r.top,bottom:r.bottom,overflow:d.scrollHeight>d.clientHeight}});
   assert.ok(child.top>=33&&child.bottom<=height-35&&child.overflow,width+' secondary dialog safe bounds '+JSON.stringify(child));
   await page.evaluate(()=>{document.querySelector('#dlg06').close();document.querySelector('#dlg06').remove();document.querySelector('#dlg').close()});
  }
  // Use the actual APK quick action renderer with fictional product data.
  const quick=productQuickActions('fictional',{barcode:'78912345678901234567890'},s=>JSON.stringify(s).replaceAll('"','&quot;'),s=>String(s),()=>'<svg class="ico" viewBox="0 0 24 24"><path d="M4 12h16"/></svg>',Boolean);
  for(const theme of ['dark','light']){
   await page.evaluate(({quick,theme})=>{
    document.body.classList.toggle('light',theme==='light');
    const d=document.querySelector('#dlg');d.innerHTML='<h2>Produto experimental</h2>'+quick+'<p>Em estoque</p>';d.showModal();
    window.productActionCalls=[];window.addForm=id=>productActionCalls.push(['add',id]);window.photoMenu06=id=>productActionCalls.push(['photo',id]);
   },{quick,theme});
   const group=page.locator('.mi08-product-actions');
   assert.equal(await group.locator('button').count(),2);
   const bounds=await group.evaluate(g=>{const d=g.closest('dialog').getBoundingClientRect();return [...g.querySelectorAll('button')].map(b=>{const r=b.getBoundingClientRect();return {ok:r.left>=d.left-1&&r.right<=d.right+1&&r.height>=44,overflow:b.scrollWidth>b.clientWidth+1}})});
   assert.ok(bounds.every(b=>b.ok&&!b.overflow),width+' product actions fit '+theme);
   await group.getByRole('button',{name:'Adicionar unidades'}).click();
   await group.getByRole('button',{name:'Foto do produto'}).click();
   assert.deepEqual(await page.evaluate(()=>productActionCalls),[['add','fictional'],['photo','fictional']]);
   await page.evaluate(()=>document.querySelector('#dlg').close());
  }
  console.log('Product quick actions fit and retain handlers: '+width+'x'+height);
  console.log('Safe form and nested dialog geometry passed: '+width+'x'+height);
  await page.close();
  console.log('Native screen geometry passed: '+width+'x'+height+' in dark and light');
 }
 // Registration AI panel: fake bridge only; no real network or personal data.
 const productPage=await browser.newPage({viewport:{width:360,height:740}});
 try{
  await productPage.route('**/*',r=>r.abort());
  await productPage.setContent(fixture);
  await productPage.evaluate(fn=>{
   const d=document.getElementById('dlg');d.innerHTML='<h2>Cadastro fictício</h2><div id="ai-test"></div>';d.showModal();
   window.calls08=[];window.allow08=false;window.cancel08=true;
   window.mountFixture08=(task)=>{
    const target=document.getElementById('ai-test');target.replaceChildren();
    const mount=(0,eval)('('+fn+')');
    mount(target,task,()=> 'Perfume Exemplo 100 ml',()=>({
     productAiCapabilities:async()=>({ok:true,textEnabled:allow08,lookupEnabled:allow08}),
     productAiRequest:async request=>{calls08.push(request);return cancel08?{cancelled:true}:{ok:true,requiresReview:true,paidFallback:false,automaticRetry:false,inventoryWritesEnabled:false,provider:'tavily',sources:[{title:'<img src=x>',text:'100 ml',url:'https://fixture-shop.com/p'}]};}
    }),()=>true);
   };
   mountFixture08('research');
  },mountProductAi08.toString());
  const panel=productPage.locator('.mi08-product-ai'),button=panel.getByRole('button',{name:'Pesquisar com Tavily'});
  await panel.locator('summary').click();
  await panel.getByRole('status').waitFor();
  assert.equal(await button.isDisabled(),true);
  assert.deepEqual(await productPage.evaluate(()=>calls08),[]);
  await productPage.evaluate(()=>{allow08=true;mountFixture08('research')});
  await panel.locator('summary').click();await productPage.waitForFunction(()=>!document.querySelector('.mi08-product-ai button').disabled);
  await button.click();await productPage.waitForFunction(()=>document.querySelector('.mi08-product-ai [role=status]').textContent.includes('cancelado'));
  assert.equal(await panel.locator('textarea').inputValue(),'Perfume Exemplo 100 ml');
  assert.deepEqual(await productPage.evaluate(()=>calls08),[{kind:'lookup',body:{field:'identity',freeConfirmed:true,productName:'Perfume Exemplo 100 ml'}}]);
  await productPage.evaluate(()=>{cancel08=false});await button.click();
  await productPage.waitForFunction(()=>document.querySelector('.mi08-product-ai [role=status]').textContent.includes('Nada foi salvo'));
  assert.equal(await panel.locator('img').count(),0);
  assert.match(await panel.textContent(),/<img src=x>/);
  assert.equal(await productPage.evaluate(()=>calls08.length),2);
  console.log('Product registration AI panel: release gate, explicit minimal input, cancel and safe review passed');
 }finally{await productPage.close();}
 const qualityPage=await browser.newPage();
 try{
  await qualityPage.route('**/*',r=>r.abort());await qualityPage.setContent(fixture);
  const checks=await qualityPage.evaluate(async fn=>{
   const p=(0,eval)('('+fn+')')();
   const c=document.createElement('canvas');c.width=1000;c.height=800;const g=c.getContext('2d');g.fillStyle='red';g.fillRect(300,200,400,400);
   const url=p.encode(c),im=new Image();im.src=url;await im.decode();
   const d=document.createElement('canvas');d.width=im.naturalWidth;d.height=im.naturalHeight;const ctx=d.getContext('2d');ctx.drawImage(im,0,0);
   const html='<script type="application/ld+json">'+JSON.stringify({'@type':'Product',name:'Perfume Exemplo 100 ml',image:['https://cdn.shop.com/base.png']})+'</scr'+'ipt><div class="product-gallery"><img alt="Perfume Exemplo 100 ml" srcset="https://cdn.shop.com/small.png 240w, https://cdn.shop.com/large.png 1200w"><img alt="Perfume Exemplo 50 ml" data-zoom-image="https://cdn.shop.com/wrong.png"></div>';
   return {size:[im.naturalWidth,im.naturalHeight],white:[...ctx.getImageData(0,0,1,1).data],length:url.length,urls:p.structuredImages(html,'https://fixture-shop.com/p','Perfume Exemplo 100 ml')};
  },createLinkPhotoPolicy08.toString());
  assert.deepEqual(checks.size,[1000,800]);assert.ok(checks.white.every(x=>x>=248));assert.ok(checks.length<=349548);
  assert.deepEqual(checks.urls,['https://cdn.shop.com/base.png','https://cdn.shop.com/large.png']);
  console.log('Link gallery: real canvas white composite, original resolution, size cap and variant-scoped srcset passed');
 }finally{await qualityPage.close();}
 // Provider settings: actual bundled UI with a synthetic native bridge.
 const settingsPage=await browser.newPage({viewport:{width:360,height:740}});
 try{
  await settingsPage.route('**/*',r=>r.abort());await settingsPage.setContent(fixture);
  await settingsPage.evaluate(()=>{
   document.querySelector('#main').innerHTML='<div id="mi08-ai-vault"></div>';
   window.checks=0;window.edits=0;window.removes=0;window.stored08=false;window.confirmRemove08=false;
   window.Capacitor={Plugins:{InventoryGoogle:{
    aiKeyStatus:async()=>{checks++;return {ok:true,providers:['gemini','groq','openrouter','tavily','exa','firecrawl'].map(id=>id==='tavily'&&stored08?{id,state:'stored_not_verified',stored:true,tail:'ABCD'}:{id,state:'missing',stored:false}),syncEnabled:false};},
    aiKeyEdit:async()=>{edits++;return {cancelled:true};},
    aiKeyRemove:async()=>{removes++;if(!confirmRemove08)return {cancelled:true};stored08=false;return {ok:true,state:'missing'};}
   }}};
   window.settings05=()=>{};
   window.MI08Brand=()=>document.createElement('span');
  });
  await settingsPage.addScriptTag({content:await readFile(new URL('../auth/android/ai-vault-ui.js',import.meta.url),'utf8')});
  await settingsPage.waitForFunction(()=>document.querySelector('#mi08-ai-vault').textContent.includes('Chaves locais protegidas'));
  assert.equal(await settingsPage.evaluate(()=>checks),1);
  assert.equal(await settingsPage.locator('.mi08-provider-row').count(),6);
  await settingsPage.getByRole('button',{name:/Tavily/}).click();
  await settingsPage.getByRole('heading',{name:'Tavily',exact:true}).waitFor();
  assert.match(await settingsPage.locator('#mi08-ai-vault').textContent(),/Meu Inventário/);
  assert.equal(await settingsPage.locator('#mi08-ai-vault input').count(),0);
  assert.equal(await settingsPage.getByRole('button',{name:'Sincronizar',exact:true}).count(),0);
  await settingsPage.getByRole('button',{name:/Adicionar/}).click();
  await settingsPage.waitForFunction(()=>checks===2);
  assert.equal(await settingsPage.evaluate(()=>edits),1);
  await settingsPage.evaluate(()=>{stored08=true});
  // Refresh on simulated return to the provider list.
  await settingsPage.getByRole('button',{name:/Todas as ferramentas/}).click();
  await settingsPage.getByRole('button',{name:'Verificar novamente'}).click();
  await settingsPage.waitForFunction(()=>checks===3&&document.querySelector('#mi08-ai-vault').textContent.includes('Guardada'));
  await settingsPage.getByRole('button',{name:/Tavily/}).click();
  assert.match(await settingsPage.locator('#mi08-ai-vault').textContent(),/ABCD/);
  assert.equal(await settingsPage.getByRole('button',{name:'Testar e ligar'}).isDisabled(),true);
  await settingsPage.getByRole('button',{name:'Remover chave deste aparelho'}).click();
  await settingsPage.waitForFunction(()=>document.querySelector('#mi08-ai-vault').textContent.includes('Remoção cancelada'));
  assert.equal(await settingsPage.evaluate(()=>stored08),true);
  await settingsPage.evaluate(()=>{confirmRemove08=true});
  await settingsPage.getByRole('button',{name:'Remover chave deste aparelho'}).click();
  await settingsPage.waitForFunction(()=>document.querySelector('#mi08-ai-vault').textContent.includes('Chave local removida'));
  assert.equal(await settingsPage.evaluate(()=>removes),2);
  assert.equal(await settingsPage.evaluate(()=>stored08),false);
  assert.equal(await settingsPage.getByRole('button',{name:'Testar e ligar'}).count(),0);
  console.log('Provider settings: automatic masked status, guide, native edit, explicit removal/cancel, and blocked activation passed');
 }finally{await settingsPage.close();}
 // Real loopback HTTPS origins, not intercepted responses (which may bypass CORS).
 const temp=await mkdtemp(join(tmpdir(),'mi08-photo-cors-'));
 const servers=[];
 let photoPage;
 try{
  const key=join(temp,'key.pem'),cert=join(temp,'cert.pem');
  execFileSync('openssl',['req','-x509','-newkey','rsa:2048','-nodes','-keyout',key,'-out',cert,'-days','1','-subj','/CN=localhost'],{stdio:'ignore'});
  const tls={key:await readFile(key),cert:await readFile(cert)};
  async function serve(handler){
   const server=createServer(tls,handler);servers.push(server);
   await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(0,'127.0.0.1',resolve)});
   return 'https://127.0.0.1:'+server.address().port;
  }
  let imageBytes;
  const appOrigin=await serve((req,res)=>{res.writeHead(200,{'Content-Type':'text/html'});res.end('<img id="newPhoto"><div id="dlg"></div>')});
  const imageOrigin=await serve((req,res)=>{
   const headers={'Content-Type':'image/png','Cache-Control':'no-store'};
   if(req.url==='/allowed.png')headers['Access-Control-Allow-Origin']=appOrigin;
   res.writeHead(200,headers);res.end(imageBytes);
  });
  photoPage=await browser.newPage({ignoreHTTPSErrors:true});
  await photoPage.goto(appOrigin);
  imageBytes=Buffer.from(await photoPage.evaluate(()=>{const c=document.createElement('canvas');c.width=4;c.height=2;const g=c.getContext('2d');g.fillStyle='red';g.fillRect(0,0,2,2);return c.toDataURL('image/png').split(',')[1]}),'base64');
  const rt=source.slice(source.indexOf('(function polishRuntime(){'),source.indexOf('hydrate04();\nrender();',source.indexOf('(function polishRuntime(){')));
  await photoPage.evaluate(({rt,imageOrigin})=>{
   window.settings06=()=>{};window.cloudReadSettings07=()=>'';window.captured=imageOrigin+'/allowed.png';window.alerts=[];window.alert=m=>alerts.push(m);
   window.applyPhoto06=(target,value)=>{window.captured=value;document.querySelector('#newPhoto').src=value};
   (0,eval)(rt);
   MI08RotateNew(1);
  },{rt,imageOrigin});
  await photoPage.waitForFunction(()=>captured.startsWith('data:image/jpeg')||alerts.length>0);
  assert.deepEqual(await photoPage.evaluate(()=>alerts),[]);
  const dimensions=await photoPage.evaluate(async()=>{const im=document.querySelector('#newPhoto');await im.decode();return [im.naturalWidth,im.naturalHeight]});
  assert.deepEqual(dimensions,[2,4]);
  const denied=imageOrigin+'/denied.png';
  await photoPage.evaluate(denied=>{captured=denied;MI08RotateNew(-1)},denied);
  await photoPage.waitForFunction(denied=>alerts.length>0||captured!==denied,denied);
  assert.equal(await photoPage.evaluate(()=>captured),denied,'CORS-denied source must remain unchanged');
  assert.match(await photoPage.evaluate(()=>alerts.at(-1)),/original foi mantida/);
  console.log('Remote image rotation: real HTTPS canvas, allowed CORS and denied CORS preservation passed');
  await photoPage.evaluate(({factory,mount,imageOrigin})=>{
   const host=document.createElement('div');host.id='gallery-test';document.body.append(host);
   window.galleryPicked=[];window.originalPhoto='original';
   const policy=(0,eval)('('+factory+')')();
   (0,eval)('('+mount+')')(host,{gallery08:[imageOrigin+'/allowed.png',imageOrigin+'/denied.png']},policy,data=>galleryPicked.push(data));
  },{factory:createLinkPhotoPolicy08.toString(),mount:mountLinkGallery08.toString(),imageOrigin});
  const gallery=photoPage.locator('#gallery-test');
  assert.equal(await gallery.locator('img').count(),0);
  await gallery.locator('summary').click();
  await photoPage.waitForFunction(()=>[...document.querySelectorAll('#gallery-test small')].some(x=>x.textContent.includes('somente visualização')));
  assert.deepEqual(await photoPage.evaluate(()=>galleryPicked),[]);
  await gallery.locator('button').nth(1).click();
  assert.deepEqual(await photoPage.evaluate(()=>galleryPicked),[]);
  assert.match(await gallery.textContent(),/foto atual foi mantida/);
  await gallery.locator('button').nth(0).click();
  assert.equal(await photoPage.evaluate(()=>galleryPicked.length),1);
  assert.ok(await photoPage.evaluate(()=>galleryPicked[0].startsWith('data:image/jpeg;base64,')&&galleryPicked[0].length<=349548));
  console.log('Link gallery selection: no auto-selection, CORS refusal preserves prior image, explicit local copy passed');
 }finally{
  if(photoPage)await photoPage.close();
  for(const server of servers)await new Promise(resolve=>{server.close(resolve);server.closeAllConnections()});
  await rm(temp,{recursive:true,force:true});
 }
}finally{await browser.close()}
