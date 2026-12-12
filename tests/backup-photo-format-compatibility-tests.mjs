import {PHOTO_SAMPLES,sampleBytes,sampleUrl} from './backup-photo-format-samples.mjs';
import {checkCandidatePhotos} from './backup-photo-decode-preflight.mjs';
import {inspectLegacyJsonBackup} from './backup-legacy-json-preview.mjs';
import {reconstructNativeBackupCandidate} from './backup-zip-content-preview.mjs';
// Native zip06 writer from index.html 7da366ff50154058fb36ef4d10808a65af1fac6c.
const CRC06=(()=>{let t=new Uint32Array(256);for(let n=0;n<256;n++){let c=n;for(let k=0;k<8;k++)c=c&1?0xEDB88320^(c>>>1):c>>>1;t[n]=c>>>0}return t})();
function crc06(u){let c=0xFFFFFFFF;for(let i=0;i<u.length;i++)c=CRC06[(c^u[i])&255]^(c>>>8);return (c^0xFFFFFFFF)>>>0}
async function deflate06(u){if(!('CompressionStream' in globalThis))return null;try{let s=new Blob([u]).stream().pipeThrough(new CompressionStream('deflate-raw'));return new Uint8Array(await new Response(s).arrayBuffer())}catch(e){return null}}
async function inflate06(u){let s=new Blob([u]).stream().pipeThrough(new DecompressionStream('deflate-raw'));return new Uint8Array(await new Response(s).arrayBuffer())}
async function zip06(files){
  const enc=new TextEncoder(),parts=[],cd=[];let off=0;
  for(const f of files){
    let nm=enc.encode(f.name),data=typeof f.data==='string'?enc.encode(f.data):f.data,crc=crc06(data),method=0,body=data,d=f.date||new Date();
    if(f.deflate!==false&&data.length>64){let z=await deflate06(data);if(z&&z.length<data.length){method=8;body=z}}
    let tm=((d.getHours()<<11)|(d.getMinutes()<<5)|(d.getSeconds()>>1))&0xffff,dt=(((d.getFullYear()-1980)<<9)|((d.getMonth()+1)<<5)|d.getDate())&0xffff;
    let lh=new DataView(new ArrayBuffer(30));
    lh.setUint32(0,0x04034b50,true);lh.setUint16(4,20,true);lh.setUint16(6,0x0800,true);lh.setUint16(8,method,true);lh.setUint16(10,tm,true);lh.setUint16(12,dt,true);lh.setUint32(14,crc,true);lh.setUint32(18,body.length,true);lh.setUint32(22,data.length,true);lh.setUint16(26,nm.length,true);lh.setUint16(28,0,true);
    parts.push(new Uint8Array(lh.buffer),nm,body);
    let ch=new DataView(new ArrayBuffer(46));
    ch.setUint32(0,0x02014b50,true);ch.setUint16(4,20,true);ch.setUint16(6,20,true);ch.setUint16(8,0x0800,true);ch.setUint16(10,method,true);ch.setUint16(12,tm,true);ch.setUint16(14,dt,true);ch.setUint32(16,crc,true);ch.setUint32(20,body.length,true);ch.setUint32(24,data.length,true);ch.setUint16(28,nm.length,true);ch.setUint32(42,off,true);
    cd.push(new Uint8Array(ch.buffer),nm);
    off+=30+nm.length+body.length
  }
  let size=cd.reduce((n,u)=>n+u.length,0),end=new DataView(new ArrayBuffer(22));
  end.setUint32(0,0x06054b50,true);end.setUint16(8,files.length,true);end.setUint16(10,files.length,true);end.setUint32(12,size,true);end.setUint32(16,off,true);
  return new Blob([...parts,...cd,new Uint8Array(end.buffer)],{type:'application/zip'})
}

export async function runPhotoFormatCompatibilityTests(){
const checks={},check=(k,v)=>checks[k]=v===true;
const enc=new TextEncoder(),hash=async b=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',b)),x=>x.toString(16).padStart(2,'0')).join('');
const types=Object.keys(PHOTO_SAMPLES);
const items=types.map((t,i)=>({id:'photo-'+i,productId:'product-'+i,name:'Produto fictício '+t,quantity:1,status:'Estoque',expiry:'',image:sampleUrl(t)}));
items.push({...items[0],id:'photo-shared',productId:'product-shared'});
const data={schemaVersion:1,items,settings:{theme:'dark'},generalNotes:[],shopping:[]};
let calls=[],closed=0;
const decode=async blob=>{const b=new Uint8Array(await blob.arrayBuffer()),t=blob.type.slice(6);calls.push({t,hash:await hash(b)});return {width:3,height:2,close(){closed++}}};
for(const t of types){
 const b=sampleBytes(t);
 check(t+'_fixture_integrity',b.length===PHOTO_SAMPLES[t].bytes&&await hash(b)===PHOTO_SAMPLES[t].sha256);
 const p=await checkCandidatePhotos(JSON.stringify({items:[{image:sampleUrl(t)}]}),{decode});
 check(t+'_header_dimensions',p.uniquePhotos===1&&p.totalPixels===6&&p.browserDecoderUsed===false);
}
calls=[];closed=0;
const raw=JSON.stringify(data,null,2);
const direct=await inspectLegacyJsonBackup(enc.encode(raw),{format:'json',decode});
check('direct_exact_original',direct.candidateJson===raw&&direct.summary.photos===4);
check('direct_unique_decode',calls.length===4&&closed===4&&calls.every(c=>c.hash===PHOTO_SAMPLES[c.t].sha256));
const wrap=async files=>new Uint8Array(await(await zip06(files)).arrayBuffer());
const single=await inspectLegacyJsonBackup(await wrap([{name:'inventario-backup-2026-12-11.json',data:raw}]),{format:'zip',decode});
check('single_zip_exact_original',single.candidateJson===raw&&single.candidateSha256===direct.candidateSha256);
const root='Meu_Inventario_backup_fixture/';
const path=t=>'fotos/'+t+'.'+(t==='jpeg'?'jpg':t);
const splitItems=items.map((i,n)=>({...i,image:path(types[n]??types[0])}));
const files=[{name:root+'LEIA-ME.txt',data:'Backup fictício'},{name:root+'produtos.json',data:JSON.stringify({app:'Meu Inventário',formato:'backup-zip',versao:'0.6.14',schemaVersion:1,items:splitItems})},{name:root+'historico.json',data:JSON.stringify({schemaVersion:1,items:Object.fromEntries(items.map(i=>[i.id,{}]))})},{name:root+'configuracoes.json',data:JSON.stringify({schemaVersion:1,settings:data.settings,generalNotes:[],shopping:[],extra:{}})},...types.map(t=>({name:root+path(t),data:sampleBytes(t),deflate:false}))];
const candidate=await reconstructNativeBackupCandidate(await wrap(files));
const reconstructed=JSON.parse(candidate.candidateJson);
check('split_all_formats_exact',reconstructed.items.every((i,n)=>i.image===items[n].image));
check('split_shared_reference',candidate.summary.photos===4&&reconstructed.items[0].image===reconstructed.items[4].image);
calls=[];closed=0;
const result=await checkCandidatePhotos(candidate.candidateJson,{decode});
check('split_decoder_exact_bytes',result.uniquePhotos===4&&result.totalPixels===24&&calls.length===4&&closed===4&&calls.every(c=>c.hash===PHOTO_SAMPLES[c.t].sha256));
async function held(k,fn,code){try{await fn();check(k,false)}catch(e){check(k,e.message===code)}}
await held('wrong_mime',()=>checkCandidatePhotos(JSON.stringify({items:[{image:'data:image/png;base64,'+PHOTO_SAMPLES.jpeg.base64}]}),{decode}),'photo_header_review');
await held('decoder_failure',()=>checkCandidatePhotos(raw,{decode:async()=>{throw Error('decode')}}),'photo_decode_failed');
await held('decoder_wrong_dimensions',()=>checkCandidatePhotos(raw,{decode:async()=>({width:2,height:3,close(){}})}),'photo_decode_dimensions_review');
await held('missing_photo',async()=>reconstructNativeBackupCandidate(await wrap(files.filter(f=>f.name!==root+path('gif')))),'backup_photo_missing');
check('no_storage_or_credentials',direct.storageChanged===false&&direct.credentialsImported===false&&candidate.storageChanged===false&&candidate.credentialsIncluded===false);
return {checks,passed:Object.values(checks).filter(Boolean).length,total:Object.keys(checks).length,realBrowserUsed:false,productionTouched:false};
}
