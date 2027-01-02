// Staging-only encrypted credential recovery. Never mount this module without operator approval.
// A server-held master key permits recovery by a verified Google session; this is NOT end-to-end encryption.
// No provider calls, no Drive permissions, no inventory DB, no logs, no browser CORS.
import {createSessionService,createD1SessionStore} from './session.mjs';
import {createAuthAdmission} from './admission.mjs';
export const providers=Object.freeze(['gemini','groq','openrouter','tavily','exa','firecrawl']);
const validId=id=>providers.includes(id);
const validOwner=s=>typeof s==='string'&&/^[0-9]{1,255}$/.test(s);
const validSecret=s=>typeof s==='string'&&/^[!-~]{8,2048}$/.test(s);
const validRevision=n=>Number.isSafeInteger(n)&&n>=0&&n<2147483647;
const hex=b=>Array.from(b,x=>x.toString(16).padStart(2,'0')).join('');
const bytes=s=>Uint8Array.from(s.match(/../g)||[],x=>parseInt(x,16));
const utf8=new TextEncoder();
const fail=()=>Error('vault_unavailable');
export const vaultSchema="CREATE TABLE IF NOT EXISTS v08_ai_vault (subject TEXT NOT NULL, provider TEXT NOT NULL CHECK(provider IN ('gemini','groq','openrouter','tavily','exa','firecrawl')), revision INTEGER NOT NULL CHECK(revision BETWEEN 1 AND 2147483646), sealed TEXT NOT NULL CHECK(length(sealed) BETWEEN 72 AND 4152), PRIMARY KEY(subject,provider));";
function aad(owner,id,revision){
 if(!validOwner(owner)||!validId(id)||!validRevision(revision)||revision===0)throw fail();
 return utf8.encode(JSON.stringify(['meu-inventario-ai-vault-v1',owner,id,revision]));
}
export async function createVaultCipher(master){
 if(typeof master!=='string'||!(/^[a-f0-9]{64}$/).test(master)||/^0+$/.test(master))throw fail();
 const raw=bytes(master);let key;
 try{key=await crypto.subtle.importKey('raw',raw,'AES-GCM',false,['encrypt','decrypt']);}finally{raw.fill(0);}
 return Object.freeze({
  async seal(owner,id,revision,secret){
   if(!validSecret(secret))throw fail();
   const iv=crypto.getRandomValues(new Uint8Array(12)),plain=utf8.encode(secret);
   try{const encrypted=new Uint8Array(await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:aad(owner,id,revision),tagLength:128},key,plain));
    return hex(iv)+hex(encrypted);
   }finally{plain.fill(0);}
  },
  async open(owner,id,revision,sealed){
   if(typeof sealed!=='string'||!/^[a-f0-9]{72,4152}$/.test(sealed)||sealed.length%2)throw fail();
   const data=bytes(sealed);
   const plain=new Uint8Array(await crypto.subtle.decrypt({name:'AES-GCM',iv:data.slice(0,12),additionalData:aad(owner,id,revision),tagLength:128},key,data.slice(12)));
   try{const secret=new TextDecoder('utf-8',{fatal:true}).decode(plain);if(!validSecret(secret))throw fail();return secret;}finally{plain.fill(0);}
  }
 });
}
export function createD1VaultStore(db){
 return Object.freeze({
  async get(owner,id){
   const row=await db.prepare('SELECT revision,sealed FROM v08_ai_vault WHERE subject=? AND provider=?').bind(owner,id).first();
   return row||null;
  },
  async compareAndSet(owner,id,expected,sealed){
   // One atomic SQL mutation; a stale device never replaces a newer value.
   const next=expected+1;
   const r=expected===0
    ?await db.prepare('INSERT INTO v08_ai_vault(subject,provider,revision,sealed) VALUES(?,?,?,?) ON CONFLICT(subject,provider) DO NOTHING').bind(owner,id,next,sealed).run()
    :await db.prepare('UPDATE v08_ai_vault SET revision=?,sealed=? WHERE subject=? AND provider=? AND revision=?').bind(next,sealed,owner,id,expected).run();
   if(r?.success!==true||![0,1].includes(r.meta?.changes))throw fail();
   return r.meta.changes===1;
  }
 });
}
const reply=(status,body)=>new Response(JSON.stringify(body),{status,headers:{'content-type':'application/json; charset=utf-8','cache-control':'no-store, private','pragma':'no-cache','x-content-type-options':'nosniff'}});
const error=(status,code)=>reply(status,{ok:false,error:code});
async function body(request){
 if(!/^application\/json(?:\s*;\s*charset=utf-8)?$/i.test(request.headers.get('content-type')||'')||!request.body)throw Error('invalid_request');
 const length=request.headers.get('content-length');
 if(length!==null&&(!/^\d+$/.test(length)||Number(length)>4096))throw Error('invalid_request');
 const reader=request.body.getReader(),decoder=new TextDecoder('utf-8',{fatal:true});let s='',n=0;
 try{while(true){const {done,value}=await reader.read();if(done)break;n+=value.byteLength;if(n>4096){await reader.cancel();throw Error('invalid_request');}s+=decoder.decode(value,{stream:true});}
  return JSON.parse(s+decoder.decode());
 }catch{throw Error('invalid_request');}finally{reader.releaseLock();}
}
export function createVaultRecovery({enabled=false,origin,ownerSubject,sessions,admit,store,cipher,now=Date.now}={}){
 return async request=>{
  const url=new URL(request.url),root='/v08/native-ai-vault/';
  if(!url.pathname.startsWith(root))return null;
  const id=url.pathname.slice(root.length);
  if(!validId(id)&&id!=='all')return error(404,'not_found');
  if(id==='all'&&request.method!=='GET')return error(405,'method_not_allowed');
  if(enabled!==true||!validOwner(ownerSubject)||typeof sessions?.authenticate!=='function'||typeof admit!=='function'||!store||!cipher)return error(503,'vault_unavailable');
  if(url.protocol!=='https:'||url.origin!==origin||url.search||url.hash||request.headers.has('origin')||request.headers.has('cookie')||request.headers.get('X-Inventory-Intent')!=='ai-vault-v1')return error(400,'native_request_required');
  if(!['GET','PUT'].includes(request.method))return error(405,'method_not_allowed');
  const token=/^Bearer ([a-f0-9]{64})$/.exec(request.headers.get('authorization')||'')?.[1];
  if(!token)return error(401,'session_rejected');
  const authenticate=async()=>{const s=await sessions.authenticate(token),t=now();if(s?.subject!==ownerSubject||!Number.isSafeInteger(s.expiresAt)||s.expiresAt<=t||s.expiresAt>t+3600000)throw Error('session_rejected');return s.subject;};
  try{
   // Use existing shared auth status quota, not a separate unbounded counter.
   if(await admit({request,action:'status'})!==true)return error(429,'try_later');
   const owner=await authenticate();
   if(request.method==='GET'){
    if(request.body!==null)return error(400,'invalid_request');
    if(id==='all'){
     const records=[];
     for(const provider of providers){
      const row=await store.get(owner,provider);
      records.push({provider,revision:row?.revision??0,secret:row?await cipher.open(owner,provider,row.revision,row.sealed):null});
     }
     await authenticate();
     return reply(200,{ok:true,records});
    }
    const row=await store.get(owner,id);
    if(!row){await authenticate();return reply(200,{ok:true,provider:id,revision:0,secret:null});}
    const secret=await cipher.open(owner,id,row.revision,row.sealed);
    await authenticate();
    return reply(200,{ok:true,provider:id,revision:row.revision,secret});
   }
   const obj=await body(request);
   if(!obj||typeof obj!=='object'||Array.isArray(obj)||Object.keys(obj).length!==2||!validRevision(obj.expectedRevision)||obj.expectedRevision>=2147483646||!validSecret(obj.secret))return error(400,'invalid_request');
   const sealed=await cipher.seal(owner,id,obj.expectedRevision+1,obj.secret);
   await authenticate();
   if(!await store.compareAndSet(owner,id,obj.expectedRevision,sealed))return error(409,'revision_conflict');
   return reply(200,{ok:true,provider:id,revision:obj.expectedRevision+1});
  }catch(e){return e?.message==='session_rejected'?error(401,'session_rejected'):e?.message==='invalid_request'?error(400,'invalid_request'):error(503,'vault_unavailable');}
 };
}
// Only call from the existing trusted auth edge. Not imported by the deployed or staged entrypoint.
// Requires a new operator-managed random 256-bit secret, schema and explicit activation.
export async function createVaultRecoveryCandidate(env){
 if(env?.V08_AI_VAULT_ENABLED!=='1'||env.V08_AUTH_ENABLED!=='1'||env.V08_AUTH_MODE!=='owner'||!validOwner(env.V08_GOOGLE_OWNER_SUBJECT)||!env.V08_AUTH_DB||typeof env.V08_AUTH_EDGE_LIMITER?.limit!=='function')return createVaultRecovery();
 return createVaultRecovery({enabled:true,origin:env.V08_AUTH_ORIGIN,ownerSubject:env.V08_GOOGLE_OWNER_SUBJECT,
  sessions:createSessionService({store:createD1SessionStore(env.V08_AUTH_DB),ownerSubject:env.V08_GOOGLE_OWNER_SUBJECT}),
  admit:createAuthAdmission({db:env.V08_AUTH_DB,edgeLimiter:env.V08_AUTH_EDGE_LIMITER}),
  store:createD1VaultStore(env.V08_AUTH_DB),cipher:await createVaultCipher(env.V08_AI_VAULT_MASTER_HEX)});
}
