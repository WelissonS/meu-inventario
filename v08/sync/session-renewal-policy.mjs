// Admission contract for future native Google session renewal.
// No credential, HTTP, UI, or session lifetime extension is performed here.
export const RENEWAL_POLICY=Object.freeze({retryIntervalMs:1800000,maxAutomaticFailures:1});
export function sessionRenewalAdmission(state,now){
 const hold=reason=>Object.freeze({allowed:false,reason});
 if(!state||!Number.isSafeInteger(now)||now<0)return hold('invalid_state');
 if(state.optedIn!==true)return hold('disabled');
 if(state.foreground!==true||state.online!==true||state.idle!==true)return hold('not_available');
 if(state.sessionState!=='expired')return hold('not_expired');
 if(typeof state.pinnedSubject!=='string'||!/^\d{1,255}$/.test(state.pinnedSubject)||state.pinnedSubject!==state.checkpointSubject)
  return hold('identity_unconfirmed');
 if(!Number.isSafeInteger(state.failures)||state.failures<0||
    !(state.lastAttemptAt===null||Number.isSafeInteger(state.lastAttemptAt)&&state.lastAttemptAt>=0&&state.lastAttemptAt<=now))return hold('invalid_state');
 if(state.failures>=RENEWAL_POLICY.maxAutomaticFailures)return hold('manual_reconnect');
 if(state.lastAttemptAt!==null&&now-state.lastAttemptAt<RENEWAL_POLICY.retryIntervalMs)return hold('cooldown');
 return Object.freeze({allowed:true,reason:'eligible'});
}
