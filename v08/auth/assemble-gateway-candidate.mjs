// Use a private local directory; do not commit the live source or assembled candidate.
import {readFile,writeFile} from 'node:fs/promises';
import {resolve,dirname} from 'node:path';
import {assembleGatewayCandidate} from './integrate-reviewed-gateway.mjs';
const [sourcePath,outputPath]=process.argv.slice(2);
if(!sourcePath||!outputPath||resolve(sourcePath)===resolve(outputPath))throw Error('usage: node assemble-gateway-candidate.mjs PRIVATE_BASE.mjs PRIVATE_CANDIDATE.mjs');
const raw=await readFile(resolve(sourcePath),'utf8');
const {candidate,sourceSha256,candidateSha256}=assembleGatewayCandidate(raw);
await writeFile(resolve(outputPath),candidate,{flag:'wx',mode:0o600});
console.log(JSON.stringify({sourceSha256,candidateSha256,companionModule:'gateway-module.mjs',deploymentPerformed:false}));
