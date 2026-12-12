// Unpublished synthetic-only journal UI; never reads the previous lab or installed-app storage.
import {openInterruptedRestoreFixture} from './backup-restore-interruption-fixture.mjs';
import {openJournaledRestoreReview} from './backup-restore-journaled-review.mjs';
import {buildRestoreFixtureZip} from './backup-restore-fixture-zip.mjs';
const DB='meu-inventario-zip-restore-interruption-fixture-v1',LOCK='meu-inventario-zip-restore-interruption-ui-v1';
const el=id=>document.getElementById(id);
let store=null,flow=null,review=null,state=null,phase='unknown',busy=false,closed=false,held=false,url=null;
const same=(a,b)=>!!a&&!!b&&a.id===b.id&&a.currentSha256===b.currentSha256&&a.candidateSha256===b.candidateSha256;
const capability=()=>globalThis.isSecureContext===true&&typeof globalThis.indexedDB?.databases==='function'&&typeof globalThis.navigator?.locks?.request==='function'&&typeof globalThis.createImageBitmap==='function'&&typeof globalThis.File==='function'&&typeof globalThis.crypto?.randomUUID==='function';
export function journalControls({phase,busy,capable,closed,held}){
 const active=capable&&!busy&&!closed&&!held;
 return {inspect:!busy&&!closed,initialize:active&&phase==='missing',prepare:active&&phase==='ready',recover:active&&phase==='recoverable',download:active&&phase==='prepared',file:active&&['prepared','file_verified'].includes(phase),confirm:active&&phase==='file_verified'};
}
export function deriveJournalView(state,reviewTicket,verified=false){
 const j=state?.journal;
 if(state?.status==='missing')return 'missing';
 if(state?.status==='ready'&&state.quantity===1&&j===null)return 'ready';
 if(state?.status==='prepared'&&state.quantity===1&&j?.revision===1)return same(j,reviewTicket)?(verified?'file_verified':'prepared'):'recoverable';
 if(state?.status==='attempt_started'&&state.quantity===1&&j?.revision===2)return 'interrupted';
 if(state?.status==='confirmed'&&state.quantity===2&&j?.revision===3)return 'complete';
 return 'held';
}
const labels={missing:'Ausente',ready:'Inicializado',recoverable:'Preparado — recuperar revisão',prepared:'Preparado',file_verified:'Cópia reconferida',interrupted:'Tentativa iniciada — bloqueada',complete:'Confirmado',held:'Bloqueado',unknown:'Verificando'};
const messages={missing:'Cenário ainda não inicializado.',ready:'Quantidade 1. Gere o ZIP fictício.',recoverable:'Revisão persistente recuperada. Revalide o ZIP e selecione novamente a cópia preventiva.',prepared:'ZIP e imagem verificados. Salve ou selecione a cópia fictícia.',file_verified:'Cópia verificada. Confirme manualmente.',interrupted:'Tentativa iniciada e não confirmada. Preserve a cópia. Não reaplique.',complete:'Dados e comprovante confirmados no armazenamento. Não reaplique.',held:'Estado não confirmado. Preserve os dados e arquivos.'};
function render(){
 const controls=journalControls({phase,busy,capable:capability(),closed,held});
 for(const [id,enabled] of Object.entries(controls))el(id).disabled=!enabled;
 const j=state?.journal;
 el('quantity').textContent=state?.quantity??'—';
 el('phase').textContent=labels[phase]??labels.unknown;
 el('revision').textContent=j?.revision??'—';
 el('operation').textContent=j?.id??'—';
 el('filename').textContent=j?'Meu_Inventario_antes_'+j.id+'.json':'—';
 el('digest').textContent=j?j.currentSha256.slice(0,16)+' / '+j.candidateSha256.slice(0,16):'—';
}
const say=s=>{if(!closed)el('message').textContent=s};
const live=()=>{if(closed)throw Error('page_closed')};
async function present(){return (await indexedDB.databases()).some(x=>x.name===DB)}
async function read(){
 live();
 if(!await present()){
  if(store||review||state?.journal)throw Error('fixture_disappeared');
  state={status:'missing'};phase='missing';say(messages[phase]);return;
 }
 if(!store)store=await openInterruptedRestoreFixture();
 live();const fresh=await store.inspect();live();
 if(fresh.status==='missing')throw Error('fixture_record_missing_preserve');
 const next=deriveJournalView(fresh,review?.ticket,phase==='file_verified'&&!held);
 if(review&&!same(fresh.journal,review.ticket)){review=null;flow=null;held=true}
 state=fresh;phase=next;
 if(phase==='interrupted'||phase==='complete'||phase==='held')held=true;
 say(messages[phase]);
}
async function run(action,file){
 if(busy||closed)return;
 const controls=journalControls({phase,busy,capable:capability(),closed,held});
 if(!controls[action])return;
 busy=true;render();
 try{
  if(!capability())throw Error('capability_missing');
  await navigator.locks.request(LOCK,{mode:'exclusive',ifAvailable:true},async lock=>{
   live();if(!lock||lock.name!==LOCK||lock.mode!=='exclusive')throw Error('lock_held');
   if(action==='inspect'){await read();return}
   if(action==='initialize'){
    if(phase!=='missing'||await present())throw Error('initialization_held');
    live();store=await openInterruptedRestoreFixture({initialize:true});await read();return;
   }
   if(!store||held)throw Error('journal_held');
   const fresh=await store.inspect();live();
   if(action==='prepare'||action==='recover'){
    const expected=action==='prepare'?'ready':'prepared';
    if(fresh.status!==expected||fresh.quantity!==1||review)throw Error('review_held');
    const id=action==='recover'?fresh.journal?.id:crypto.randomUUID();
    const zip=new Uint8Array(await(await buildRestoreFixtureZip()).arrayBuffer());live();
    const f=openJournaledRestoreReview(store);
    const p=await f.prepare(zip,id);live();
    if(p.status!=='protective_copy_required'||p.browserDecoderUsed!==true||p.recovered!==(action==='recover'))throw Error('zip_or_photo_held');
    flow=f;review=p;
    await read();if(phase!=='prepared')throw Error('review_readback_held');
    say(action==='recover'?'Revisão recuperada. ZIP e foto revalidados. Selecione a mesma cópia preventiva.':messages.prepared);return;
   }
   if(fresh.status!=='prepared'||!review||!same(fresh.journal,review.ticket))throw Error('journal_held');
   if(action==='file'){
    phase='prepared';
    const result=await flow.verifyFile(review.ticket,file);live();
    if(result.status!=='manual_confirmation_required'){say('Cópia não confirmada. Selecione somente o arquivo fictício indicado.');return}
    phase='file_verified';say(messages.file_verified);return;
   }
   if(action==='confirm'){
    if(phase!=='file_verified')throw Error('review_held');
    held=true;phase='held';live();
    const result=await flow.confirm(review.ticket,true);live();
    if(result.status!=='fixture_write_unconfirmed')throw Error('unexpected_interruption_result');
    await read();if(phase!=='interrupted'||state.quantity!==1||state.journal?.revision!==2||!same(state.journal,review.ticket))throw Error('interruption_unconfirmed');
    say('Interrupção controlada: transação final abortada. Quantidade 1 preservada; revisão 2 bloqueada.');
    return;
   }
   throw Error('unknown_action');
  });
 }catch{held=true;phase='held';say('Operação não confirmada. Consulte o registro; preserve a cópia e não reaplique.')}
 finally{busy=false;if(!closed)render()}
}
function download(){
 if(busy||closed||held||phase!=='prepared'||!review)return;
 if(url)URL.revokeObjectURL(url);
 url=URL.createObjectURL(review.copy);
 const a=document.createElement('a');a.href=url;a.download=review.fileName;a.click();
 say('Download solicitado. Selecione a cópia fictícia salva para conferir.');
}
if(typeof document!=='undefined'){
 for(const id of ['inspect','initialize','prepare','recover','confirm'])el(id).addEventListener('click',()=>run(id));
 el('download').addEventListener('click',download);
 el('file').addEventListener('change',e=>{const file=e.target.files[0];e.target.value='';if(file)run('file',file)});
 addEventListener('pagehide',()=>{closed=true;store?.close();if(url)URL.revokeObjectURL(url);render()});
 addEventListener('pageshow',e=>{if(e.persisted)el('message').textContent='Página suspensa. Recarregue para consultar sem reaplicar.'});
 render();run('inspect');
}
