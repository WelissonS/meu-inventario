import {validateReceipt,receiptId,findUniqueHead} from './receipt.mjs';
import {planInventorySync} from './plan.mjs';

const hash=v=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v);
const validId=v=>typeof v==='string'&&/^[A-Za-z0-9_-]{1,200}$/.test(v);
const hold=reason=>Object.freeze({action:'hold',reason,requiresReview:true});

// A checkpoint records the last version acknowledged on this installation.
// No product content, Google credentials, or server-side state is stored here.
export function makeCheckpoint({subject,rootId,receiptHash,contentHash}={}){
 if(typeof subject!=='string'||!/^[0-9]{1,255}$/.test(subject)||!validId(rootId)||
    !hash(receiptHash)||!hash(contentHash))throw Error('sync_checkpoint_invalid');
 return Object.freeze({format:1,subject,rootId,receiptHash,contentHash});
}

// Recalculate receipt identities rather than trusting arbitrary IDs supplied
// by the listing. Caller must still verify snapshot bytes and owner scope.
export async function planPairedSync({subject,rootId,checkpoint,localHash,records,complete,digest}={}){
 if(typeof subject!=='string'||!/^[0-9]{1,255}$/.test(subject)||!validId(rootId)||!hash(localHash)||
    typeof digest!=='function'||complete!==true||!Array.isArray(records)||records.length>1000)
  return hold('sync_state_unconfirmed');
 try{
  for(const entry of records){
   if(entry?.verified!==true||await receiptId(entry.receipt,digest)!==entry.id)
    return hold('receipt_identity_unconfirmed');
  }
  const head=findUniqueHead(records,{complete,rootId});
  if(head.status==='hold')return hold(head.reason);
  let base=null;
  if(checkpoint!=null){
   const c=makeCheckpoint(checkpoint);
   if(checkpoint.format!==1||c.subject!==subject||c.rootId!==rootId)return hold('checkpoint_scope_changed');
   const record=records.find(r=>r.id===c.receiptHash);
   // A missing acknowledged ancestor means deletion, stale listing or rollback.
   if(!record||validateReceipt(record.receipt).contentHash!==c.contentHash)
    return hold('checkpoint_ancestor_missing');
   base=c.contentHash;
  }
  const result=planInventorySync({localHash,remoteHash:head.status==='verified'?head.receipt.contentHash:null,
   baseHash:base,remoteStatus:head.status,paired:base!==null});
  if(result.action==='hold')return result;
  return Object.freeze({...result,headReceiptHash:head.id,headContentHash:head.receipt.contentHash});
 }catch{return hold('sync_state_invalid')}
}
