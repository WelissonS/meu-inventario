// Integration boundary only. Requires explicit deployment, verified Google JWT service,
// rate admission, D1 schema and operator approval. No AI/Drive/inventory routes.
// Never log request bodies, authorization headers, ID tokens or session tokens.
export const candidateSchema = 'CREATE TABLE IF NOT EXISTS v08_auth_candidate (slot INTEGER PRIMARY KEY CHECK(slot=1), subject TEXT NOT NULL, verified_at INTEGER NOT NULL);';

export function createAuthHandler({enabled,ownerSubject,challenges,sessions,recordCandidate,admit,respond=(status,body)=>new Response(JSON.stringify(body),{status,headers:{'content-type':'application/json; charset=utf-8','cache-control':'no-store','x-content-type-options':'nosniff'}})}) {
  const root='/v08/native-auth/';
  const paths=['challenge','exchange','status','logout'];
  const err=(status,error)=>respond(status,{ok:false,error});
  const tokenFrom=request=>{
    const match=/^Bearer ([a-f0-9]{64})$/.exec(request.headers.get('authorization')||'');
    if(!match)throw Error('session_rejected');
    return match[1];
  };
  async function readJson(request,limit=18432) {
    if(!/^application\/json(?:\s*;\s*charset=utf-8)?$/i.test(request.headers.get('content-type')||'')||!request.body)throw Error('bad_request');
    const length=request.headers.get('content-length');
    if(length!==null&&(!/^\d+$/.test(length)||Number(length)>limit))throw Error('bad_request');
    const reader=request.body.getReader(),decoder=new TextDecoder('utf-8',{fatal:true});
    let size=0,body='';
    try {
      while(true){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>limit){await reader.cancel();throw Error('bad_request')}body+=decoder.decode(value,{stream:true})}
      body+=decoder.decode();const obj=JSON.parse(body);
      if(!obj||typeof obj!=='object'||Array.isArray(obj))throw Error('bad_request');
      return obj;
    }catch{throw Error('bad_request')}finally{reader.releaseLock()}
  }
  return async request=>{
    const url=new URL(request.url), action=url.pathname.slice(root.length);
    if(!url.pathname.startsWith(root)||!paths.includes(action))return null;
    if(enabled!==true||typeof admit!=='function'||!challenges||(!ownerSubject&&typeof recordCandidate!=='function')||(ownerSubject&&!sessions))return err(503,'auth_unavailable');
    // Native HTTPS requests only. Never use this as a browser CORS or Access bypass.
    if(url.protocol!=='https:'||url.search||request.headers.has('origin')||request.headers.has('cookie'))return err(400,'bad_request');
    if(request.method!==(action==='status'?'GET':'POST'))return err(405,'method_not_allowed');
    try{
      if(await admit({request,action})!==true)return err(429,'try_later');
      if(action==='challenge'){
        const obj=await readJson(request,256);
        if(Object.keys(obj).length!==0)return err(400,'bad_request');
        const c=await challenges.issue({enrollment:!ownerSubject});
        return respond(200,{ok:true,nonce:c.nonce,expiresAt:c.expiresAt});
      }
      if(action==='exchange'){
        const obj=await readJson(request);
        if(Object.keys(obj).length!==2||typeof obj.nonce!=='string'||typeof obj.idToken!=='string')return err(400,'bad_request');
        const identity=await challenges.exchange({nonce:obj.nonce,idToken:obj.idToken});
        if(identity?.identityVerified!==true)return err(401,'credential_rejected');
        if(!ownerSubject){
          if(identity.enrollmentRequired!==true||await recordCandidate(identity)!==true)return err(401,'credential_rejected');
          return respond(200,{ok:true,identityVerified:true,ownerApprovalPending:true,driveAuthorized:false});
        }
        if(identity.subject!==ownerSubject||identity.enrollmentRequired!==false)return err(401,'credential_rejected');
        const session=await sessions.issue(identity);
        return respond(200,{ok:true,identityVerified:true,ownerApprovalPending:false,sessionToken:session.sessionToken,expiresAt:session.expiresAt,driveAuthorized:false});
      }
      if(!ownerSubject)return err(401,'session_rejected');
      const token=tokenFrom(request);
      if(action==='logout'){
        // Some HTTP runtimes expose an empty POST as a non-null stream.
        // Accept only truly empty bodies, never a non-empty payload.
        const length=request.headers.get('content-length');
        if(length!==null&&length!=='0')return err(400,'bad_request');
        if(request.body!==null){
          const reader=request.body.getReader();
          try{
            const {done,value}=await reader.read();
            if(!done){
              // A zero-byte chunk is not sufficient proof of EOF.
              await reader.cancel();
              return err(400,'bad_request');
            }
          }finally{reader.releaseLock()}
        }
        await sessions.logout(token);
        return respond(200,{ok:true,loggedOut:true});
      }
      const s=await sessions.authenticate(token);
      return respond(200,{ok:true,identityVerified:true,expiresAt:s.expiresAt,driveAuthorized:false});
    }catch(e){
      if(e?.message==='bad_request')return err(400,'bad_request');
      if(['google_credential_rejected','session_rejected'].includes(e?.message))return err(401,'credential_rejected');
      return err(503,'auth_unavailable');
    }
  };
}

export function createD1EnrollmentRecorder(db,now=()=>Date.now()){
  return async identity=>{
    if(identity?.identityVerified!==true||identity.enrollmentRequired!==true||typeof identity.subject!=='string'||!/^[0-9]{1,255}$/.test(identity.subject))return false;
    const r=await db.prepare('INSERT INTO v08_auth_candidate (slot,subject,verified_at) VALUES (1,?,?) ON CONFLICT(slot) DO UPDATE SET verified_at=excluded.verified_at WHERE subject=excluded.subject').bind(identity.subject,now()).run();
    return r?.success===true&&r.meta?.changes===1;
  };
}
