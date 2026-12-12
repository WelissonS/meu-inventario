// Synthetic-only local test UI. No fetch, SW registration, real localStorage or cloud APIs.
import {openRecoveryFixture,FIXTURE_BASE,FIXTURE_NEXT} from './local-recovery-fixture-store.mjs';
import {openFixtureJournal} from './local-draft-journal-store.mjs';
import {openFixtureRecoveryFlow} from './local-fixture-recovery-flow.mjs';
const FIXTURE_DB='meu-inventario-recovery-fixture-state-v1',JOURNAL_DB='meu-inventario-draft-journal-fixture-v1';
const LOCK='meu-inventario-recovery-lab-fixture-ui-v1';
const el=id=>document.getElementById(id);
let busy=false,view=null,epoch=0;
const visible=()=>document.visibilityState==='visible';
const available=()=>globalThis.isSecureContext===true&&typeof globalThis.indexedDB?.databases==='function'&&typeof globalThis.navigator?.locks?.request==='function'&&!!globalThis.crypto?.subtle;
const labels={prepared:'Preparado',uncertain:'Incerto — não reaplicar',confirmed:'Confirmado'};
export function deriveRecoveryView(raw,observation){
 const quantity=raw===FIXTURE_BASE?1:raw===FIXTURE_NEXT?2:null;
 const r=observation?.record;
 const status=observation?.status;
 const record=r&&typeof r.id==='string'&&typeof r.candidateHash==='string'&&typeof r.baseHash==='string'&&Number.isSafeInteger(r.revision)?r:null;
 const stage=quantity===1&&status==='no_pending_record';
 const confirm=quantity===1&&status==='draft_recovered_review'&&record?.phase==='prepared'&&record.candidate===FIXTURE_NEXT;
 const ack=quantity===2&&status==='candidate_present_review'&&record?.phase==='uncertain'&&record.candidate===FIXTURE_NEXT;
 const complete=quantity===2&&status==='candidate_present_review'&&record?.phase==='confirmed'&&record.candidate===FIXTURE_NEXT;
 return {quantity,record,stage:!!stage,confirm:!!confirm,ack:!!ack,complete:!!complete,status};
}
function render(){
 const enabled=!busy&&visible()&&available();
 el('inspect').disabled=busy||!visible();
 el('initialize').disabled=!enabled||view?.status!=='both_missing';
 el('stage').disabled=!enabled||!view?.stage;
 el('confirm').disabled=!enabled||!view?.confirm;
 el('ack').disabled=!enabled||!view?.ack;
 el('quantity').textContent=view?.quantity??'—';
 el('phase').textContent=labels[view?.record?.phase]??(view?.status==='no_pending_record'?'Sem rascunho':'—');
 el('revision').textContent=view?.record?.revision??'—';
 el('code').textContent=view?.record?view.record.id.slice(0,8)+' / '+view.record.candidateHash.slice(0,16):'—';
}
async function presence(){
 const names=(await indexedDB.databases()).map(x=>x.name);
 return {fixture:names.includes(FIXTURE_DB),journal:names.includes(JOURNAL_DB)};
}
async function openPair(fn){
 let s,j;try{s=await openRecoveryFixture();j=await openFixtureJournal();return await fn(s,openFixtureRecoveryFlow(j,s))}finally{j?.close();s?.close()}
}
async function readView(){
 const p=await presence();
 if(!p.fixture&&!p.journal)return {status:'both_missing'};
 if(!p.fixture||!p.journal)return {status:'partial_preserve'};
 return openPair(async(s,f)=>deriveRecoveryView(await s.readRaw(),await f.inspect()));
}
const messages={both_missing:'Cenário ainda não inicializado.',partial_preserve:'Apenas um banco foi encontrado. Nada será recriado ou alterado.',no_pending_record:'Cenário carregado. Nenhuma intenção pendente.',draft_recovered_review:'Rascunho recuperado. Confira o identificador antes de confirmar.',candidate_present_review:'O conteúdo já está presente. Não reaplique a alteração.',baseline_conflict_preserve:'Conflito encontrado. Registros preservados.',uncertain_or_regressed_preserve:'Resultado incerto. Não tente reaplicar.',inventory_unavailable_preserve:'Estado indisponível. Registros preservados.',journal_invalid_preserve:'Diário inválido. Registros preservados.'};
async function run(action){
 if(busy||!visible())return;
 const prior=view,captured=epoch;busy=true;view=null;render();
 el('message').textContent='Verificando armazenamento…';
 try{
  if(!available())throw Error('browser_capability_missing');
  const result=await navigator.locks.request(LOCK,{mode:'exclusive',ifAvailable:true},async lock=>{
   if(!lock||lock.name!==LOCK||lock.mode!=='exclusive')throw Error('lab_busy');
   if(!visible()||captured!==epoch)throw Error('visibility_changed');
   if(action==='initialize'){
    if(prior?.status!=='both_missing')throw Error('initialization_held');
    const p=await presence();if(p.fixture||p.journal)throw Error('initialization_held');
    // A partial creation is held on later inspection; no cleanup or automatic repair.
    let s,j;try{s=await openRecoveryFixture({initialize:true});j=await openFixtureJournal({initialize:true})}finally{j?.close();s?.close()}
   }else if(action!=='inspect'){
    if(action==='stage'&&!prior?.stage||action==='confirm'&&!prior?.confirm||action==='ack'&&!prior?.ack)throw Error('review_held');
    await openPair(async(s,f)=>{
     if(!visible()||captured!==epoch)throw Error('visibility_changed');
     if(action==='stage'){const r=await f.stage(FIXTURE_NEXT,crypto.randomUUID(),'edit');if(r.persisted!==true)throw Error('stage_unconfirmed')}
     else if(action==='confirm'){const r=await f.confirm(prior.record);if(r.status!=='confirmed')throw Error('confirmation_unconfirmed')}
     else if(action==='ack'){const r=await f.acknowledgePresent(prior.record);if(r.status!=='confirmed_existing')throw Error('ack_unconfirmed')}
     else throw Error('unknown_action');
    });
   }
   return readView();
  });
  if(captured!==epoch||!visible())throw Error('visibility_changed');
  view=result;
  el('message').textContent=view.complete?'Alteração fictícia confirmada. Nenhuma reaplicação.':messages[view.status]??'Estado não confirmado. Preserve os registros.';
 }catch{
  view=null;el('message').textContent='Teste não confirmado. Nenhum novo envio será feito. Consulte o armazenamento; não limpe dados.';
 }finally{busy=false;render()}
}
if(typeof document!=='undefined'){
 for(const action of ['inspect','initialize','stage','confirm','ack'])el(action).addEventListener('click',()=>run(action));
 document.addEventListener('visibilitychange',()=>{if(!visible()){epoch++;view=null;el('message').textContent='Consulte novamente ao retornar.'}render()});
 render();run('inspect');
}
