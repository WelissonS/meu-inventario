// Foreground automatic sync admission policy; does not schedule timers, use
// network, or authorize writes. The native sync coordinator must enforce
// account binding, durable checkpoints and conflict checks independently.
export const AUTO_POLICY=Object.freeze({minimumIntervalMs:60000,editQuietMs:15000,maxBackoffMs:900000,maxFailures:5});
export function automaticSyncAdmission(state,now){
 const hold=(reason,nextAt=null)=>Object.freeze({allowed:false,reason,nextAt});
 if(!state||!Number.isSafeInteger(now)||now<0)return hold('invalid_state');
 const {enabled,foreground,online,identityVerified,driveVerified,paired,busy,draft,conflict,
  lastAttemptAt,lastEditAt,failures}=state;
 if(enabled!==true)return hold('disabled');
 if(foreground!==true)return hold('background');
 if(online!==true)return hold('offline');
 if(identityVerified!==true||driveVerified!==true||paired!==true)return hold('connection_unconfirmed');
 if(conflict!==false)return hold('conflict_review');
 if(busy!==false||draft!==false)return hold('local_edit_pending');
 if(!Number.isSafeInteger(failures)||failures<0||
    ![lastAttemptAt,lastEditAt].every(v=>v===null||Number.isSafeInteger(v)&&v>=0&&v<=now))
  return hold('invalid_state');
 if(failures>=AUTO_POLICY.maxFailures)return hold('manual_review_after_failures');
 const interval=Math.min(AUTO_POLICY.maxBackoffMs,AUTO_POLICY.minimumIntervalMs*2**failures);
 const nextAt=Math.max(lastAttemptAt===null?0:lastAttemptAt+interval,
   lastEditAt===null?0:lastEditAt+AUTO_POLICY.editQuietMs);
 if(now<nextAt)return hold('cooldown',nextAt);
 return Object.freeze({allowed:true,reason:'eligible',nextAt:null});
}
