// Local-only synthetic lab. No fetch, API calls, service worker or real inventory access.
import {openMovementStore} from './offline-movement-store.mjs';
const DEVICE='fixture-offline-lab-v1', RACE='fixture-offline-race-v1';
const fixture=(id,state)=>Object.freeze({id:JSON.stringify(['legacy-v1','unit',id,1]),state,version:1,deleted_at:null});
const A=fixture('fixture-offline-a','stock'), B=fixture('fixture-offline-b','in_use');
const $=id=>document.getElementById(id);
const labels={queued:'Na fila',uncertain:'Resultado incerto (simulação)',accepted:'Aceita (simulação)',conflict:'Conflito (simulação)',done:'Concluída (simulação)'};
let ready=false, busy=false, snapshot=null, missing=false;
function message(s){$('message').textContent=s}
function btn(label,fn,disabled=false){
 const b=document.createElement('button');b.type='button';b.textContent=label;b.disabled=disabled;
 b.addEventListener('click',()=>run(fn));return b;
}
function render(){
 $('init').disabled=busy||!missing;
 for(const id of ['refresh','transfer','return','reopen','race'])$(id).disabled=busy||(!ready&&id!=='refresh'&&id!=='race');
 $('entries').replaceChildren();
 $('rev').textContent=snapshot?.revision??'—';$('count').textContent=snapshot?.entries.length??'—';
 if(!snapshot)return;
 for(const e of snapshot.entries){
  const li=document.createElement('li'),s=document.createElement('span');
  s.textContent=(e.operation.unit===A.id?'Produto A':e.operation.unit===B.id?'Produto B':'Item de teste')+' — '+(labels[e.status]??'Desconhecido')+' · '+e.operation.id.slice(0,8)+' · tentativas: '+e.attempts;
  li.append(s);
  if(e.status==='queued'&&e.attempts===0){
   li.append(btn('Descartar intenção não enviada',()=>change(q=>q.discardUnsent(e.operation.id)),busy));
   li.append(btn('Simular interrupção antes do envio',()=>change(async q=>{
    const r=await q.prepareManualSend(e.operation.id);
    if(!r.persisted||r.transportEnabled!==false)throw Error('unexpected_transport');
    return r.queue;
   }),busy));
  }
  $('entries').append(li);
 }
}
async function withStore(device,init,fn){
 const q=await openMovementStore(device,{initialize:init});
 try{return await fn(q)}finally{q.close()}
}
async function read(init=false){
 try{
  snapshot=await withStore(DEVICE,init,q=>q.load());ready=true;missing=false;
  message('Fila de teste carregada. Nenhum envio à nuvem.');
 }catch(e){
  ready=false;snapshot=null;missing=e.message==='queue_missing_requires_explicit_initialization';
  message(missing?'Fila ainda não inicializada.': 'Armazenamento indisponível: '+e.message);
 }
}
async function run(fn){
 if(busy)return;busy=true;render();
 try{await fn()}catch(e){await read();message('Teste não concluído: '+(e?.message??'erro desconhecido'))}
 finally{busy=false;render()}
}
async function change(fn){
 snapshot=await withStore(DEVICE,false,fn);message('Alteração de teste persistida localmente.');
}
async function reopen(){
 const a=await withStore(DEVICE,false,q=>q.load());
 const b=await withStore(DEVICE,false,q=>q.load());
 if(JSON.stringify(a)!==JSON.stringify(b))throw Error('reopen_state_changed');
 snapshot=b;message('Conexões fechadas e reabertas: conteúdo idêntico. Isso não comprova reinício do navegador.');
}
async function race(){
 let x,y;
 try{
  x=await openMovementStore(RACE,{initialize:true});y=await openMovementStore(RACE);
  const start=await x.load();if(start.entries.length)throw Error('race_fixture_not_empty');
  const ids=[crypto.randomUUID(),crypto.randomUUID()];
  const results=await Promise.allSettled([x.enqueue({kind:'transfer',target:A,id:ids[0]}),y.enqueue({kind:'return',target:B,id:ids[1]})]);
  const end=await x.load(),ok=results.map((r,i)=>r.status==='fulfilled'?ids[i]:null).filter(Boolean);
  const expectedRejections=results.every(r=>r.status==='fulfilled'||r.reason?.message==='queue_revision_conflict');
  if(!expectedRejections||!ok.length||end.revision!==start.revision+ok.length||end.entries.length!==ok.length||!ok.every(id=>end.entries.some(e=>e.operation.id===id)))throw Error('race_assertion_failed');
  for(const id of ok)await x.discardUnsent(id);
  if((await x.load()).entries.length)throw Error('race_cleanup_failed');
  message('Concorrência aprovada: '+ok.length+' operação(ões) persistida(s); '+(2-ok.length)+' conflito(s) de revisão. Nenhuma perda silenciosa. Fila de corrida esvaziada.');
 }finally{x?.close();y?.close()}
}
$('init').addEventListener('click',()=>run(()=>read(true)));
$('refresh').addEventListener('click',()=>run(()=>read()));
$('transfer').addEventListener('click',()=>run(()=>change(q=>q.enqueue({kind:'transfer',target:A}))));
$('return').addEventListener('click',()=>run(()=>change(q=>q.enqueue({kind:'return',target:B}))));
$('reopen').addEventListener('click',()=>run(reopen));
$('race').addEventListener('click',()=>run(race));
run(()=>read());
