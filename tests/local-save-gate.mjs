// Development-only legacy save gate. No automatic initialization or retry.
// localStorage is not an atomic compare-and-swap across tabs. A matching readback
// is not a concurrency guarantee; use a real coordination strategy before release.
import {LEGACY_KEY,inspectLegacyStartup} from './local-startup-preflight.mjs';
export function openLegacySaveGate(storage){
 let expectedRaw, held=null;
 const snapshot=inspectLegacyStartup({getItem(key){expectedRaw=storage.getItem(key);return expectedRaw}});
 if(snapshot.status!=='loaded')held=snapshot.status;
 const output=(status,extra={})=>({status,saved:false,automaticRetry:false,allowAutomaticBackup:false,...extra});
 function stop(status,extra={}){held=status;return output(status,extra)}
 function checkCurrent(){
  if(held)return output('save_held',{reason:held});
  let current;
  try{current=storage.getItem(LEGACY_KEY)}catch{return stop('storage_unavailable')}
  if(current!==expectedRaw)return stop('storage_changed');
  return output('current_matches');
 }
 function commit(candidate){
  if(held)return output('save_held',{reason:held});
  let raw;
  try{raw=JSON.stringify(candidate)}catch{return output('invalid_candidate')}
  if(inspectLegacyStartup({getItem(){return raw}}).status!=='loaded')return output('invalid_candidate');
  const current=checkCurrent();
  if(current.status!=='current_matches')return current;
  if(raw===expectedRaw)return output('unchanged',{saved:true});
  try{storage.setItem(LEGACY_KEY,raw)}catch{return stop('write_unconfirmed',{writeAttempted:true})}
  let readback;
  try{readback=storage.getItem(LEGACY_KEY)}catch{return stop('readback_unconfirmed',{writeAttempted:true})}
  if(readback!==raw)return stop('readback_mismatch',{writeAttempted:true});
  expectedRaw=raw;
  return output('saved',{saved:true,writeAttempted:true,allowAutomaticBackup:true});
 }
 return Object.freeze({startup:snapshot,checkCurrent,commit,getHeldReason:()=>held});
}
