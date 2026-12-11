// Fixed synthetic return and reconciliation. Not a general write route.
import {executeFixedTest} from "./sync-return-worker.mjs";
import {reconcileFixedMovement} from "./sync-return-reconciliation.mjs";
const FLOW_RELEASED=false;
export async function runReturnFlow(db,op,{release=FLOW_RELEASED,now=Date.now()}={}){
 if(release!==true)return {status:"flow_not_released",automaticRetry:false};
 const write=await executeFixedTest(db,op,{release:true,now});
 if(!["committed_pending_reconciliation","already_confirmed"].includes(write.status))return {status:"write_held",write,automaticRetry:false};
 const reconciliation=await reconcileFixedMovement(db,{release:true,now:Date.now()});
 return {status:["reconciled","already_reconciled"].includes(reconciliation.status)?"return_reconciled":"reconciliation_held",write,reconciliation,automaticRetry:false};
}
