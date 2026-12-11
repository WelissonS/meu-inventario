// Test admission policy, not a production release. Provider observations can be delayed.
export const LIMITS=Object.freeze({rowsRead:5000000,rowsWritten:100000,bytes:5000000000,databases:10});
export const TEST_RESERVE=Object.freeze({rowsRead:10000,rowsWritten:5000,bytes:1000000,databases:1});
export function assessSyncSandbox(observation,planEvidence,now){
 const deny=reason=>({allowed:false,reason,productionWritesEnabled:false,automaticCreation:false});
 if(!Number.isSafeInteger(now)||!observation||observation.valid!==true||observation.completeList!==true||observation.allSizesKnown!==true||observation.testNameAvailable!==true)return deny('observation_incomplete');
 const t=Date.parse(observation.observedAt);
 if(!Number.isFinite(t)||now<t||now-t>300000||observation.since!==new Date(now).toISOString().slice(0,10)+'T00:00:00Z')return deny('observation_stale_or_day_changed');
 const values={rowsRead:observation.rowsRead,rowsWritten:observation.rowsWritten,bytes:observation.bytes,databases:observation.existingDatabases};
 for(const k of Object.keys(LIMITS)){
  if(!Number.isSafeInteger(values[k])||values[k]<0||values[k]+TEST_RESERVE[k]>LIMITS[k])return deny('insufficient_'+k);
 }
 if(planEvidence?.plan!=='Workers Free'||planEvidence?.verified!==true||!Number.isFinite(planEvidence.observedAt)||now<planEvidence.observedAt||now-planEvidence.observedAt>3600000)return deny('current_free_plan_not_verified');
 return {allowed:false,reason:'manual_test_release_required',capacityCheckPassed:true,productionWritesEnabled:false,automaticCreation:false,reserve:TEST_RESERVE,usageIsObservationNotLiveAuthorization:true};
}
