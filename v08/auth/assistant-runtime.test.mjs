// Local workerd only: actual bundled auth Worker + named gateway RPC, D1 fixtures, no provider.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {Miniflare} from 'miniflare';
import {assembleGatewayCandidate} from './integrate-reviewed-gateway.mjs';
const read=p=>readFile(new URL(p,import.meta.url),'utf8');
const token='a'.repeat(64),owner='123';
const digest=s=>createHash('sha256').update(s).digest('hex');
const core=await read('../layout/fixtures/assistant-chat-worker-07.mjs');
const auth=await read('./dist/assistant-preflight/auth-worker.mjs');
const gatewayModule=await read('./dist/assistant-preflight/gateway-module.mjs');
const fixture=`
const VERSION='fixture';
const SELF_ORIGIN='https://gateway.example.invalid';
const OPENROUTER_MODEL='nvidia/nemotron-3.5-super-vl:free';
const OPENROUTER_RESERVE_SQL="INSERT INTO openrouter_usage_attempts(id,scope,created,state) VALUES(?,?,?,'reserved')";
const readStorageAdmission=async()=>({allowed:true});
const externalQuota=async()=>({allowed:true,verified:true});
const validTokenCount=v=>Number.isSafeInteger(v)?v:null;
const reply=(body,status)=>new Response(JSON.stringify(body),{status});
const fetch=async(url,options)=>{
 if(url!=='https://openrouter.ai/api/v1/chat/completions'||options.headers.Authorization!=='Bearer fixture-only')throw Error('unexpected transport');
 const b=JSON.parse(options.body);
 if(b.model!==OPENROUTER_MODEL||b.provider.allow_fallbacks!==false||Object.values(b.provider.max_price).some(n=>n!==0))throw Error('unsafe policy');
 return new Response(JSON.stringify({usage:{cost:0,prompt_tokens:2,completion_tokens:2,total_tokens:4},choices:[{message:{content:'Resposta local fictícia'}}]}));
};
export default {async fetch(req,env,ctx){
 const origin=req.headers.get("Origin"),path=new URL(req.url).pathname;
 if(new URL(req.url).origin!==SELF_ORIGIN)return reply({error:"host_not_allowed"},403,null);
 if(!ctx?.access||ctx.access.aud!==env.ACCESS_AUD)return reply({error:"cloudflare_access_required"},403,null);
 if(!ctx.access.identity)return reply({error:"identity_not_allowed"},403,null);
 return assistantChatRoute07(req,env,origin,{reply,selfOrigin:SELF_ORIGIN,model:OPENROUTER_MODEL,admission:readStorageAdmission,reserveSql:OPENROUTER_RESERVE_SQL,quota:externalQuota,tokenCount:validTokenCount,transport:fetch});
}};
`+core;
const assembled=assembleGatewayCandidate(fixture,{version:'fixture',sha256:digest(fixture)}).candidate;
// Only the local harness rewrites the URL/IP. Neither production module trusts an HTTP-supplied service binding.
const harness=`export default {async fetch(req,env){
 const url=new URL(req.url);const target=url.pathname.startsWith('/gateway-test/')?env.GATEWAY:env.AUTH;
 const path=url.pathname.replace(/^\\/gateway-test/,'');
 const origin=target===env.GATEWAY?'https://gateway.example.invalid':'https://auth.example.invalid';
 const headers=new Headers(req.headers);headers.set('CF-Connecting-IP','192.0.2.1');
 return target.fetch(new Request(origin+path+url.search,{method:req.method,headers,...(req.body?{body:req.body}:{})}));
}};`;
// Avoid equality between RPC proxies: select the origin using the path instead.
const front=harness.replace("target===env.GATEWAY","url.pathname.startsWith('/gateway-test/')");
const denyOutbound=()=>new Response('Outbound network forbidden in fixture',{status:503});
const mod=(path,contents)=>({type:'ESModule',path,contents});
test('named service binding in workerd, actual D1 session and free core, web Access intact',async()=>{
 const common={compatibilityDate:'2026-05-15',outboundService:denyOutbound};
 const mf=new Miniflare({cf:false,workers:[
  {...common,name:'harness',modules:true,script:front,serviceBindings:{AUTH:'auth',GATEWAY:'gateway'}},
  {...common,name:'auth',modules:[mod('auth-worker.mjs',auth)],bindings:{V08_AUTH_ENABLED:'1',V08_AUTH_MODE:'owner',V08_AUTH_ORIGIN:'https://auth.example.invalid',V08_NATIVE_ASSISTANT_ENABLED:'1',V08_GOOGLE_OWNER_SUBJECT:owner},d1Databases:{V08_AUTH_DB:'fixture-auth'},serviceBindings:{V08_NATIVE_ASSISTANT_GATEWAY:{name:'gateway',entrypoint:'NativeAssistantGeneration'},V08_AUTH_EDGE_LIMITER:{name:'limiter',entrypoint:'FixtureLimiter'}}},
  {...common,name:'gateway',modules:[mod('candidate.mjs',assembled),mod('gateway-module.mjs',gatewayModule)],bindings:{V08_NATIVE_ASSISTANT_ENABLED:'1',ASSISTANT_OPENROUTER_ENABLED:'1',OPENROUTER_API_KEY:'fixture-only'},d1Databases:{INVENTORY_DB:'fixture-meter'}},
  {...common,name:'limiter',modules:true,script:"import {WorkerEntrypoint} from 'cloudflare:workers'; export class FixtureLimiter extends WorkerEntrypoint { async limit(input){return {success:typeof input.key==='string'&&input.key.startsWith('native-assistant:')}} } export default {fetch(){return new Response(null,{status:404})}};"}
 ]});
 try{
  const db=await mf.getD1Database('V08_AUTH_DB','auth');
  // D1 exec interprets a comment-only line as an empty SQL statement.
  // Use each existing CREATE statement individually; production schema is unchanged.
  const schema=(await read('./schema.sql')).split('\n').filter(line=>line.trim()&&!line.trimStart().startsWith('--'));
  assert.equal(schema.length,4);
  for(const sql of schema){assert.match(sql,/^CREATE TABLE IF NOT EXISTS /);assert.equal((await db.prepare(sql).run()).success,true);}
  const now=Date.now();
  await db.prepare('INSERT INTO v08_auth_sessions(token_hash,subject,issued_at,expires_at) VALUES(?,?,?,?)').bind(digest(token),owner,now,now+300000).run();
  const meter=await mf.getD1Database('INVENTORY_DB','gateway');
  await meter.exec('CREATE TABLE openrouter_usage_attempts(id TEXT PRIMARY KEY,scope TEXT,created INTEGER,state TEXT,http_status INTEGER,input_tokens INTEGER,output_tokens INTEGER,total_tokens INTEGER);');
  const headers={Authorization:'Bearer '+token,'Content-Type':'application/json','X-Inventory-Intent':'assistant-chat-v1'};
  const req=(path,opts={})=>mf.dispatchFetch('http://localhost'+path,{headers,...opts});
  let r=await req('/v08/native-assistant/status');assert.equal(r.status,200,await r.clone().text());assert.equal((await r.json()).enabled,true);
  const body=JSON.stringify({freeConfirmed:true,messages:[{role:'user',text:'Teste fictício'}]});
  r=await req('/v08/native-assistant/chat',{method:'POST',body});assert.equal(r.status,200,await r.clone().text());assert.equal((await r.json()).answer,'Resposta local fictícia');
  const count=async()=>Number((await meter.prepare('SELECT COUNT(*) AS n FROM openrouter_usage_attempts').first()).n);
  assert.equal(await count(),1);
  r=await req('/gateway-test/v08/native-assistant/chat',{method:'POST',body});assert.equal(r.status,403);
  r=await req('/v08/native-assistant/chat',{method:'POST',body,headers:{...headers,Origin:'https://localhost'}});assert.equal(r.status,400);
  // Exhaust the existing global auth allowance in the local D1 fixture.
  assert.equal((await db.prepare("UPDATE v08_auth_rate SET day_count=500 WHERE action='status'").run()).meta.changes,1);
  r=await req('/v08/native-assistant/chat',{method:'POST',body});assert.equal(r.status,429,await r.clone().text());
  assert.equal(await count(),1);
  await db.prepare("UPDATE v08_auth_rate SET day_count=0,minute_count=0 WHERE action='status'").run();
  await db.prepare('DELETE FROM v08_auth_sessions WHERE token_hash=?').bind(digest(token)).run();
  r=await req('/v08/native-assistant/chat',{method:'POST',body});assert.equal(r.status,401);
  assert.equal(await count(),1);
 }finally{await mf.dispose()}
});
