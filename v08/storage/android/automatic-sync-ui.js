// Foreground-only automatic sync. Native code independently checks owner,
// root, checkpoint, persistent opt-in, rate limits and durable SQLite.
(()=>{
 if(window.__inventoryNativeBoot?.primaryStorage!=='sqlite')return;
 const plugin=()=>window.Capacitor?.Plugins?.InventoryGoogle;
 const prefs={enabled:false,identityVerified:false,driveVerified:false};
 let busy=false,blocked=false,failures=0,lastAttemptAt=null,lastEditAt=Date.now(),lastStatus='Desativada.';
 const interval=300000;
 const activity=()=>{lastEditAt=Date.now()};
 for(const e of ['pointerdown','keydown','input','change','touchstart','scroll'])document.addEventListener(e,activity,{capture:true,passive:true});
 function show(message){lastStatus=message;const node=document.querySelector('#native-auto-status');if(node)node.textContent=message}
 function idle(){
  if(document.hidden||navigator.onLine===false||localSessionHeld07||view!=='Início'||
     document.querySelector('dialog[open]')||localGate07.checkCurrent().status!=='current_matches')return false;
  const focus=document.activeElement;
  if(focus?.matches?.('input,textarea,select,[contenteditable=true]'))return false;
  try{return JSON.stringify(db)===JSON.stringify(JSON.parse(localGate07.getConfirmedRaw()))}catch{return false}
 }
 async function state(){
  const p=plugin();if(typeof p?.automaticTrialState!=='function')return null;
  const r=await p.automaticTrialState();
  if(r?.ok!==true)return null;
  prefs.enabled=r.enabled===true;prefs.identityVerified=r.identityVerified===true;prefs.driveVerified=r.driveVerified===true;
  return r;
 }
 const digest=async raw=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(raw))),b=>b.toString(16).padStart(2,'0')).join('');
 async function tick(){
  if(busy||blocked||!idle())return;
  busy=true;
  try{
   const r=await state();
   if(!r||r.busy!==false)return;
   if(!prefs.enabled){show('Desativada.');return}
   if(!prefs.identityVerified||!prefs.driveVerified){show('Pausada: conexão Google não confirmada.');return}
   const now=Date.now();
   const admission=automaticSyncAdmission({enabled:true,foreground:!document.hidden,online:navigator.onLine!==false,
    identityVerified:prefs.identityVerified,driveVerified:prefs.driveVerified,paired:true,busy:false,draft:!idle(),
    conflict:blocked,lastAttemptAt,lastEditAt,failures},now);
   if(!admission.allowed||lastAttemptAt!==null&&now-lastAttemptAt<interval)return;
   const original=localGate07.getConfirmedRaw(),interaction=lastEditAt;
   const hash=await digest(original);
   if(!idle()||interaction!==lastEditAt||original!==localGate07.getConfirmedRaw())return;
   lastAttemptAt=now;
   show('Conferindo versões…');
   const p=plugin(),result=await p.automaticPairedTrial({expectedLocalHash:hash});
   if(result?.ok!==true||result.testOnly!==true||result.automaticSync!==true||result.inventoryWritesEnabled!==false)throw Error('unconfirmed');
   if(result.action==='conflict'||result.action==='unpaired'){
    blocked=true;show('Pausada: versões conflitantes ou sem referência comum. Confira manualmente nos Ajustes.');return;
   }
   if(result.action==='cooldown'){failures=0;show('Aguardando próximo intervalo de sincronização.');return}
   if(result.action==='equal'||result.action==='published'&&result.verified===true){
    failures=0;show(result.action==='published'?'Alterações enviadas e conferidas.':'Inventário atualizado.');return;
   }
   if(result.action!=='receive_candidate'||typeof result.raw!=='string'||result.expectedLocalHash!==hash||
     new TextEncoder().encode(result.raw).length!==result.bytes||await digest(result.raw)!==result.sha256)throw Error('integrity');
   const candidate=JSON.parse(result.raw);
   if(candidate.schemaVersion!==1||!Array.isArray(candidate.items)||candidate.items.length!==result.itemCount||
     JSON.stringify(candidate)!==result.raw)throw Error('format');
   // Do not interrupt edits or navigate/reload the app after network I/O.
   if(!idle()||interaction!==lastEditAt||original!==localGate07.getConfirmedRaw()){
    show('Recebimento adiado: aplicativo em uso.');return;
   }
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
  }catch{
   failures++;
   if(failures>=AUTO_POLICY.maxFailures){blocked=true;show('Pausada após falhas. Confira a conexão e as versões manualmente.')}
   else show('Tentativa não confirmada. Dados locais preservados.');
  }finally{busy=false}
 }
 function mount(){
  const main=document.querySelector('#main');
  if(!main||main.querySelector('#native-auto-settings'))return;
  const section=document.createElement('section');section.id='native-auto-settings';section.className='card05';
  const title=document.createElement('h3');title.textContent='Sincronização automática · experimental';
  const note=document.createElement('p');note.id='native-auto-status';note.setAttribute('role','status');note.textContent=lastStatus;
  const toggle=document.createElement('button');toggle.type='button';toggle.textContent='Ativar sincronização automática';toggle.disabled=true;
  const refresh=async()=>{try{const r=await state();if(!r)return;toggle.textContent=prefs.enabled?'Desativar sincronização automática':'Ativar sincronização automática';toggle.disabled=false;note.textContent=prefs.enabled?(blocked?lastStatus:'Ativa na tela Início, com internet e sem edição.'):'Desativada.'}catch{note.textContent='Preferência não confirmada.'}};
  toggle.onclick=async()=>{
   if(busy)return;busy=true;toggle.disabled=true;
   try{
    const p=plugin();const r=await p.setAutomaticTrial({enabled:!prefs.enabled});
    if(r?.ok!==true||typeof r.enabled!=='boolean')throw Error('unconfirmed');
    blocked=false;failures=0;lastEditAt=Date.now();
    show(r.enabled?'Ativa na tela Início, com internet e sem edição.':'Desativada.');
   }catch{show('Não foi possível alterar a preferência. Confira a conta e as versões.')}
   finally{busy=false;await refresh()}
  };
  section.append(title,note,toggle);main.prepend(section);refresh();
 }
 if(typeof settings05==='function'){
  const original=settings05;settings05=function(...args){const result=original.apply(this,args);mount();return result};
  if(view==='Ajustes')mount();
 }
 setInterval(tick,20000);
 addEventListener('online',()=>{lastEditAt=Date.now()});
 document.addEventListener('visibilitychange',()=>{if(!document.hidden)lastEditAt=Date.now()});
})();