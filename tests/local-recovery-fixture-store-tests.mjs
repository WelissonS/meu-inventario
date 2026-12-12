// Simulated transactions only; browser execution still required.
import {fixtureStoreFromDatabase,FIXTURE_BASE,FIXTURE_NEXT} from './local-recovery-fixture-store.mjs';
import {journalStoreFromDatabase} from './local-draft-journal-store.mjs';
import {openFixtureRecoveryFlow} from './local-fixture-recovery-flow.mjs';
export async function runRecoveryFixtureTests(){
 const checks={},check=(k,v)=>checks[k]=v===true;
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
 const fixtureMock=function fixtureMock({initial,strict=true,abortWrite=false}={}){
  let stored=copy(initial),tail=Promise.resolve(),writes=0,commits=0;
  const db={close(){},transaction(name,mode,options){
   if(name!=='fixture')throw Error('wrong_table');
   let finish;const previous=tail;tail=new Promise(r=>{finish=r});
   let ended=false,pending,hasWrite=false;
   const end=(abort)=>{if(ended)return;ended=true;if(!abort&&hasWrite){stored=copy(pending);commits++}if(abort)tx.onabort?.();else tx.oncomplete?.();finish()};
   const tx={durability:strict?'strict':'relaxed',abort(){end(true)},objectStore(){
    const put=(value,key)=>{if(key!=='fixed-unit'||mode!=='readwrite')throw Error('wrong_write');writes++;hasWrite=true;pending=copy(value);const w={};Promise.resolve().then(()=>{if(ended)return;w.onsuccess?.();Promise.resolve().then(()=>end(abortWrite))});return w};
    return {get(key){if(key!=='fixed-unit')throw Error('wrong_key');const r={};previous.then(()=>{if(ended)return;r.result=copy(stored);r.onsuccess?.();if(!hasWrite)Promise.resolve().then(()=>end(false))});return r},add:put,put}
   }};
   return tx;
  }};
  return {db,stats:()=>({stored:copy(stored),writes,commits})};
 };
 const id='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
 let m=fixtureMock(),s=fixtureStoreFromDatabase(m.db);
 check('missing_read_no_write',await s.readRaw()===null&&m.stats().writes===0);
 check('explicit_initialize',await s.initialize()===true&&await s.readRaw()===FIXTURE_BASE&&m.stats().commits===1);
 check('initialize_preserves_existing',await s.initialize()===false&&m.stats().writes===1);
 try{await s.compareAndSwapRaw(FIXTURE_NEXT,FIXTURE_BASE);checks.reverse_held=false}catch(e){checks.reverse_held=e.message==='fixture_scope_held'}
 try{await s.compareAndSwapRaw(FIXTURE_BASE,'personal');checks.nonfixture_held=false}catch(e){checks.nonfixture_held=e.message==='fixture_scope_held'}
 let b=fixtureStoreFromDatabase(m.db);
 const race=await Promise.all([s.compareAndSwapRaw(FIXTURE_BASE,FIXTURE_NEXT),b.compareAndSwapRaw(FIXTURE_BASE,FIXTURE_NEXT)]);
 check('one_cas_winner',race.filter(Boolean).length===1&&m.stats().commits===2);
 check('reopen_fixture_exact',await b.readRaw()===FIXTURE_NEXT);
 check('no_reset_or_delete',!Object.hasOwn(b,'reset')&&!Object.hasOwn(b,'delete'));
 m=fixtureMock({initial:'corrupt'});s=fixtureStoreFromDatabase(m.db);
 try{await s.readRaw();checks.corruption_held=false}catch(e){checks.corruption_held=e.message==='fixture_invalid_preserve'}
 try{await s.initialize();checks.corruption_not_overwritten=false}catch(e){checks.corruption_not_overwritten=e.message==='fixture_invalid_preserve'&&m.stats().writes===0}
 m=fixtureMock({strict:false});s=fixtureStoreFromDatabase(m.db);
 try{await s.initialize();checks.strict_required=false}catch(e){checks.strict_required=e.message==='strict_durability_unavailable'&&m.stats().writes===0}
 m=fixtureMock({initial:FIXTURE_BASE,abortWrite:true});s=fixtureStoreFromDatabase(m.db);
 try{await s.compareAndSwapRaw(FIXTURE_BASE,FIXTURE_NEXT);checks.abort_not_committed=false}catch(e){checks.abort_not_committed=await s.readRaw()===FIXTURE_BASE&&m.stats().commits===0}
 m=fixtureMock();s=fixtureStoreFromDatabase(m.db);await s.initialize();
 const j=mock(),journal=journalStoreFromDatabase(j.db),flow=openFixtureRecoveryFlow(journal,s);
 const staged=await flow.stage(FIXTURE_NEXT,id,'edit');
 check('journal_first',staged.persisted===true&&m.stats().commits===1&&j.stats().commits===1);
 const resumed=openFixtureRecoveryFlow(journalStoreFromDatabase(j.db),fixtureStoreFromDatabase(m.db));
 check('resume_no_replay',(await resumed.inspect()).status==='draft_recovered_review'&&m.stats().commits===1);
 const confirmed=await resumed.confirm(staged.record);
 check('combined_flow_confirmed',confirmed.status==='confirmed'&&await s.readRaw()===FIXTURE_NEXT&&j.stats().stored.phase==='confirmed'&&m.stats().commits===2&&j.stats().commits===3);
 check('repeat_no_write',(await resumed.confirm(staged.record)).status==='review_held'&&m.stats().commits===2);
 s.close();try{await s.readRaw();checks.closed_held=false}catch(e){checks.closed_held=e.message==='fixture_closed'}
 return {checks,passed:Object.values(checks).filter(Boolean).length,total:Object.keys(checks).length,realIndexedDBUsed:false,officialStorageAccessed:false};
}
