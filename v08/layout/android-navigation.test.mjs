import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {runInNewContext,Script} from 'node:vm';
const code=await readFile(new URL('./android-navigation.js',import.meta.url),'utf8');
function fixture(){
 let confirmResult=true,confirmed=0,modal=null,popup=null;
 const main={scrollTop:0,scrollTo(x,y){this.scrollTop=y}};
 class Dialog{showModal(){this.open=true}close(){this.open=false}dispatchEvent(){return true}querySelector(){return null}}
 const ctx={view:'Início',filter:'',family:'',query:'',dedicatedQuery:'',listMode:'lotes',set06:null,localSessionHeld07:false,chatRemoteBusy07:false,localGate07:{checkCurrent:()=>({status:'current_matches'})},document:{body:{hasAttribute:()=>false},getElementById:()=>main,querySelectorAll:()=>modal?.open?[modal]:[],querySelector:()=>popup},HTMLDialogElement:Dialog,Event,window:{},cloudClear07(){},render(){},confirm(){confirmed++;return confirmResult},closeDlg(){modal.close()},close2(){modal.close()}};
 ctx.go=function(v,f='',fam=''){ctx.view=v;ctx.filter=f;ctx.family=fam;ctx.query='';main.scrollTop=0};
 ctx.openSet06=function(k){ctx.set06=k;main.scrollTop=0};ctx.closeSet06=function(){ctx.set06=null;main.scrollTop=0};
 runInNewContext(code,ctx);
 return {ctx,main,back:ctx.window.__inventoryAndroidBack,confirm:v=>confirmResult=v,confirmed:()=>confirmed,dialog(id){modal=new Dialog();modal.id=id;modal.isConnected=true;modal.showModal();return modal},popup(v){popup=v}};
}
test('back follows parent levels and never replays a trail of visited tabs',()=>{
 const f=fixture(),{ctx,back}=f;
 for(let i=0;i<20;i++)for(const tab of ['Produtos','Assistente','Alertas','Ajustes'])ctx.go(tab);
 ctx.openSet06('conta08');assert.equal(back(),'handled');assert.equal(ctx.set06,null);assert.equal(ctx.view,'Ajustes');
 assert.equal(back(),'handled');assert.equal(ctx.view,'Início');f.confirm(false);assert.equal(back(),'handled');f.confirm(true);assert.equal(back(),'exit');assert.equal(f.confirmed(),2);
});
test('leaving a settings section clears its route',()=>{
 const f=fixture();f.ctx.go('Ajustes');f.ctx.openSet06('conta08');f.ctx.go('Alertas');f.ctx.go('Ajustes');assert.equal(f.ctx.set06,null);
});
test('editing reached from alerts returns to product, alerts, home and only then exit',()=>{
 const f=fixture();f.ctx.go('Alertas');const d=f.dialog('dlg');let editing=true;
 d.querySelector=s=>s.startsWith('input')?(editing?{}:null):editing?{disabled:false,click(){editing=false}}:null;
 f.confirm(false);f.back();assert.equal(editing,true);f.confirm(true);f.back();assert.equal(editing,false);assert.equal(d.open,true);
 f.back();assert.equal(d.open,false);assert.equal(f.ctx.view,'Alertas');f.back();assert.equal(f.ctx.view,'Início');assert.equal(f.back(),'exit');
});
test('modal and popup close before navigating, editing asks confirmation',()=>{
 const f=fixture();f.ctx.go('Produtos');const d=f.dialog('dlg');d.querySelector=s=>s.startsWith('input')?{}:null;f.confirm(false);f.back();assert.equal(d.open,true);f.confirm(true);f.back();assert.equal(d.open,false);assert.equal(f.ctx.view,'Produtos');
 const pop={open:true};f.popup(pop);f.back();assert.equal(pop.open,false);f.popup(null);f.back();assert.equal(f.ctx.view,'Início');
});
test('pending writes prevent navigation and the settings arrow returns to parent',()=>{
 const f=fixture();f.ctx.go('Ajustes');f.ctx.openSet06('conta08');f.ctx.closeSet06();f.ctx.localSessionHeld07=true;assert.equal(f.back(),'handled');assert.equal(f.ctx.view,'Ajustes');f.ctx.localSessionHeld07=false;assert.equal(f.back(),'handled');assert.equal(f.ctx.view,'Início');
});
test('compact actions retain real handlers and the native back callback is local',async()=>{
 const root=new URL('../',import.meta.url);
 const auth=await readFile(new URL('auth/android/google-auth-ui.js',root),'utf8');
 const native=await readFile(new URL('android/prepare-native.mjs',root),'utf8');
 const local=await readFile(new URL('storage/android/local-storage-ui.js',root),'utf8');
 const update=await readFile(new URL('update/android/update-ui.js',root),'utf8');
 for(const js of [auth,local,update])new Script(js);
 assert.match(auth,/rows\['Sessão Google'\]\.append\(sign,logout\)/);
 assert.match(auth,/rows\['Autorização do Drive'\]\.append\(authorize\)/);
 assert.match(auth,/sign.onclick=\(\)=>run\('signIn'\)/);
 assert.match(auth,/refresh.onclick=\(\)=>run\('status'\)/);
 assert.match(local,/actionRow\(title,note,button\)/);
 assert.match(update,/row.append\(copy,find\)/);
 assert.match(native,/getOnBackPressedDispatcher\(\)\.addCallback/);
 assert.match(native,/"localhost".equals\(uri.getHost\(\)\)/);
});
