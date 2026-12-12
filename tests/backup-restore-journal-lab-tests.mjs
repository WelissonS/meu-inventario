import {journalControls,deriveJournalView} from './backup-restore-journal-lab.mjs';
export function runJournalLabTests(){
const checks={},check=(k,v)=>checks[k]=v===true;
const j={id:'fixture',currentSha256:'base',candidateSha256:'next',revision:1};
const p={status:'prepared',quantity:1,journal:j};
const state=(phase,other={})=>journalControls({phase,busy:false,capable:true,closed:false,held:false,...other});
const enabled=x=>Object.entries(x).filter(([k,v])=>v).map(([k])=>k).join(',');
check('missing',deriveJournalView({status:'missing'})==='missing'&&enabled(state('missing'))==='inspect,initialize');
check('ready',deriveJournalView({status:'ready',quantity:1,journal:null})==='ready'&&enabled(state('ready'))==='inspect,prepare');
check('reopen_requires_recover',deriveJournalView(p,null)==='recoverable'&&enabled(state('recoverable'))==='inspect,recover');
check('wrong_ticket_recover',deriveJournalView(p,{...j,id:'other'},true)==='recoverable');
check('matching_prepared',deriveJournalView(p,j)==='prepared'&&enabled(state('prepared'))==='inspect,download,file');
check('verified',deriveJournalView(p,j,true)==='file_verified'&&enabled(state('file_verified'))==='inspect,file,confirm');
check('interrupted',deriveJournalView({status:'attempt_started',quantity:1,journal:{...j,revision:2}},j,true)==='interrupted'&&enabled(state('interrupted'))==='inspect');
check('complete',deriveJournalView({status:'confirmed',quantity:2,journal:{...j,revision:3}})==='complete'&&enabled(state('complete'))==='inspect');
check('inconsistent',deriveJournalView({...p,quantity:2},j,true)==='held'&&enabled(state('held'))==='inspect');
check('wrong_revision',deriveJournalView({...p,journal:{...j,revision:3}},j,true)==='held');
check('busy',enabled(state('file_verified',{busy:true}))==='');
check('closed',enabled(state('file_verified',{closed:true}))==='');
check('held_latch',enabled(state('file_verified',{held:true}))==='inspect');
check('unsupported',enabled(state('file_verified',{capable:false}))==='inspect');
return {checks,passed:Object.values(checks).filter(Boolean).length,total:Object.keys(checks).length,realBrowserUsed:false};
}
