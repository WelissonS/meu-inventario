(() => {
 const plugin=()=>window.Capacitor?.Plugins?.InventoryGoogle;
 async function applyTop(){try{const r=await plugin()?.safeTop();if(Number.isFinite(r?.top)&&r.top>=0&&r.top<=160)document.documentElement.style.setProperty('--inventory-native-top',r.top+'px')}catch{}}
 addEventListener('resize',applyTop);addEventListener('orientationchange',applyTop);document.addEventListener('visibilitychange',()=>{if(!document.hidden)applyTop()});applyTop();
 let active=null, busy=false;
 // Reconnect once when the app opens, even before Ajustes is visited.
 // Never open an interactive sign-in or Drive consent from this path.
 let starting=null;
 function startupStatus(){
   if(!starting&&navigator.onLine!==false&&typeof plugin()?.status==='function'){
     starting=Promise.resolve().then(()=>plugin().status()).then(r=>({ok:true,r}),()=>({ok:false}));
     const pending=starting;
     pending.then(()=>{if(starting===pending)starting=null});
   }
   return starting;
 }
 startupStatus();
 function panel(){
  const main=document.querySelector('#main');if(!main||main.querySelector('#native-google-trial'))return;
  const box=document.createElement('section');box.id='native-google-trial';box.className='card05';
  const title=document.createElement('h3');title.textContent='Conta Google · experimental';
  const note=document.createElement('p');note.setAttribute('role','status');
  const sign=document.createElement('button');sign.type='button';sign.className='primary';sign.textContent='Continuar com Google';
  const refresh=document.createElement('button');refresh.type='button';refresh.textContent='Verificar conexão';
  const logout=document.createElement('button');logout.type='button';logout.textContent='Encerrar sessão';
  const authorize=document.createElement('button');authorize.type='button';authorize.textContent='Autorizar Google Drive';authorize.disabled=true;
  const select=document.createElement('button');select.type='button';select.textContent='Selecionar pasta principal';select.disabled=true;
  const prepare=document.createElement('button');prepare.type='button';prepare.textContent='Preparar subpastas';prepare.disabled=true;
  const root=document.createElement('p');root.setAttribute('role','status');
  const drive=document.createElement('p');drive.textContent='Google Drive: não autorizado. A sincronização ainda não está ativa.';
  box.append(title,note,sign,refresh,logout,authorize,drive,root,select,prepare);main.prepend(box);
  const controls={box,note,sign,refresh,logout};active=controls;
  function render(r){
    if(active!==controls||!box.isConnected)return;
    sign.disabled=r?.configured!==true||r?.identityVerified===true;
    logout.disabled=r?.identityVerified!==true;
    refresh.disabled=false;
    authorize.disabled=r?.identityVerified!==true;
    select.disabled=r?.identityVerified!==true||r?.driveConnectionVerified!==true||r?.rootBound===true;
    select.hidden=r?.rootBound===true;
    prepare.hidden=r?.rootBound!==true||r?.foldersReady===true;
    prepare.disabled=r?.identityVerified!==true||r?.driveConnectionVerified!==true||r?.rootBound!==true||r?.foldersReady===true;
    root.textContent=r?.rootBound===true?'Pasta principal: '+r.rootName+' · Vinculada à conta Google.'+(r?.foldersReady===true?' Subpastas prontas.':' Subpastas pendentes.'):r?.driveConnectionVerified===true?'Selecione a pasta principal que você já criou no Drive.':'A pasta será procurada após a conexão com o Drive.';
    drive.textContent=r?.driveConnectionVerified===true?'Google Drive: conexão e conta confirmadas. Sincronização ainda inativa.':'Google Drive: conexão ainda não verificada. Sincronização inativa.';
    if(r?.ownerApprovalPending===true)note.textContent='Identidade recebida e verificada. Aguardando aprovação do proprietário; sessão não liberada.';
    else if(r?.identityVerified===true)note.textContent='Sessão verificada pelo servidor.';
    else if(r?.configured===true)note.textContent='Sem sessão verificada. O inventário local continua disponível.';
    else note.textContent='Aguardando configuração Google.';
  }
  async function run(action){
    if(busy)return;
    busy=true;sign.disabled=refresh.disabled=logout.disabled=authorize.disabled=select.disabled=prepare.disabled=true;
    note.textContent=action==='prepareFolders'?'Preparando subpastas do inventário…':action==='selectRoot'?'Selecionando pasta no Google Drive…':action==='authorizeDrive'?'Confirmando autorização Google Drive…':action==='signIn'?'Conectando ao servidor de autenticação…':'Verificando estado da sessão…';
    try{
      const p=plugin();if(!p||typeof p[action]!=='function')throw Error('plugin_unavailable');
      const initial=starting;
      let r;
      if(initial){
        const result=await initial;
        if(action==='status'){if(!result.ok)throw Error('startup_unconfirmed');r=result.r;}
        else r=await p[action]();
      }else r=await p[action]();
      if(action==='logout'){
        if(r?.loggedOut!==true)throw Error('logout_unconfirmed');
        render({configured:true,identityVerified:false});note.textContent='Sessão encerrada. Dados locais preservados.';
      }else render(r);
    }catch{
      if(active===controls&&box.isConnected){
        note.textContent=action==='prepareFolders'?'Preparação não confirmada. Verifique a conexão e retome no mesmo aparelho.':action==='selectRoot'?'Seleção não concluída. Verifique a conexão antes de tentar novamente.':action==='authorizeDrive'?'Não foi possível confirmar a autorização do Drive. Verifique a conta e tente novamente.':action==='logout'?'Não foi possível confirmar o encerramento. Tente novamente.':'Não foi possível confirmar a conexão. O servidor pode estar indisponível.';
        sign.disabled=false;refresh.disabled=false;logout.disabled=false;authorize.disabled=false;select.disabled=true;prepare.disabled=true;
      }
    }finally{busy=false;if(active!==controls&&active?.box.isConnected)active.refresh.click()}
  }
  sign.onclick=()=>run('signIn');refresh.onclick=()=>run('status');logout.onclick=()=>run('logout');authorize.onclick=()=>run('authorizeDrive');select.onclick=()=>run('selectRoot');prepare.onclick=()=>run('prepareFolders');
  if(busy){sign.disabled=refresh.disabled=logout.disabled=authorize.disabled=select.disabled=prepare.disabled=true;note.textContent='Operação em andamento…'}else run('status');
 }
 document.addEventListener('visibilitychange',()=>{if(!document.hidden&&active?.box.isConnected&&!busy)active.refresh.click()});
 if(typeof settings05==='function'){const original=settings05;settings05=function(...args){const r=original.apply(this,args);panel();return r};if(typeof view!=='undefined'&&view==='Ajustes')panel()}
})();
