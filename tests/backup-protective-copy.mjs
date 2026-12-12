// Experimental local-only protective backup contract. Never writes inventory or credentials.
// Exact UTF-8 JSON copy, not a substitute for independent physical storage or user review.
// No claim of durable filesystem persistence from a Blob or matching bytes alone.
import {inspectLegacyStartup} from './local-startup-preflight.mjs';
const LIMIT=8*1024*1024;
const FORMAT='protective-json-copy-v1';
const hex=x=>typeof x==='string'&&/^[0-9a-f]{64}$/.test(x);
const uuid=x=>typeof x==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(x);
const hash=async bytes=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),x=>x.toString(16).padStart(2,'0')).join('');
const out=(status,extra={})=>({status,restorationAuthorized:false,inventoryChanged:false,physicalPersistenceVerified:false,credentialsAccessed:false,...extra});
function snapshot(raw){
 if(typeof raw!=='string'||raw.length>LIMIT)return null;
 const b=new TextEncoder().encode(raw);
 if(b.length>LIMIT||new TextDecoder('utf-8',{fatal:true,ignoreBOM:true}).decode(b)!==raw)return null;
 const p=inspectLegacyStartup({getItem(){return raw}});
 return p.status==='loaded'?{bytes:b,groups:p.data.items.length}:null;
}
function validTicket(t){
 const keys=['format','id','currentSha256','candidateSha256','backupBytes','currentGroups','candidateGroups'];
 return t&&typeof t==='object'&&Object.keys(t).length===keys.length&&keys.every(k=>Object.hasOwn(t,k))&&t.format===FORMAT&&uuid(t.id)&&hex(t.currentSha256)&&hex(t.candidateSha256)&&Number.isSafeInteger(t.backupBytes)&&t.backupBytes>0&&t.backupBytes<=LIMIT&&Number.isSafeInteger(t.currentGroups)&&t.currentGroups>=0&&Number.isSafeInteger(t.candidateGroups)&&t.candidateGroups>=0;
}
// Caller supplies exact current inventory JSON, not hydrated or default fallback data.
export async function prepareProtectiveCopy(currentRaw,candidateRaw,id){
 if(!uuid(id))return out('review_id_invalid');
 const current=snapshot(currentRaw),candidate=snapshot(candidateRaw);
 if(!current)return out('current_inventory_review');
 if(!candidate)return out('restore_candidate_review');
 const currentSha256=await hash(current.bytes),candidateSha256=await hash(candidate.bytes);
 if(currentRaw===candidateRaw)return out('no_change');
 const ticket=Object.freeze({format:FORMAT,id,currentSha256,candidateSha256,backupBytes:current.bytes.length,currentGroups:current.groups,candidateGroups:candidate.groups});
 // No new backup fields: exact prior content survives, including unknown fields.
 return out('protective_copy_prepared',{ticket,copy:new Blob([current.bytes],{type:'application/json'}),fileName:'Meu_Inventario_antes_'+id+'.json'});
}
// Re-open the selected saved file via the browser's file picker in the eventual UI.
// Verify exact copy, current snapshot and the intended restore candidate together.
// Calling this function alone cannot prove that the selected file is on separate media.
export async function verifyProtectiveCopy(ticket,selectedBytes,currentRaw,candidateRaw){
 if(!validTicket(ticket))return out('review_ticket_invalid');
 const t={...ticket};
 const current=snapshot(currentRaw),candidate=snapshot(candidateRaw);
 if(!current)return out('current_inventory_review');
 if(!candidate)return out('restore_candidate_review');
 if(!(selectedBytes instanceof Uint8Array)||selectedBytes.length!==t.backupBytes||selectedBytes.length>LIMIT)return out('protective_copy_size_mismatch');
 const selected=selectedBytes.slice();
 if(await hash(current.bytes)!==t.currentSha256||current.groups!==t.currentGroups)return out('current_inventory_changed');
 if(await hash(candidate.bytes)!==t.candidateSha256||candidate.groups!==t.candidateGroups)return out('restore_candidate_changed');
 if(selected.length!==current.bytes.length||selected.some((x,i)=>x!==current.bytes[i])||await hash(selected)!==t.currentSha256)return out('protective_copy_mismatch');
 return out('protective_copy_bytes_verified',{reviewId:t.id,currentSha256:t.currentSha256,candidateSha256:t.candidateSha256,backupBytes:t.backupBytes,backupContentVerified:true,manualReviewRequired:true});
}
export async function verifySelectedProtectiveFile(ticket,file,currentRaw,candidateRaw){
 if(!validTicket(ticket))return out('review_ticket_invalid');
 if(typeof globalThis.File!=='function'||!(file instanceof File)||file.size!==ticket.backupBytes||file.size>LIMIT)return out('protective_file_review');
 const t={...ticket};
 let bytes;
 try{bytes=new Uint8Array(await file.arrayBuffer())}catch{return out('protective_file_unreadable')}
 return verifyProtectiveCopy(t,bytes,currentRaw,candidateRaw);
}
