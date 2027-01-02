(() => {
 const plugin=()=>window.Capacitor?.Plugins?.InventoryGoogle;
 async function applyTop(){try{const r=await plugin()?.safeTop();if(Number.isFinite(r?.top)&&r.top>=0&&r.top<=160)document.documentElement.style.setProperty('--inventory-native-top',r.top+'px');if(Number.isFinite(r?.bottom)&&r.bottom>=0&&r.bottom<=160)document.documentElement.style.setProperty('--inventory-native-bottom',r.bottom+'px')}catch{}}
 addEventListener('resize',applyTop);addEventListener('orientationchange',applyTop);document.addEventListener('visibilitychange',()=>{if(!document.hidden)applyTop()});applyTop();
 let active=null, busy=false;
 // Reconnect once when the app opens, even before Ajustes is visited.
 // Never open an interactive sign-in or Drive consent from this path.
 let starting=null,lastStartup=0;
 function startupStatus(){
   if(!starting&&navigator.onLine!==false&&typeof plugin()?.status==='function'){
     lastStartup=Date.now();starting=Promise.resolve().then(()=>plugin().status()).then(r=>({ok:true,r}),()=>({ok:false}));
     const pending=starting;
     pending.then(()=>{if(starting===pending)starting=null});
   }
   return starting;
 }
 window.MI08AccountStatus=()=>startupStatus();
 startupStatus();
 function panel(){
  const main=window.MI08?window.MI08.slot('conta08'):document.querySelector('#main');if(!main||main.querySelector('#native-google-trial'))return;
  const box=document.createElement('section');box.id='native-google-trial';box.className='card05 mi08-compact';
  const title=document.createElement('h3');title.textContent='Conexão Google';
  const note=document.createElement('p');note.setAttribute('role','status');
  const sign=document.createElement('button');sign.type='button';sign.className='primary';sign.textContent='Conectar';
  const refresh=document.createElement('button');refresh.type='button';refresh.textContent='Verificar conexão';
  const logout=document.createElement('button');logout.type='button';logout.textContent='Desconectar';
  const authorize=document.createElement('button');authorize.type='button';authorize.textContent='Autorizar';authorize.disabled=true;
  const select=document.createElement('button');select.type='button';select.textContent='Selecionar';select.disabled=true;
  const prepare=document.createElement('button');prepare.type='button';prepare.textContent='Preparar';prepare.disabled=true;
  const root=document.createElement('p');root.setAttribute('role','status');
  const summary=document.createElement('div');summary.className='list05';summary.style.gridColumn='1/-1';
  const fields={},rows={};for(const label of ['Sessão Google','Autorização do Drive','Pasta principal','Subpastas']){const row=document.createElement('div');row.className='srow05';const tx=document.createElement('span');tx.className='tx';const name=document.createElement('strong');name.textContent=label;const value=document.createElement('small');value.textContent='A confirmar';tx.append(name,value);const brand=label==='Sessão Google'?'google':label==='Autorização do Drive'?'drive':null;if(brand&&window.MI08Brand)row.append(window.MI08Brand(brand));if(!brand){const symbol=document.createElement('span');symbol.className='mi08-brand';symbol.innerHTML=label==='Pasta principal'?ico('folder','#e8ad55'):ico('folder','#5085ee');row.append(symbol)}row.append(tx);const actions=document.createElement('div');actions.className='mi08-inline-actions';row.append(actions);summary.append(row);fields[label]=value;rows[label]=actions;}
  const summaryState=(session,driveState,folder,children)=>{for(const [k,v] of Object.entries({'Sessão Google':session,'Autorização do Drive':driveState,'Pasta principal':folder,'Subpastas':children})){fields[k].textContent=v;fields[k].style.color=/^(Conectada|Confirmada|Vinculada:|Prontas)/.test(v)?'var(--accent)':'';}};
  const folderPath=document.createElement('small');folderPath.style.cssText='display:none;white-space:normal;overflow-wrap:anywhere;margin-top:4px;color:var(--muted)';folderPath.hidden=true;fields['Pasta principal'].after(folderPath);
  const drive=document.createElement('p');drive.textContent='Google Drive: autorização pendente.';
  const advanced=document.createElement('details'),more=document.createElement('summary');more.textContent='Detalhes da conexão';advanced.append(more,drive,root);const heading=document.createElement('div');heading.className='mi08-compact-head';refresh.setAttribute('aria-label','Verificar conexão');refresh.title='Verificar conexão';refresh.innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 7a9 9 0 0 0-15-2L3 8m0-5v5h5m-4 9a9 9 0 0 0 15 2l2-3m0 5v-5h-5"/></svg>';heading.append(title,refresh);rows['Sessão Google'].append(sign,logout);rows['Autorização do Drive'].append(authorize);rows['Pasta principal'].append(select);rows['Subpastas'].append(prepare);logout.hidden=authorize.hidden=select.hidden=prepare.hidden=true;box.append(heading,summary,note,advanced);main.prepend(box);
  const controls={box,note,sign,refresh,logout};active=controls;
  function render(r){
    if(active!==controls||!box.isConnected)return;
    summaryState(r?.identityVerified===true?'Conectada':r?.ownerApprovalPending===true?'Aguardando aprovação':r?.accountRemembered===true?'Vinculada · sessão pendente':r?.configured===true?'Desconectada':'Aguardando configuração',r?.driveConnectionVerified===true?'Confirmada':'Não confirmada',r?.rootBound===true?'Vinculada: '+String(r.rootName||'Pasta principal'):'Não confirmada',r?.foldersReady===true?'Prontas':r?.rootBound===true?'Pendentes':'A confirmar');
    const visible=r?.identityVerified===true&&r?.driveConnectionVerified===true&&r?.rootBound===true;
    const names=visible&&Array.isArray(r.rootPath)&&r.rootPath.length>0&&r.rootPath.length<=8&&r.rootPath.every(n=>typeof n==='string'&&n.trim().length>0&&n.length<=250)?r.rootPath:null;
    const complete=!!names&&r.rootPathComplete===true&&names[0]==='Meu Drive';
    const fallback=visible&&typeof r.rootName==='string'&&r.rootName.trim()&&r.rootName.length<=250?[r.rootName]:null;
    const known=names||fallback;
    folderPath.hidden=!visible;folderPath.style.display=folderPath.hidden?'none':'block';
    folderPath.textContent=!visible?'':known?(complete?'':'… › ')+known.join(' › ')+(complete?'':' · Caminho parcial. Pastas superiores não confirmadas com a autorização atual.'):'Caminho completo não confirmado pelo Drive.';
    sign.disabled=r?.configured!==true||r?.identityVerified===true;sign.hidden=r?.identityVerified===true;
    logout.disabled=r?.identityVerified!==true&&r?.accountRemembered!==true;logout.hidden=logout.disabled;
    refresh.disabled=false;
    authorize.disabled=r?.identityVerified!==true;authorize.hidden=r?.identityVerified!==true||r?.driveConnectionVerified===true;
    select.disabled=r?.identityVerified!==true||r?.driveConnectionVerified!==true||r?.rootBound===true;
    select.hidden=r?.identityVerified!==true||r?.driveConnectionVerified!==true||r?.rootBound===true;
    prepare.hidden=r?.identityVerified!==true||r?.rootBound!==true||r?.foldersReady===true;
    prepare.disabled=r?.identityVerified!==true||r?.driveConnectionVerified!==true||r?.rootBound!==true||r?.foldersReady===true;
    root.textContent=r?.rootBound===true?'Pasta principal: '+r.rootName+' · Vinculada à conta Google.'+(r?.foldersReady===true?' Subpastas prontas.':' Subpastas pendentes.'):r?.driveConnectionVerified===true?'Selecione a pasta principal que você já criou no Drive.':'A pasta será procurada após a conexão com o Drive.';
    drive.textContent=r?.driveConnectionVerified===true?'Google Drive: conexão e conta confirmadas. Consulte Ajustes › Sincronização.':'Google Drive: conexão ainda não verificada.';
    advanced.hidden=r?.identityVerified===true&&r?.driveConnectionVerified===true&&r?.rootBound===true&&r?.foldersReady===true;
    if(r?.ownerApprovalPending===true)note.textContent='Identidade recebida e verificada. Aguardando aprovação do proprietário; sessão não liberada.';
    else if(r?.identityVerified===true)note.textContent='Sessão verificada pelo servidor.';
    else if(r?.accountRemembered===true)note.textContent='Conta vinculada. A sessão ainda precisa ser confirmada; o inventário local continua disponível.';
    else if(r?.configured===true)note.textContent='Sem sessão verificada. O inventário local continua disponível.';
    else note.textContent='Aguardando configuração Google.';
  }
  async function run(action){
    if(busy)return;
    busy=true;sign.disabled=refresh.disabled=logout.disabled=authorize.disabled=select.disabled=prepare.disabled=true;
    folderPath.hidden=true;folderPath.style.display='none';folderPath.textContent='';summaryState('Verificando…','A confirmar','A confirmar','A confirmar');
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
        folderPath.hidden=true;folderPath.style.display='none';folderPath.textContent='';advanced.hidden=false;summaryState('Não confirmada','Não confirmada','Não confirmada','A confirmar');
        sign.hidden=false;sign.disabled=false;refresh.disabled=false;logout.hidden=false;logout.disabled=false;authorize.hidden=true;authorize.disabled=true;select.disabled=true;prepare.disabled=true;
      }
    }finally{busy=false;if(active!==controls&&active?.box.isConnected)active.refresh.click()}
  }
  sign.onclick=()=>run('signIn');refresh.onclick=()=>run('status');logout.onclick=()=>{if(confirm('Desconectar a conta Google? Seus dados locais serão preservados.'))run('logout')};authorize.onclick=()=>run('authorizeDrive');select.onclick=()=>run('selectRoot');prepare.onclick=()=>run('prepareFolders');
  if(busy){sign.disabled=refresh.disabled=logout.disabled=authorize.disabled=select.disabled=prepare.disabled=true;note.textContent='Operação em andamento…'}else run('status');
 }
 function resumeAccount(){
  if(document.hidden||busy||navigator.onLine===false||Date.now()-lastStartup<30000)return;
  if(active?.box.isConnected)active.refresh.click();else startupStatus();
 }
 document.addEventListener('visibilitychange',resumeAccount);addEventListener('online',resumeAccount);
 if(typeof settings05==='function'){const original=settings05;settings05=function(...args){const r=original.apply(this,args);panel();return r};if(typeof view!=='undefined'&&view==='Ajustes')panel()}
})();
