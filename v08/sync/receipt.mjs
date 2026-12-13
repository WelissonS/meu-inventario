// Immutable sync receipts. The manifest is separate from inventory data, contains
// no credentials or product records, and never uses a timestamp as authority.
// A remote manifest is accepted only after its exact inventory bytes are verified.
const HASH=/^[a-f0-9]{64}$/;
const ID=/^[A-Za-z0-9_-]{1,200}$/;
const keys=['format','rootId','snapshotId','contentHash','byteCount','parent'];
export function validateReceipt(value){
 if(!value||typeof value!=='object'||Array.isArray(value)||Object.keys(value).length!==keys.length||
    keys.some(k=>!Object.hasOwn(value,k)))throw Error('sync_receipt_structure');
 if(value.format!=='meu-inventario-sync-v1'||typeof value.rootId!=='string'||!ID.test(value.rootId)||
    typeof value.snapshotId!=='string'||!ID.test(value.snapshotId)||
    typeof value.contentHash!=='string'||!HASH.test(value.contentHash)||
    !Number.isSafeInteger(value.byteCount)||value.byteCount<1||value.byteCount>32*1024*1024||
    !(value.parent===null||typeof value.parent==='string'&&HASH.test(value.parent)))
   throw Error('sync_receipt_invalid');
 return Object.freeze(Object.fromEntries(keys.map(k=>[k,value[k]])));
}
export async function receiptId(value,digest){
 const canonical=JSON.stringify(validateReceipt(value));
 const id=await digest(new TextEncoder().encode(canonical));
 if(typeof id!=='string'||!HASH.test(id))throw Error('sync_digest_invalid');
 return id;
}
export async function verifySnapshot({receipt,expectedRootId,bytes,digest,validateInventory}){
 const r=validateReceipt(receipt);
 if(r.rootId!==expectedRootId||!(bytes instanceof Uint8Array)||bytes.byteLength!==r.byteCount||
    await digest(bytes)!==r.contentHash)throw Error('sync_snapshot_integrity');
 const raw=new TextDecoder('utf-8',{fatal:true}).decode(bytes);
 const data=JSON.parse(raw);
 if(!validateInventory(data))throw Error('sync_inventory_invalid');
 return Object.freeze({raw,receipt:r,verified:true});
}
// Use only with complete, verified enumeration of receipts for the bound root.
// Divergent branches, orphan receipts and multiple initial versions require review.
export function findUniqueHead(records,{complete,rootId}={}){
 const hold=reason=>({status:'hold',reason});
 if(complete!==true||!Array.isArray(records)||records.length>1000)return hold('enumeration_unconfirmed');
 if(!records.length)return {status:'absent'};
 const graph=new Map(),parents=new Set();
 try{
  for(const entry of records){
   if(entry?.verified!==true||typeof entry.id!=='string'||!HASH.test(entry.id)||graph.has(entry.id))return hold('receipt_unconfirmed');
   const receipt=validateReceipt(entry.receipt);
   if(receipt.rootId!==rootId||receipt.parent===entry.id)return hold('receipt_scope_invalid');
   graph.set(entry.id,receipt);
   if(receipt.parent!==null)parents.add(receipt.parent);
  }
 }catch{return hold('receipt_invalid')}
 for(const p of parents)if(!graph.has(p))return hold('missing_ancestor');
 const roots=[...graph].filter(([,r])=>r.parent===null);
 const heads=[...graph.keys()].filter(id=>!parents.has(id));
 if(roots.length!==1||heads.length!==1)return hold('divergent_history');
 const seen=new Set();let id=heads[0];
 while(id!==null){
  if(seen.has(id)||!graph.has(id))return hold('invalid_history');
  seen.add(id);id=graph.get(id).parent;
 }
 if(seen.size!==graph.size)return hold('disconnected_history');
 return {status:'verified',id:heads[0],receipt:graph.get(heads[0])};
}
