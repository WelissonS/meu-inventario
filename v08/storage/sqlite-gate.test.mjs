import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {openSqliteGate} from './sqlite-gate.mjs';
const digest=async bytes=>createHash('sha256').update(bytes).digest('hex');
const valid=d=>d?.schemaVersion===1&&Array.isArray(d.items);
const doc=n=>({schemaVersion:1,items:Array.from({length:n},(_,i)=>({id:'test-'+i})),settings:{theme:'dark'},extra:'preserved'});
async function fixture(){
 let current;
 const snapshot=async(raw,revision)=>({ok:true,raw,revision,sha256:await digest(Buffer.from(raw)),bytes:Buffer.byteLength(raw),itemCount:JSON.parse(raw).items.length});
 current=await snapshot(JSON.stringify(doc(0)),1);
 let writes=0,reads=0,mode='normal',release,entered;
 const wait=new Promise(r=>entered=r);
 const transport={
  digest,validate:valid,
  read:async()=>{reads++;if(mode==='readback-fails'&&writes>0)throw Error('read');return {...current}},
  commit:async({raw,expectedRevision,expectedHash})=>{
   writes++;if(expectedRevision!==current.revision||expectedHash!==current.sha256||mode==='conflict')throw Error('conflict');
   if(mode==='pause'){entered();await new Promise(r=>release=r)}
   current=await snapshot(raw,current.revision+1);
   if(mode==='wrong-hash')return {...current,sha256:'a'.repeat(64)};
   return {...current};
  }
 };
 return {transport,setMode:m=>mode=m,counts:()=>({writes,reads}),wait,release:()=>release(),current:()=>current};
}
test('load, edit, confirm persistent readback and preserve unknown fields',async()=>{
 const f=await fixture(),gate=await openSqliteGate(f.transport);
 assert.equal(gate.startup.status,'loaded');
 const result=await gate.commit(doc(2));
 assert.equal(result.saved,true);assert.equal(result.revision,2);
 assert.equal(JSON.parse(gate.getConfirmedRaw()).extra,'preserved');
 assert.deepEqual(f.counts(),{writes:1,reads:2});
});
test('unchanged and invalid candidates do not write',async()=>{
 const f=await fixture(),gate=await openSqliteGate(f.transport);
 assert.equal((await gate.commit(doc(0))).status,'unchanged');
 assert.equal((await gate.commit({items:[]})).status,'invalid_candidate');
 assert.equal(f.counts().writes,0);
});
test('pending write never reports saved and blocks a second write',async()=>{
 const f=await fixture(),gate=await openSqliteGate(f.transport);f.setMode('pause');
 const saving=gate.commit(doc(1));await f.wait;
 assert.equal(gate.checkCurrent().status,'pending');
 assert.equal((await gate.commit(doc(2))).status,'busy');
 assert.equal(JSON.parse(gate.getConfirmedRaw()).items.length,0);
 f.release();assert.equal((await saving).saved,true);
});
for(const mode of ['conflict','wrong-hash','readback-fails']){
 test('hold on '+mode+' without retry or changing confirmed document',async()=>{
  const f=await fixture(),gate=await openSqliteGate(f.transport);f.setMode(mode);
  assert.equal((await gate.commit(doc(1))).saved,false);
  assert.equal(gate.checkCurrent().status,'held');
  assert.equal((await gate.commit(doc(2))).saved,false);
  assert.equal(f.counts().writes,1);
  assert.equal(JSON.parse(gate.getConfirmedRaw()).items.length,0);
 });
}
test('corrupt startup fails rather than creating empty data',async()=>{
 const f=await fixture();f.transport.read=async()=>({...f.current(),sha256:'b'.repeat(64)});
 await assert.rejects(openSqliteGate(f.transport));
 assert.equal(f.counts().writes,0);
});
