// Separate native-auth entrypoint; never import or wrap the protected 0.7 Worker.
// Bind only a dedicated auth database and rate limiter. No AI, inventory or R2.
import * as jose from 'jose';
import {createNativeAuthWorker} from './worker-auth.mjs';

const noStore = {'content-type':'application/json; charset=utf-8','cache-control':'no-store','x-content-type-options':'nosniff'};
function error(status,code){return new Response(JSON.stringify({ok:false,error:code}),{status,headers:noStore})}
const handlers = new WeakMap();
export default {
 async fetch(request,env){
  try{
   const url=new URL(request.url);
   // No wildcard hosts, preview URLs, CORS or inventory forwarding.
   if(typeof env.V08_AUTH_ORIGIN!=='string'||!env.V08_AUTH_ORIGIN.startsWith('https://')||url.origin!==env.V08_AUTH_ORIGIN)return error(403,'host_not_allowed');
   if(!url.pathname.startsWith('/v08/native-auth/'))return error(404,'not_found');
   if(env.V08_AUTH_ENABLED!=='1')return error(503,'auth_unavailable');
   let handler=handlers.get(env);
   if(!handler){handler=createNativeAuthWorker({jose,env});handlers.set(env,handler)}
   return (await handler(request))??error(404,'not_found');
  }catch{return error(503,'auth_unavailable')}
 }
};
