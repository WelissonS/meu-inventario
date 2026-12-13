import test from 'node:test';
import assert from 'node:assert/strict';
import {createDriveProvisioner} from './provision.mjs';
import {DRIVE_FILE_SCOPE} from './discovery.mjs';
const subject='fixture';
function fixture(){
 let pending=null,counter=0,posts=0,fail=false;const files=new Map();
 const auth=()=>({configured:true,subject,accountMatched:true,scopes:[DRIVE_FILE_SCOPE]});
 const api=async r=>{
  assert.equal(r.expectedSubject,subject);
  if(r.path.endsWith('/generateIds'))return {ids:Array.from({length:r.query.count},()=> 'id'+(++counter))};
  if(r.method==='POST'){posts++;if(files.has(r.body.id))throw Object.assign(Error('duplicate'),{status:409});files.set(r.body.id,{...r.body,ownedByMe:true,trashed:false,parents:r.body.parents??[]});if(fail){fail=false;throw Error('timeout')};return files.get(r.body.id)}
  if(r.path==='/drive/v3/files'){const role=r.query.q.match(/key='inventoryRole' and value='([^']+)'/)[1];const parent=r.query.q.match(/and '([^']+)' in parents/);return {files:[...files.values()].filter(x=>x.appProperties.inventoryRole===role&&(!parent||x.parents.includes(parent[1])))}}
  const f=files.get(r.path.split('/').pop());if(!f)throw Object.assign(Error('not found'),{status:404});return f;
 };
 const p=createDriveProvisioner({nativeSession:auth,requestJson:api,journal:{read:async()=>pending,write:async(s,v)=>{pending=JSON.parse(JSON.stringify(v))},clear:async()=>{pending=null}},withAccountLock:async(s,fn)=>fn()});
 return {p,files,get posts(){return posts},get pending(){return pending},timeout:()=>{fail=true}};
}
test('requires consent',async()=>{const f=fixture();await assert.rejects(f.p.provision(subject),/explicit_confirmation/);assert.equal(f.posts,0)});
test('second device never initializes an empty root automatically',async()=>{const f=fixture();assert.equal((await f.p.provision(subject,{confirmed:true})).status,'first_device_confirmation_required');assert.equal(f.posts,0)});
test('creates six folders and reuses them',async()=>{const f=fixture();assert.equal((await f.p.provision(subject,{confirmed:true,firstDevice:true})).ready,true);assert.equal(f.files.size,6);assert.equal(f.pending,null);assert.equal((await f.p.provision(subject,{confirmed:true})).ready,true);assert.equal(f.posts,6)});
test('timeout resumes same pre-generated IDs without duplicate',async()=>{const f=fixture();f.timeout();await assert.rejects(f.p.provision(subject,{confirmed:true,firstDevice:true}),/timeout/);assert.equal(f.files.size,1);assert.equal(f.pending.entries.length,6);assert.equal((await f.p.provision(subject,{confirmed:true})).ready,true);assert.equal(f.files.size,6);assert.equal(f.posts,6)});
test('conflicting root stops before additional writes',async()=>{const f=fixture();f.timeout();await assert.rejects(f.p.provision(subject,{confirmed:true,firstDevice:true}),/timeout/);const root=[...f.files.values()][0];f.files.set('other',{...root,id:'other'});assert.equal((await f.p.provision(subject,{confirmed:true})).status,'root_conflict');assert.equal(f.posts,1)});
