import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {receiptId} from './receipt.mjs';
import {bootstrapAncestor} from './ancestor-bootstrap.mjs';
const digest=async bytes=>createHash('sha256').update(bytes).digest('hex');
const rootId='test-root',subject='123456';
const encode=n=>new TextEncoder().encode(JSON.stringify({schemaVersion:1,items:[{id:'test',quantity:n}]}));
async function version(n,parent){
 const bytes=encode(n),receipt={format:'meu-inventario-sync-v1',rootId,snapshotId:'snapshot-'+n,contentHash:await digest(bytes),byteCount:bytes.length,parent};
 return {bytes,receipt,id:await receiptId(receipt,digest),verified:true};
}
test('unpaired tablet with quantity one can safely receive quantity three',async()=>{
 const old=await version(1,null),current=await version(3,old.id);
 const opts={subject,rootId,localBytes:old.bytes,records:[current,old],complete:true,digest,
 validateInventory:d=>d.schemaVersion===1&&Array.isArray(d.items),
 readSnapshot:async id=>id===old.receipt.snapshotId?old.bytes:current.bytes};
 const r=await bootstrapAncestor(opts);
 assert.equal(r.checkpoint.receiptHash,old.id);
 assert.equal(r.plan.action,'pull_candidate');
 assert.equal(r.plan.headReceiptHash,current.id);
 assert.equal((await bootstrapAncestor({...opts,localBytes:encode(2)})).plan.reason,'no_matching_ancestor');
 await assert.rejects(bootstrapAncestor({...opts,readSnapshot:async()=>current.bytes}));
 await assert.rejects(bootstrapAncestor({...opts,complete:false}));
 await assert.rejects(bootstrapAncestor({...opts,checkpoint:r.checkpoint}));
 const fork=await version(4,old.id);
 await assert.rejects(bootstrapAncestor({...opts,records:[old,current,fork]}));
});
