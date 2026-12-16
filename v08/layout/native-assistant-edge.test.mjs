import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createNativeAssistantEdgeAdmission,admitAssistantVerification} from '../auth/assistant-edge-admission.mjs';
import {createNativeAssistantEdge} from '../auth/native-assistant-edge.mjs';
import {createBoundAssistantAdmission} from '../auth/assistant-service-binding.mjs';
import {admissionSQL} from '../auth/admission.mjs';
const req=(ip='192.0.2.1')=>new Request('https://example.invalid/v08/native-assistant/status',{headers:{'CF-Connecting-IP':ip,Authorization:'Bearer '+'a'.repeat(64)}});
test('edge limiter checks platform IP, shares key between status and chat, denies unavailable',async()=>{
 const keys=[];const admit=createNativeAssistantEdgeAdmission({edgeLimiter:{limit:async({key})=>{keys.push(key);return {success:keys.length===1}}}});
 assert.equal(await admit({request:req(),action:'status'}),true);
 assert.equal(await admit({request:req(),action:'chat'}),false);
 assert.equal(keys[0],keys[1]);
 assert.equal(await admit({request:req('invalid'),action:'status'}),false);
 assert.equal(await createNativeAssistantEdgeAdmission()({request:req(),action:'status'}),false);
});
test('global RPC verification shares bounded existing status counter and refuses DB failures',async()=>{
 const time=1700000000000;let changes=1,success=true,args;
 const db={prepare(sql){assert.equal(sql,admissionSQL);return {bind(...a){args=a;return {run:async()=>({success,meta:{changes}})}}}}};
 assert.equal(await admitAssistantVerification(db,()=>time),true);
 assert.deepEqual(args,['status',Math.floor(time/60000),Math.floor(time/86400000),30,500]);
 changes=0;assert.equal(await admitAssistantVerification(db,()=>time),false);
 success=false;await assert.rejects(()=>admitAssistantVerification(db,()=>time),/auth_unavailable/);
});
test('RPC quota exhaustion is a 429, and edge configuration fails closed without exact origin and limiter',async()=>{
 const guard=createBoundAssistantAdmission({enabled:true,ownerSubject:'123',binding:{verifyNativeAssistantSession:async()=>({ok:false,error:'try_later'})},admit:async()=>true});
 assert.equal((await guard(req())).status,429);
 const env={V08_NATIVE_ASSISTANT_ENABLED:'1',V08_NATIVE_ASSISTANT_ORIGIN:'https://example.invalid'};
 assert.equal((await createNativeAssistantEdge({env})(req())).status,503);
 const wrong={...env,V08_NATIVE_ASSISTANT_ORIGIN:'https://different.invalid',V08_NATIVE_ASSISTANT_EDGE_LIMITER:{limit:async()=>{throw Error('must not call')}}};
 assert.equal((await createNativeAssistantEdge({env:wrong})(req())).status,503);
 assert.equal(await createNativeAssistantEdge({env})(new Request('https://example.invalid/v1/assistant/app-status')),null);
});
