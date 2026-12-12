import {inspectConservativeBackup} from './backup-conservative-preview.mjs';
import {sampleUrl} from './backup-photo-format-samples.mjs';
import {variantUrl} from './backup-photo-variant-samples.mjs';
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



export async function runConservativeBackupTests(){
const checks={},check=(k,v)=>checks[k]=v===true,enc=new TextEncoder();
const bytes=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0));
const hash=async b=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',b)),x=>x.toString(16).padStart(2,'0')).join('');
const db=images=>({schemaVersion:1,items:images.map((image,i)=>({id:'fixture-'+i,productId:'product-'+i,name:'Produto fictício',quantity:1,status:'Estoque',expiry:'',image,history:[{type:'synthetic'}]})),settings:{theme:'dark'},generalNotes:[],shopping:[],customRoot:{keep:true}});
const wrap=async files=>new Uint8Array(await(await zip06(files)).arrayBuffer());
async function input(format,data,{tokens=false}={}){
 const raw=JSON.stringify(data,null,2);
 if(format==='json')return enc.encode(raw);
 if(format==='single-json-zip')return wrap([{name:'inventario-backup-2026-12-11.json',data:raw}]);
 const root='Meu_Inventario_backup_fixture/',photos=new Map(),items=[],hist={};
 for(const item of data.items){
  const x={...item};delete x.history;hist[x.id]={history:item.history};
  if(x.image){const m=/^data:image\/([^;]+);base64,(.+)$/.exec(x.image);const ext=m[1]==='jpeg'?'jpg':m[1];if(!photos.has(x.image))photos.set(x.image,{name:'fotos/'+photos.size+'.'+ext,data:bytes(m[2])});x.image=photos.get(x.image).name}
  items.push(x)
 }
 const files=[{name:root+'LEIA-ME.txt',data:'Fictício'},{name:root+'produtos.json',data:JSON.stringify({app:'Meu Inventário',formato:'backup-zip',versao:'0.6.14',schemaVersion:1,items})},{name:root+'historico.json',data:JSON.stringify({schemaVersion:1,items:hist})},{name:root+'configuracoes.json',data:JSON.stringify({schemaVersion:1,settings:data.settings,generalNotes:[],shopping:[],extra:{customRoot:data.customRoot}})},...Array.from(photos.values(),f=>({name:root+f.name,data:f.data,deflate:false}))];
 if(tokens)files.push({name:root+'tokens.json',data:'opaque synthetic placeholder'});
 return wrap(files)
}
let calls=0,closed=0;
const decode=(w=3,h=2)=>async()=>{calls++;return {width:w,height:h,close(){closed++}}};
const layouts=['json','single-json-zip','split-zip'];
for(const format of layouts){
 const original=db(['png','jpeg','gif','webp'].map(sampleUrl).concat(sampleUrl('png')));
 const b=await input(format,original),before=await hash(b),c=calls;
 const r=await inspectConservativeBackup(b,{format,decode:decode()});
 const recovered=JSON.parse(r.candidateJson);
 check(format+'_static',r.status==='conservative_candidate_prepared_in_memory'&&r.summary.photos===4&&r.summary.groups===5&&recovered.items.every((i,n)=>i.image===original.items[n].image&&i.history[0].type==='synthetic')&&recovered.customRoot.keep&&calls-c===4);
 check(format+'_unchanged',await hash(b)===before&&r.storageChanged===false&&r.restorationAuthorized===false&&r.credentialsImported===false&&r.photoDecodeVerified===false);
 const large=await input(format,db([variantUrl('large_png'),variantUrl('large_png')]));
 const lr=await inspectConservativeBackup(large,{format,decode:decode(1600,1200)});
 check(format+'_large',lr.summary.photos===1&&JSON.parse(lr.candidateJson).items.every(i=>i.image===variantUrl('large_png')));
 for(const key of ['rotated_jpeg','animated_gif','animated_webp','animated_png']){
  const blocked=await input(format,db([sampleUrl('png'),variantUrl(key)])),h=await hash(blocked),c=calls;
  try{await inspectConservativeBackup(blocked,{format,decode:decode()});check(format+'_'+key,false)}catch(e){check(format+'_'+key,e.message===(key==='rotated_jpeg'?'photo_orientation_review':'photo_animation_review')&&calls===c&&await hash(blocked)===h)}
 }
 const secret=db([sampleUrl('png')]);secret.customRoot={apiKey:'synthetic-only'};
 const sb=await input(format,secret),c2=calls;
 try{await inspectConservativeBackup(sb,{format,decode:decode()});check(format+'_credential_hold',false)}catch(e){check(format+'_credential_hold',e.message==='backup_credential_field_review'&&calls===c2)}
}
const tok=await inspectConservativeBackup(await input('split-zip',db([sampleUrl('png')]),{tokens:true}),{format:'split-zip',decode:decode()});
check('opaque_token_file_not_imported',tok.credentialFilePresent&&!tok.candidateJson.includes('opaque synthetic placeholder')&&!tok.credentialsImported);
try{await inspectConservativeBackup(await input('json',db([sampleUrl('png')])),{format:'auto',decode:decode()});check('explicit_layout',false)}catch(e){check('explicit_layout',e.message==='backup_format_review')}
check('all_decoders_closed',calls===closed);
return {checks,passed:Object.values(checks).filter(Boolean).length,total:Object.keys(checks).length,decoderCalls:calls,closed,realBrowserUsed:false};
}
