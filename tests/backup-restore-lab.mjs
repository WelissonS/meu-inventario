// Unpublished browser-only synthetic acceptance UI. No external requests or installed-app data.
import {openRestoreFixture} from './backup-restore-fixture-store.mjs';
import {buildRestoreFixtureZip} from './backup-restore-fixture-zip.mjs';
import {openSyntheticRestoreReview,RESTORE_FIXTURE_BASE,RESTORE_FIXTURE_NEXT} from './backup-restore-review-flow.mjs';
const DB='meu-inventario-zip-restore-fixture-v1',LOCK='meu-inventario-zip-restore-lab-v1';
const el=id=>document.getElementById(id);
let store=null,flow=null,review=null,phase='unknown',quantity=null,busy=false,closed=false,url=null,attempted=false;
const capability=()=>globalThis.isSecureContext===true&&typeof globalThis.indexedDB?.databases==='function'&&typeof globalThis.navigator?.locks?.request==='function'&&typeof globalThis.createImageBitmap==='function'&&typeof globalThis.File==='function';
export function restoreControls({phase,busy,capable,closed,attempted}){
 const active=capable&&!busy&&!closed;
 return {inspect:!busy&&!closed,initialize:active&&!attempted&&phase==='missing',prepare:active&&!attempted&&phase==='base',download:active&&!attempted&&phase==='prepared',file:active&&!attempted&&['prepared','file_verified'].includes(phase),confirm:active&&!attempted&&phase==='file_verified'};
}
function render(){
 const controls=restoreControls({phase,busy,capable:capability(),closed,attempted});
 for(const [id,enabled] of Object.entries(controls))el(id).disabled=!enabled;
 el('quantity').textContent=quantity??'—';el('phase').textContent=phase;
 el('filename').textContent=review?.fileName??'—';el('digest').textContent=review?.ticket.currentSha256.slice(0,16)??'—';
}
const say=s=>{el('message').textContent=s};
async function present(){return (await indexedDB.databases()).some(x=>x.name===DB)}
async function read(){
 if(!await present()){if(store||review)throw Error('fixture_disappeared');quantity=null;phase='missing';say('Cenário ainda não inicializado.');return}
 if(!store)store=await openRestoreFixture();
 const raw=await store.readRaw();
 quantity=raw===RESTORE_FIXTURE_BASE?1:raw===RESTORE_FIXTURE_NEXT?2:null;
 if(quantity===null)throw Error('fixture_held');
 if(quantity===2){phase='complete';say('Quantidade 2 presente no armazenamento. Não reaplique.');return}
 if(attempted){phase='held';say('Tentativa anterior incerta. Preserve a cópia; não reaplique.');return}
 if(review){say('Revisão em andamento. Quantidade permanece 1.');return}
 phase='base';say('Cenário fictício carregado. Quantidade 1.');
}
async function run(action,file){
 if(busy||closed)return;
 busy=true;render();
 try{
  if(!capability())throw Error('capability_missing');
  await navigator.locks.request(LOCK,{mode:'exclusive',ifAvailable:true},async lock=>{
   if(!lock||lock.name!==LOCK||lock.mode!=='exclusive'||closed)throw Error('lock_held');
   if(action==='inspect'){await read();return}
   if(action==='initialize'){
    if(phase!=='missing'||await present())throw Error('initialization_held');
    store=await openRestoreFixture({initialize:true});await read();return;
   }
   if(!store||attempted||await store.readRaw()!==RESTORE_FIXTURE_BASE)throw Error('fixture_held');
   if(action==='prepare'){
    if(phase!=='base'||review)throw Error('review_held');
    flow=openSyntheticRestoreReview(store);
    const zip=new Uint8Array(await(await buildRestoreFixtureZip()).arrayBuffer());
    const r=await flow.prepare(zip,crypto.randomUUID());
    if(r.status!=='protective_copy_required'||r.browserDecoderUsed!==true)throw Error('photo_or_zip_held');
    review=r;phase='prepared';say('ZIP verificado e imagem decodificada no navegador. Salve a cópia preventiva.');return;
   }
   if(action==='file'){
    if(!review||!['prepared','file_verified'].includes(phase))throw Error('review_held');
    phase='prepared';
    if(!(file instanceof File)||file.name!==review.fileName||file.size!==review.ticket.backupBytes){say('Selecione apenas o arquivo fictício indicado. Nenhuma gravação.');return}
    const r=await flow.verifyFile(review.ticket,file);
    if(r.status!=='manual_confirmation_required'){say('Cópia não confirmada. Nenhuma gravação.');return}
    phase='file_verified';say('Cópia preventiva conferida byte a byte. Confirme manualmente.');return;
   }
   if(action==='confirm'){
    if(phase!=='file_verified'||!review)throw Error('review_held');
    attempted=true;phase='held';
    const r=await flow.confirm(review.ticket,true);
    if(r.status!=='fixture_restored_verified')throw Error('restore_unconfirmed');
    if(await store.readRaw()!==RESTORE_FIXTURE_NEXT)throw Error('readback_held');
    quantity=2;phase='complete';say('Restauração fictícia confirmada e relida. Preserve a cópia preventiva.');return;
   }
   throw Error('unknown_action');
  });
 }catch{phase='held';say('Teste não confirmado. Preserve os dados e arquivos; não reaplique automaticamente.')}
 finally{busy=false;render()}
}
function download(){
 if(busy||closed||phase!=='prepared'||!review)return;
 if(url)URL.revokeObjectURL(url);
 url=URL.createObjectURL(review.copy);
 const a=document.createElement('a');a.href=url;a.download=review.fileName;a.click();
 say('Solicitação de download iniciada. Selecione o arquivo salvo para conferência.');
}
if(typeof document!=='undefined'){
 for(const id of ['inspect','initialize','prepare','confirm'])el(id).addEventListener('click',()=>run(id));
 el('download').addEventListener('click',download);
 el('file').addEventListener('change',e=>{const file=e.target.files[0];e.target.value='';if(file)run('file',file)});
 addEventListener('pagehide',()=>{closed=true;store?.close();if(url)URL.revokeObjectURL(url);render()});
 addEventListener('pageshow',e=>{if(e.persisted)say('Página suspensa. Recarregue para consultar, sem reaplicar.')});
 render();run('inspect');
}
