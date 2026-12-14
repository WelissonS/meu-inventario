import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {Script,runInNewContext} from 'node:vm';
import {applyLayout} from './mi08-layout.mjs';
const base=await readFile(new URL('../../index.html',import.meta.url),'utf8');
const output=applyLayout(base);
const classic=output.slice(output.indexOf('<script>')+8,output.lastIndexOf('</script>'));
const start=classic.indexOf('(function layoutRuntime(){');
const end=classic.indexOf('hydrate04();\nrender();',start);
const runtime=classic.slice(start,end);
test('overlay is additive and retains original HTML and build anchors',()=>{
 const withoutCss=output.replace(/\n\/\* MI08: visual structure adapted[\s\S]*?(?=<\/style><\/head><body>)/,'');
 const stripped=withoutCss.replace(/<div id="mi08-splash" hidden aria-hidden="true"><img src="icon-512.png" alt=""><p>MEU INVENTÁRIO<\/p><\/div>/,'').replace(runtime,'');
 assert.equal(stripped,base);
 assert.throws(()=>applyLayout(output),/already present/);
 new Script(classic);
});
function fixture(){
 const keys=['backup','nuvem','aparencia','alertas','pesquisa','sobre'];
 const ctx={paths:{},SETP06:keys.map(k=>[k,'icon','color',k,'']),set06:null,view:'Ajustes',
  window:{__inventoryNativeBoot:{primaryStorage:'sqlite'},__inventoryInstalledVersion:'0.8.123'},
  E:s=>String(s),db:{items:[{productId:'p',quantity:10}]},active:()=>true,sum:xs=>xs.reduce((n,x)=>n+x.quantity,0),
  localSessionHeld07:false,localGate07:{checkCurrent:()=>({status:'current_matches'})},
  settings06:x=>x,setSum06:k=>'old:'+k,cloudReadSettings07:()=> 'Consulte a situação do banco compartilhado. A gravação e a sincronização automática ainda não foram liberadas.',
  document:{getElementById:id=>({id})}};
 runInNewContext(runtime,ctx);return ctx;
}
test('five new settings pages retain six existing keys and route real modules',()=>{
 const c=fixture();assert.equal(c.SETP06.length,11);
 for(const key of ['backup','nuvem','aparencia','alertas','pesquisa','sobre'])assert.equal(c.SETP06.filter(x=>x[0]===key).length,1);
 for(const key of ['conta08','sync08','local08','update08']){
  c.set06=key;const r=c.settings06({});assert.match(r[key],new RegExp('id="mi08-slot-'+key+'"'));
 }
 c.set06='sync08';assert.match(c.settings06({}).sync08,/mi08-slot-sync-manual08/);
 c.set06='local08';assert.match(c.settings06({}).local08,/10 unidades ativas/);
 c.set06='update08';assert.match(c.settings06({}).update08,/0\.8\.123/);
 assert.equal(c.window.MI08.slot('update08').id,'mi08-slot-update08');
 c.view='Produtos';assert.equal(c.window.MI08.slot('update08'),null);
});
test('sync badge moves to home label but stays visible on other inventory tabs',()=>{
 const c=fixture();let moved=0,styled=0;
 const node={classList:{add(){styled++}}},main={querySelectorAll:()=>[{textContent:'SITUAÇÃO',append(){moved++}}]};
 c.view='Produtos';c.window.MI08.decorateSync(node,main);assert.equal(moved,0);
 c.view='Início';c.window.MI08.decorateSync(node,main);assert.equal(moved,1);assert.equal(styled,1);
});
test('new layout does not contain fake native action bridge or persistence',()=>{
 assert.doesNotMatch(runtime,/\.click\(|localStorage|fetch\(|\bsave\(|setInterval\(/);
 assert.doesNotMatch(runtime,/Verificando atualizações/);
});
