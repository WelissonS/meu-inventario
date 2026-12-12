// Development-only startup preflight. Does not write, clear, repair or migrate storage.
// The caller must hold all saves on any status other than "loaded".
// A missing key is not permission to initialize: require a separate explicit decision.
export const LEGACY_KEY='meu-inventario-v01';
const object=x=>!!x&&typeof x==='object'&&!Array.isArray(x);
const statuses=new Set(['Estoque','Em uso','Para doação','Para descarte','Finalizado','Doado','Descartado']);
const text=x=>typeof x==='string'&&x.trim().length>0;
function validExpiry(v){
 if(v===undefined||v===null||v==='')return true;
 if(typeof v!=='string'||!/^\d{4}-(0[1-9]|1[0-2])(-\d{2})?$/.test(v))return false;
 if(v.length===7)return true;
 const [y,m,d]=v.split('-').map(Number);
 const days=[31,y%4===0&&(y%100!==0||y%400===0)?29:28,31,30,31,30,31,31,30,31,30,31];
 return d>=1&&d<=days[m-1];
}
const held=status=>({status,allowExistingData:false,requiresReview:true,storageChanged:false});
export function inspectLegacyStartup(storage){
 let raw;
 try{raw=storage.getItem(LEGACY_KEY)}catch{return held('storage_unavailable')}
 if(raw===null)return held('missing_requires_review');
 if(typeof raw!=='string')return held('invalid_storage_value');
 let data;
 try{data=JSON.parse(raw)}catch{return held('unreadable_json')}
 if(!object(data))return held('invalid_structure');
 if(data.schemaVersion!==1)return held('unsupported_schema');
 if(!Array.isArray(data.items))return held('invalid_structure');
 const seen=new Set();
 for(const item of data.items){
  if(!object(item)||!text(item.id)||!text(item.productId)||!text(item.name)||!Number.isSafeInteger(item.quantity)||item.quantity<1||!statuses.has(item.status)||!validExpiry(item.expiry))return held('invalid_item');
  if(seen.has(item.id))return held('duplicate_item_id');
  seen.add(item.id);
 }
 // Only check optional containers if present. Preserve every unknown field.
 if(('settings' in data&&!object(data.settings))||('generalNotes' in data&&!Array.isArray(data.generalNotes))||('shopping' in data&&!Array.isArray(data.shopping)))return held('invalid_structure');
 return {status:'loaded',allowExistingData:true,requiresReview:false,storageChanged:false,data};
}
