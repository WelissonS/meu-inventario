// Synthetic-only test suite; file and fixture writes are simulated.
import {openSyntheticRestoreReview,RESTORE_FIXTURE_BASE,RESTORE_FIXTURE_NEXT} from './backup-restore-review-flow.mjs';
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


export async function runRestoreReviewTests(){
const checks={},check=(k,v)=>checks[k]=v===true;
const id='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const next=JSON.parse(RESTORE_FIXTURE_NEXT),item={...next.items[0],image:'fotos/001_fixture.png'};
const photoBytes=Uint8Array.from(atob(next.items[0].image.split(',')[1]),c=>c.charCodeAt(0));
const build=async(quantity=2)=>new Uint8Array(await(await zip06([
 {name:'backup/LEIA-ME.txt',data:'fixture'},
 {name:'backup/produtos.json',data:JSON.stringify({app:'Meu Inventário',formato:'backup-zip',versao:'0.6.14',schemaVersion:1,items:[{...item,quantity}]})},
 {name:'backup/historico.json',data:JSON.stringify({schemaVersion:1,items:{[item.id]:{}}})},
 {name:'backup/configuracoes.json',data:JSON.stringify({schemaVersion:1,settings:next.settings,generalNotes:[],shopping:[],extra:{}})},
 {name:'backup/fotos/001_fixture.png',data:photoBytes},
 {name:'backup/tokens.json',data:'opaque fixture only'}
])).arrayBuffer());
const zip=await build();
const decode=async()=>({width:1,height:1,close(){}});
function mem(initial=RESTORE_FIXTURE_BASE){let raw=initial,writes=0,conflict=false,lose=false,drop=false;return {async readRaw(){return raw},async compareAndSwapRaw(expected,replacement){writes++;if(conflict||raw!==expected)return false;if(!drop)raw=replacement;if(lose)throw Error('lost');return true},change(x){raw=x},conflict(){conflict=true},lose(){lose=true},drop(){drop=true},stats(){return {raw,writes}}}}
const make=(s,d=decode)=>openSyntheticRestoreReview(s,{decode:d});
const file=p=>new File([p.copy],p.fileName,{type:'application/json'});
let s=mem(),f=make(s),p=await f.prepare(zip,id);
check('integrated_prepare_no_write',p.status==='protective_copy_required'&&p.summary.photos===1&&s.stats().writes===0&&!p.browserDecoderUsed&&!p.productionRestoreAuthorized);
check('exact_protective_copy',await p.copy.text()===RESTORE_FIXTURE_BASE);
check('confirm_before_backup_held',(await f.confirm(p.ticket,true)).status==='review_held'&&s.stats().writes===0);
check('incorrect_ticket_held',(await f.verifyFile({...p.ticket,id:'wrong'},file(p))).status==='review_held');
check('incorrect_file_held',(await f.verifyFile(p.ticket,new File(['wrong'],'wrong.json'))).status==='protective_file_review');
check('file_verification',(await f.verifyFile(p.ticket,file(p))).status==='manual_confirmation_required'&&s.stats().writes===0);
check('explicit_confirmation_required',(await f.confirm(p.ticket,false)).status==='review_held'&&s.stats().writes===0);
let r=await f.confirm(p.ticket,true);
check('restored_exact_readback',r.status==='fixture_restored_verified'&&s.stats().raw===RESTORE_FIXTURE_NEXT&&s.stats().writes===1&&!r.productionRestoreAuthorized&&!r.credentialsImported);
check('repeat_held',(await f.confirm(p.ticket,true)).status==='review_held'&&s.stats().writes===1);
check('post_attempt_cancel_held',(await f.cancel()).status==='attempted_review_preserved');
s=mem();f=make(s);p=await f.prepare(zip,id);await f.verifyFile(p.ticket,file(p));s.change(RESTORE_FIXTURE_NEXT);
check('baseline_change_held',(await f.confirm(p.ticket,true)).status==='current_inventory_changed'&&s.stats().writes===0);
s=mem();f=make(s);p=await f.prepare(zip,id);await f.verifyFile(p.ticket,file(p));s.conflict();
check('atomic_conflict_held',(await f.confirm(p.ticket,true)).status==='fixture_write_unconfirmed'&&s.stats().raw===RESTORE_FIXTURE_BASE);
check('no_retry_after_conflict',(await f.confirm(p.ticket,true)).status==='review_held'&&s.stats().writes===1);
s=mem();f=make(s);p=await f.prepare(zip,id);await f.verifyFile(p.ticket,file(p));s.lose();
check('lost_response_not_confirmed',(await f.confirm(p.ticket,true)).status==='fixture_write_unconfirmed'&&s.stats().raw===RESTORE_FIXTURE_NEXT);
s=mem();f=make(s);p=await f.prepare(zip,id);await f.verifyFile(p.ticket,file(p));s.drop();
check('readback_mismatch_held',(await f.confirm(p.ticket,true)).status==='fixture_readback_unconfirmed'&&s.stats().writes===1);
s=mem();f=make(s);p=await f.prepare(zip,id);await f.cancel();check('cancel_no_write',(await f.confirm(p.ticket,true)).status==='review_held'&&s.stats().writes===0);
s=mem();f=make(s,async()=>{throw Error('decode_failed')});check('photo_failure_held',(await f.prepare(zip,id)).status==='review_unconfirmed'&&s.stats().writes===0);
s=mem();f=make(s);check('foreign_candidate_held',(await f.prepare(await build(3),id)).status==='fixture_scope_held'&&s.stats().writes===0);
s=mem('not fixture');f=make(s);check('foreign_storage_held',(await f.prepare(zip,id)).status==='fixture_scope_held'&&s.stats().writes===0);
return {checks,passed:Object.values(checks).filter(Boolean).length,total:Object.keys(checks).length,realBrowserUsed:false,realInventoryAccessed:false};
}
