// Keep original native auth routes unchanged. Only exact assistant namespace is handled here.
import auth from './isolated-entry.mjs';
import {createAssistantAuthIngress} from './assistant-auth-ingress.mjs';
export {NativeAssistantSession} from './assistant-rpc-entrypoint.mjs';
export default {async fetch(request,env,ctx){
 const result=await createAssistantAuthIngress({env})(request);
 return result??auth.fetch(request,env,ctx);
}};
