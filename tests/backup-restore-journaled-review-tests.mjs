import {openRestoreJournalFromDatabase} from './backup-restore-attempt-journal.mjs';
import {openJournaledRestoreReview} from './backup-restore-journaled-review.mjs';
import {buildRestoreFixtureZip} from './backup-restore-fixture-zip.mjs';
export async function runJournaledRestoreReviewTests(){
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

const id='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',other='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const decode=async()=>({width:1,height:1,close(){}});
const zip=new Uint8Array(await(await buildRestoreFixtureZip()).arrayBuffer());
const file=p=>new File([p.copy],p.fileName,{type:'application/json'});
const setup=async(abortAt=0)=>{const m=mock(undefined,abortAt);const j=await openRestoreJournalFromDatabase(m.db);await j.initialize();return {m,j,f:openJournaledRestoreReview(j,{decode})}};
let {m,j,f}=await setup(),p=await f.prepare(zip,id);
check('prepare_durable',p.status==='protective_copy_required'&&(await j.inspect()).journal.revision===1&&m.stats().commits===2);
check('confirm_without_file_held',(await f.confirm(p.ticket,true)).status==='review_held');
check('wrong_filename_held',(await f.verifyFile(p.ticket,new File([p.copy],'wrong.json'))).status==='protective_file_review');
check('verify_file',(await f.verifyFile(p.ticket,file(p))).status==='manual_confirmation_required');
check('explicit_confirmation_required',(await f.confirm(p.ticket,false)).status==='review_held');
let j2=await openRestoreJournalFromDatabase(m.db),f2=openJournaledRestoreReview(j2,{decode});
check('reopen_requires_new_review',(await f2.confirm(p.ticket,true)).status==='review_held');
check('reopen_wrong_id_held',(await f2.prepare(zip,other)).status==='review_id_mismatch');
let p2=await f2.prepare(zip,id);
check('reopened_prepared_same_ticket',p2.status==='protective_copy_required'&&p2.recovered&&p2.ticket.currentSha256===p.ticket.currentSha256&&m.stats().commits===2);
check('reopen_requires_file_again',(await f2.confirm(p2.ticket,true)).status==='review_held');
check('reverify_file',(await f2.verifyFile(p2.ticket,file(p))).status==='manual_confirmation_required');
let r=await f2.confirm(p2.ticket,true);
check('atomic_confirmed_receipt',r.status==='fixture_restored_verified'&&r.quantity===2&&r.journal.id===id&&r.revision===3&&m.stats().commits===4);
check('old_session_blocked',(await f.confirm(p.ticket,true)).status==='journal_state_held');
j2=await openRestoreJournalFromDatabase(m.db);f2=openJournaledRestoreReview(j2,{decode});
check('reopened_completed_receipt',(await f2.inspect()).journal.id===id&&(await f2.inspect()).quantity===2);
check('no_repeat',(await f2.prepare(zip,id)).status==='journal_state_held'&&m.stats().commits===4);
({m,j,f}=await setup(4));p=await f.prepare(zip,id);await f.verifyFile(p.ticket,file(p));
check('interruption_not_success',(await f.confirm(p.ticket,true)).status==='fixture_write_unconfirmed');
j2=await openRestoreJournalFromDatabase(m.db);f2=openJournaledRestoreReview(j2,{decode});
r=await f2.inspect();check('interrupted_receipt_preserved',r.status==='attempt_started'&&r.quantity===1&&r.journal.revision===2&&r.journal.id===id);
check('interrupted_never_replayed',(await f2.prepare(zip,id)).status==='journal_state_held'&&(await f2.confirm(p.ticket,true)).status==='review_held'&&m.stats().writes===4);
({m,j,f}=await setup());p=await f.prepare(zip,id);const good=file(p);await f.verifyFile(p.ticket,good);
check('wrong_reselection_revokes_permission',(await f.verifyFile(p.ticket,new File([p.copy],'wrong.json'))).status==='protective_file_review'&&(await f.confirm(p.ticket,true)).status==='review_held'&&m.stats().commits===2);
({m,j,f}=await setup());f=openJournaledRestoreReview(j,{decode:async()=>{throw Error('decode_failed')}});
check('photo_failure_no_journal',(await f.prepare(zip,id)).status==='review_unconfirmed'&&(await j.inspect()).status==='ready');
return {checks,passed:Object.values(checks).filter(Boolean).length,total:Object.keys(checks).length,realBrowserUsed:false,productionTouched:false};
}
