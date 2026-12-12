import {RESTORE_FIXTURE_BASE,RESTORE_FIXTURE_NEXT} from './backup-restore-review-flow.mjs';
import {openInterruptedRestoreFromDatabase} from './backup-restore-interruption-fixture.mjs';
const sha=async s=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s))),b=>b.toString(16).padStart(2,'0')).join('');
async function expectedHashes(){return {currentSha256:await sha(RESTORE_FIXTURE_BASE),candidateSha256:await sha(RESTORE_FIXTURE_NEXT)}}
export async function runInterruptionTests(){
const checks={},check=(k,v)=>checks[k]=v===true;
const copy=x=>x===undefined?undefined:JSON.parse(JSON.stringify(x));
function mock(initial,abortAt=0,strict=true){
 let stored=copy(initial),writes=0,commits=0,tail=Promise.resolve();
 const db={close(){},transaction(table,mode,opts){
  if(table!=='fixture')throw Error('table');
  let release;const previous=tail;tail=new Promise(r=>release=r);
  let ended=false,pending,hasWrite=false;
  const end=abort=>{if(ended)return;ended=true;if(!abort&&hasWrite){stored=copy(pending);commits++}if(abort)tx.onabort?.();else tx.oncomplete?.();release()};
  const tx={durability:strict?'strict':'relaxed',abort(){end(true)},objectStore(){
   const put=(v,key)=>{if(key!=='fixed-unit'||mode!=='readwrite')throw Error('write');writes++;pending=copy(v);hasWrite=true;const q={};Promise.resolve().then(()=>{if(ended)return;q.onsuccess?.();Promise.resolve().then(()=>end(writes===abortAt))});return q};
   return {get(key){if(key!=='fixed-unit')throw Error('key');const q={};previous.then(()=>{if(ended)return;q.result=copy(stored);q.onsuccess?.();if(!hasWrite)Promise.resolve().then(()=>end(false))});return q},put,add:put}
  }};return tx
 }};
 return {db,stats:()=>({stored:copy(stored),writes,commits})}
}

const t={id:'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',...await expectedHashes()};
let m=mock(),s=await openInterruptedRestoreFromDatabase(m.db);
check('initial_readonly',(await s.inspect()).status==='missing'&&m.stats().writes===0);
check('initialize',(await s.initialize()).status==='initialized');
check('no_early_attempt',(await s.commit(t,true)).status==='review_held');
check('prepare',(await s.prepare(t)).status==='prepared'&&m.stats().commits===2);
check('confirmation_required',(await s.commit(t,false)).status==='review_held');
check('intentional_abort',(await s.commit(t,true)).status==='attempt_unconfirmed');
let f=await s.inspect();
check('revision_two',f.status==='attempt_started'&&f.quantity===1&&f.journal.revision===2);
check('final_write_rolled_back',m.stats().writes===4&&m.stats().commits===3&&m.stats().stored.raw===RESTORE_FIXTURE_BASE);
check('identity_preserved',f.journal.id===t.id&&f.journal.currentSha256===t.currentSha256&&f.journal.candidateSha256===t.candidateSha256);
s=await openInterruptedRestoreFromDatabase(m.db);f=await s.inspect();
check('reopened_interruption',f.status==='attempt_started'&&f.quantity===1&&f.journal.revision===2);
check('no_retry',(await s.commit(t,true)).status==='review_held'&&m.stats().writes===4);
check('no_new_prepare',(await s.prepare(t)).status==='review_held');
check('no_reset',(await s.initialize()).status==='already_present'&&m.stats().commits===3);
m=mock();s=await openInterruptedRestoreFromDatabase(m.db);await s.initialize();await s.prepare(t);let s2=await openInterruptedRestoreFromDatabase(m.db);
const race=await Promise.all([s.commit(t,true),s2.commit(t,true)]);
check('concurrent_no_confirmation',race.every(x=>x.status!=='confirmed')&&m.stats().writes===4&&(await s.inspect()).quantity===1);
return {checks,passed:Object.values(checks).filter(Boolean).length,total:Object.keys(checks).length,realBrowserUsed:false};
}
