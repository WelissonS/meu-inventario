// Separate synthetic interruption fixture; deliberately aborts final transaction after put succeeds.
// No real inventory, credential, network, reset, delete, automatic replay or migration.
import {RESTORE_FIXTURE_BASE,RESTORE_FIXTURE_NEXT} from './backup-restore-review-flow.mjs';
const DB='meu-inventario-zip-restore-interruption-fixture-v1',TABLE='fixture',KEY='fixed-unit';
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const sha=async s=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s))),b=>b.toString(16).padStart(2,'0')).join('');
async function expectedHashes(){return {currentSha256:await sha(RESTORE_FIXTURE_BASE),candidateSha256:await sha(RESTORE_FIXTURE_NEXT)}}
const exactKeys=(x,keys)=>!!x&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).length===keys.length&&keys.every(k=>Object.hasOwn(x,k));
const validTicket=(t,h)=>exactKeys(t,['id','currentSha256','candidateSha256'])&&typeof t.id==='string'&&UUID.test(t.id)&&t.currentSha256===h.currentSha256&&t.candidateSha256===h.candidateSha256;
const same=(a,b)=>a.id===b.id&&a.currentSha256===b.currentSha256&&a.candidateSha256===b.candidateSha256;
const initial=()=>({raw:RESTORE_FIXTURE_BASE,journal:null});
function valid(record,h){
 if(!exactKeys(record,['raw','journal']))return false;
 if(record.journal===null)return record.raw===RESTORE_FIXTURE_BASE;
 const j=record.journal;
 if(!exactKeys(j,['id','currentSha256','candidateSha256','phase','revision']))return false;
 if(!validTicket({id:j.id,currentSha256:j.currentSha256,candidateSha256:j.candidateSha256},h))return false;
 return (j.phase==='prepared'&&j.revision===1&&record.raw===RESTORE_FIXTURE_BASE)
 ||(j.phase==='attempt_started'&&j.revision===2&&record.raw===RESTORE_FIXTURE_BASE)
 ||(j.phase==='confirmed'&&j.revision===3&&record.raw===RESTORE_FIXTURE_NEXT);
}
function transition(record,action,ticket,h){
 if(action==='initialize'&&record===undefined)return {status:'initialized',next:initial()};
 if(record===undefined)return {status:'missing'};
 if(!valid(record,h))return {status:'invalid_preserve'};
 const j=record.journal;
 if(action==='inspect')return {status:j?j.phase:'ready',quantity:record.raw===RESTORE_FIXTURE_BASE?1:2,journal:j?{...j}:null,automaticReplay:false};
 if(action==='initialize')return {status:'already_present'};
 if(!validTicket(ticket,h))return {status:'ticket_invalid'};
 if(action==='prepare'&&j===null)return {status:'prepared',next:{raw:record.raw,journal:{...ticket,phase:'prepared',revision:1}}};
 if(!j||!same(j,ticket))return {status:'review_held'};
 if(action==='begin'&&j.phase==='prepared')return {status:'attempt_started',next:{raw:record.raw,journal:{...j,phase:'attempt_started',revision:2}}};
 // Raw data and confirmation are committed in the same strict transaction.
 if(action==='finish'&&j.phase==='attempt_started')return {status:'confirmed',next:{raw:RESTORE_FIXTURE_NEXT,journal:{...j,phase:'confirmed',revision:3}}};
 return {status:'review_held'};
}
export async function openInterruptedRestoreFromDatabase(db){
 const hashes=await expectedHashes();
 let closed=false;
 function transact(action,ticket){
  if(closed)return Promise.reject(Error('journal_closed'));
  const mode=action==='inspect'?'readonly':'readwrite';
  return new Promise((resolve,reject)=>{
   let tx,result,error;
   const stop=e=>{error=e;try{tx.abort()}catch{reject(e)}};
   try{
    tx=mode==='readwrite'?db.transaction(TABLE,mode,{durability:'strict'}):db.transaction(TABLE,mode);
    tx.oncomplete=()=>resolve(result);
    tx.onabort=()=>reject(error??tx.error??Error('restore_journal_aborted'));
    if(mode==='readwrite'&&tx.durability!=='strict'){stop(Error('strict_durability_unavailable'));return}
    const store=tx.objectStore(TABLE),req=store.get(KEY);
    req.onsuccess=()=>{try{
     const {next,...state}=transition(req.result,action,ticket,hashes);
     result={...state,automaticReplay:false,productionRestoreAuthorized:false};
     if(next){const write=req.result===undefined?store.add(next,KEY):store.put(next,KEY);if(action==='finish')write.onsuccess=()=>stop(Error('synthetic_final_transaction_abort'))}
    }catch(e){stop(e)}};
   }catch(e){try{tx?.abort()}catch{}reject(e)}
  });
 }
 // Attempt permission lives only in this instance after begin succeeds.
 // Reopen with attempt_started is inspection-only; no automatic or manual replay.
 let permit=null,busy=false;
 async function prepare(ticket){return transact('prepare',ticket?{...ticket}:null)}
 async function commit(ticket,explicitConfirmation){
  if(busy||explicitConfirmation!==true)return {status:'review_held',automaticReplay:false};
  const t=ticket?{...ticket}:null;
  busy=true;
  try{
   const b=await transact('begin',t);
   if(b.status!=='attempt_started')return b;
   permit=t;
   const f=await transact('finish',permit);
   permit=null;
   if(f.status!=='confirmed')return {status:'attempt_unconfirmed',automaticReplay:false};
   const check=await transact('inspect');
   return check.status==='confirmed'&&check.journal&&same(check.journal,t)?check:{status:'attempt_unconfirmed',automaticReplay:false};
  }catch{return {status:'attempt_unconfirmed',automaticReplay:false}}
  finally{permit=null;busy=false}
 }
 return Object.freeze({inspect:()=>transact('inspect'),initialize:()=>transact('initialize'),prepare,commit,close(){closed=true;db.close()}});
}
export async function openInterruptedRestoreFixture({initialize=false}={}){
 if(!globalThis.isSecureContext||!globalThis.indexedDB||!globalThis.crypto?.subtle)throw Error('secure_storage_required');
 const db=await new Promise((resolve,reject)=>{
  const q=indexedDB.open(DB,1);let blocked=false;
  q.onupgradeneeded=()=>{if(initialize!==true){q.transaction.abort();return}if(!q.result.objectStoreNames.contains(TABLE))q.result.createObjectStore(TABLE)};
  q.onerror=()=>reject(q.error??Error('journal_open_failed'));
  q.onblocked=()=>{blocked=true;reject(Error('journal_open_blocked'))};
  q.onsuccess=()=>{if(blocked){q.result.close();return}q.result.onversionchange=()=>q.result.close();resolve(q.result)};
 });
 if(!db.objectStoreNames.contains(TABLE)){db.close();throw Error('journal_schema_invalid')}
 const store=await openInterruptedRestoreFromDatabase(db);
 try{if(initialize===true)await store.initialize();return store}catch(e){store.close();throw e}
}
