import {receiptId,findUniqueHead,verifySnapshot} from './receipt.mjs';
import {makeCheckpoint,planPairedSync} from './checkpoint.mjs';

// Reference implementation of native ancestor bootstrap. No writes or network.
// Match the complete durable document, never just item count or product names.
export async function bootstrapAncestor({subject,rootId,localBytes,records,complete,digest,validateInventory,readSnapshot,checkpoint=null}={}){
 if(checkpoint!==null)throw Error('checkpoint_already_present');
 if(complete!==true||!Array.isArray(records)||records.length>32||!(localBytes instanceof Uint8Array)||!localBytes.length||localBytes.length>4*1024*1024)throw Error('sync_state_unconfirmed');
 for(const entry of records)if(entry?.verified!==true||await receiptId(entry.receipt,digest)!==entry.id)throw Error('receipt_identity_unconfirmed');
 const head=findUniqueHead(records,{complete,rootId});
 if(head.status!=='verified')throw Error('sync_history_unconfirmed');
 const localHash=await digest(localBytes);
 const byId=new Map(records.map(r=>[r.id,r]));
 let cursor=byId.get(head.id);
 while(cursor){
  if(cursor.receipt.contentHash===localHash&&cursor.receipt.byteCount===localBytes.length){
   const bytes=await readSnapshot(cursor.receipt.snapshotId);
   await verifySnapshot({receipt:cursor.receipt,expectedRootId:rootId,bytes,digest,validateInventory});
   if(bytes.length!==localBytes.length||bytes.some((v,i)=>v!==localBytes[i]))throw Error('sync_ancestor_content_mismatch');
   const candidate=makeCheckpoint({subject,rootId,receiptHash:cursor.id,contentHash:localHash});
   return {checkpoint:candidate,plan:await planPairedSync({subject,rootId,checkpoint:candidate,localHash,records,complete,digest})};
  }
  cursor=cursor.receipt.parent===null?null:byId.get(cursor.receipt.parent);
 }
 return {checkpoint:null,plan:{action:'hold',reason:'no_matching_ancestor',requiresReview:true}};
}
