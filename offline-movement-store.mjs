// Persistent draft queue; isolated IndexedDB. No transport or production integration.
import {emptyQueue,validateQueue,enqueueMovement,prepareManualSend,reconcileReceipt,resolveAuthoritativeAbsence,confirmPulledUnit,discardUnsent,pruneCompleted} from './offline-movement-queue.mjs';
const DB='meu-inventario-offline-movements-dev-v1',TABLE='queues',FORMAT='movement-storage-v1';
const fail=code=>{throw Error(code)};
const encode=x=>JSON.stringify(x);
const validDevice=x=>typeof x==='string'&&/^[A-Za-z0-9_-]{1,64}$/.test(x);
const validGeneration=x=>typeof x==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(x);
async function validateRecord(r,device){
 if(!r||Object.keys(r).length!==3||r.format!==FORMAT||!validGeneration(r.generation)||r.queue?.device!==device)fail('invalid_storage_record');
 return {format:FORMAT,generation:r.generation,queue:await validateQueue(r.queue)};
}
function openDb(){
 return new Promise((resolve,reject)=>{
  if(!globalThis.isSecureContext||!globalThis.indexedDB||!globalThis.crypto?.subtle) return reject(Error('secure_storage_required'));
  const req=indexedDB.open(DB,1);let blocked=false;
  req.onupgradeneeded=()=>{const db=req.result;if(!db.objectStoreNames.contains(TABLE))db.createObjectStore(TABLE)};
  req.onerror=()=>reject(req.error??Error('storage_open_failed'));
  req.onblocked=()=>{blocked=true;reject(Error('storage_upgrade_blocked'))};
  req.onsuccess=()=>{const db=req.result;if(blocked){db.close();return}db.onversionchange=()=>db.close();resolve(db)};
 });
}
function transaction(db,mode,work){
 return new Promise((resolve,reject)=>{
  let tx,result,error;
  try{
   tx=mode==='readwrite'?db.transaction(TABLE,mode,{durability:'strict'}):db.transaction(TABLE,mode);
   tx.oncomplete=()=>resolve(result);
   tx.onabort=()=>reject(error??tx.error??Error('storage_transaction_aborted'));
   const stop=e=>{error=e;try{tx.abort()}catch{reject(e)}};
   if(mode==='readwrite'&&tx.durability!=='strict'){stop(Error('strict_durability_unavailable'));return}
   work(tx.objectStore(TABLE),v=>{result=v},stop);
  }catch(e){try{tx?.abort()}catch{}reject(e)}
 });
}
const read=(db,device)=>transaction(db,'readonly',(s,done)=>{const r=s.get(device);r.onsuccess=()=>done(r.result)});
function compareWrite(db,device,expected,replacement){
 return transaction(db,'readwrite',(s,done,stop)=>{
  const r=s.get(device);
  r.onsuccess=()=>{try{
   if(encode(r.result)!==encode(expected))return stop(Error('queue_revision_conflict'));
   const w=expected===undefined?s.add(replacement,device):s.put(replacement,device);
   w.onsuccess=()=>done(true);
  }catch(e){stop(e)}};
 });
}
export function matchesMovementSnapshot(record,guard,requiredStatus){
 return !!guard&&["uncertain","accepted"].includes(requiredStatus)&&record?.generation===guard.generation&&record.queue?.revision===guard.revision&&record.queue.entries.some(e=>e.operation.id===guard.id&&e.hash===guard.hash&&e.status===requiredStatus);
}
export async function openMovementStore(device,{initialize=false}={}){
 if(!validDevice(device))fail('invalid_device');
 const db=await openDb();let closed=false;
 const check=()=>{if(closed)fail('storage_closed')};
 const loadRecord=async()=>{check();const raw=await read(db,device);if(raw===undefined)fail('queue_missing_requires_explicit_initialization');return {raw,record:await validateRecord(raw,device)}};
 try{
  const raw=await read(db,device);
  if(raw===undefined){
   if(initialize!==true)fail('queue_missing_requires_explicit_initialization');
   const initial={format:FORMAT,generation:crypto.randomUUID(),queue:emptyQueue(device)};
   try{await compareWrite(db,device,undefined,initial)}catch(e){if(e.message!=='queue_revision_conflict')throw e}
  }
  await loadRecord();
 }catch(e){db.close();throw e}
 async function apply(fn,args,send=false,guard=null,requiredStatus='uncertain'){
  const {raw,record}=await loadRecord();
  if(guard&&!matchesMovementSnapshot(record,guard,requiredStatus))fail('receipt_snapshot_changed');
  const out=await fn(record.queue,...args),candidate=send?out.queue:out,q=await validateQueue(candidate);
  if(q.device!==device||q.revision!==record.queue.revision+1)fail('invalid_transition_revision');
  const replacement={...record,queue:q};
  await compareWrite(db,device,raw,replacement);
  // A request is returned only AFTER IndexedDB transaction completion.
  return send?{...out,queue:q,persisted:true,transportEnabled:false}:q;
 }
 return Object.freeze({
  load:async()=>(await loadRecord()).record.queue,
  receiptSnapshot:async id=>{
   const {record}=await loadRecord(),e=record.queue.entries.find(x=>x.operation.id===id);
   if(!e||e.status!=='uncertain')fail('not_uncertain');
   return {generation:record.generation,revision:record.queue.revision,id,hash:e.hash,operation:e.operation};
  },
  reconcileSnapshot:(guard,evidence)=>apply(reconcileReceipt,[guard.id,evidence],false,guard),
  conflictSnapshot:(guard,evidence)=>apply(resolveAuthoritativeAbsence,[guard.id,evidence,false],false,guard),
  enqueue:args=>apply(enqueueMovement,[args]),
  prepareManualSend:id=>apply(prepareManualSend,[id],true),
  reconcile:(id,evidence)=>apply(reconcileReceipt,[id,evidence]),
  resolveAbsence:(id,evidence,manualRetry=false)=>apply(resolveAuthoritativeAbsence,[id,evidence,manualRetry]),
  pullSnapshot:async id=>{
   const {record}=await loadRecord(),e=record.queue.entries.find(x=>x.operation.id===id);
   if(!e||e.status!=='accepted')fail('not_accepted');
   return {generation:record.generation,revision:record.queue.revision,id,hash:e.hash,operation:e.operation};
  },
  confirmPullSnapshot:(guard,target)=>apply(confirmPulledUnit,[guard.id,target],false,guard,'accepted'),
  confirmPull:(id,target)=>apply(confirmPulledUnit,[id,target]),
  discardUnsent:id=>apply(discardUnsent,[id]),
  pruneCompleted:id=>apply(pruneCompleted,[id]),
  close:()=>{closed=true;db.close()}
 });
}
