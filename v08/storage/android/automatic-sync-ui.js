// Foreground-only automatic sync. Native code independently checks owner,
// root, checkpoint, persistent opt-in, rate limits and durable SQLite.
(()=>{
 if(window.__inventoryNativeBoot?.primaryStorage!=='sqlite')return;
 const plugin=()=>window.Capacitor?.Plugins?.InventoryGoogle;
 const prefs={enabled:false,identityVerified:false,driveVerified:false};
 let busy=false,blocked=false,failures=0,lastAttemptAt=null,lastEditAt=Date.now(),lastStatus='Desativada.';
 const interval=AUTO_POLICY.minimumIntervalMs;
 let saveTimer=null;
 function scheduleAfterSave(){
  clearTimeout(saveTimer);lastEditAt=Date.now();
  const nextAt=Math.max(lastEditAt+AUTO_POLICY.editQuietMs,lastAttemptAt===null?0:lastAttemptAt+Math.min(AUTO_POLICY.maxBackoffMs,interval*2**failures));
  saveTimer=setTimeout(()=>{saveTimer=null;if(!document.hidden&&browsing.has(view)&&idle()&&!blocked)tick()},Math.max(0,nextAt-Date.now())+50);
 }
 const browsing=new Set(['Início','Produtos','Alertas','Estoque','Em uso','Vencimentos','Categoria','Favoritos','Reposição','Histórico','Consumo']);
 const activity=()=>{lastEditAt=Date.now()};
 for(const e of ['pointerdown','keydown','input','change','touchstart','scroll'])document.addEventListener(e,activity,{capture:true,passive:true});
 let lastReportAt=null,lastRecoveryAt=0;
 function show(message){
  if(message!==lastStatus){lastStatus=message;lastReportAt=Date.now()}
  const text=lastStatus+(lastReportAt?' · '+new Date(lastReportAt).toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit',second:'2-digit'}):'');
  for(const node of document.querySelectorAll('#native-auto-status,#native-auto-home-status')){
   node.textContent=text;
   if(node.id==='native-auto-home-status'){
    const working=/^(Conferindo|Recebendo)/.test(message),ok=/^(Inventário atualizado|Alterações enviadas|Atualização recebida)/.test(message);
    node.textContent=(working?'↻ ':ok?'✓ ':'')+text;
    node.style.color=working?'#65b7ff':ok?'#42bf83':'';
    node.style.borderColor=working?'#65b7ff':ok?'#42bf83':'transparent';
   }
  }
 }
 function mountHome(){
  if(window.MI08)return; // User preference: status appears only in Ajustes.
  const main=document.querySelector('#main');if(!main||main.querySelector('#native-auto-home-status'))return;
  const p=document.createElement('p');p.id='native-auto-home-status';p.setAttribute('role','status');p.style.cssText='font-size:13px;font-weight:600;padding:7px 10px;margin:4px 0 8px;border-left:3px solid transparent;border-radius:5px;line-height:1.4';
  main.prepend(p);window.MI08?.decorateSync(p,main);show(lastStatus);
 }
 function idleReason(){
  if(document.hidden)return 'Aplicativo em segundo plano.';
  if(navigator.onLine===false)return 'Sem internet.';
  if(localSessionHeld07)return 'Armazenamento em revisão.';
  if(!browsing.has(view))return 'Sincronização pausada nesta área; retoma nas abas do inventário.';
  if(document.querySelector('dialog[open]'))return 'Feche a edição para sincronizar.';
  if(localGate07.checkCurrent().status!=='current_matches')return 'Aguardando gravação local.';
  if(document.activeElement?.matches?.('input,textarea,select,[contenteditable=true]'))return 'Aguardando fim da edição.';
  try{return JSON.stringify(db)===JSON.stringify(JSON.parse(localGate07.getConfirmedRaw()))?null:'Dados em memória diferentes do SQLite; confira o armazenamento.'}
  catch{return 'Não foi possível conferir os dados locais.'}
 }
 const idle=()=>idleReason()===null;
 async function state(){
  const p=plugin();if(typeof p?.automaticTrialState!=='function')return null;
  const r=await p.automaticTrialState();
  if(r?.ok!==true)return null;
  prefs.enabled=r.enabled===true;prefs.identityVerified=r.identityVerified===true;prefs.driveVerified=r.driveVerified===true;
  return r;
 }
 const digest=async raw=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(raw))),b=>b.toString(16).padStart(2,'0')).join('');
 async function tick(){
  if(document.hidden)return;
  mountHome();
  if(busy||blocked)return;
  busy=true;
  try{
   const r=await state();
   if(!r||r.busy!==false)return;
   if(!prefs.enabled){show('Desativada.');return}
   if(!prefs.identityVerified||!prefs.driveVerified){
    const now=Date.now();
    if(navigator.onLine!==false&&now-lastRecoveryAt>=300000){
     lastRecoveryAt=now;try{await plugin().status();await state()}catch{}
    }
    if(!prefs.identityVerified||!prefs.driveVerified){show('Pausada: conexão Google não confirmada.');return}
   }
   const reason=idleReason();if(reason){show(reason);return}
   const now=Date.now();
   const admission=automaticSyncAdmission({enabled:true,foreground:!document.hidden,online:navigator.onLine!==false,
    identityVerified:prefs.identityVerified,driveVerified:prefs.driveVerified,paired:true,busy:false,draft:!idle(),
    conflict:blocked,lastAttemptAt,lastEditAt,failures},now);
   if(!admission.allowed||lastAttemptAt!==null&&now-lastAttemptAt<interval){
    if(lastAttemptAt===null)show('Aguardando fim da atividade para sincronizar.');
    return;
   }
   const original=localGate07.getConfirmedRaw(),interaction=lastEditAt,originalView=view;
   const hash=await digest(original);
   if(!idle()||view!==originalView||interaction!==lastEditAt||original!==localGate07.getConfirmedRaw())return;
   lastAttemptAt=now;
   show('Conferindo versões…');
   const p=plugin(),result=await p.automaticPairedTrial({expectedLocalHash:hash});
   if(result?.ok!==true||result.testOnly!==true||result.automaticSync!==true||result.inventoryWritesEnabled!==false)throw Error('unconfirmed');
   if(result.action==='conflict'||result.action==='unpaired'){
    blocked=true;show('Pausada: versões conflitantes ou sem referência comum. Confira manualmente nos Ajustes.');return;
   }
   if(result.action==='cooldown'){failures=0;show(result.reason==='daily_limit'?'Limite diário experimental atingido.':'Aguardando próximo intervalo de sincronização.');return}
   if(result.action==='equal'||result.action==='published'&&result.verified===true){
    failures=0;show(result.action==='published'?'Alterações enviadas e conferidas.':'Inventário atualizado.');return;
   }
   if(result.action!=='receive_candidate'||typeof result.raw!=='string'||result.expectedLocalHash!==hash||
     new TextEncoder().encode(result.raw).length!==result.bytes||await digest(result.raw)!==result.sha256)throw Error('integrity');
   const candidate=JSON.parse(result.raw);
   if(candidate.schemaVersion!==1||!Array.isArray(candidate.items)||candidate.items.length!==result.itemCount||
     JSON.stringify(candidate)!==result.raw)throw Error('format');
   // Do not interrupt edits or navigate/reload the app after network I/O.
   if(!idle()||view!==originalView||interaction!==lastEditAt||original!==localGate07.getConfirmedRaw()){
    show('Recebimento adiado: aplicativo em uso.');return;
   }
   show('Recebendo alterações…');
   localSessionHeld07=true;
   let saved=false;
   const block=e=>{e.preventDefault();e.stopImmediatePropagation()};
   const events=['click','submit','change','input','keydown','pointerdown','touchstart'];
   for(const event of events)document.addEventListener(event,block,true);
   try{
    const answer=await localGate07.commit(candidate);
    if(answer?.saved!==true||localGate07.getConfirmedRaw()!==result.raw)throw Error('save_unconfirmed');
    saved=true;
    const ack=await p.acknowledgeAutomaticReceive();
    if(ack?.ok!==true)throw Error('checkpoint_unconfirmed');
    db=JSON.parse(result.raw);hydrate04();render();
    failures=0;show('Atualização recebida e conferida.');
   }catch{
    blocked=true;
    if(saved){db=JSON.parse(localGate07.getConfirmedRaw());try{holdLocalSave07()}catch{};show('Dados recebidos, mas referência não confirmada. Reabra e confira as versões.')}
    else {try{holdLocalSave07()}catch{}}
   }finally{
    for(const event of events)document.removeEventListener(event,block,true);
    // If save or acknowledgement is uncertain, retain the local save hold.
    if(!blocked)localSessionHeld07=false;
   }
  }catch(e){
   failures++;
   const code=typeof e?.code==='string'&&/^[a-z_]{1,80}$/.test(e.code)?e.code:'automatic_unconfirmed';
   if(failures>=AUTO_POLICY.maxFailures){blocked=true;show('Pausada após falhas ('+code+'). Confira a conexão e as versões.')}
   else show('Tentativa não confirmada ('+code+'). Dados locais preservados.');
  }finally{busy=false}
 }
 function mount(){
  const main=window.MI08?window.MI08.slot('sync08'):document.querySelector('#main');
  if(!main||main.querySelector('#native-auto-settings'))return;
  const section=document.createElement('section');section.id='native-auto-settings';section.className='card05';
  const title=document.createElement('h3');title.textContent='Sincronização automática';const symbol=document.createElement('span');symbol.className='mi08-brand';symbol.innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="var(--accent)" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 7a9 9 0 0 0-15-2L3 8m0-5v5h5m-4 9a9 9 0 0 0 15 2l2-3m0 5v-5h-5"/></svg>';title.prepend(symbol);
  const note=document.createElement('p');note.id='native-auto-status';note.setAttribute('role','status');note.textContent=lastStatus;
  const toggle=document.createElement('button');toggle.type='button';toggle.textContent='Ativar sincronização automática';toggle.disabled=true;
  const switchRow=document.createElement('div');switchRow.className='srow05';switchRow.style.gridColumn='1/-1';
  const label=document.createElement('span');label.className='tx';label.textContent='Sincronização automática';
  toggle.className='sw05';toggle.textContent='';toggle.setAttribute('role','switch');toggle.setAttribute('aria-label','Sincronização automática');toggle.setAttribute('aria-checked','false');toggle.style.cssText='width:50px;min-height:30px;height:30px;padding:0;';
  switchRow.append(label,toggle);
  const refresh=async()=>{try{
   const r=await state();if(!r)throw Error('unconfirmed');
   toggle.setAttribute('aria-checked',String(prefs.enabled));toggle.disabled=busy||r.busy!==false;
   note.textContent=prefs.enabled?(lastStatus==='Desativada.'?'Ativada nas abas do inventário.':lastStatus):'Desativada.';
  }catch{toggle.disabled=true;note.textContent='Preferência não confirmada. Reabra esta página para verificar.'}};
  toggle.onclick=async()=>{
   if(busy)return;busy=true;toggle.disabled=true;
   try{
    const p=plugin();const r=await p.setAutomaticTrial({enabled:!prefs.enabled});
    if(r?.ok!==true||typeof r.enabled!=='boolean')throw Error('unconfirmed');
    prefs.enabled=r.enabled;toggle.setAttribute('aria-checked',String(r.enabled));blocked=false;failures=0;lastEditAt=Date.now();
    show(r.enabled?'Ativa nas abas do inventário, com internet e sem edição.':'Desativada.');
   }catch{show('Não foi possível alterar a preferência. Confira a conta e as versões.')}
   finally{busy=false;await refresh()}
  };
  section.append(title,note,switchRow);main.prepend(section);refresh();
 }
 if(typeof settings05==='function'){
  const original=settings05;settings05=function(...args){const result=original.apply(this,args);mount();return result};
  if(view==='Ajustes')mount();
 }
 if(typeof render==='function'){const original=render;render=function(...args){const result=original.apply(this,args);mountHome();return result}}
 mountHome();
 addEventListener('inventory-local-saved',scheduleAfterSave);
 setInterval(tick,10000);
 addEventListener('online',()=>{lastEditAt=Date.now()});
 document.addEventListener('visibilitychange',()=>{if(!document.hidden)lastEditAt=Date.now()});
})();