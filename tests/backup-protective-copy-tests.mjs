// Synthetic-only local backup regression checks.
import {prepareProtectiveCopy,verifyProtectiveCopy,verifySelectedProtectiveFile} from './backup-protective-copy.mjs';
export async function runProtectiveCopyTests(){
const checks={},check=(k,v)=>checks[k]=v===true;
const id='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const item={id:'fixture-a',productId:'fixture-p',name:'Fixture A',quantity:1,status:'Estoque',expiry:'2028-02',custom:{keep:true},history:[{date:'2026-12-11',action:'Cadastro'}]};
const prior={schemaVersion:1,items:[item],settings:{theme:'dark',customFamilies:['Fictício']},generalNotes:['nota'],shopping:[],layout:{cols:2}};
const current=JSON.stringify(prior,null,2),candidate=JSON.stringify({...prior,items:[{...item,quantity:2}]});
let p=await prepareProtectiveCopy(current,candidate,id);
check('explicit_preparation_no_write',p.status==='protective_copy_prepared'&&!p.restorationAuthorized&&!p.inventoryChanged&&!p.physicalPersistenceVerified);
check('exact_raw_snapshot',await p.copy.text()===current&&p.copy.type==='application/json');
check('unique_name_bound_to_review',p.fileName==='Meu_Inventario_antes_'+id+'.json');
check('ticket_frozen',Object.isFrozen(p.ticket)&&p.ticket.currentGroups===1&&p.ticket.candidateGroups===1);
const bytes=new Uint8Array(await p.copy.arrayBuffer());
let v=await verifyProtectiveCopy(p.ticket,bytes,current,candidate);
check('exact_copy_verified',v.status==='protective_copy_bytes_verified'&&v.backupContentVerified&&v.manualReviewRequired&&!v.restorationAuthorized&&!v.physicalPersistenceVerified);
const change=bytes.slice();change[change.length-2]^=1;
check('same_size_corruption_rejected',(await verifyProtectiveCopy(p.ticket,change,current,candidate)).status==='protective_copy_mismatch');
check('truncated_rejected',(await verifyProtectiveCopy(p.ticket,bytes.slice(0,-1),current,candidate)).status==='protective_copy_size_mismatch');
check('current_changed_rejected',(await verifyProtectiveCopy(p.ticket,bytes,JSON.stringify(prior),candidate)).status==='current_inventory_changed');
check('candidate_changed_rejected',(await verifyProtectiveCopy(p.ticket,bytes,current,JSON.stringify({...prior,settings:{theme:'light'}}))).status==='restore_candidate_changed');
check('missing_current_not_empty',(await prepareProtectiveCopy(null,candidate,id)).status==='current_inventory_review');
check('corrupt_current_held',(await prepareProtectiveCopy('{bad',candidate,id)).status==='current_inventory_review');
check('invalid_candidate_held',(await prepareProtectiveCopy(current,'{}',id)).status==='restore_candidate_review');
check('invalid_id_held',(await prepareProtectiveCopy(current,candidate,'bad')).status==='review_id_invalid');
check('unchanged_not_needed',(await prepareProtectiveCopy(current,current,id)).status==='no_change');
check('tampered_ticket_held',(await verifyProtectiveCopy({...p.ticket,candidateSha256:'0'.repeat(64)},bytes,current,candidate)).status==='restore_candidate_changed');
check('tampered_counts_held',(await verifyProtectiveCopy({...p.ticket,currentGroups:5},bytes,current,candidate)).status==='current_inventory_changed');
check('extra_ticket_field_held',(await verifyProtectiveCopy({...p.ticket,authorization:true},bytes,current,candidate)).status==='review_ticket_invalid');
check('oversize_held',(await prepareProtectiveCopy(current+' '.repeat(8*1024*1024),candidate,id)).status==='current_inventory_review');
check('no_credential_access',p.credentialsAccessed===false&&v.credentialsAccessed===false);
check('blob_not_file',(await verifySelectedProtectiveFile(p.ticket,p.copy,current,candidate)).status==='protective_file_review');
if(typeof File==='function'){
 const f=new File([bytes],p.fileName,{type:'application/json'});
 check('file_interface_verified',(await verifySelectedProtectiveFile(p.ticket,f,current,candidate)).status==='protective_copy_bytes_verified');
}
return {checks,passed:Object.values(checks).filter(Boolean).length,total:Object.keys(checks).length,realFilePickerUsed:false,realInventoryAccessed:false};
}
