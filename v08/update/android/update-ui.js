// Personal update UI. Never receives the GitHub credential or an arbitrary APK URL.
(()=>{
 const plugin=()=>window.Capacitor?.Plugins?.InventoryUpdate;
 let busy=false,offer=null,lastCheck=0,ready=false,notice=null,lastMessage='Canal privado · GitHub',dismissedVersion=null;
 const message=t=>{lastMessage=t;if(notice?.isConnected)notice.textContent=t};
 const checkedAt=()=>new Date().toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit'});
 function safe(){
  try{return !document.hidden&&!document.querySelector('dialog[open]')&&!localSessionHeld07&&
    !document.activeElement?.matches?.('input,textarea,select,[contenteditable=true]')&&
    window.__inventoryNativeBoot?.primaryStorage==='sqlite'&&localGate07.checkCurrent().status==='current_matches'&&
    JSON.stringify(db)===JSON.stringify(JSON.parse(localGate07.getConfirmedRaw()))}catch{return false}
 }
 function present(){
  if(!offer||dismissedVersion===offer.versionCode||!safe()||document.querySelector('#native-update-prompt'))return;
  const dlg=document.createElement('dialog');dlg.id='native-update-prompt';dlg.setAttribute('aria-labelledby','native-update-title');
  dlg.style.cssText='position:fixed;inset:0;margin:0;border:0;border-radius:0;width:100%;height:100%;max-width:none;max-height:none;box-sizing:border-box;padding:0;background:#141815;color:#f0f4f1;overflow:auto;';
  const page=document.createElement('div');page.style.cssText='box-sizing:border-box;min-height:100%;max-width:600px;margin:auto;padding:calc(32px + env(safe-area-inset-top,0px)) 24px calc(24px + env(safe-area-inset-bottom,0px));display:flex;flex-direction:column;gap:20px;';
  const brand=document.createElement('p');brand.textContent='MEU INVENTÁRIO';brand.style.cssText='font-size:14px;font-weight:800;letter-spacing:2px;color:#8bdaa9;margin:0;';
  const mark=document.createElement('div');mark.textContent='↓';mark.setAttribute('aria-hidden','true');mark.style.cssText='display:grid;place-items:center;background:#173b29;color:#a3e4bc;width:64px;height:64px;border-radius:20px;font-size:42px;font-weight:bold;';
  const space=document.createElement('div');space.style.flex='1';
  const title=document.createElement('h3');title.id='native-update-title';title.textContent='Nova atualização disponível';title.style.cssText='font-size:28px;line-height:1.2;margin:0;';
  const version=document.createElement('p');version.textContent='Versão '+offer.versionName+' · '+(offer.bytes/1048576).toFixed(2)+' MB';version.style.cssText='color:#b7c8bd;margin:0;';
  const label=document.createElement('h4');label.textContent='O que há de novo';label.style.margin='0';
  const notes=document.createElement('ul');notes.style.cssText='margin:0;padding-left:22px;line-height:1.65;';for(const n of offer.notes||[]){const li=document.createElement('li');li.textContent=n;notes.append(li)}
  const progress=document.createElement('progress');progress.max=100;progress.value=0;progress.hidden=true;progress.style.cssText='width:100%;height:12px;accent-color:#32a66b;';
  const status=document.createElement('p');status.setAttribute('role','status');status.textContent=ready?'Download concluído e APK conferido.':'Deseja atualizar agora?';status.style.cssText='margin:0;line-height:1.5;color:#d3dfd6;';
  const later=document.createElement('button');later.type='button';later.textContent='Mais tarde';
  const action=document.createElement('button');action.type='button';action.className='primary';action.textContent=ready?'Instalar':'Atualizar agora';
  const buttons=document.createElement('div');buttons.style.cssText='display:flex;flex-direction:column;gap:12px;';
  action.style.cssText='width:100%;min-height:52px;background:#207c49;color:white;font-weight:700;border:0;border-radius:12px;';
  later.style.cssText='width:100%;min-height:48px;background:transparent;color:#d5e5d9;border:1px solid #415348;border-radius:12px;';
  buttons.append(action,later);
  let working=false;
  const close=()=>{dismissedVersion=offer?.versionCode;dlg.close();dlg.remove()};
  later.onclick=()=>{if(!working)close()};
  dlg.addEventListener('cancel',e=>{e.preventDefault();if(!working)close()});
  action.onclick=async()=>{
   if(working||busy)return;
   working=busy=true;action.disabled=later.disabled=true;
   let timer;
   try{
    const p=plugin();
    if(ready){
     if(localSessionHeld07||localGate07.checkCurrent().status!=='current_matches'||
       JSON.stringify(db)!==JSON.stringify(JSON.parse(localGate07.getConfirmedRaw())))throw Error('local_pending');
     const sync=await window.Capacitor.Plugins.InventoryGoogle.automaticTrialState();
     if(sync?.ok!==true||sync.busy!==false){status.textContent='Aguarde a sincronização concluir e tente novamente.';return}
     const r=await p.install();
     if(r?.ok!==true)throw Error('install_unconfirmed');
     status.textContent=r.action==='permission_required'?'Autorize a instalação no Android. Depois, volte e toque em Instalar.':'Confirme a instalação no Android. Ao concluir, toque em Abrir se o aplicativo não reabrir sozinho.';
    }else{
     status.textContent='Baixando atualização…';progress.hidden=false;
     timer=setInterval(async()=>{try{const r=await p.progress();if(working&&!ready&&r.total>0){const pct=Math.min(100,Math.floor(100*r.bytes/r.total));progress.value=pct;status.textContent=pct===100?'Conferindo a assinatura do APK…':'Baixando atualização… '+pct+'%'}}catch{}},300);
     const r=await p.download();if(r?.ok!==true||r.ready!==true)throw Error('download_unconfirmed');
     ready=true;progress.value=100;status.textContent='Download concluído e APK conferido.';action.textContent='Instalar';
    }
   }catch{status.textContent='Não foi possível concluir a atualização. Tente novamente.'}
   finally{clearInterval(timer);working=busy=false;action.disabled=later.disabled=false}
  };
  if(ready){progress.hidden=false;progress.value=100}
  page.append(brand,mark,title,version,label,notes,space,progress,status,buttons);dlg.append(page);document.body.append(dlg);dlg.showModal();
 }
 function accept(r){
  if(r?.ok!==true)throw Error('check_unconfirmed');
  if(r.action==='unconfigured'){offer=null;message('Canal privado ainda não configurado.');return}
  if(r.action==='current'){offer=null;message('Aplicativo atualizado. Verificado às '+checkedAt()+'.');return}
  if(!['offer','ready'].includes(r.action))throw Error('check_unconfirmed');
  offer=r;ready=r.action==='ready';message('Nova versão '+r.versionName+' disponível.');
  present();
 }
 async function startup(){
  const initial=window.__inventoryStartupUpdate;
  if(!initial){if(safe())check();return}
  initial.claimed=true;busy=true;lastCheck=initial.startedAt;
  message('Verificando atualizações…');
  let timer;
  try{
   const outcome=await Promise.race([initial.result,new Promise(resolve=>{timer=setTimeout(()=>resolve(null),Math.max(0,initial.deadline-Date.now()))})]);
   clearTimeout(timer);
   initial.close();
   if(outcome===null){
    message('Consulta de atualização em andamento.');
    const late=await initial.result;
    if(late.ok)accept(late.value);else message('Não foi possível consultar o canal privado.');
   }else if(outcome.ok)accept(outcome.value);
   else message('Não foi possível consultar o canal privado.');
  }catch{message('Não foi possível consultar o canal privado.')}
  finally{clearTimeout(timer);initial.close();busy=false}
 }
 async function check(interactive=false){
  if(busy||!plugin()||navigator.onLine===false)return;
  if(interactive)dismissedVersion=null;
  busy=true;lastCheck=Date.now();
  try{
   message('Verificando atualizações…');
   accept(await plugin().check());
  }catch{message('Não foi possível consultar o canal privado.')}
  finally{busy=false}
 }
 function mount(){
  const main=document.querySelector('#main');if(!main||main.querySelector('#native-update-settings'))return;
  const box=document.createElement('section');box.id='native-update-settings';box.className='card05';
  const title=document.createElement('h3');title.textContent='Atualizações do aplicativo';
  notice=document.createElement('p');notice.setAttribute('role','status');notice.textContent=lastMessage;
  const setup=document.createElement('button');setup.type='button';setup.textContent='Configurar canal privado';
  const find=document.createElement('button');find.type='button';find.textContent='Verificar atualizações';
  const remove=document.createElement('button');remove.type='button';remove.textContent='Desvincular canal';
  setup.onclick=async()=>{if(busy)return;busy=true;try{await plugin().configure();message('Canal configurado.')}catch{message('Configuração não concluída.')}finally{busy=false}};
  find.onclick=()=>check(true);
  remove.onclick=async()=>{if(busy)return;busy=true;try{await plugin().forget();offer=null;ready=false;message('Canal desvinculado. Inventário preservado.')}catch{message('Não foi possível desvincular.')}finally{busy=false}};
  box.append(title,notice,setup,find,remove);main.prepend(box);
 }
 if(typeof settings05==='function'){const original=settings05;settings05=function(...args){const r=original.apply(this,args);mount();return r};if(view==='Ajustes')mount()}
 startup();
 setInterval(()=>{if(!safe()||busy)return;if(offer)present();if(Date.now()-lastCheck>=3600000)check()},15000);
 document.addEventListener('visibilitychange',()=>{if(!document.hidden&&safe()&&Date.now()-lastCheck>=3600000)check()});
})();