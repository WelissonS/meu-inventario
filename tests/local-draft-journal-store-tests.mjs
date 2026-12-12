// Mock IDB transaction events only; not a substitute for Chromium or device testing.
import {journalStoreFromDatabase} from './local-draft-journal-store.mjs';
export async function runJournalStoreTests(){
 const checks={},check=(k,v)=>checks[k]=v===true;
 const item={id:'fixture-a',productId:'fixture-p',name:'Fixture A',quantity:1,status:'Estoque',expiry:'2028-02'};
 const data={schemaVersion:1,items:[item],settings:{theme:'dark'},generalNotes:[],shopping:[]};
 const base=JSON.stringify(data),candidate=JSON.stringify({...data,items:[{...item,quantity:2}]}),id='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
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
 let m=mock(),a=journalStoreFromDatabase(m.db);
 check('empty_read_no_write',(await a.inspect(base)).status==='no_pending_record'&&m.stats().writes===0);
 let p=await a.prepare(base,candidate,id,'edit');
 check('prepared_durable_event',p.persisted===true&&p.record.phase==='prepared'&&m.stats().commits===1);
 check('no_overwrite_existing',(await a.prepare(base,candidate,id,'edit')).status==='journal_exists_preserve'&&m.stats().writes===1);
 let b=journalStoreFromDatabase(m.db);
 check('reopened_reads_prepared',(await b.inspect(base)).status==='draft_recovered_review');
 let u=await b.transition(p.record,'mark_uncertain',base);
 check('uncertain_committed',u.persisted===true&&u.record.phase==='uncertain'&&m.stats().commits===2);
 check('stale_transition_held',(await a.transition(p.record,'mark_uncertain',base)).status==='journal_revision_conflict');
 check('no_replay_after_interruption',(await a.inspect(base)).status==='uncertain_or_regressed_preserve');
 check('premature_confirmation_held',(await b.transition(u.record,'mark_confirmed',base)).status==='transition_held');
 let c=await a.transition(u.record,'mark_confirmed',candidate);
 check('confirmed_committed',c.persisted===true&&c.record.phase==='confirmed'&&m.stats().commits===3);
 check('no_delete_interface',!Object.hasOwn(a,'delete')&&!Object.hasOwn(a,'clear'));
 m=mock();a=journalStoreFromDatabase(m.db);b=journalStoreFromDatabase(m.db);
 const race=await Promise.all([a.prepare(base,candidate,id,'edit'),b.prepare(base,candidate,'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb','edit')]);
 check('atomic_race_single_winner',race.filter(x=>x.persisted===true).length===1&&race.filter(x=>['journal_revision_conflict','journal_exists_preserve'].includes(x.status)).length===1&&m.stats().commits===1);
 m=mock({strict:false});a=journalStoreFromDatabase(m.db);
 check('strict_required',(await a.prepare(base,candidate,id,'edit')).status==='strict_durability_unavailable'&&m.stats().writes===0);
 m=mock({abortWrite:true});a=journalStoreFromDatabase(m.db);
 check('abort_no_success',(await a.prepare(base,candidate,id,'edit')).status==='journal_commit_unconfirmed'&&m.stats().commits===0&&m.stats().stored===undefined);
 m=mock({initial:{corrupt:true}});a=journalStoreFromDatabase(m.db);
 check('corrupt_preserved',(await a.inspect(base)).status==='journal_invalid_preserve'&&(await a.prepare(base,candidate,id,'edit')).status==='journal_exists_preserve'&&m.stats().writes===0);
 a.close();try{await a.inspect(base);checks.closed_held=false}catch(e){checks.closed_held=e.message==='journal_closed'}
 return {checks,passed:Object.values(checks).filter(Boolean).length,total:Object.keys(checks).length,realIndexedDBUsed:false,inventoryWriteAttempted:false};
}
