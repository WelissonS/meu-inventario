// Mock-only integration tests.
import {journalStoreFromDatabase} from './local-draft-journal-store.mjs';
import {openFixtureRecoveryFlow} from './local-fixture-recovery-flow.mjs';
export async function runFixtureRecoveryFlowTests(){
const checks={},check=(k,v)=>checks[k]=v===true;
const item={id:'fixture-a',productId:'fixture-p',name:'Fixture A',quantity:1,status:'Estoque',expiry:'2028-02'};
const data={schemaVersion:1,items:[item],settings:{theme:'dark'},generalNotes:[],shopping:[]};
const base=JSON.stringify(data),candidate=JSON.stringify({...data,items:[{...item,quantity:2}]}),other=JSON.stringify({...data,settings:{theme:'light'}}),id='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const copy=x=>x===undefined?undefined:JSON.parse(JSON.stringify(x));
 function mock({initial,strict=true,abortWrite=false}={}){
  let stored=copy(initial),tail=Promise.resolve(),writes=0,commits=0;
  const db={close(){},transaction(name,mode,options){
   if(name!=='journal')throw Error('wrong_table');
   let finish;const previous=tail;tail=new Promise(r=>{finish=r});
   let ended=false,pending,hasWrite=false;
   const end=(abort)=>{if(ended)return;ended=true;if(!abort&&hasWrite){stored=copy(pending);commits++}if(abort)tx.onabort?.();else tx.oncomplete?.();finish()};
   const tx={durability:strict?'strict':'relaxed',abort(){end(true)},objectStore(){
    const put=(value,key)=>{if(key!=='fixture-only'||mode!=='readwrite')throw Error('wrong_write');writes++;hasWrite=true;pending=copy(value);const w={};Promise.resolve().then(()=>{if(ended)return;w.onsuccess?.();Promise.resolve().then(()=>end(abortWrite))});return w};
    return {get(key){if(key!=='fixture-only')throw Error('wrong_key');const r={};previous.then(()=>{if(ended)return;r.result=copy(stored);r.onsuccess?.();if(!hasWrite)Promise.resolve().then(()=>end(false))});return r},add:put,put}
   }};
   return tx;
  }};
  return {db,stats:()=>({stored:copy(stored),writes,commits})};
 }
function fixtureMemory(initial=base){let current=initial,writes=0,fail=false,conflict=false,loseReply=false;return {async readRaw(){return current},async compareAndSwapRaw(expected,replacement){writes++;if(conflict){current=other;return false}if(fail)throw Error('failure');if(current!==expected)return false;current=replacement;if(loseReply)throw Error('lost_reply');return true},change(v){current=v},fail(){fail=true},conflict(){conflict=true},loseReply(){loseReply=true},stats(){return {current,writes}}}}
function make(){const m=mock(),s=fixtureMemory(),j=journalStoreFromDatabase(m.db);return {m,s,j,f:openFixtureRecoveryFlow(j,s)}}
let {m,s,j,f}=make();
let p=await f.stage(candidate,id,'edit');
check('stage_persisted_before_fixture_write',p.persisted===true&&m.stats().commits===1&&s.stats().writes===0);
check('wrong_review_no_write',(await f.confirm({...p.record,candidateHash:'0'.repeat(64)})).status==='review_held'&&s.stats().writes===0);
let r=await f.confirm(p.record);
check('confirmed_after_all_three_phases',r.status==='confirmed'&&r.record.phase==='confirmed'&&m.stats().commits===3&&s.stats().current===candidate&&s.stats().writes===1);
check('repeat_confirm_held',(await f.confirm(p.record)).status==='review_held'&&s.stats().writes===1);
check('confirmed_record_preserved',(await f.stage(other,id,'edit')).status==='journal_exists_preserve');
({m,s,j,f}=make());p=await f.stage(candidate,id,'edit');f=openFixtureRecoveryFlow(journalStoreFromDatabase(m.db),s);
check('reopen_prepared_no_apply',(await f.inspect()).status==='draft_recovered_review'&&s.stats().writes===0);
check('reopen_explicit_confirm',(await f.confirm(p.record)).status==='confirmed'&&s.stats().writes===1);
({m,s,j,f}=make());p=await f.stage(candidate,id,'edit');s.change(other);
check('changed_baseline_no_apply',(await f.confirm(p.record)).status==='review_held'&&s.stats().writes===0);
({m,s,j,f}=make());p=await f.stage(candidate,id,'edit');s.conflict();r=await f.confirm(p.record);
check('atomic_conflict_preserves_other',r.status==='fixture_write_unconfirmed'&&s.stats().current===other&&m.stats().stored.phase==='uncertain');
check('no_reapply_conflict',(await f.confirm(p.record)).status==='review_held'&&s.stats().writes===1);
({m,s,j,f}=make());p=await f.stage(candidate,id,'edit');s.fail();r=await f.confirm(p.record);
check('failed_write_remains_uncertain',r.status==='fixture_write_unconfirmed'&&m.stats().stored.phase==='uncertain'&&s.stats().current===base);
check('no_retry_after_failed_write',(await f.confirm(m.stats().stored)).status==='review_held'&&s.stats().writes===1);
({m,s,j,f}=make());p=await f.stage(candidate,id,'edit');s.loseReply();r=await f.confirm(p.record);
check('lost_reply_detected',r.status==='fixture_write_unconfirmed'&&s.stats().current===candidate&&m.stats().stored.phase==='uncertain');
f=openFixtureRecoveryFlow(journalStoreFromDatabase(m.db),s);
let observed=await f.inspect();
check('recovery_inspects_present',observed.status==='candidate_present_review'&&s.stats().writes===1);
check('manual_ack_no_replay',(await f.acknowledgePresent(observed.record)).status==='confirmed_existing'&&s.stats().writes===1&&m.stats().stored.phase==='confirmed');
({m,s,j,f}=make());p=await f.stage(candidate,id,'edit');s.change(candidate);
check('prepared_candidate_cannot_ack',(await f.acknowledgePresent(p.record)).status==='review_held'&&m.stats().stored.phase==='prepared'&&s.stats().writes===0);
({m,s,j,f}=make());p=await f.stage(candidate,id,'edit');const original=j;
const rejectJournal={...j,async transition(){return {status:'journal_commit_unconfirmed'}}};
f=openFixtureRecoveryFlow(rejectJournal,s);
check('journal_failure_prevents_write',(await f.confirm(p.record)).status==='journal_not_confirmed'&&s.stats().writes===0);
return {checks,passed:Object.values(checks).filter(Boolean).length,total:Object.keys(checks).length,realIndexedDBUsed:false,realInventoryAccessed:false};
}
