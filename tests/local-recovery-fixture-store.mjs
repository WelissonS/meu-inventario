// Synthetic-only browser fixture. Fixed values; no access to legacy localStorage.
// No reset/delete API. Explicit initialization creates only a missing fixture.
const DB='meu-inventario-recovery-fixture-state-v1',TABLE='fixture',KEY='fixed-unit';
const item={id:'fixture-a',productId:'fixture-p',name:'Fixture A',quantity:1,status:'Estoque',expiry:'2028-02'};
const data={schemaVersion:1,items:[item],settings:{theme:'dark'},generalNotes:[],shopping:[]};
export const FIXTURE_BASE=JSON.stringify(data);
export const FIXTURE_NEXT=JSON.stringify({...data,items:[{...item,quantity:2}]});
const valid=v=>v===FIXTURE_BASE||v===FIXTURE_NEXT;
function transact(db,mode,work){
 return new Promise((resolve,reject)=>{
  let tx,value,error;
  const stop=e=>{error=e;try{tx.abort()}catch{reject(e)}};
  try{
   tx=mode==='readwrite'?db.transaction(TABLE,mode,{durability:'strict'}):db.transaction(TABLE,mode);
   tx.oncomplete=()=>resolve(value);
   tx.onabort=()=>reject(error??tx.error??Error('fixture_transaction_aborted'));
   if(mode==='readwrite'&&tx.durability!=='strict'){stop(Error('strict_durability_unavailable'));return}
   work(tx.objectStore(TABLE),v=>{value=v},stop);
  }catch(e){try{tx?.abort()}catch{}reject(e)}
 });
}
export function fixtureStoreFromDatabase(db){
 let closed=false;
 const check=()=>{if(closed)throw Error('fixture_closed')};
 async function readRaw(){
  check();
  const v=await transact(db,'readonly',(s,done)=>{const r=s.get(KEY);r.onsuccess=()=>done(r.result)});
  if(v===undefined)return null;
  if(!valid(v))throw Error('fixture_invalid_preserve');
  return v;
 }
 async function initialize(){
  check();
  return transact(db,'readwrite',(s,done,stop)=>{
   const r=s.get(KEY);
   r.onsuccess=()=>{try{
    if(r.result!==undefined){if(!valid(r.result))return stop(Error('fixture_invalid_preserve'));done(false);return}
    const w=s.add(FIXTURE_BASE,KEY);w.onsuccess=()=>done(true);
   }catch(e){stop(e)}};
  });
 }
 async function compareAndSwapRaw(expected,replacement){
  check();
  if(expected!==FIXTURE_BASE||replacement!==FIXTURE_NEXT)throw Error('fixture_scope_held');
  return transact(db,'readwrite',(s,done,stop)=>{
   const r=s.get(KEY);
   r.onsuccess=()=>{try{
    if(r.result!==expected){done(false);return}
    const w=s.put(replacement,KEY);w.onsuccess=()=>done(true);
   }catch(e){stop(e)}};
  });
 }
 return Object.freeze({readRaw,initialize,compareAndSwapRaw,close(){closed=true;db.close()}});
}
export async function openRecoveryFixture({initialize=false}={}){
 if(!globalThis.isSecureContext||!globalThis.indexedDB||!globalThis.crypto?.subtle)throw Error('secure_storage_required');
 const db=await new Promise((resolve,reject)=>{
  const req=indexedDB.open(DB,1);let blocked=false;
  req.onupgradeneeded=()=>{if(initialize!==true){req.transaction.abort();return}if(!req.result.objectStoreNames.contains(TABLE))req.result.createObjectStore(TABLE)};
  req.onerror=()=>reject(req.error??Error('fixture_open_failed'));
  req.onblocked=()=>{blocked=true;reject(Error('fixture_open_blocked'))};
  req.onsuccess=()=>{const d=req.result;if(blocked){d.close();return}d.onversionchange=()=>d.close();resolve(d)};
 });
 if(!db.objectStoreNames.contains(TABLE)){db.close();throw Error('fixture_schema_invalid')}
 const store=fixtureStoreFromDatabase(db);
 try{if(initialize===true)await store.initialize();return store}catch(e){store.close();throw e}
}
