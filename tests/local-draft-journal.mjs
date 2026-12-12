// Synthetic-only recovery journal contract. No storage adapter or automatic replay.
// Adapter must implement atomic compareAndSwap(expected, replacement), and confirm durability.
// Never place tokens, credentials or real inventory in this experimental journal.
import {inspectLegacyStartup} from './local-startup-preflight.mjs';
const FORMAT='local-draft-journal-fixture-v1';
const MAX_BYTES=65536;
const uuid=s=>typeof s==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(s);
const hex=s=>typeof s==='string'&&/^[0-9a-f]{64}$/.test(s);
const exact=(x,keys)=>x&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).length===keys.length&&keys.every(k=>Object.hasOwn(x,k));
const clone=x=>JSON.parse(JSON.stringify(x));
const hash=async s=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s))),b=>b.toString(16).padStart(2,'0')).join('');
const out=(status,extra={})=>({status,automaticReplay:false,inventoryWriteAttempted:false,...extra});
function fixture(raw){
 if(typeof raw!=='string'||new TextEncoder().encode(raw).length>MAX_BYTES)return false;
 const x=inspectLegacyStartup({getItem(){return raw}});
 if(x.status!=='loaded')return false;
 const d=x.data;
 return exact(d,['schemaVersion','items','settings','generalNotes','shopping'])&&exact(d.settings,['theme'])&&['dark','light'].includes(d.settings.theme)&&d.generalNotes.length===0&&d.shopping.length===0&&d.items.length<=10&&d.items.every(i=>exact(i,['id','productId','name','quantity','status','expiry'])&&/^fixture-[a-z0-9-]{1,32}$/.test(i.id)&&/^fixture-[a-z0-9-]{1,32}$/.test(i.productId)&&/^Fixture [A-Z]$/.test(i.name)&&i.quantity<=100);
}
async function valid(r){
 if(!exact(r,['format','id','phase','kind','baseHash','candidateHash','candidate','revision'])||r.format!==FORMAT||!uuid(r.id)||!['prepared','uncertain','confirmed'].includes(r.phase)||!['edit','restore_json'].includes(r.kind)||!hex(r.baseHash)||!hex(r.candidateHash)||!fixture(r.candidate)||!Number.isSafeInteger(r.revision)||r.revision!==({prepared:1,uncertain:2,confirmed:3})[r.phase])return false;
 return await hash(r.candidate)===r.candidateHash;
}
export async function prepareJournal(baseRaw,candidateRaw,id,kind){
 if(!fixture(baseRaw)||!fixture(candidateRaw)||!uuid(id)||!['edit','restore_json'].includes(kind))return out('invalid_fixture');
 const record={format:FORMAT,id,phase:'prepared',kind,baseHash:await hash(baseRaw),candidateHash:await hash(candidateRaw),candidate:candidateRaw,revision:1};
 if(record.baseHash===record.candidateHash)return out('no_change');
 return out('prepared',{record});
}
export async function inspectJournal(record,currentRaw){
 if(record===null)return out('no_pending_record');
 if(!await valid(record))return out('journal_invalid_preserve');
 if(!fixture(currentRaw))return out('inventory_unavailable_preserve',{record:clone(record)});
 const currentHash=await hash(currentRaw);
 if(currentHash===record.candidateHash)return out('candidate_present_review',{record:clone(record)});
 if(currentHash!==record.baseHash)return out('baseline_conflict_preserve',{record:clone(record)});
 if(record.phase==='prepared')return out('draft_recovered_review',{record:clone(record)});
 return out('uncertain_or_regressed_preserve',{record:clone(record)});
}
// State transitions return a new record; they do not perform a write or remove data.
export async function nextJournal(record,action,currentRaw){
 if(!await valid(record))return out('journal_invalid_preserve');
 const state=await inspectJournal(record,currentRaw);
 if(action==='mark_uncertain'&&record.phase==='prepared'&&state.status==='draft_recovered_review')return out('uncertain',{record:{...clone(record),phase:'uncertain',revision:2}});
 if(action==='mark_confirmed'&&record.phase==='uncertain'&&state.status==='candidate_present_review')return out('confirmed',{record:{...clone(record),phase:'confirmed',revision:3}});
 return out('transition_held');
}
