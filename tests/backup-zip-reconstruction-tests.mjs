// Synthetic-only regression test, using the stored-entry native writer.
import {previewNativeBackupZip,reconstructNativeBackupCandidate} from './backup-zip-content-preview.mjs';
const CRC06=(()=>{let t=new Uint32Array(256);for(let n=0;n<256;n++){let c=n;for(let k=0;k<8;k++)c=c&1?0xEDB88320^(c>>>1):c>>>1;t[n]=c>>>0}return t})();
function crc06(u){let c=0xFFFFFFFF;for(let i=0;i<u.length;i++)c=CRC06[(c^u[i])&255]^(c>>>8);return (c^0xFFFFFFFF)>>>0}
async function deflate06(){return null}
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

export async function runBackupReconstructionTests(){
const checks={},check=(k,v)=>checks[k]=v===true;
const png=Uint8Array.from(atob('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jR1sAAAAASUVORK5CYII='),c=>c.charCodeAt(0));
const photo='fotos/001_fixture.png',a={id:'fixture-a',productId:'fixture-p',name:'Fixture A',quantity:2,status:'Estoque',expiry:'2028-02',image:photo,custom:{keep:true}},b={...a,id:'fixture-b',status:'Finalizado',quantity:1};
const pr={app:'Meu Inventário',formato:'backup-zip',versao:'0.6.14',schemaVersion:1,items:[a,b]};
const hi={schemaVersion:1,items:{'fixture-a':{history:[{date:'2026-12-11',action:'Cadastro',extra:'kept'}],consumption:[{date:'2026-12-11',percent:100}]},'fixture-b':{history:[]}}};
const cf={schemaVersion:1,settings:{theme:'dark',customFamilies:['Fixture']},generalNotes:['fixture note'],shopping:['fixture list'],extra:{customLayout:{columns:2},unrecognizedField:[1,null,'fixture']}};
const j=JSON.stringify,entries=()=>[['LEIA-ME.txt','fixture'],['produtos.json',j(pr)],['historico.json',j(hi)],['configuracoes.json',j(cf)],[photo,png],['tokens.json','opaque synthetic test bytes']];
const build=async a=>new Uint8Array(await(await zip06(a.map(([name,data])=>({name:'backup/'+name,data,deflate:false})))).arrayBuffer());
const replace=(name,value)=>entries().map(([n,d])=>[n,n===name?value:d]);
const zip=await build(entries()),prior=zip.slice();
const result=await reconstructNativeBackupCandidate(zip),data=JSON.parse(result.candidateJson);
check('candidate_prepared_not_authorized',result.status==='candidate_prepared_in_memory'&&!result.restorationAuthorized&&!result.storageChanged);
check('photo_exact_bytes',data.items[0].image==='data:image/png;base64,'+btoa(String.fromCharCode(...png)));
check('shared_photo_preserved',data.items[0].image===data.items[1].image&&result.summary.photos===1);
check('history_preserved',j(data.items[0].history)===j(hi.items['fixture-a'].history));
check('consumption_preserved',j(data.items[0].consumption)===j(hi.items['fixture-a'].consumption));
check('empty_history_preserved',j(data.items[1].history)==='[]'&&!Object.hasOwn(data.items[1],'consumption'));
check('item_custom_fields_preserved',j(data.items[0].custom)===j(a.custom));
check('settings_preserved',j(data.settings)===j(cf.settings));
check('notes_shopping_preserved',j(data.generalNotes)===j(cf.generalNotes)&&j(data.shopping)===j(cf.shopping));
check('root_extensions_preserved',Object.entries(cf.extra).every(([k,v])=>j(data[k])===j(v)));
check('credential_file_not_imported',result.summary.credentialFilePresent&&!result.credentialsIncluded&&!result.credentialContentsValidated&&!result.candidateJson.includes('opaque synthetic'));
check('input_unchanged',zip.every((v,i)=>v===prior[i]));
check('stable_candidate_digest',result.candidateSha256===(await reconstructNativeBackupCandidate(zip)).candidateSha256&&/^[a-f0-9]{64}$/.test(result.candidateSha256));
check('preview_still_counts_only',!Object.hasOwn(await previewNativeBackupZip(zip),'candidateJson'));
check('image_decode_not_claimed',result.photoDecodeVerified===false);
async function reject(name,entries,reason){try{await reconstructNativeBackupCandidate(await build(entries));check(name,false)}catch(e){check(name,e.message===reason)}}
await reject('duplicate_json_key',replace('produtos.json',j(pr).replace('"quantity":2','"quantity":2,"quantity":3')),'backup_duplicate_json_key');
await reject('escaped_duplicate_key',replace('produtos.json',j(pr).replace('"quantity":2','"quantity":2,"quantit\\u0079":3')),'backup_duplicate_json_key');
await reject('nested_duplicate_key',replace('configuracoes.json',j(cf).replace('"columns":2','"columns":2,"columns":3')),'backup_duplicate_json_key');
await reject('unsafe_number',replace('produtos.json',j(pr).replace('"quantity":2','"quantity":9007199254740993')),'backup_number_review');
await reject('nonfinite_number',replace('configuracoes.json',j(cf).replace('"columns":2','"columns":1e999')),'backup_number_review');
await reject('missing_photo_still_held',entries().filter(([n])=>n!==photo),'backup_photo_missing');
await reject('reserved_extra_still_held',replace('configuracoes.json',j({...cf,extra:{items:[]}})),'backup_extra_conflict');
return {checks,passed:Object.values(checks).filter(Boolean).length,total:Object.keys(checks).length,realBackupAccessed:false,realStorageAccessed:false};
}
