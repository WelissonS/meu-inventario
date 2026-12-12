// Experimental coordination layer. No browser or production integration.
// Every same-origin writer must cooperate with this exact lock name.
// Web Locks do not protect against old versions or writers that ignore the lock.
import {openLegacySaveGate} from './local-save-gate.mjs';
export const LEGACY_WRITE_LOCK='meu-inventario-v01-exclusive-write-v1';
export function openCoordinatedLegacyStore(storage,{locks,secureContext=false}={}){
 const gate=openLegacySaveGate(storage);
 let busy=false,uncertain=false;
 const out=(status,extra={})=>({status,saved:false,automaticRetry:false,allowAutomaticBackup:false,...extra});
 async function commit(candidate){
  if(uncertain)return out('coordination_held');
  if(busy)return out('local_commit_busy');
  if(gate.getHeldReason())return out('save_held',{reason:gate.getHeldReason()});
  if(secureContext!==true||typeof locks?.request!=='function')return out('exclusive_lock_unavailable');
  let frozen;
  try{frozen=JSON.parse(JSON.stringify(candidate))}catch{return out('invalid_candidate')}
  busy=true;
  let entered=false,result=null;
  try{
   const returned=await locks.request(LEGACY_WRITE_LOCK,{mode:'exclusive',ifAvailable:true},lock=>{
    if(!lock)return out('exclusive_lock_busy');
    if(entered||lock.name!==LEGACY_WRITE_LOCK||lock.mode!=='exclusive')throw Error('invalid_lock');
    entered=true;
    result=gate.commit(frozen);
    return result;
   });
   if(!entered){
    if(returned?.status==='exclusive_lock_busy')return out('exclusive_lock_busy');
    return out('coordination_unavailable');
   }
   if(returned!==result){uncertain=true;return out('coordination_unconfirmed',{writeAttempted:result?.writeAttempted===true})}
   return result;
  }catch{
   if(entered){uncertain=true;return out('coordination_unconfirmed',{writeAttempted:result?.writeAttempted===true})}
   return out('coordination_unavailable');
  }finally{busy=false}
 }
 return Object.freeze({startup:gate.startup,commit,getHeldReason:()=>uncertain?'coordination_unconfirmed':gate.getHeldReason()});
}
