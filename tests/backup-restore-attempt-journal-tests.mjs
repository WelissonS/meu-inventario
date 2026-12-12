import {RESTORE_FIXTURE_BASE,RESTORE_FIXTURE_NEXT} from './backup-restore-review-flow.mjs';
import {openRestoreJournalFromDatabase} from './backup-restore-attempt-journal.mjs';
const digest=async s=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s))),b=>b.toString(16).padStart(2,'0')).join('');
export async function runRestoreAttemptJournalTests(){
const checks={},check=(k,v)=>checks[k]=v===true;
const t={id:'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',currentSha256:await digest(RESTORE_FIXTURE_BASE),candidateSha256:await digest(RESTORE_FIXTURE_NEXT)};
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
let m=mock(),s=await openRestoreJournalFromDatabase(m.db);
check('missing_readonly',(await s.inspect()).status==='missing'&&m.stats().writes===0);
check('initialize',(await s.initialize()).status==='initialized'&&(await s.inspect()).quantity===1);
check('no_reinitialize',(await s.initialize()).status==='already_present'&&m.stats().commits===1);
check('no_commit_without_review',(await s.commit(t,true)).status==='review_held');
check('invalid_ticket',(await s.prepare({...t,candidateSha256:'0'.repeat(64)})).status==='ticket_invalid');
check('prepare',(await s.prepare(t)).status==='prepared'&&(await s.inspect()).journal.revision===1);
s=await openRestoreJournalFromDatabase(m.db);
check('prepared_survives_reopen',(await s.inspect()).journal.id===t.id);
check('manual_confirmation',(await s.commit(t,false)).status==='review_held');
check('wrong_ticket',(await s.commit({...t,id:'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'},true)).status==='review_held');
let f=await s.commit(t,true);
check('confirmed',f.status==='confirmed'&&f.quantity===2&&f.journal.revision===3&&m.stats().commits===4);
s=await openRestoreJournalFromDatabase(m.db);
check('receipt_survives_reopen',(await s.inspect()).journal.id===t.id&&(await s.inspect()).quantity===2);
check('duplicate_blocked',(await s.commit(t,true)).status==='review_held'&&m.stats().commits===4);
m=mock(undefined,4);s=await openRestoreJournalFromDatabase(m.db);await s.initialize();await s.prepare(t);
check('finish_abort',(await s.commit(t,true)).status==='attempt_unconfirmed');
s=await openRestoreJournalFromDatabase(m.db);f=await s.inspect();
check('interrupted_preserved',f.status==='attempt_started'&&f.quantity===1&&f.journal.revision===2);
check('interrupted_never_replayed',(await s.commit(t,true)).status==='review_held'&&m.stats().writes===4);
m=mock({raw:RESTORE_FIXTURE_NEXT,journal:null});s=await openRestoreJournalFromDatabase(m.db);
check('invalid_state_preserved',(await s.inspect()).status==='invalid_preserve'&&(await s.initialize()).status==='invalid_preserve'&&m.stats().writes===0);
m=mock(undefined,0,false);s=await openRestoreJournalFromDatabase(m.db);try{await s.initialize();check('strict_required',false)}catch{check('strict_required',m.stats().writes===0)}
m=mock();s=await openRestoreJournalFromDatabase(m.db);await s.initialize();await s.prepare(t);const s2=await openRestoreJournalFromDatabase(m.db);
const race=await Promise.all([s.commit(t,true),s2.commit(t,true)]);
check('one_concurrent_winner',race.filter(x=>x.status==='confirmed').length===1&&m.stats().commits===4);
return {checks,passed:Object.values(checks).filter(Boolean).length,total:Object.keys(checks).length,realBrowserUsed:false,productionTouched:false};
}
