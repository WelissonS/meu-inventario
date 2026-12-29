import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {Script,runInNewContext} from 'node:vm';
import {applyLayout} from './mi08-layout.mjs';
import {applyPolish} from './mi08-polish.mjs';
const original=await readFile(new URL('../../index.html',import.meta.url),'utf8');
const html=applyPolish(applyLayout(original));
const source=html.slice(html.indexOf('<script>')+8,html.lastIndexOf('</script>'));
new Script(source);
function section(s,from,to,last=false){const a=last?s.lastIndexOf(from):s.indexOf(from),b=s.indexOf(to,a+from.length);assert.ok(a>=0&&b>a,from);return s.slice(a,b)}
test('actual APK navigation has four destinations, original PWA unchanged',()=>{
 const nav={innerHTML:''},ctx={view:'Início',$:()=>nav,ico:()=>''};
 runInNewContext(section(source,'function fixNav(){','function menu(',true),ctx);
 for(const selected of ['Início','Produtos','Alertas','Ajustes','Estoque']){
  ctx.view=selected;ctx.fixNav();
  assert.deepEqual([...nav.innerHTML.matchAll(/<span>([^<]+)<\/span>/g)].map(x=>x[1]),['Início','Produtos','Alertas','Ajustes']);
  assert.equal((nav.innerHTML.match(/class="active"/g)||[]).length,1);
  assert.doesNotMatch(nav.innerHTML,/Assistente/);
 }
 assert.match(section(original,'function fixNav(){','function menu(',true),/Assistente/);
});
test('old chat route returns home without starting chat status or generation',()=>{
 const ctx={view:'Assistente',filter:'',family:'',query:'',dedicatedQuery:'',cloudClear07(){},render(){},document:{getElementById:()=>null}};
 runInNewContext(section(source,"function go(v,f='',fam=''){",'// v0.4',true),ctx);
 ctx.go('Assistente');assert.equal(ctx.view,'Início');ctx.go('Produtos','Estoque');assert.equal(ctx.view,'Estoque');
 const render=section(source,'function render05(){','// ---------- tela inicial');
 assert.match(render,/if\(view==='Assistente'\)view='Início'/);
 assert.doesNotMatch(render,/chatPage07\(/);
});
test('registration interpretation and shared search remain intact, chat code is retained',()=>{
 for(const [start,end] of [['function interpret(){','async function searchRow05('],["function searchAdd(q='',back){",'async function saRun05()'],['async function searchRow05(i,run,q){','const drawRow06b=']]){
  assert.equal(section(source,start,end,true),section(original,start,end,true),start);
 }
 for(const marker of ['Assistente de cadastro','Interpretar e procurar','Pesquisar pelo nome','Ler a etiqueta pela foto','Ler a página de um site','Ler código de barras','Cadastro manual'])assert.ok(source.includes(marker),marker);
 assert.ok(source.includes('function chatPage07(){'));
});
test('AI settings are distinct, no secret input before secure vault is available',()=>{
 assert.ok(source.includes("['ia08','sparkles','#24b66d','Inteligência artificial'"));
 const settings=section(source,'function settings06(S){','// ===== v0.6.8');
 assert.ok(settings.includes('chaves pessoais e a sincronização protegida'));
 assert.ok(settings.includes('ainda não estão habilitados'));
 assert.doesNotMatch(settings.slice(settings.indexOf('ia08:') ,settings.indexOf('if(set06&&S[set06])')),/type=\\?"password|localStorage|fetch\(/);
});
