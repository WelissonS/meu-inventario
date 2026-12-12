import {RESTORE_FIXTURE_BASE,RESTORE_FIXTURE_NEXT,openSyntheticRestoreReview} from './backup-restore-review-flow.mjs';
import {restoreFixtureStoreFromDatabase} from './backup-restore-fixture-store.mjs';
import {buildRestoreFixtureZip} from './backup-restore-fixture-zip.mjs';
export async function runRestoreFixtureTests(){
const checks={},check=(k,v)=>checks[k]=v===true;const copy=x=>x===undefined?undefined:JSON.parse(JSON.stringify(x));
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
const id='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',decode=async()=>({width:1,height:1,close(){}}),zip=new Uint8Array(await(await buildRestoreFixtureZip()).arrayBuffer());
let m=fixtureMock(),s=restoreFixtureStoreFromDatabase(m.db);
check('missing_read',await s.readRaw()===null&&m.stats().writes===0);
check('initialize',await s.initialize()&&await s.readRaw()===RESTORE_FIXTURE_BASE);
check('preserve_existing',await s.initialize()===false);
const f=openSyntheticRestoreReview(s,{decode}),p=await f.prepare(zip,id);
check('prepare',p.status==='protective_copy_required'&&m.stats().commits===1);
check('no_early_commit',(await f.confirm(p.ticket,true)).status==='review_held');
check('verify_copy',(await f.verifyFile(p.ticket,new File([p.copy],p.fileName))).status==='manual_confirmation_required');
check('restore_confirm',(await f.confirm(p.ticket,true)).status==='fixture_restored_verified'&&m.stats().commits===2);
const b=restoreFixtureStoreFromDatabase(m.db);
check('reopen',await b.readRaw()===RESTORE_FIXTURE_NEXT);
check('reopen_reapply_held',(await openSyntheticRestoreReview(b,{decode}).prepare(zip,id)).status==='fixture_scope_held'&&m.stats().commits===2);
m=fixtureMock({initial:RESTORE_FIXTURE_BASE});s=restoreFixtureStoreFromDatabase(m.db);const s2=restoreFixtureStoreFromDatabase(m.db);
const race=await Promise.all([s.compareAndSwapRaw(RESTORE_FIXTURE_BASE,RESTORE_FIXTURE_NEXT),s2.compareAndSwapRaw(RESTORE_FIXTURE_BASE,RESTORE_FIXTURE_NEXT)]);
check('one_winner',race.filter(Boolean).length===1&&m.stats().commits===1);
m=fixtureMock({initial:RESTORE_FIXTURE_BASE,abortWrite:true});s=restoreFixtureStoreFromDatabase(m.db);try{await s.compareAndSwapRaw(RESTORE_FIXTURE_BASE,RESTORE_FIXTURE_NEXT);check('abort',false)}catch{check('abort',await s.readRaw()===RESTORE_FIXTURE_BASE&&m.stats().commits===0)}
m=fixtureMock({initial:'corrupt'});s=restoreFixtureStoreFromDatabase(m.db);try{await s.initialize();check('corrupt_preserved',false)}catch{check('corrupt_preserved',m.stats().writes===0)}
return {checks,passed:Object.values(checks).filter(Boolean).length,total:Object.keys(checks).length,realBrowserUsed:false};
}
