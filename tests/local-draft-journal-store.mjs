// Isolated synthetic journal persistence. Never accesses the official inventory or its queues.
import {prepareJournal,inspectJournal,nextJournal} from './local-draft-journal.mjs';
const DB='meu-inventario-draft-journal-fixture-v1',TABLE='journal',KEY='fixture-only';
const encode=x=>JSON.stringify(x);
const fail=code=>{throw Error(code)};
const result=(status,extra={})=>({status,automaticReplay:false,inventoryWriteAttempted:false,...extra});
export function journalTransaction(db,mode,work){
 return new Promise((resolve,reject)=>{
  let tx,value,err;
  const stop=e=>{err=e;try{tx.abort()}catch{reject(e)}};
  try{
   tx=mode==='readwrite'?db.transaction(TABLE,mode,{durability:'strict'}):db.transaction(TABLE,mode);
   tx.oncomplete=()=>resolve(value);
   tx.onabort=()=>reject(err??tx.error??Error('journal_transaction_aborted'));
   if(mode==='readwrite'&&tx.durability!=='strict'){stop(Error('strict_durability_unavailable'));return}
   work(tx.objectStore(TABLE),v=>{value=v},stop);
  }catch(e){try{tx?.abort()}catch{}reject(e)}
 });
}
function readRecord(db){
 return journalTransaction(db,'readonly',(s,done)=>{const r=s.get(KEY);r.onsuccess=()=>done(r.result)});
}
function compareWrite(db,expected,replacement){
 return journalTransaction(db,'readwrite',(s,done,stop)=>{
  const r=s.get(KEY);
  r.onsuccess=()=>{try{
   if(encode(r.result)!==encode(expected))return stop(Error('journal_revision_conflict'));
   const w=expected===undefined?s.add(replacement,KEY):s.put(replacement,KEY);
   w.onsuccess=()=>done(true);
  }catch(e){stop(e)}};
 });
}
// The adapter receives current fixture JSON from its caller; never reads localStorage.
// Existing or invalid records cannot be overwritten by a new draft. No deletion API.
export function journalStoreFromDatabase(db){
 let closed=false;
 const check=()=>{if(closed)fail('journal_closed')};
 async function read(){check();return readRecord(db)}
 async function persist(expected,replacement){
  check();
  try{
   if(await compareWrite(db,expected,replacement)!==true)return result('journal_commit_unconfirmed');
   return result('journal_persisted',{persisted:true,record:JSON.parse(encode(replacement))});
  }catch(e){return result(e?.message==='journal_revision_conflict'?'journal_revision_conflict':e?.message==='strict_durability_unavailable'?'strict_durability_unavailable':'journal_commit_unconfirmed')}
 }
 return Object.freeze({
  inspect:async currentRaw=>{const r=await read();return inspectJournal(r===undefined?null:r,currentRaw)},
  prepare:async(baseRaw,candidateRaw,id,kind)=>{
   const prior=await read();
   if(prior!==undefined)return result('journal_exists_preserve');
   const next=await prepareJournal(baseRaw,candidateRaw,id,kind);
   if(next.status!=='prepared')return next;
   return persist(undefined,next.record);
  },
  transition:async(expected,action,currentRaw)=>{
   const prior=await read();
   if(prior===undefined||encode(prior)!==encode(expected))return result('journal_revision_conflict');
   const next=await nextJournal(prior,action,currentRaw);
   if(!['uncertain','confirmed'].includes(next.status))return next;
   return persist(prior,next.record);
  },
  close:()=>{closed=true;db.close()}
 });
}
export async function openFixtureJournal({initialize=false}={}){
 if(!globalThis.isSecureContext||!globalThis.indexedDB||!globalThis.crypto?.subtle)fail('secure_storage_required');
 const db=await new Promise((resolve,reject)=>{
  const req=indexedDB.open(DB,1);let blocked=false;
  req.onupgradeneeded=()=>{
   if(initialize!==true){req.transaction.abort();return}
   if(!req.result.objectStoreNames.contains(TABLE))req.result.createObjectStore(TABLE);
  };
  req.onerror=()=>reject(req.error??Error('journal_open_failed'));
  req.onblocked=()=>{blocked=true;reject(Error('journal_open_blocked'))};
  req.onsuccess=()=>{if(blocked){req.result.close();return}const d=req.result;d.onversionchange=()=>d.close();resolve(d)};
 });
 if(!db.objectStoreNames.contains(TABLE)){db.close();fail('journal_schema_invalid')}
 return journalStoreFromDatabase(db);
}
