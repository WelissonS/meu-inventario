import {inspectLegacyJsonBackup} from './backup-legacy-json-preview.mjs';
// Native zip06 writer copied from index.html blob 7da366ff50154058fb36ef4d10808a65af1fac6c for synthetic regression only.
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

export async function runLegacyJsonPreviewTests(){
const checks={},check=(k,v)=>checks[k]=v===true,enc=new TextEncoder();
const png='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR4nGNgaHAAAAFEAMERbpc7AAAAAElFTkSuQmCC';
const item={id:'fixture-a',productId:'fixture-p',name:'Produto fictício',quantity:2,status:'Estoque',expiry:'2028-02',image:png,history:[{type:'synthetic'}],consumption:[{value:50}],custom:{x:1}};
const db={schemaVersion:1,items:[item,{...item,id:'fixture-b',quantity:1,status:'Finalizado'}],settings:{theme:'dark'},generalNotes:[{text:'Nota fictícia'}],shopping:[],date:'2026-12-11',customRoot:{keep:true}};
const raw=JSON.stringify(db,null,2),bytes=enc.encode(raw),decode=async()=>({width:1,height:1,close(){}});
const inspect=(b,format='json')=>inspectLegacyJsonBackup(b,{format,decode});
async function held(k,b,code,format='json'){try{await inspect(b,format);check(k,false)}catch(e){check(k,e.message===code)}}
const zip=async(files)=>new Uint8Array(await(await zip06(files)).arrayBuffer());
let r=await inspect(bytes);
check('direct_exact_bytes',r.candidateJson===raw&&r.candidateBytes===bytes.length&&r.layout==='legacy_json');
check('counts_and_shared_photo',r.summary.groups===2&&r.summary.products===1&&r.summary.activeUnits===2&&r.summary.archivedUnits===1&&r.summary.photos===1);
check('unknown_fields_preserved',JSON.parse(r.candidateJson).customRoot.keep&&JSON.parse(r.candidateJson).items[0].custom.x===1);
check('no_writes_or_credentials',r.storageChanged===false&&r.credentialsImported===false&&r.restorationAuthorized===false);
const name='inventario-backup-2026-12-11.json';
const stored=await zip([{name,data:raw,deflate:false}]);
let z=await inspect(stored,'zip');
check('single_stored_zip',z.layout==='legacy_single_json_zip'&&z.candidateJson===raw&&z.candidateSha256===r.candidateSha256);
const compressed=await zip([{name:'arquivo/'+name,data:raw}]);
z=await inspect(compressed,'zip');
check('single_deflated_nested_zip',z.candidateJson===raw&&z.candidateSha256===r.candidateSha256&&new DataView(compressed.buffer).getUint16(8,true)===8);
await held('multiple_json_held',await zip([{name,data:raw},{name:'other.json',data:raw}]),'backup_legacy_zip_layout_review','zip');
await held('unexpected_filename_held',await zip([{name:'anything.json',data:raw}]),'backup_legacy_zip_layout_review','zip');
await held('token_file_held',await zip([{name,data:raw},{name:'tokens.json',data:'{}'}]),'backup_legacy_zip_layout_review','zip');
await held('duplicate_keys',enc.encode('{"schemaVersion":1,"items":[],"items":[]}'),'backup_duplicate_json_key');
await held('unsafe_key',enc.encode('{"schemaVersion":1,"items":[],"__proto__":{}}'),'backup_unsafe_key');
await held('unknown_schema',enc.encode(JSON.stringify({...db,schemaVersion:2})),'backup_legacy_structure_review');
await held('credential_fields',enc.encode(JSON.stringify({...db,extra:{apiKey:'synthetic-placeholder'}})),'backup_credential_field_review');
await held('unsafe_quantity',enc.encode(JSON.stringify({...db,items:[{...item,quantity:9007199254740992}]})),'backup_number_review');
await held('external_image',enc.encode(JSON.stringify({...db,items:[{...item,image:'https://invalid.example/image.png'}]})),'photo_data_url_review');
await held('invalid_history',enc.encode(JSON.stringify({...db,items:[{...item,history:'invalid'}]})),'backup_history_entry_review');
const minimal='{"schemaVersion":1,"items":[]}';r=await inspect(enc.encode(minimal));check('no_silent_defaults',r.candidateJson===minimal&&!Object.hasOwn(JSON.parse(r.candidateJson),'settings'));
const broken=stored.slice();broken[30+enc.encode(name).length]^=1;await held('crc_corruption',broken,'zip_crc_or_size_mismatch','zip');
await held('invalid_utf8',Uint8Array.of(255,254),'backup_json_invalid');
await held('format_explicit',bytes,'backup_format_review','auto');
return {checks,passed:Object.values(checks).filter(Boolean).length,total:Object.keys(checks).length,realBrowserUsed:false,productionTouched:false};
}
