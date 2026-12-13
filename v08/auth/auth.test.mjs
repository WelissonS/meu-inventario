import {test} from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import * as jose from 'jose';
import {createGoogleIdentityVerifier} from './google-identity.mjs';
import {createChallengeService,createD1ChallengeStore} from './google-challenge.mjs';
import {createSessionService,createD1SessionStore} from './session.mjs';
import {createAuthAdmission} from './admission.mjs';
import {createAuthHandler,createD1EnrollmentRecorder} from './native-auth-handler.mjs';
import {createNativeAuthWorker} from './worker-auth.mjs';

const web='123-web.apps.googleusercontent.com', android='123-android.apps.googleusercontent.com', owner='123456789';
const {publicKey,privateKey}=await jose.generateKeyPair('RS256');
const badKey=(await jose.generateKeyPair('RS256')).privateKey;
const localJose={jwtVerify:jose.jwtVerify,createRemoteJWKSet:()=>publicKey};
const db=()=>{
 const sql=new DatabaseSync(':memory:');
 sql.exec(readFileSync(new URL('./schema.sql',import.meta.url),'utf8'));
 function prepare(query){
  const statement=sql.prepare(query);
  return {bind(...args){return {
   async run(){return {success:true,meta:{changes:Number(statement.run(...args).changes)}}},
   async first(){return statement.get(...args)??null}
  }}};
 }
 return {sql,prepare,async batch(statements){
  sql.exec('BEGIN');try{const results=[];for(const s of statements)results.push(await s.run());sql.exec('COMMIT');return results}catch(e){sql.exec('ROLLBACK');throw e}
 }};
};
const issueToken=async(nonce,claims={},key=privateKey)=>new jose.SignJWT({nonce,azp:android,...claims}).setProtectedHeader({alg:'RS256'}).setIssuer('https://accounts.google.com').setAudience(web).setSubject(owner).setIssuedAt().setExpirationTime('3m').sign(key);
const verifier=createGoogleIdentityVerifier({jose:localJose,clientId:web,androidClientId:android,ownerSubject:owner});
const post=(action,body,token)=>new Request('https://example.com/v08/native-auth/'+action,{method:'POST',headers:{...(body!==undefined?{'content-type':'application/json'}:{}),...(token?{authorization:'Bearer '+token}:{})},...(body!==undefined?{body:JSON.stringify(body)}:{})});
const status=token=>new Request('https://example.com/v08/native-auth/status',{headers:{authorization:'Bearer '+token}});
test('real RSA signature, nonce, authorized presenter',async()=>{
 const nonce='a'.repeat(43);
 assert.equal((await verifier({idToken:await issueToken(nonce),expectedNonce:nonce})).subject,owner);
 await assert.rejects(verifier({idToken:await issueToken(nonce,{},badKey),expectedNonce:nonce}));
 await assert.rejects(verifier({idToken:await issueToken(nonce),expectedNonce:'b'.repeat(43)}));
 await assert.rejects(verifier({idToken:await issueToken(nonce,{azp:'other'}),expectedNonce:nonce}));
});
test('SQLite-backed challenge, exchange, session, replay and logout',async()=>{
 const d=db();
 const h=createAuthHandler({enabled:true,ownerSubject:owner,challenges:createChallengeService({store:createD1ChallengeStore(d),verify:verifier}),sessions:createSessionService({store:createD1SessionStore(d),ownerSubject:owner}),admit:async()=>true});
 const c=await (await h(post('challenge',{}))).json();assert.equal(c.ok,true);
 const body={nonce:c.nonce,idToken:await issueToken(c.nonce)};
 const r=await h(post('exchange',body));assert.equal(r.status,200);
 const session=await r.json();assert.match(session.sessionToken,/^[a-f0-9]{64}$/);
 assert.equal((await h(post('exchange',body))).status,401);
 const saved=d.sql.prepare('SELECT token_hash FROM v08_auth_sessions').get();assert.notEqual(saved.token_hash,session.sessionToken);
 assert.equal((await h(status(session.sessionToken))).status,200);
 assert.equal((await h(post('logout',undefined,session.sessionToken))).status,200);
 assert.equal((await h(status(session.sessionToken))).status,401);
 d.sql.close();
});
test('logout accepts empty HTTP streams and rejects nonempty bodies without revoking',async()=>{
 const d=db();
 const service=createSessionService({store:createD1SessionStore(d),ownerSubject:owner});
 const h=createAuthHandler({enabled:true,ownerSubject:owner,challenges:{},sessions:service,admit:async()=>true});
 const s=await service.issue({identityVerified:true,enrollmentRequired:false,subject:owner});
 const send=(body,length)=>h(new Request('https://example.com/v08/native-auth/logout',{method:'POST',headers:{authorization:'Bearer '+s.sessionToken,...(length===undefined?{}:{'content-length':length})},body,duplex:'half'}));
 assert.equal((await send('{}','2')).status,400);
 assert.equal((await send(new ReadableStream({start(c){c.enqueue(new Uint8Array([1]));c.close()}}))).status,400);
 assert.equal((await send(new ReadableStream({start(c){c.enqueue(new Uint8Array([1]));c.close()}}),'0')).status,400);
 assert.equal((await h(status(s.sessionToken))).status,200);
 assert.equal((await send(new ReadableStream({start(c){c.close()}}),'0')).status,200);
 assert.equal((await h(status(s.sessionToken))).status,401);
 assert.equal((await send(new ReadableStream({start(c){c.close()}}))).status,200);
 d.sql.close();
});
test('enrollment stores only one candidate and cannot issue session',async()=>{
 const d=db();
 const v=createGoogleIdentityVerifier({jose:localJose,clientId:web,androidClientId:android,ownerGmail:'owner@gmail.com'});
 const record=createD1EnrollmentRecorder(d);
 const h=createAuthHandler({enabled:true,ownerSubject:null,challenges:createChallengeService({store:createD1ChallengeStore(d),verify:v,enrollmentEnabled:true}),recordCandidate:record,admit:async()=>true});
 const c=await (await h(post('challenge',{}))).json();
 const r=await (await h(post('exchange',{nonce:c.nonce,idToken:await issueToken(c.nonce,{email:'owner@gmail.com',email_verified:true})}))).json();
 assert.equal(r.ownerApprovalPending,true);assert.equal(r.sessionToken,undefined);
 assert.equal(await record({subject:'999',identityVerified:true,enrollmentRequired:true}),false);
 assert.equal(d.sql.prepare('SELECT subject FROM v08_auth_candidate').get().subject,owner);
 assert.equal(d.sql.prepare('SELECT count(*) n FROM v08_auth_sessions').get().n,0);
 d.sql.close();
});
test('SQLite global quota resets minute/day and rejects overage',async()=>{
 const d=db();let time=86400000;
 const gate=createAuthAdmission({db:d,edgeLimiter:{limit:async()=>({success:true})},now:()=>time});
 const request=new Request('https://example.com',{headers:{'CF-Connecting-IP':'192.0.2.1'}});
 for(let i=0;i<8;i++)assert.equal(await gate({request,action:'challenge'}),true);
 assert.equal(await gate({request,action:'challenge'}),false);
 time+=60000;assert.equal(await gate({request,action:'challenge'}),true);
 for(let minute=2;minute<=12;minute++){time=86400000+minute*60000;for(let i=0;i<8;i++)assert.equal(await gate({request,action:'challenge'}),true)}
 time=86400000+13*60000;for(let i=0;i<3;i++)assert.equal(await gate({request,action:'challenge'}),true);
 assert.equal(await gate({request,action:'challenge'}),false);
 time=2*86400000;assert.equal(await gate({request,action:'challenge'}),true);
 assert.equal(d.sql.prepare('SELECT count(*) n FROM v08_auth_rate').get().n,1);
 d.sql.close();
});
test('disabled Worker does not expose routes or fall back to production inventory',async()=>{
 const h=createNativeAuthWorker({jose:localJose,env:{}});
 assert.equal((await h(post('challenge',{}))).status,503);
 assert.equal(await h(new Request('https://example.com/v1/assistant/chat')),null);
});
