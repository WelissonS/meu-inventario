import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {runInNewContext} from 'node:vm';
import {webcrypto,createHash} from 'node:crypto';
import {automaticSyncAdmission,AUTO_POLICY} from './automatic-policy.mjs';
const source=await readFile(new URL('../storage/android/automatic-sync-ui.js',import.meta.url),'utf8');
const raw=n=>JSON.stringify({schemaVersion:1,items:[{id:'trial',quantity:n}]});
const hash=s=>createHash('sha256').update(s).digest('hex');
const shared=action=>({ok:true,testOnly:true,automaticSync:true,inventoryWritesEnabled:false,action});
function fixture(remote,initial=3){
 let now=1000000,local=raw(initial),base=local,tick,attempts=0,commits=0,acknowledgements=0,enabled=true,identity=true,dialog=false,hook=null;
 const nodes=new Map(),events=new Map();
 const main={querySelector:s=>nodes.get(s)||null,prepend:p=>nodes.set('#'+p.id,p)};
 const document={hidden:false,activeElement:null,querySelector:s=>s==='#main'?main:s==='dialog[open]'&&dialog?{}:nodes.get(s)||null,
 querySelectorAll:s=>s.split(',').map(k=>nodes.get(k)).filter(Boolean),createElement:()=>({setAttribute(){},style:{},textContent:''}),
 addEventListener:(e,fn)=>events.set(e,fn),removeEventListener(){}};
 const plugin={automaticTrialState:async()=>({ok:true,enabled,identityVerified:identity,driveVerified:identity,busy:false}),
 status:async()=>({identityVerified:identity}),automaticPairedTrial:async({expectedLocalHash})=>{
 attempts++;assert.equal(expectedLocalHash,hash(local));if(hook)hook();
 if(local===remote.raw){base=local;return shared('equal')}
 if(base===remote.raw){remote.raw=local;base=local;return {...shared('published'),verified:true}}
 if(base===local)return {...shared('receive_candidate'),raw:remote.raw,sha256:hash(remote.raw),bytes:Buffer.byteLength(remote.raw),itemCount:1,expectedLocalHash};
 return shared('conflict');
 },acknowledgeAutomaticReceive:async()=>{acknowledgements++;base=local;return {ok:true}}};
 const ctx={window:{__inventoryNativeBoot:{primaryStorage:'sqlite'},Capacitor:{Plugins:{InventoryGoogle:plugin}}},
 document,navigator:{onLine:true},localSessionHeld07:false,view:'Início',db:JSON.parse(local),
 localGate07:{checkCurrent:()=>({status:'current_matches'}),getConfirmedRaw:()=>local,commit:async candidate=>{commits++;local=JSON.stringify(candidate);return {saved:true}}},
 automaticSyncAdmission,AUTO_POLICY,crypto:webcrypto,TextEncoder,Date:class extends Date{static now(){return now}},setInterval:fn=>{tick=fn},addEventListener(){},hydrate04(){},render(){},holdLocalSave07(){throw Error('held')}};
 runInNewContext(source,ctx);
 return {ctx,step:async(ms=60000)=>{now+=ms;await tick()},edit:n=>{local=raw(n);ctx.db=JSON.parse(local)},draft:n=>{ctx.db=JSON.parse(raw(n))},setDialog:v=>dialog=v,setEnabled:v=>enabled=v,setIdentity:v=>identity=v,hook:fn=>hook=fn,
 stats:()=>({attempts,commits,acknowledgements,local,held:ctx.localSessionHeld07}),status:()=>nodes.get('#native-auto-home-status')?.textContent};
}
test('actual foreground scheduler sends and receives across two simulated installations',async()=>{
 const remote={raw:raw(3)},phone=fixture(remote),tablet=fixture(remote);
 await tablet.step(20000);phone.edit(5);await phone.step(20000);
 assert.equal(remote.raw,raw(5));assert.match(phone.status(),/enviadas/);
 await tablet.step(60000);assert.equal(tablet.stats().local,raw(5));assert.equal(tablet.stats().commits,1);
 assert.equal(tablet.stats().acknowledgements,1);assert.equal(tablet.ctx.db.items[0].quantity,5);assert.equal(tablet.stats().held,false);
 assert.match(tablet.status(),/recebida/);
});
test('actual scheduler holds unsaved drafts, offline, disabled, and conflicts',async()=>{
 const remote={raw:raw(3)},p=fixture(remote);
 p.draft(4);await p.step();assert.equal(p.stats().attempts,0);assert.match(p.status(),/diferentes do SQLite/);
 p.edit(4);p.ctx.navigator.onLine=false;await p.step();assert.equal(p.stats().attempts,0);
 p.ctx.navigator.onLine=true;p.setEnabled(false);await p.step();assert.equal(p.stats().attempts,0);
 p.setEnabled(true);remote.raw=raw(8);await p.step();assert.equal(p.stats().attempts,1);assert.match(p.status(),/conflitantes/);
 await p.step();assert.equal(p.stats().attempts,1);assert.equal(p.stats().commits,0);assert.equal(remote.raw,raw(8));
});
test('receiving never replaces a draft opened during the remote check',async()=>{
 const remote={raw:raw(3)},p=fixture(remote);remote.raw=raw(5);
 p.hook(()=>p.setDialog(true));await p.step();assert.equal(p.stats().commits,0);assert.equal(p.stats().local,raw(3));assert.match(p.status(),/adiado/);
});

test('scheduler synchronizes inventory browsing tabs without switching pages',async()=>{
 const remote={raw:raw(3)},phone=fixture(remote),tablet=fixture(remote);
 phone.ctx.view='Produtos';tablet.ctx.view='Alertas';
 phone.edit(9);await phone.step();assert.equal(remote.raw,raw(9));
 await tablet.step();assert.equal(tablet.stats().local,raw(9));assert.equal(tablet.ctx.view,'Alertas');
});
test('scheduler pauses in settings and assistant and resumes in inventory',async()=>{
 const remote={raw:raw(3)},p=fixture(remote);remote.raw=raw(8);
 for(const view of ['Ajustes','Assistente']){p.ctx.view=view;await p.step();assert.equal(p.stats().attempts,0)}
 p.ctx.view='Produtos';await p.step();assert.equal(p.stats().local,raw(8));
});
test('scheduler does not apply a receive after switching tabs in flight',async()=>{
 const remote={raw:raw(3)},p=fixture(remote);remote.raw=raw(8);
 p.ctx.view='Produtos';p.hook(()=>{p.ctx.view='Alertas'});await p.step();
 assert.equal(p.stats().commits,0);assert.equal(p.stats().local,raw(3));
});
