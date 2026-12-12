// Pure session tests using mock storage and lock manager only.
import {openProtectedLocalSession} from './local-protected-session.mjs';
export async function runProtectedSessionTests(){
 const checks={};const check=(k,v)=>checks[k]=v===true;
 const item={id:'fixture-a',productId:'fixture-p',name:'Fixture',quantity:1,status:'Estoque',expiry:'2028-02'};
 const data={schemaVersion:1,items:[item],settings:{theme:'dark'},generalNotes:[],shopping:[],custom:{keep:true}};
 const next={...data,items:[{...item,quantity:2}]},raw=JSON.stringify(data);
 function memory(initial=raw){let v=initial,n=0,fail=false;return {getItem(){return v},setItem(k,x){n++;if(fail)throw Error('quota');v=x},external(x){v=x},fail(){fail=true},count(){return n},raw(){return v}}}
 const lock={async request(name,o,cb){return cb({name,mode:'exclusive'})}};
 const make=(s,l=lock)=>openProtectedLocalSession(s,{locks:l,secureContext:true});
 let s=memory(),a=make(s);
 check('startup_is_read_only',a.state().startupStatus==='loaded'&&s.count()===0);
 let copy=a.getCommitted();copy.items[0].quantity=99;check('committed_copy_immutable',a.getCommitted().items[0].quantity===1);
 let p=a.stageEdit(next);check('edit_preview_no_write',p.status==='review_required'&&s.count()===0&&a.state().draft.kind==='edit');
 check('pending_draft_cannot_be_replaced',a.stageRestoreJson(raw).status==='draft_pending');
 check('wrong_ticket_held',(await a.confirm(p.preview.ticket+1)).status==='review_mismatch'&&s.count()===0);
 check('cancel_no_write',a.cancelDraft(p.preview.ticket).status==='draft_cancelled'&&s.count()===0&&a.state().draft===null);
 p=a.stageEdit(next);check('cancelled_ticket_invalid',(await a.confirm(p.preview.ticket-1)).status==='review_mismatch');
 check('confirmed_edit_committed',(await a.confirm(p.preview.ticket)).saved===true&&a.getCommitted().items[0].quantity===2&&s.count()===1&&a.state().draft===null);
 check('invalid_restore_preserves_state',a.stageRestoreJson('{bad').status==='invalid_candidate'&&s.count()===1);
 p=a.stageRestoreJson(raw);check('restore_preview_no_write',p.status==='review_required'&&p.preview.kind==='restore_json'&&s.count()===1);
 check('restore_confirmed',(await a.confirm(p.preview.ticket)).saved===true&&s.raw()===raw&&s.count()===2);
 check('unknown_field_preserved',a.getCommitted().custom.keep===true);
 s=memory();a=make(s);p=a.stageEdit(next);s.external(JSON.stringify({...data,settings:{theme:'light'}}));let r=await a.confirm(p.preview.ticket);
 check('conflict_holds_pending_draft',r.status==='storage_changed'&&s.count()===0&&a.exportPendingJson()===JSON.stringify(next));
 check('held_draft_not_discarded',a.cancelDraft(p.preview.ticket).status==='session_held'&&a.state().draft!==null);
 check('no_retry_after_conflict',(await a.confirm(p.preview.ticket)).status==='session_held'&&s.count()===0);
 s=memory();a=make(s);p=a.stageEdit(next);s.fail();r=await a.confirm(p.preview.ticket);
 check('failed_write_no_success',!r.saved&&!r.allowAutomaticBackup&&a.getCommitted().items[0].quantity===1&&a.state().draft!==null);
 s=memory(null);a=make(s);check('missing_requires_review',a.stageRestoreJson(raw).status==='session_held'&&s.count()===0&&a.getCommitted()===null);
 s=memory('{bad');a=make(s);check('corruption_held',a.stageEdit(data).status==='session_held'&&s.raw()==='{bad');
 s=memory();let release;const delayed={request(name,o,cb){return new Promise(resolve=>{release=()=>resolve(cb({name,mode:'exclusive'}))})}};a=make(s,delayed);p=a.stageEdit(next);let job=a.confirm(p.preview.ticket);
 check('busy_draft_protected',a.cancelDraft(p.preview.ticket).status==='session_busy'&&a.stageEdit(data).status==='session_busy'&&(await a.confirm(p.preview.ticket)).status==='session_busy');release();await job;
 check('async_success_clears_draft',a.state().draft===null&&s.count()===1);
 return {checks,passed:Object.values(checks).filter(Boolean).length,total:Object.keys(checks).length,realStorageAccessed:false,browserExecuted:false};
}
