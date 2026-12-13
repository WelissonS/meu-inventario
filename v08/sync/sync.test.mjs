import {makeCheckpoint,planPairedSync} from './checkpoint.mjs';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {planInventorySync} from './plan.mjs';
import {validateReceipt,receiptId,verifySnapshot,findUniqueHead} from './receipt.mjs';
const A='a'.repeat(64),B='b'.repeat(64),C='c'.repeat(64);
const plan=(localHash,remoteHash,baseHash=A,remoteStatus='verified',paired=true)=>planInventorySync({localHash,remoteHash,baseHash,remoteStatus,paired});
test('sync planner never overwrites conflicting or unconfirmed data',()=>{
 assert.equal(plan(A,A).action,'equal');
 assert.equal(plan(A,B).action,'pull_candidate');
 assert.equal(plan(B,A).action,'push_candidate');
 assert.equal(plan(B,C).reason,'both_devices_changed');
 assert.equal(plan(A,null,A,'absent').action,'hold');
 assert.equal(plan(A,null,null,'absent',false).reason,'first_publish_requires_owner_review');
 assert.equal(plan(A,B,null,'verified',false).action,'hold');
 assert.equal(plan(A,B,A,'error').action,'hold');
});
const digest=async bytes=>createHash('sha256').update(bytes).digest('hex');
async function entry(n,parent=null,rootId='root-1'){
 const bytes=new TextEncoder().encode(JSON.stringify({schemaVersion:1,items:[],note:n}));
 const receipt=validateReceipt({format:'meu-inventario-sync-v1',rootId,snapshotId:'snapshot-'+n,contentHash:await digest(bytes),byteCount:bytes.length,parent});
 return {id:await receiptId(receipt,digest),receipt,bytes,verified:true};
}
test('verified content cannot be substituted or used in a different root',async()=>{
 const e=await entry(1),opts={receipt:e.receipt,expectedRootId:'root-1',bytes:e.bytes,digest,validateInventory:d=>d.schemaVersion===1&&Array.isArray(d.items)};
 assert.equal((await verifySnapshot(opts)).verified,true);
 await assert.rejects(verifySnapshot({...opts,expectedRootId:'root-2'}));
 const bytes=e.bytes.slice();bytes[0]^=1;
 await assert.rejects(verifySnapshot({...opts,bytes}));
 assert.throws(()=>validateReceipt({...e.receipt,token:'not allowed'}));
});
test('complete linear history has exactly one head, concurrent branches hold',async()=>{
 const a=await entry(1),b=await entry(2,a.id),c=await entry(3,a.id),d=await entry(4,b.id);
 const opts={complete:true,rootId:'root-1'};
 assert.equal(findUniqueHead([d,b,a],opts).id,d.id);
 assert.equal(findUniqueHead([a,b,c],opts).reason,'divergent_history');
 assert.equal(findUniqueHead([b],opts).reason,'missing_ancestor');
 assert.equal(findUniqueHead([a,b],{...opts,complete:false}).reason,'enumeration_unconfirmed');
 assert.equal(findUniqueHead([],{...opts,complete:false}).status,'hold');
 assert.equal(findUniqueHead([],opts).status,'absent');
 assert.equal(findUniqueHead([a,{...b,verified:false}],opts).status,'hold');
 assert.equal(findUniqueHead([a,await entry(5,null,'root-2')],opts).status,'hold');
});

test('paired devices only advance from a verified acknowledged ancestor',async()=>{
 const a=await entry(1),b=await entry(2,a.id),c=await entry(3,b.id);
 const subject='123456',rootId='root-1';
 const checkpoint=makeCheckpoint({subject,rootId,receiptHash:b.id,contentHash:b.receipt.contentHash});
 const opts={subject,rootId,checkpoint,localHash:b.receipt.contentHash,records:[c,a,b],complete:true,digest};
 const pull=await planPairedSync(opts);
 assert.equal(pull.action,'pull_candidate');
 assert.equal(pull.headReceiptHash,c.id);
 assert.equal((await planPairedSync({...opts,records:[a]})).reason,'checkpoint_ancestor_missing');
 assert.equal((await planPairedSync({...opts,subject:'999'})).reason,'checkpoint_scope_changed');
 assert.equal((await planPairedSync({...opts,localHash:A})).reason,'both_devices_changed');
 assert.equal((await planPairedSync({...opts,records:[a,b],localHash:A})).action,'push_candidate');
 assert.equal((await planPairedSync({...opts,records:[a,b,{...c,id:C}]})).reason,'receipt_identity_unconfirmed');
});
