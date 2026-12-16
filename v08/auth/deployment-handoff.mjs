// Only two public-source build outputs; no environment inspection, secrets, live Worker source or deployment.
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
for(const name of ['auth-worker.mjs','gateway-module.mjs']){
 const bytes=await readFile(new URL('./dist/assistant-preflight/'+name,import.meta.url));
 if(bytes.length<100||bytes.length>300000)throw Error('unexpected module length');
 const data=bytes.toString('base64'),hash=createHash('sha256').update(bytes).digest('hex');
 console.log('MI08_MODULE_META '+name+' '+bytes.length+' '+hash);
 for(let i=0;i<data.length;i+=2048)console.log('MI08_MODULE_PART '+name+' '+(i/2048)+' '+data.slice(i,i+2048));
}
