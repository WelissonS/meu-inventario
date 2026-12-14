// Personal update UI. Never receives the GitHub credential or an arbitrary APK URL.
(()=>{
 const plugin=()=>window.Capacitor?.Plugins?.InventoryUpdate;
 const formatMB=n=>(n/1048576).toLocaleString('pt-BR',{minimumFractionDigits:2,maximumFractionDigits:2})+' MB';
 const styleText=`
 #native-update-prompt .mu-page{box-sizing:border-box;height:100%;min-height:0;max-width:680px;margin:auto;padding:calc(max(env(safe-area-inset-top,0px),var(--inventory-native-top,0px)) + 12px) 16px calc(max(env(safe-area-inset-bottom,0px),var(--inventory-native-bottom,0px)) + 18px);display:flex;flex-direction:column;gap:16px;overflow:hidden}
 #native-update-prompt .mu-content{display:flex;flex-direction:column;gap:10px;min-height:0;flex:0 1 auto;overflow:hidden}
 #native-update-prompt .mu-content>*{flex:none}
 #native-update-prompt .mu-identity{display:flex;flex-direction:column;gap:10px}
 #native-update-prompt .mu-mark{width:64px;height:64px;object-fit:contain;display:block}
 #native-update-prompt .mu-title{font-size:clamp(20px,5.5vw,28px);line-height:1.2;margin:0}
 #native-update-prompt .mu-meta{margin:0;padding:10px;display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:8px}
 #native-update-prompt .mu-meta-item{display:flex;align-items:center;justify-content:center;gap:8px;min-width:0}
 #native-update-prompt .mu-meta-item svg{width:22px;height:22px;flex:none}
 #native-update-prompt .mu-meta-item small{font-size:12px;display:block;line-height:1.25;color:var(--muted)}
 #native-update-prompt .mu-meta-item strong{font-size:15px;display:block;line-height:1.3}
 #native-update-prompt .mu-notes{margin:0;padding:12px;border:0;outline:none;box-shadow:none;display:block;min-height:0;flex:0 1 auto;overflow-y:auto;overflow-x:hidden;overscroll-behavior:contain;scrollbar-width:none;touch-action:pan-y;line-height:1.4}
 #native-update-prompt .mu-notes:focus,#native-update-prompt .mu-notes:focus-visible{border:0;outline:none;box-shadow:none}
 #native-update-prompt .mu-note{display:flex;align-items:flex-start;gap:9px;padding:9px 0;overflow-wrap:anywhere}
 #native-update-prompt .mu-note:first-child{padding-top:0}
 #native-update-prompt .mu-note:last-child{padding-bottom:0}
 #native-update-prompt .mu-note+.mu-note{border-top:1px solid var(--cardb05)}
 #native-update-prompt .mu-note svg{width:19px;height:19px;flex:none;color:var(--accent);margin-top:2px}
 #native-update-prompt .mu-note p{font-size:14px;line-height:1.4;color:var(--muted)}
 #native-update-prompt .mu-preserve{margin:4px 0 0;font-size:13px;line-height:1.4}
 #native-update-prompt .mu-bottom{flex:none;display:flex;flex-direction:column;gap:10px}
 #native-update-prompt .mu-download{display:flex;flex-direction:column;gap:6px}
 #native-update-prompt .mu-download[hidden]{display:none!important}
 #native-update-prompt .mu-progress-head{display:flex;align-items:center;justify-content:space-between;gap:8px;font-size:14px}
 #native-update-prompt .mu-progress-head strong{color:var(--accent);font-variant-numeric:tabular-nums}
 #native-update-prompt .mu-bytes{font-size:12px;color:var(--muted)}
 #native-update-prompt .mu-status{font-size:14px;line-height:1.4;margin:0}
 #native-update-prompt .mu-buttons{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:10px}
 #native-update-prompt .mu-buttons button{width:100%;min-height:48px;font-size:14px;padding:8px;white-space:normal}
 @media(max-height:640px){#native-update-prompt .mu-page{gap:12px;padding-top:calc(max(env(safe-area-inset-top,0px),var(--inventory-native-top,0px)) + 8px);padding-bottom:calc(max(env(safe-area-inset-bottom,0px),var(--inventory-native-bottom,0px)) + 12px)}#native-update-prompt .mu-content{gap:8px}#native-update-prompt .mu-identity{display:grid;grid-template-columns:40px minmax(0,1fr);gap:4px 10px;align-items:center}#native-update-prompt .mu-mark{width:40px;height:40px;grid-row:1/3;grid-column:1}#native-update-prompt .mu-brand{grid-column:2}#native-update-prompt .mu-title{grid-column:2;font-size:20px}#native-update-prompt .mu-bottom{gap:6px}#native-update-prompt .mu-buttons button{min-height:44px}}
 @media (orientation:landscape) and (max-height:520px){#native-update-prompt .mu-page{max-width:920px;display:grid;grid-template-columns:minmax(0,0.9fr) minmax(0,1.1fr);grid-template-rows:minmax(0,1fr) auto;gap:10px 18px}#native-update-prompt .mu-content{display:grid;grid-column:1/-1;grid-template-columns:minmax(0,0.9fr) minmax(0,1.1fr);grid-template-rows:auto auto minmax(0,1fr);gap:8px 18px}#native-update-prompt .mu-identity{grid-column:1;grid-row:1}#native-update-prompt .mu-meta{grid-column:1;grid-row:2}#native-update-prompt .mu-preserve{grid-column:1;grid-row:3;align-self:start}#native-update-prompt .mu-label{grid-column:2;grid-row:1}#native-update-prompt .mu-notes{grid-column:2;grid-row:2/4;min-height:0}#native-update-prompt .mu-bottom{grid-column:1/-1}}
 `;
 function mountStyle(){
  if(document.getElementById('mu-updater-style'))return;
  const sheet=document.createElement('style');sheet.id='mu-updater-style';sheet.textContent=styleText;document.head.append(sheet);
 }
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
  mountStyle();
  const dlg=document.createElement('dialog');dlg.id='native-update-prompt';dlg.setAttribute('aria-labelledby','native-update-title');
  dlg.style.cssText='position:fixed;inset:0;margin:0;border:0;border-radius:0;width:100%;height:100%;max-width:none;max-height:none;box-sizing:border-box;padding:0;background:var(--bg);color:var(--ink);overflow:hidden;';
  const page=document.createElement('div');page.className='mu-page';
  const content=document.createElement('div');content.className='mu-content';
  const brand=document.createElement('p');brand.textContent='MEU INVENTÁRIO';brand.className='mu-brand';brand.style.cssText='font-size:14px;font-weight:800;letter-spacing:2px;color:var(--accent);margin:0;';
  const mark=document.createElement('img');mark.src='icon-512.png';mark.alt='';mark.className='mu-mark';
  
  const title=document.createElement('h3');title.id='native-update-title';title.textContent='Nova atualização disponível';title.className='mu-title';
  const version=document.createElement('div');version.className='card05 mu-meta';
  const meta=(name,value,path)=>{const item=document.createElement('div');item.className='mu-meta-item';const icon=document.createElementNS('http://www.w3.org/2000/svg','svg');icon.setAttribute('viewBox','0 0 24 24');icon.setAttribute('aria-hidden','true');icon.style.cssText='width:24px;height:24px;stroke:var(--accent);fill:none;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round;';const line=document.createElementNS('http://www.w3.org/2000/svg','path');line.setAttribute('d',path);icon.append(line);const label=document.createElement('small');label.textContent=name;const strong=document.createElement('strong');strong.textContent=value;const copy=document.createElement('div');copy.append(label,strong);item.append(icon,copy);return item};
  const size=meta('Tamanho do APK',formatMB(offer.bytes),'M4 4h16v16H4zM4 15h16M8 17h1M12 17h1');size.style.borderLeft='1px solid var(--cardb05)';version.append(meta('Versão',offer.versionName,'M12 3l9 5-9 5-9-5 9-5ZM3 8v9l9 5 9-5V8M12 13v9'),size);
  const label=document.createElement('h4');label.textContent='O que há de novo';label.className='mu-label';label.style.margin='0';
  const notes=document.createElement('div');notes.className='card05 mu-notes';notes.tabIndex=0;notes.setAttribute('aria-label','Novidades desta versão');
  const icons={scroll:'M8 6h8M8 18h8M12 3v18m-3-3 3 3 3-3m-6-12 3-3 3 3',navigation:'M19 12H5m7-7-7 7 7 7',cloud:'M6 18h12a4 4 0 0 0 0-8h-1a6 6 0 0 0-11-1 4.5 4.5 0 0 0 0 9Z',settings:'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8Zm0-6v3m0 14v3M2 12h3m14 0h3M5 5l2 2m10 10 2 2M19 5l-2 2M7 17l-2 2',download:'M12 3v12m-5-5 5 5 5-5M4 17v4h16v-4',other:'M5 12l4 4L19 6'};
  function noteIcon(topic){
   const t=topic.toLowerCase();
   const key=/rolagem/.test(t)?'scroll':/navegação|voltar/.test(t)?'navigation':/google|drive|nuvem|sincroniza/.test(t)?'cloud':/ajuste|configura/.test(t)?'settings':/atualiza|download|instala/.test(t)?'download':'other';
   const icon=document.createElementNS('http://www.w3.org/2000/svg','svg');icon.setAttribute('viewBox','0 0 24 24');icon.setAttribute('aria-hidden','true');icon.setAttribute('fill','none');icon.setAttribute('stroke','currentColor');icon.setAttribute('stroke-width','1.7');icon.setAttribute('stroke-linecap','round');icon.setAttribute('stroke-linejoin','round');const path=document.createElementNS('http://www.w3.org/2000/svg','path');path.setAttribute('d',icons[key]);icon.append(path);return icon;
  }
  for(const n of offer.notes||[]){const row=document.createElement('div');row.className='mu-note';const copy=document.createElement('div');const match=String(n).match(/^([^:]{1,45}):\s+(.+)$/);if(match){const head=document.createElement('strong');head.textContent=match[1];const desc=document.createElement('p');desc.style.margin='4px 0 0';desc.textContent=match[2];copy.append(head,desc)}else{copy.textContent=String(n)}row.append(noteIcon(match?.[1]||''),copy);notes.append(row)}
  const download=document.createElement('div');download.className='mu-download';download.hidden=!ready;
  const progressHead=document.createElement('div');progressHead.className='mu-progress-head';
  const stage=document.createElement('span');stage.textContent='Baixando atualização…';
  const percent=document.createElement('strong');percent.textContent='0%';progressHead.append(stage,percent);
  const progress=document.createElement('progress');progress.max=100;progress.value=0;progress.setAttribute('aria-label','Progresso do download');progress.style.cssText='width:100%;height:9px;accent-color:#32a66b;margin:0;';
  const byteLabel=document.createElement('span');byteLabel.className='mu-bytes';
  download.append(progressHead,progress,byteLabel);
  function displayProgress(bytes,verified=false){
   if(!Number.isSafeInteger(bytes)||bytes<0||bytes>offer.bytes)return;
   const pct=Math.floor(100*bytes/offer.bytes);
   progress.value=pct;percent.textContent=pct+'%';
   byteLabel.textContent=formatMB(bytes)+' de '+formatMB(offer.bytes);
   stage.textContent=verified?'Download concluído':pct===100?'Conferindo a assinatura do APK…':'Baixando atualização…';
  }
  const status=document.createElement('p');status.setAttribute('role','status');status.textContent=ready?'APK verificado com sucesso. Deseja instalar agora?':'Deseja atualizar agora?';status.className='mu-status';
  const later=document.createElement('button');later.type='button';later.textContent=ready?'Instalar depois':'Mais tarde';
  const action=document.createElement('button');action.type='button';action.className='primary';action.textContent=ready?'Instalar agora':'Atualizar agora';
  const buttons=document.createElement('div');buttons.className='mu-buttons';
  action.style.cssText='background:var(--pri05);color:white;font-weight:700;border:0;border-radius:10px;';
  later.style.cssText='background:var(--card05);color:var(--ink);border:1px solid var(--cardb05);border-radius:10px;';
  buttons.append(action,later);
  let working=false;
  const close=()=>{dismissedVersion=offer?.versionCode;dlg.close();dlg.remove()};
  later.onclick=()=>{if(!working)close()};
  dlg.addEventListener('cancel',e=>{e.preventDefault();if(!working)close()});
  action.onclick=async()=>{
   if(working||busy)return;
   working=busy=true;action.disabled=later.disabled=true;
   let timer,polling=false,downloadActive=false;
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
     status.textContent='Aguarde o download e a verificação do APK.';download.hidden=false;displayProgress(0);downloadActive=true;
     timer=setInterval(async()=>{if(polling||!downloadActive)return;polling=true;try{const r=await p.progress();if(downloadActive&&working&&!ready&&r.total===offer.bytes&&Number.isSafeInteger(r.bytes)&&r.bytes>=0&&r.bytes<=r.total)displayProgress(r.bytes)}catch{}finally{polling=false}},250);
     const r=await p.download();if(r?.ok!==true||r.ready!==true)throw Error('download_unconfirmed');
     downloadActive=false;ready=true;displayProgress(offer.bytes,true);status.textContent='APK verificado com sucesso. Deseja instalar agora?';action.textContent='Instalar agora';later.textContent='Instalar depois';
    }
   }catch{if(!ready)download.hidden=true;status.textContent='Não foi possível concluir a atualização. Tente novamente.'}
   finally{downloadActive=false;clearInterval(timer);working=busy=false;action.disabled=later.disabled=false}
  };
  if(ready)displayProgress(offer.bytes,true);
  const bottom=document.createElement('div');bottom.className='mu-bottom';
  const preservation=document.createElement('p');preservation.className='note05 mu-preserve';preservation.textContent='A atualização é instalada sobre o aplicativo existente, sem apagar os dados.';
  const identity=document.createElement('div');identity.className='mu-identity';identity.append(brand,mark,title);bottom.append(download,status,buttons);content.append(identity,version,label,notes,preservation);page.append(content,bottom);dlg.append(page);document.body.append(dlg);dlg.showModal();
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
  const box=document.createElement('section');box.id='native-update-settings';box.className='card05 mi08-compact';
  const title=document.createElement('h3');title.textContent='Atualizações do aplicativo';
  notice=document.createElement('p');notice.setAttribute('role','status');notice.textContent=lastMessage;
  const setup=document.createElement('button');setup.type='button';setup.textContent='Configurar canal privado';
  const find=document.createElement('button');find.type='button';find.textContent='Verificar';find.setAttribute('aria-label','Verificar atualizações');
  const remove=document.createElement('button');remove.type='button';remove.textContent='Desvincular canal';
  setup.onclick=async()=>{if(busy)return;busy=true;try{const r=await plugin().configure();if(r?.ok!==true)throw Error('configuration_unconfirmed');offer=null;ready=false;dismissedVersion=null;lastCheck=0;message('Canal configurado. Verifique atualizações para confirmar o acesso.')}catch{message('Configuração não concluída.')}finally{busy=false}};
  find.onclick=()=>check(true);
  remove.onclick=async()=>{if(busy)return;busy=true;try{const r=await plugin().forget();if(r?.ok!==true)throw Error('forget_unconfirmed');offer=null;ready=false;dismissedVersion=null;lastCheck=Date.now();message('Canal desvinculado. Inventário preservado.')}catch{message('Não foi possível desvincular.')}finally{busy=false}};
  if(window.MI08Brand)title.prepend(window.MI08Brand('github'));const details=document.createElement('details'),summary=document.createElement('summary');summary.textContent='Avançado · canal privado';details.append(summary,setup,remove);const row=document.createElement('div');row.className='mi08-action-row';const copy=document.createElement('div');copy.className='mi08-action-copy';copy.append(title,notice);row.append(copy,find);box.append(row,details);main.prepend(box);
 }
 if(typeof settings05==='function'){const original=settings05;settings05=function(...args){const r=original.apply(this,args);mount();return r};if(view==='Ajustes')mount()}
 startup();
 setInterval(()=>{if(!safe()||busy)return;if(offer)present();if(Date.now()-lastCheck>=3600000)check()},15000);
 document.addEventListener('visibilitychange',()=>{if(!document.hidden&&safe()&&Date.now()-lastCheck>=3600000)check()});
})();