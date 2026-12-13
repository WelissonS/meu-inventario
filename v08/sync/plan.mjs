// Pure, offline sync decision planner. No I/O, no writes and no credentials.
// Hashes identify the exact UTF-8 inventory document, not timestamps or device revisions.
// baseHash is the last common confirmed snapshot of the paired devices.
// The caller must verify document bytes, account, root and manifest before using this plan.
// A plan is not permission to publish or replace inventory.
const hash=v=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v);
const hold=reason=>Object.freeze({action:'hold',reason,requiresReview:true});
const plan=(action,reason)=>Object.freeze({action,reason,requiresReview:false});
export function planInventorySync({localHash,remoteHash,baseHash,remoteStatus,paired}={}){
 if(!hash(localHash)||!(baseHash===null||hash(baseHash))||typeof paired!=='boolean')
  return hold('local_state_unconfirmed');
 if(!['verified','absent'].includes(remoteStatus))return hold('remote_state_unconfirmed');
 if(remoteStatus==='absent'){
  if(remoteHash!==null)return hold('remote_state_inconsistent');
  // An absent remote on a previously paired device might be deleted or inaccessible.
  if(paired||baseHash!==null)return hold('remote_missing_after_pairing');
  return hold('first_publish_requires_owner_review');
 }
 if(!hash(remoteHash))return hold('remote_hash_invalid');
 if(localHash===remoteHash)return plan('equal','same_verified_content');
 if(!paired||baseHash===null)return hold('first_pairing_different_content');
 if(localHash===baseHash)return plan('pull_candidate','only_remote_changed');
 if(remoteHash===baseHash)return plan('push_candidate','only_local_changed');
 return hold('both_devices_changed');
}
