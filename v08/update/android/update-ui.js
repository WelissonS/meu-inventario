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
  dlg.style.cssText='position:fixed;inset:0;margin:0;border:0;border-radius:0;width:100%;height:100%;max-width:none;max-height:none;box-sizing:border-box;padding:0;background:var(--bg);color:var(--ink);overflow:auto;';
  const page=document.createElement('div');page.style.cssText='box-sizing:border-box;height:100%;min-height:0;max-width:640px;margin:auto;padding:18px 18px 12px;display:flex;flex-direction:column;gap:12px;';
  const brand=document.createElement('p');brand.textContent='MEU INVENTÁRIO';brand.style.cssText='font-size:14px;font-weight:800;letter-spacing:2px;color:var(--accent);margin:0;';
  const mark=document.createElement('img');mark.src='icon-512.png';mark.alt='';mark.style.cssText='width:72px;height:72px;object-fit:contain;display:block;';
  const title=document.createElement('h3');title.id='native-update-title';title.textContent='Nova atualização disponível';title.style.cssText='font-size:28px;line-height:1.2;margin:0;';
  const version=document.createElement('div');version.className='card05';version.style.cssText='margin:0;display:grid;grid-template-columns:1fr 1fr;padding:12px;gap:0;';
  const metadata=(name,value,path)=>{const cell=document.createElement('div');cell.style.cssText='display:flex;flex-direction:column;align-items:center;justify-content:center;gap:5px;text-align:center;padding:4px 8px;';const image=document.createElement('span');image.style.cssText='width:24px;height:24px;color:var(--accent)';image.innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" aria-hidden="true">'+path+'</svg>';const label=document.createElement('small');label.textContent=name;const text=document.createElement('strong');text.textContent=value;cell.append(image,label,text);return cell};
  const versionCell=metadata('Versão',offer.versionName,'<path d="M12 3l9 5-9 5-9-5 9-5ZM3 8v9l9 5 9-5V8M12 13v9"/>');
  const sizeCell=metadata('Tamanho do APK',(offer.bytes/1048576).toLocaleString('pt-BR',{maximumFractionDigits:2})+' MB','<rect x="3" y="4" width="18" height="16" rx="3"/><path d="M3 14h18M7 17h2M12 17h2"/>');sizeCell.style.borderLeft='1px solid var(--cardb05)';version.append(versionCell,sizeCell);
  const label=document.createElement('h4');label.textContent='O que há de novo';label.style.margin='0';
  const notes=document.createElement('div');notes.className='card05';notes.style.cssText='margin:0;padding:12px;display:flex;flex-direction:column;gap:12px;line-height:1.4;';
  for(const n of offer.notes||[]){
   const item=document.createElement('section');const parts=/^([^:]{2,45}):\s+(.+)$/.exec(String(n));
   if(parts){const heading=document.createElement('strong');heading.textContent=parts[1];heading.style.cssText='display:block;margin-bottom:4px;color:var(--accent)';item.append(heading)}
   const description=document.createElement('p');description.textContent=parts?parts[2]:n;description.style.cssText='margin:0;font-size:14px;overflow-wrap:anywhere;';item.append(description);notes.append(item)
  }
  const progress=document.createElement('progress');progress.max=100;progress.value=0;progress.hidden=true;progress.style.cssText='width:100%;height:12px;accent-color:#32a66b;';
  const status=document.createElement('p');status.setAttribute('role','status');status.textContent=ready?'A atualização já está baixada e conferida. Deseja instalar agora?':'Deseja atualizar agora?';status.style.cssText='margin:0;line-height:1.5;color:var(--ink);';
  const later=document.createElement('button');later.type='button';later.textContent=ready?'Instalar depois':'Mais tarde';
  const action=document.createElement('button');action.type='button';action.className='primary';action.textContent=ready?'Instalar agora':'Atualizar agora';
  const buttons=document.createElement('div');buttons.style.cssText='display:flex;flex-wrap:wrap;gap:10px;';
  action.style.cssText='flex:1 1 140px;min-height:52px;background:var(--pri05);color:white;font-weight:700;border:0;border-radius:10px;';
  later.style.cssText='flex:1 1 140px;min-height:52px;background:var(--card05);color:var(--ink);border:1px solid var(--cardb05);border-radius:10px;';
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
     if(r?.ok!==true||!['permission_required','installer_opened'].includes(r.action))throw Error('install_unconfirmed');
     status.textContent=r.action==='permission_required'?'Autorize a instalação no Android. Depois, volte e toque em Instalar agora.':'Confirme a instalação no Android. Ao concluir, toque em Abrir se o aplicativo não reabrir sozinho.';
    }else{
     status.textContent='Baixando atualização…';progress.hidden=false;
     timer=setInterval(async()=>{try{const r=await p.progress();if(working&&!ready&&r.total>0){const pct=Math.min(100,Math.floor(100*r.bytes/r.total));progress.value=pct;status.textContent=pct===100?'Conferindo a assinatura do APK…':'Baixando atualização… '+pct+'%'}}catch{}},300);
     const r=await p.download();if(r?.ok!==true||r.ready!==true)throw Error('download_unconfirmed');
     ready=true;progress.value=100;status.textContent='Download concluído e APK conferido. Deseja instalar agora?';action.textContent='Instalar agora';later.textContent='Instalar depois';
    }
   }catch{status.textContent='Não foi possível concluir a atualização. Tente novamente.'}
   finally{clearInterval(timer);working=busy=false;action.disabled=later.disabled=false}
  };
  if(ready){progress.hidden=false;progress.value=100}
  const bottom=document.createElement('div');bottom.style.cssText='flex:0 0 auto;background:var(--bg);padding:4px 0;display:flex;flex-direction:column;gap:10px;';
  const preservation=document.createElement('p');preservation.className='note05';preservation.textContent='A atualização é instalada sobre o aplicativo existente, sem apagar os dados.';
  const scroll=document.createElement('div');scroll.className='mi08-update-scroll';scroll.style.cssText='display:flex;flex-direction:column;gap:12px;';const hero=document.createElement('div');hero.style.cssText='display:flex;align-items:center;gap:14px;';const headings=document.createElement('div');headings.append(brand,title);hero.append(mark,headings);scroll.append(hero,version,label,notes,preservation);bottom.append(progress,status,buttons);page.append(scroll,bottom);dlg.append(page);document.body.append(dlg);dlg.showModal();
 }
 function accept(r){
  if(r?.ok!==true)throw Error('check_unconfirmed');
  if(r.action==='unconfigured'){offer=null;ready=false;message('Canal privado ainda não configurado.');return}
  if(r.action==='current'){offer=null;ready=false;message('Aplicativo atualizado. Verificado às '+checkedAt()+'.');return}
  if(!['offer','ready'].includes(r.action))throw Error('check_unconfirmed');
  offer=r;ready=r.action==='ready';message('Nova versão '+r.versionName+' disponível.');
  present();
 }
 async function startup(){
  const initial=window.__inventoryStartupUpdate;
  if(!initial){if(safe())check();return}
  initial.claimed=true;busy=true;lastCheck=initial.startedAt;
  let timer;
  try{
   const outcome=await Promise.race([initial.result,new Promise(resolve=>{timer=setTimeout(()=>resolve(null),Math.max(0,initial.deadline-Date.now()))})]);
   clearTimeout(timer);
   initial.close();
   if(outcome===null){
    const late=await initial.result;
    if(late.ok)accept(late.value);else message('Não foi possível consultar o canal privado.');
   }else if(outcome.ok)accept(outcome.value);
   else message('Não foi possível consultar o canal privado.');
  }catch{message('Não foi possível consultar o canal privado.')}
  finally{clearTimeout(timer);initial.close();busy=false}
 }
 async function check(interactive=false){
  if(busy||!plugin())return;
  if(navigator.onLine===false){if(interactive)message('Sem internet. Verificação de atualização indisponível.');return}
  if(interactive)dismissedVersion=null;
  busy=true;lastCheck=Date.now();
  try{
   message('Verificando atualizações…');
   accept(await plugin().check());
  }catch{message('Não foi possível consultar o canal privado.')}
  finally{busy=false}
 }
 function mount(){
  const main=window.MI08?window.MI08.slot('update08'):document.querySelector('#main');if(!main||main.querySelector('#native-update-settings'))return;
  const box=document.createElement('section');box.id='native-update-settings';box.className='card05';
  const title=document.createElement('h3');title.textContent='Atualizações do aplicativo';
  notice=document.createElement('p');notice.setAttribute('role','status');notice.textContent=lastMessage;
  const setup=document.createElement('button');setup.type='button';setup.textContent='Configurar canal privado';
  const find=document.createElement('button');find.type='button';find.textContent='Verificar atualizações';
  const remove=document.createElement('button');remove.type='button';remove.textContent='Desvincular canal';
  setup.onclick=async()=>{if(busy)return;busy=true;try{const r=await plugin().configure();if(r?.ok!==true)throw Error('configuration_unconfirmed');offer=null;ready=false;dismissedVersion=null;lastCheck=0;message('Canal configurado. Verifique atualizações para confirmar o acesso.')}catch{message('Configuração não concluída.')}finally{busy=false}};
  find.onclick=()=>check(true);
  remove.onclick=async()=>{if(busy)return;busy=true;try{const r=await plugin().forget();if(r?.ok!==true)throw Error('forget_unconfirmed');offer=null;ready=false;dismissedVersion=null;lastCheck=Date.now();message('Canal desvinculado. Inventário preservado.')}catch{message('Não foi possível desvincular.')}finally{busy=false}};
  if(window.MI08Brand)title.prepend(window.MI08Brand('github'));const details=document.createElement('details'),summary=document.createElement('summary');summary.textContent='Avançado · canal privado';details.append(summary,setup,remove);box.append(title,notice,find,details);main.prepend(box);
 }
 if(typeof settings05==='function'){const original=settings05;settings05=function(...args){const r=original.apply(this,args);mount();return r};if(view==='Ajustes')mount()}
 startup();
 setInterval(()=>{if(!safe()||busy)return;if(offer)present();if(Date.now()-lastCheck>=3600000)check()},15000);
 document.addEventListener('visibilitychange',()=>{if(!document.hidden&&safe()&&Date.now()-lastCheck>=3600000)check()});
})();