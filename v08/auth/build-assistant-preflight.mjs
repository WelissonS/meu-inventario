// Reproducible preparation only: no Wrangler, credentials, uploads to Cloudflare or deploy.
import {build} from 'esbuild';
import {mkdir,readFile,writeFile,copyFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {resolve} from 'node:path';
const here=fileURLToPath(new URL('.',import.meta.url));
const dir=resolve(here,'dist/assistant-preflight');
await mkdir(dir,{recursive:true});
for(const [entry,filename,expected] of [
 ['assistant-auth-entry.mjs','auth-worker.mjs',['NativeAssistantSession','default']],
 ['assistant-private-generation.mjs','gateway-module.mjs',['privateAssistantDispatch']]
]){
 const out=resolve(dir,filename);
 const result=await build({absWorkingDir:here,entryPoints:[entry],outfile:out,bundle:true,
  format:'esm',platform:'browser',target:'es2022',external:['cloudflare:workers'],metafile:true,
  minify:true,write:true});
 const output=Object.values(result.metafile.outputs).find(x=>x.entryPoint===entry);
 if(!output||JSON.stringify([...output.exports].sort())!==JSON.stringify([...expected].sort()))
  throw Error('unexpected bundle exports: '+filename);
}
await copyFile(resolve(here,'assistant-config.example.json'),resolve(dir,'assistant-config.example.json'));
const names=['auth-worker.mjs','gateway-module.mjs','assistant-config.example.json'];
const hashes=[];
for(const name of names){
 const bytes=await readFile(resolve(dir,name));
 if(!bytes.length)throw Error('empty artifact');
 hashes.push(createHash('sha256').update(bytes).digest('hex')+'  '+name);
}
await writeFile(resolve(dir,'SHA256SUMS.txt'),hashes.join('\n')+'\n');
