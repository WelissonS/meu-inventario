// Post-deployment smoke: no credentials, no generation, no inventory data, no redirects.
import assert from 'node:assert/strict';
const auth='https://meu-inventario-auth.welissonsantos-wsgj.workers.dev';
const gateway='https://meu-inventario-api.welissonsantos-wsgj.workers.dev';
async function request(label,url,init={}){
 const r=await fetch(url,{...init,redirect:'manual',signal:AbortSignal.timeout(15000)});
 console.log(label+' HTTP '+r.status);
 return r;
}
async function jsonCheck(label,url,init,status,error,disabled=false){
 const r=await request(label,url,init);
 assert.equal(r.status,status,label);
 assert.match(r.headers.get('content-type')||'',/^application\/json/i);
 assert.match(r.headers.get('cache-control')||'',/no-store/i);
 assert.equal(r.headers.get('access-control-allow-origin'),null);
 const j=await r.json();assert.equal(j.ok,false);assert.equal(j.error,error);
 if(disabled){assert.equal(j.providerCallBlocked,true);assert.equal(j.automaticRetry,false);assert.equal(j.paidFallback,false);assert.equal(j.inventoryWritesEnabled,false)}
 console.log(label+' PASS');
}
await jsonCheck('assistant disabled GET',auth+'/v08/native-assistant/status',{},503,'assistant_unavailable',true);
await jsonCheck('assistant disabled POST',auth+'/v08/native-assistant/chat',{method:'POST',headers:{'Content-Type':'application/json'},body:'{}'},503,'assistant_unavailable',true);
await jsonCheck('auth rejects browser origin',auth+'/v08/native-auth/status',{headers:{Origin:'https://localhost'}},400,'bad_request');
await jsonCheck('auth rejects missing session',auth+'/v08/native-auth/status',{},401,'credential_rejected');
for(const [label,path] of [['web assistant Access','/v1/assistant/app-status'],['native gateway public Access','/v08/native-assistant/status']]){
 const r=await request(label,gateway+path);
 if([302,303,307,308].includes(r.status)){
  const target=new URL(r.headers.get('location')||'',gateway);
  assert.equal(target.protocol,'https:');assert.ok(target.hostname.endsWith('.cloudflareaccess.com'),'unexpected redirect');
 }else assert.ok([401,403].includes(r.status),'expected Access denial');
 await r.body?.cancel();console.log(label+' PASS');
}
console.log('MI08_POST_DEPLOY_SMOKE_PASS');
