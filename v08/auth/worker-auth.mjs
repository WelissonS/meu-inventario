// Worker composition, deliberately not installed on the active Worker.
// Environment secrets/configuration are supplied at deployment, never in Git.
import {createGoogleIdentityVerifier} from './google-identity.mjs';
import {createChallengeService,createD1ChallengeStore,challengeSchema} from './google-challenge.mjs';
import {createSessionService,createD1SessionStore,sessionSchema} from './session.mjs';
import {createAuthHandler,createD1EnrollmentRecorder,candidateSchema} from './native-auth-handler.mjs';
import {createAuthAdmission,admissionSchema} from './admission.mjs';

export const authSchemas = Object.freeze([challengeSchema,sessionSchema,candidateSchema,admissionSchema]);
const respond = (status,body)=>new Response(JSON.stringify(body),{status,headers:{'content-type':'application/json; charset=utf-8','cache-control':'no-store','x-content-type-options':'nosniff'}});
const unavailable=()=>respond(503,{ok:false,error:'auth_unavailable'});

// jose must be a bundled, pinned dependency. No dynamic import from a CDN.
// AUTH_DB must be explicitly selected for technical auth records; no fallback
// to inventory bindings. Migrations must be performed separately by an operator.
export function createNativeAuthWorker({jose,env}) {
  const prefix='/v08/native-auth/';
  let handler;
  return async request=>{
    const path=new URL(request.url).pathname;
    if(!path.startsWith(prefix))return null;
    if(!['challenge','exchange','status','logout'].includes(path.slice(prefix.length)))return respond(404,{ok:false,error:'not_found'});
    if(env?.V08_AUTH_ENABLED!=='1')return unavailable();
    try {
      if(!handler){
        const db=env.V08_AUTH_DB,edgeLimiter=env.V08_AUTH_EDGE_LIMITER;
        if(!db||typeof edgeLimiter?.limit!=='function')return unavailable();
        const mode=env.V08_AUTH_MODE;
        if(!['enrollment','owner'].includes(mode))return unavailable();
        const ownerSubject=mode==='owner'?env.V08_GOOGLE_OWNER_SUBJECT:null;
        if(mode==='owner'&&(typeof ownerSubject!=='string'||!/^[0-9]{1,255}$/.test(ownerSubject)))return unavailable();
        if(mode==='enrollment'&&env.V08_GOOGLE_OWNER_SUBJECT)return unavailable();
        const verify=createGoogleIdentityVerifier({jose,clientId:env.V08_GOOGLE_WEB_CLIENT_ID,androidClientId:env.V08_GOOGLE_ANDROID_CLIENT_ID,ownerSubject,ownerGmail:mode==='enrollment'?env.V08_GOOGLE_OWNER_EMAIL:undefined});
        const challenges=createChallengeService({store:createD1ChallengeStore(db),verify,enrollmentEnabled:mode==='enrollment'});
        const sessions=ownerSubject?createSessionService({store:createD1SessionStore(db),ownerSubject}):null;
        handler=createAuthHandler({enabled:true,ownerSubject,challenges,sessions,recordCandidate:mode==='enrollment'?createD1EnrollmentRecorder(db):undefined,admit:createAuthAdmission({db,edgeLimiter})});
      }
      return await handler(request);
    }catch{return unavailable()}
  };
}
