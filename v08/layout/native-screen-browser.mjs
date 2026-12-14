// Browser checks use real APK CSS and chat markup, synthetic inventory only.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createRequire} from 'node:module';
import {applyLayout} from './mi08-layout.mjs';
import {applyPolish} from './mi08-polish.mjs';
const require=createRequire(new URL('../../mobile/package.json',import.meta.url));
const {chromium}=require('playwright-core');
const html=applyPolish(applyLayout(await readFile(new URL('../../index.html',import.meta.url),'utf8')));
const source=html.slice(html.indexOf('<script>')+8,html.lastIndexOf('</script>'));
const begin=source.indexOf('function chatPage07(){'),end=source.indexOf(' const feed=',begin);
const markup=JSON.parse(source.slice(source.indexOf('main.innerHTML=',begin)+15,end).trim().replace(/;$/,''));
const fixture=html.slice(0,html.indexOf('<script>'))+'</body></html>';
const browser=await chromium.launch({executablePath:process.env.CHROME_BIN||'/usr/bin/google-chrome',headless:true,args:['--no-sandbox']});
try{
 for(const [width,height] of [[360,740],[412,915],[800,1280],[1280,800],[800,480]]){
  const page=await browser.newPage({viewport:{width,height}});
  await page.route('**/*',route=>route.abort());
  await page.setContent(fixture);
  await page.addStyleTag({content:'body{padding-top:max(env(safe-area-inset-top,0px),var(--inventory-native-top,0px))} :root{--inventory-native-top:26px}'});
  await page.evaluate(markup=>{
   document.querySelector('header').innerHTML='<h1>Meu Inventário</h1>';
   document.querySelector('#nav').innerHTML='<div class="bar05">'+['Início','Produtos','Alertas','Assistente','Ajustes'].map(x=>'<button>'+x+'</button>').join('')+'</div>';
   document.querySelector('#main').innerHTML=markup;
   document.querySelector('#chat-prompts07').innerHTML='<button>Meu estoque</button><button>Vencimentos</button>';
   document.querySelector('#chat-mode-note07').textContent='Consultas simples do estoque ficam no aparelho. Outras perguntas usam a IA protegida, com confirmação.';
  },markup);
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
   assert.ok(before.nav.bottom<=height+1,label+' nav inside viewport');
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
  await page.close();
  console.log('Native screen geometry passed: '+width+'x'+height+' in dark and light');
 }
}finally{await browser.close()}
