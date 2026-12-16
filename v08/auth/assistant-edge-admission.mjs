// Staged gateway edge guard and auth-side global guard. No new D1 table.
// Native assistant consumes the existing auth status allowance (30/min, 500/day).
// This limits session verification, NOT the separate metered OpenRouter generation.
import {admissionSQL} from './admission.mjs';
export function createNativeAssistantEdgeAdmission({edgeLimiter}={}){
 return async ({request,action})=>{
  if(!['status','chat'].includes(action)||typeof edgeLimiter?.limit!=='function')return false;
  const ip=request.headers.get('CF-Connecting-IP');
  if(!ip||ip.length>64||!/^[0-9a-fA-F:.]+$/.test(ip))return false;
  return (await edgeLimiter.limit({key:'native-assistant:'+ip}))?.success===true;
 };
}
export async function admitAssistantVerification(db,now=()=>Date.now()){
 if(typeof db?.prepare!=='function')throw Error('auth_unavailable');
 const t=now();if(!Number.isSafeInteger(t)||t<0)throw Error('auth_unavailable');
 const r=await db.prepare(admissionSQL).bind('status',Math.floor(t/60000),Math.floor(t/86400000),30,500).run();
 if(r?.success!==true||!Number.isInteger(r.meta?.changes))throw Error('auth_unavailable');
 return r.meta.changes===1;
}
