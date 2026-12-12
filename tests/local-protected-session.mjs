// Isolated session controller for future app integration. No network, tokens, or ZIP writes.
// Missing/unreadable storage is held; this module does not initialize or repair it.
import {inspectLegacyStartup} from './local-startup-preflight.mjs';
import {openCoordinatedLegacyStore} from './local-coordinated-save.mjs';
export function openProtectedLocalSession(storage,options){
 const store=openCoordinatedLegacyStore(storage,options);
 const clone=x=>JSON.parse(JSON.stringify(x));
 let committed=store.startup.status==='loaded'?clone(store.startup.data):null;
 let draft=null,serial=0,busy=false;
 const report=(status,extra={})=>({status,saved:false,allowAutomaticBackup:false,automaticRetry:false,...extra});
 const state=()=>({startupStatus:store.startup.status,heldReason:store.getHeldReason(),busy,committedCount:committed?.items.length??null,draft:draft?{ticket:draft.ticket,kind:draft.kind,itemCount:draft.data.items.length}:null});
 function stage(raw,kind){
  if(busy)return report('session_busy');
  if(store.getHeldReason()||!committed)return report('session_held');
  if(draft)return report('draft_pending');
  const inspected=inspectLegacyStartup({getItem(){return raw}});
  if(inspected.status!=='loaded')return report('invalid_candidate',{reason:inspected.status});
  if(serial>=Number.MAX_SAFE_INTEGER)return report('ticket_exhausted');
  draft={ticket:++serial,kind,data:inspected.data};
  return report('review_required',{preview:{ticket:draft.ticket,kind,beforeItems:committed.items.length,afterItems:draft.data.items.length}});
 }
 function stageEdit(candidate){let raw;try{raw=JSON.stringify(candidate)}catch{return report('invalid_candidate')}return stage(raw,'edit')}
 function stageRestoreJson(raw){if(typeof raw!=='string')return report('invalid_candidate');return stage(raw,'restore_json')}
 function cancelDraft(ticket){
  if(busy)return report('session_busy');
  if(!draft||draft.ticket!==ticket)return report('review_mismatch');
  // Uncertain outcomes and held conflicts retain the candidate for manual recovery.
  if(store.getHeldReason())return report('session_held');
  draft=null;return report('draft_cancelled');
 }
 async function confirm(ticket){
  if(busy)return report('session_busy');
  if(!draft||draft.ticket!==ticket)return report('review_mismatch');
  if(store.getHeldReason())return report('session_held');
  busy=true;
  try{
   const result=await store.commit(draft.data);
   if(result.saved===true&&['saved','unchanged'].includes(result.status)){
    committed=clone(draft.data);draft=null;
   }
   return result;
  }finally{busy=false}
 }
 return Object.freeze({state,stageEdit,stageRestoreJson,confirm,cancelDraft,
  getCommitted:()=>committed?clone(committed):null,
  exportPendingJson:()=>draft?JSON.stringify(draft.data):null});
}
