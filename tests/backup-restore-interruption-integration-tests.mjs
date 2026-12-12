import {RESTORE_FIXTURE_BASE} from './backup-restore-review-flow.mjs';
import {openInterruptedRestoreFromDatabase} from './backup-restore-interruption-fixture.mjs';
import {openJournaledRestoreReview} from './backup-restore-journaled-review.mjs';
import {buildRestoreFixtureZip} from './backup-restore-fixture-zip.mjs';
import {deriveJournalView,journalControls} from './backup-restore-interruption-lab.mjs';
export async function runInterruptionIntegrationTests(){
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
const setup=async()=>{const m=mock();const j=await openInterruptedRestoreFromDatabase(m.db);await j.initialize();return {m,j,f:openJournaledRestoreReview(j,{decode})}};
let {m,j,f}=await setup(),p=await f.prepare(zip,id);
check('prepared',p.status==='protective_copy_required'&&(await j.inspect()).journal.revision===1&&m.stats().commits===2);
check('unverified_held',(await f.confirm(p.ticket,true)).status==='review_held');
check('wrong_filename',(await f.verifyFile(p.ticket,new File([p.copy],'wrong.json'))).status==='protective_file_review');
check('wrong_bytes',(await f.verifyFile(p.ticket,new File([new Uint8Array(p.ticket.backupBytes)],p.fileName))).status==='protective_copy_mismatch');
check('verify_file',(await f.verifyFile(p.ticket,file(p))).status==='manual_confirmation_required');
check('explicit_confirmation',(await f.confirm(p.ticket,false)).status==='review_held'&&m.stats().commits===2);
let j2=await openInterruptedRestoreFromDatabase(m.db),f2=openJournaledRestoreReview(j2,{decode});
check('reopen_requires_review',(await f2.confirm(p.ticket,true)).status==='review_held');
check('wrong_recovery_id',(await f2.prepare(zip,other)).status==='review_id_mismatch');
let p2=await f2.prepare(zip,id);
check('same_recovered_ticket',p2.status==='protective_copy_required'&&p2.recovered&&p2.ticket.currentSha256===p.ticket.currentSha256&&p2.ticket.candidateSha256===p.ticket.candidateSha256&&m.stats().commits===2);
check('fresh_verification_required',(await f2.confirm(p2.ticket,true)).status==='review_held');
check('reverify',(await f2.verifyFile(p2.ticket,file(p))).status==='manual_confirmation_required');
const result=await f2.confirm(p2.ticket,true);
check('controlled_abort_not_success',result.status==='fixture_write_unconfirmed');
let s=await j2.inspect();
check('quantity_one_revision_two',s.status==='attempt_started'&&s.quantity===1&&s.journal.revision===2);
check('atomic_rollback',m.stats().writes===4&&m.stats().commits===3&&m.stats().stored.raw===RESTORE_FIXTURE_BASE);
check('same_identity',s.journal.id===id&&s.journal.currentSha256===p.ticket.currentSha256&&s.journal.candidateSha256===p.ticket.candidateSha256);
check('old_session_blocked',(await f.confirm(p.ticket,true)).status==='journal_state_held');
j2=await openInterruptedRestoreFromDatabase(m.db);f2=openJournaledRestoreReview(j2,{decode});s=await f2.inspect();
check('reopened_revision_two',s.status==='attempt_started'&&s.quantity===1&&s.journal.revision===2&&s.journal.id===id);
check('no_replay',(await f2.prepare(zip,id)).status==='journal_state_held'&&(await f2.confirm(p.ticket,true)).status==='review_held'&&m.stats().writes===4);
check('terminal_ui',deriveJournalView(s,null)==='interrupted'&&Object.entries(journalControls({phase:'interrupted',busy:false,capable:true,closed:false,held:true})).filter(([k,v])=>v).map(([k])=>k).join(',')==='inspect');
({m,j,f}=await setup());f=openJournaledRestoreReview(j,{decode:async()=>{throw Error('decode_failed')}});
check('photo_failure_no_write',(await f.prepare(zip,id)).status==='review_unconfirmed'&&(await j.inspect()).status==='ready');
return {checks,passed:Object.values(checks).filter(Boolean).length,total:Object.keys(checks).length,realBrowserUsed:false,productionTouched:false};
}
