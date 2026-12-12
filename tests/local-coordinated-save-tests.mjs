// Pure mock test suite: no real localStorage, no real browser locks, no network.
import {openCoordinatedLegacyStore,LEGACY_WRITE_LOCK} from './local-coordinated-save.mjs';
export async function runCoordinatedSaveTests(){
 const checks={};const check=(k,v)=>checks[k]=v===true;
 const item={id:'fixture-a',productId:'fixture-p',name:'Fixture',quantity:1,status:'Estoque',expiry:'2028-02'};
 const data={schemaVersion:1,items:[item],settings:{theme:'dark'},generalNotes:[],shopping:[],custom:{preserve:true}};
 const raw=JSON.stringify(data),next={...data,items:[{...item,quantity:2}]},third={...data,items:[{...item,quantity:3}]};
 function storage(value=raw){let current=value,writes=0,fail=false;return {getItem(){return current},setItem(k,v){writes++;if(fail)throw Error('quota');current=v},state(){return {current,writes}},fail(){fail=true}}}
 function manager(){let held=false,requests=0;return {async request(name,options,callback){requests++;if(name!==LEGACY_WRITE_LOCK||options.mode!=='exclusive'||options.ifAvailable!==true)throw Error('unexpected_lock');if(held)return callback(null);held=true;try{return await callback({name,mode:'exclusive'})}finally{held=false}},count(){return requests}}}
 const create=(s,l,secureContext=true)=>openCoordinatedLegacyStore(s,{locks:l,secureContext});
 let s=storage(),l=manager(),a=create(s,l),b=create(s,l);
 check('startup_no_write',a.startup.status==='loaded'&&s.state().writes===0);
 const [first,second]=await Promise.all([a.commit(next),b.commit(third)]);
 check('exclusive_conflict_held',first.status==='saved'&&second.status==='exclusive_lock_busy'&&s.state().writes===1);
 check('stale_baseline_held',(await b.commit(third)).status==='storage_changed'&&s.state().writes===1);
 check('stale_baseline_latched',(await b.commit(third)).status==='save_held'&&s.state().writes===1);
 check('fresh_reader_can_save',(await create(s,l).commit(third)).status==='saved'&&s.state().writes===2);
 check('unknown_fields_preserved',JSON.parse(s.state().current).custom.preserve===true);
 s=storage();a=create(s,undefined);check('missing_lock_no_write',(await a.commit(next)).status==='exclusive_lock_unavailable'&&s.state().writes===0);
 s=storage();l=manager();a=create(s,l,false);check('insecure_context_no_write',(await a.commit(next)).status==='exclusive_lock_unavailable'&&l.count()===0);
 s=storage();l=manager();a=create(s,l);const p=a.commit(next),r=await a.commit(third);check('same_store_busy',r.status==='local_commit_busy'&&(await p).saved===true&&s.state().writes===1);
 s=storage(null);l=manager();a=create(s,l);check('missing_data_not_created',(await a.commit(next)).status==='save_held'&&l.count()===0&&s.state().writes===0);
 s=storage();a=create(s,{async request(){throw Error('unsupported')}});check('lock_rejection_no_write',(await a.commit(next)).status==='coordination_unavailable'&&s.state().writes===0);
 s=storage();a=create(s,{async request(name,o,cb){return cb({name,mode:'shared'})}});check('wrong_lock_mode_no_write',(await a.commit(next)).status==='coordination_unavailable'&&s.state().writes===0);
 s=storage();a=create(s,{async request(name,o,cb){cb({name,mode:'exclusive'});throw Error('lost_result')}});let q=await a.commit(next);check('post_write_failure_uncertain',q.status==='coordination_unconfirmed'&&q.writeAttempted===true&&!q.allowAutomaticBackup&&s.state().writes===1);
 check('uncertain_never_retries',(await a.commit(next)).status==='coordination_held'&&s.state().writes===1);
 s=storage();l=manager();s.fail();a=create(s,l);q=await a.commit(next);check('quota_failure_no_success',q.status==='write_unconfirmed'&&!q.saved&&!q.allowAutomaticBackup);
 check('quota_failure_latched',(await a.commit(next)).status==='save_held'&&s.state().writes===1);
 s=storage();let release;const delay={request(name,o,cb){return new Promise(resolve=>{release=()=>resolve(cb({name,mode:'exclusive'}))})}};a=create(s,delay);const mutable=JSON.parse(JSON.stringify(next)),job=a.commit(mutable);mutable.items[0].quantity=99;release();check('candidate_frozen_before_await',(await job).saved===true&&JSON.parse(s.state().current).items[0].quantity===2);
 s=storage();a=create(s,manager());q=await a.commit(data);check('unchanged_no_backup',q.status==='unchanged'&&q.saved===true&&!q.allowAutomaticBackup&&s.state().writes===0);
 s=storage();a=create(s,manager());q=await a.commit({...data,items:[{...item,quantity:0}]});check('invalid_candidate_no_write',q.status==='invalid_candidate'&&s.state().writes===0);
 return {checks,passed:Object.values(checks).filter(Boolean).length,total:Object.keys(checks).length,realStorageAccessed:false,realBrowserLocksUsed:false};
}
