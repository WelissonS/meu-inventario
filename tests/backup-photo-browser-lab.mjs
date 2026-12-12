// Read-only synthetic browser compatibility test. No file picker, personal data or storage.
import {PHOTO_SAMPLES,sampleBytes,sampleUrl} from './backup-photo-format-samples.mjs';
import {checkCandidatePhotos} from './backup-photo-decode-preflight.mjs';
import {inspectLegacyJsonBackup} from './backup-legacy-json-preview.mjs';
import {reconstructNativeBackupCandidate} from './backup-zip-content-preview.mjs';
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


const TYPES=Object.freeze(['png','jpeg','gif','webp']);
const hash=async bytes=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),x=>x.toString(16).padStart(2,'0')).join('');
export async function runPhotoBrowserLab({decode=globalThis.createImageBitmap}={}){
 const checks={},formats={};
 const verify=(k,v)=>{checks[k]=v===true;if(!checks[k])throw Error('check_'+k)};
 const items=TYPES.map((t,i)=>({id:'photo-'+i,productId:'product-'+i,name:'Produto fictício '+t,quantity:1,status:'Estoque',expiry:'',image:sampleUrl(t)}));
 items.push({...items[0],id:'photo-shared',productId:'product-shared'});
 const data={schemaVersion:1,items,settings:{theme:'dark'},generalNotes:[],shopping:[]};
 const enc=new TextEncoder(),raw=JSON.stringify(data,null,2);
 const nativeDecoder=typeof globalThis.createImageBitmap==='function'&&decode===globalThis.createImageBitmap;
 if(typeof decode!=='function')throw Error('decoder_unavailable');
 for(const type of TYPES){
  const bytes=sampleBytes(type);
  verify(type+'_hash',bytes.length===PHOTO_SAMPLES[type].bytes&&await hash(bytes)===PHOTO_SAMPLES[type].sha256);
  const result=await checkCandidatePhotos(JSON.stringify({items:[{image:sampleUrl(type)}]}),{decode});
  verify(type+'_decode',result.status==='photo_checks_passed'&&result.uniquePhotos===1&&result.totalPixels===6&&result.browserDecoderUsed===nativeDecoder);
  formats[type]={bytes:bytes.length,width:3,height:2,verified:true};
 }
 const direct=await inspectLegacyJsonBackup(enc.encode(raw),{format:'json',decode});
 verify('direct_json',direct.candidateJson===raw&&direct.summary.photos===4&&direct.browserDecoderUsed===nativeDecoder);
 const wrap=async files=>new Uint8Array(await(await zip06(files)).arrayBuffer());
 const single=await inspectLegacyJsonBackup(await wrap([{name:'inventario-backup-2026-12-11.json',data:raw}]),{format:'zip',decode});
 verify('single_json_zip',single.candidateJson===raw&&single.candidateSha256===direct.candidateSha256&&single.browserDecoderUsed===nativeDecoder);
 const root='Meu_Inventario_backup_fixture/',path=t=>'fotos/'+t+'.'+(t==='jpeg'?'jpg':t);
 const splitItems=items.map((i,n)=>({...i,image:path(TYPES[n]??TYPES[0])}));
 const files=[{name:root+'LEIA-ME.txt',data:'Backup fictício'},{name:root+'produtos.json',data:JSON.stringify({app:'Meu Inventário',formato:'backup-zip',versao:'0.6.14',schemaVersion:1,items:splitItems})},{name:root+'historico.json',data:JSON.stringify({schemaVersion:1,items:Object.fromEntries(items.map(i=>[i.id,{}]))})},{name:root+'configuracoes.json',data:JSON.stringify({schemaVersion:1,settings:data.settings,generalNotes:[],shopping:[],extra:{}})},...TYPES.map(t=>({name:root+path(t),data:sampleBytes(t),deflate:false}))];
 const candidate=await reconstructNativeBackupCandidate(await wrap(files));
 const recovered=JSON.parse(candidate.candidateJson);
 verify('split_exact_images',recovered.items.length===items.length&&recovered.items.every((i,n)=>i.image===items[n].image));
 const result=await checkCandidatePhotos(candidate.candidateJson,{decode});
 verify('split_zip_decode',result.uniquePhotos===4&&result.totalPixels===24&&result.browserDecoderUsed===nativeDecoder);
 verify('shared_photo',candidate.summary.photos===4&&recovered.items[0].image===recovered.items[4].image);
 verify('read_only_contract',direct.storageChanged===false&&single.storageChanged===false&&candidate.storageChanged===false&&direct.credentialsImported===false&&candidate.credentialsIncluded===false);
 return {status:'verified',checks,passed:Object.values(checks).filter(Boolean).length,total:Object.keys(checks).length,formats,nativeDecoderUsed:nativeDecoder,syntheticOnly:true,storageChanged:false};
}
