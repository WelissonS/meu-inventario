(()=>{
 const plugin=()=>window.Capacitor?.Plugins?.InventoryLocal;
 let busy=false;
 const primary=window.__inventoryNativeBoot?.primaryStorage==='sqlite';
 function actionRow(heading,detail,button){
  const row=document.createElement('div');row.className='mi08-action-row';
  const copy=document.createElement('div');copy.className='mi08-action-copy';copy.append(heading,detail);row.append(copy,button);return row;
 }
 function mount(){
   const layout=window.MI08;
   const localSlot=layout?.slot('local08'),syncSlot=layout?.slot('sync-manual08');
   const main=layout?(localSlot||syncSlot):document.querySelector('#main');
   if(!main||main.querySelector('#native-sqlite-diagnostic'))return;
   const box=document.createElement('section');box.id='native-sqlite-diagnostic';box.className='card05';
   const title=document.createElement('h3');title.textContent='Verificação do armazenamento';
   const note=document.createElement('p');note.setAttribute('role','status');note.textContent=primary?'SQLite ativo neste aparelho.':'O inventário ainda utiliza o armazenamento anterior.';
   const button=document.createElement('button');button.type='button';button.textContent='Verificar banco local';button.disabled=busy;
   button.onclick=async()=>{
     if(busy)return;busy=true;button.disabled=true;note.textContent='Verificando SQLite com dados fictícios…';
     try{
       const p=plugin();if(!p||typeof p.diagnostic!=='function')throw Error('unavailable');
       const r=await p.diagnostic();
       if(r?.ok!==true||r.checksPassed!==9||r.checksTotal!==9||r.diagnosticRemoved!==true||r.inventoryWritesEnabled!==false)throw Error('diagnostic_failed');
       note.textContent='SQLite validado: 9 de 9 verificações aprovadas. Banco de teste removido. Inventário preservado.';
     }catch{note.textContent='Verificação não confirmada. Nenhuma migração autorizada.'}
     finally{busy=false;button.disabled=false;}
   };
   const copy=document.createElement('button');copy.type='button';copy.textContent='Preparar e ativar SQLite';copy.disabled=busy;
   const copyNote=document.createElement('p');copyNote.setAttribute('role','status');
   copy.onclick=async()=>{
     if(busy)return;
     if(primary)return;
     busy=true;button.disabled=copy.disabled=true;
     let activationStarted=false;
     const block=e=>{e.preventDefault();e.stopImmediatePropagation()};
     const events=['click','submit','change','input','keydown','pointerdown'];
     for(const event of events)document.addEventListener(event,block,true);
     copyNote.textContent='Conferindo dados locais…';
     try{
       const p=plugin();
       if(!p||typeof p.prepareTrialCopy!=='function'||typeof p.inspectTrialCopy!=='function')throw Error('unavailable');
       const check=()=>{
         if(localSessionHeld07)return {status:'held'};
         const status=localGate07.checkCurrent();
         if(status.status!=='current_matches')return status;
         const raw=localStorageAdapter07.getItem(key);
         if(JSON.stringify(db)!==JSON.stringify(JSON.parse(raw)))return {status:'unsaved'};
         return status;
       };
       const r=await prepareLocalCopy({
         readRaw:()=>localStorageAdapter07.getItem(key),checkCurrent:check,
         prepare:payload=>p.prepareTrialCopy(payload),inspect:()=>p.inspectTrialCopy(),
         digest:async bytes=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),b=>b.toString(16).padStart(2,'0')).join('')
       });
       if(check().status!=='current_matches')throw Error('source_changed');
       const raw=localStorageAdapter07.getItem(key);
       const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(raw))),b=>b.toString(16).padStart(2,'0')).join('');
       if(hash!==r.sha256||check().status!=='current_matches'||localStorageAdapter07.getItem(key)!==raw)throw Error('source_changed');
       if(typeof p.activateTrialStorage!=='function')throw Error('activation_unavailable');
       // Freeze the old save gate before the native dialog: no background save
       // can change the source while the native activation is in progress.
       localSessionHeld07=true;activationStarted=true;
       const result=await p.activateTrialStorage({raw});
       if(result?.ok!==true||result.primaryStorage!=='sqlite'||result.reloadRequired!==true)throw Error('activation_unconfirmed');
       location.reload();
     }catch{copyNote.textContent=activationStarted?'Transição não confirmada nesta tela. Reabra o aplicativo para verificar.':'Cópia não confirmada. Nenhum dado anterior foi substituído.';if(activationStarted)location.reload()}
     finally{if(!activationStarted){for(const event of events)document.removeEventListener(event,block,true);busy=false;button.disabled=copy.disabled=false;}}
   };
   if(localSlot){box.classList.add('mi08-compact');button.textContent='Verificar';box.append(actionRow(title,note,button))}else box.append(title,note,button);if(!primary)box.append(copy,copyNote);
   if(primary&&!localSlot){
     const sync=document.createElement('button');sync.type='button';sync.textContent='Conferir sincronização no Drive';sync.disabled=busy;
     const status=document.createElement('p');status.setAttribute('role','status');status.textContent='Verificação experimental, sem enviar ou baixar produtos.';
     sync.onclick=async()=>{
       if(busy)return;busy=true;sync.disabled=button.disabled=true;status.textContent='Conferindo pasta Sincronização…';
       try{
         const p=window.Capacitor?.Plugins?.InventoryGoogle;
         if(!p||typeof p.inspectTrialSync!=='function')throw Error('unavailable');
         const r=await p.inspectTrialSync();
         if(r?.ok!==true||r.readOnly!==true||r.testOnly!==true||r.listingComplete!==true||r.inventoryWritesEnabled!==false||!Number.isSafeInteger(r.receiptCount)||r.receiptCount<0)throw Error('unconfirmed');
         status.textContent='Pasta conferida: '+r.receiptCount+' registro(s) experimental(is) de versão. Nenhum produto enviado ou recebido.';
       }catch{status.textContent='Não foi possível confirmar a pasta. Confira a conexão com Google e tente novamente. Seus dados locais permanecem intactos.'}
       finally{busy=false;sync.disabled=button.disabled=false}
     };
     const publish=document.createElement('button');publish.type='button';publish.textContent='Enviar primeira cópia experimental';publish.disabled=busy;
     const publication=document.createElement('p');publication.setAttribute('role','status');
     publish.onclick=async()=>{
       if(busy)return;
       if(localSessionHeld07||localGate07.checkCurrent().status!=='current_matches'){publication.textContent='Conclua a edição antes de enviar.';return}
       try{
         if(JSON.stringify(db)!==JSON.stringify(JSON.parse(localGate07.getConfirmedRaw()))){publication.textContent='Existem alterações não gravadas. Salve antes de enviar.';return}
       }catch{publication.textContent='Dados locais não confirmados.';return}
       busy=true;publish.disabled=sync.disabled=button.disabled=true;
       const block=e=>{e.preventDefault();e.stopImmediatePropagation()};
       const events=['click','submit','change','input','keydown','pointerdown'];
       for(const event of events)document.addEventListener(event,block,true);
       publication.textContent='Preparando publicação experimental…';
       try{
         const p=window.Capacitor?.Plugins?.InventoryGoogle;
         if(!p||typeof p.publishTrialInventory!=='function')throw Error('unavailable');
         const r=await p.publishTrialInventory();
         if(r?.ok!==true||r.testOnly!==true||r.published!==true||r.verified!==true||r.inventoryWritesEnabled!==false||r.automaticSync!==false)throw Error('unconfirmed');
         publication.textContent='Cópia experimental enviada e conferida: '+r.itemCount+' grupo(s). Nenhum dado local substituído.';
       }catch(e){
         publication.textContent=e?.code==='cancelled'?'Envio cancelado.':'Envio não confirmado. Não apague arquivos nem altere o inventário experimental antes de conferir. A cópia local foi preservada.';
       }finally{
         for(const event of events)document.removeEventListener(event,block,true);
         busy=false;publish.disabled=sync.disabled=button.disabled=false;
       }
     };
     const recover=document.createElement('button');recover.type='button';recover.textContent='Recuperar primeira cópia experimental';recover.disabled=busy;
     const recovery=document.createElement('p');recovery.setAttribute('role','status');
     recover.onclick=async()=>{
       if(busy||localSessionHeld07)return;
       const gate=localGate07;
       const digest=async raw=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(raw))),b=>b.toString(16).padStart(2,'0')).join('');
       let original;
       try{
         original=gate.getConfirmedRaw();
         const data=JSON.parse(original);
         if(gate.checkCurrent().status!=='current_matches'||JSON.stringify(db)!==JSON.stringify(data)||
            data.items.length||(data.generalNotes||[]).length||(data.shopping||[]).length){
           recovery.textContent='A recuperação inicial exige inventário vazio, sem notas ou compras locais.';return;
         }
       }catch{recovery.textContent='Dados locais não confirmados.';return}
       busy=true;recover.disabled=sync.disabled=publish.disabled=button.disabled=true;
       const block=e=>{e.preventDefault();e.stopImmediatePropagation()};
       const events=['click','submit','change','input','keydown','pointerdown'];
       for(const event of events)document.addEventListener(event,block,true);
       let saving=false;
       recovery.textContent='Conferindo a cópia experimental no Drive…';
       try{
         const p=window.Capacitor?.Plugins?.InventoryGoogle;
         if(!p||typeof p.recoverInitialTrial!=='function')throw Error('unavailable');
         const r=await p.recoverInitialTrial();
         if(r?.ok!==true||r.testOnly!==true||r.verified!==true||typeof r.raw!=='string'||
            new TextEncoder().encode(r.raw).length!==r.bytes||await digest(r.raw)!==r.sha256||
            await digest(original)!==r.expectedLocalHash)throw Error('recovery_integrity');
         const candidate=JSON.parse(r.raw);
         if(candidate.schemaVersion!==1||!Array.isArray(candidate.items)||candidate.items.length!==r.itemCount||
            JSON.stringify(candidate)!==r.raw)throw Error('recovery_format');
         if(localSessionHeld07||gate.checkCurrent().status!=='current_matches'||gate.getConfirmedRaw()!==original||
            JSON.stringify(db)!==JSON.stringify(JSON.parse(original)))throw Error('recovery_local_changed');
         saving=true;localSessionHeld07=true;
         const saved=await gate.commit(candidate);
         if(saved?.saved!==true||gate.getConfirmedRaw()!==r.raw)throw Error('recovery_save');
         location.reload();
       }catch(e){
         recovery.textContent=e?.code==='cancelled'?'Recuperação cancelada.':'Recuperação não confirmada. Nenhum arquivo no Drive foi alterado.';
         if(saving){location.reload();}
       }finally{
         if(!saving){for(const event of events)document.removeEventListener(event,block,true);
           busy=false;recover.disabled=sync.disabled=publish.disabled=button.disabled=false;}
       }
     };
     const pair=document.createElement('button');pair.type='button';pair.textContent='Conferir versões dos aparelhos';pair.disabled=busy;
     const paired=document.createElement('p');paired.setAttribute('role','status');
     pair.onclick=async()=>{
       if(busy||localSessionHeld07||localGate07.checkCurrent().status!=='current_matches')return;
       busy=true;pair.disabled=button.disabled=true;
       paired.textContent='Comparando inventário local com a versão do Drive…';
       try{
         const p=window.Capacitor?.Plugins?.InventoryGoogle;
         if(!p||typeof p.inspectPairedTrial!=='function')throw Error('unavailable');
         const r=await p.inspectPairedTrial();
         const labels={equal:'Versões iguais. Referência de sincronização registrada neste aparelho.',unpaired:'Dados diferentes e sem referência comum. Revisão necessária.',push_candidate:'Alterações locais identificadas. Use Enviar atualização experimental.',pull_candidate:'Nova versão no Drive identificada. Use Receber atualização experimental.',conflict:'Alterações nos dois lados. Nenhum dado substituído.'};
         if(r?.ok!==true||r.testOnly!==true||r.inventoryWritesEnabled!==false||r.automaticSync!==false||!Object.hasOwn(labels,r.action))throw Error('unconfirmed');
         paired.textContent=labels[r.action];
       }catch{paired.textContent='Não foi possível confirmar as versões. Nenhum produto foi alterado.'}
       finally{busy=false;pair.disabled=button.disabled=false}
     };
     const receive=document.createElement('button');receive.type='button';receive.textContent='Receber atualização experimental';receive.disabled=busy;
     const received=document.createElement('p');received.setAttribute('role','status');
     receive.onclick=async()=>{
       if(busy||localSessionHeld07||localGate07.checkCurrent().status!=='current_matches')return;
       const gate=localGate07;
       const original=gate.getConfirmedRaw();
       const digest=async raw=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(raw))),b=>b.toString(16).padStart(2,'0')).join('');
       try{if(JSON.stringify(db)!==JSON.stringify(JSON.parse(original)))throw Error('unsaved')}
       catch{received.textContent='Conclua a edição antes de receber uma atualização.';return}
       busy=true;receive.disabled=true;
       const block=e=>{e.preventDefault();e.stopImmediatePropagation()};
       const events=['click','submit','change','input','keydown','pointerdown'];
       for(const event of events)document.addEventListener(event,block,true);
       let saving=false;
       received.textContent='Verificando a versão comum e as alterações do Drive…';
       try{
         const p=window.Capacitor?.Plugins?.InventoryGoogle;
         if(!p||typeof p.receivePairedTrial!=='function')throw Error('unavailable');
         const r=await p.receivePairedTrial();
         if(r?.ok!==true||r.testOnly!==true||r.automaticSync!==false||r.inventoryWritesEnabled!==false)throw Error('unconfirmed');
         if(r.action!=='receive_candidate'){
           const labels={equal:'O inventário já está atualizado.',unpaired:'Sem versão comum registrada. Nenhum dado substituído.',push_candidate:'Há alterações locais. Nenhum dado substituído.',conflict:'Conflito entre aparelhos. Nenhum dado substituído.'};
           if(!Object.hasOwn(labels,r.action))throw Error('unconfirmed');
           received.textContent=labels[r.action];return;
         }
         if(typeof r.raw!=='string'||new TextEncoder().encode(r.raw).length!==r.bytes||
            await digest(r.raw)!==r.sha256||await digest(original)!==r.expectedLocalHash)throw Error('integrity');
         const candidate=JSON.parse(r.raw);
         if(candidate.schemaVersion!==1||!Array.isArray(candidate.items)||candidate.items.length!==r.itemCount||
            JSON.stringify(candidate)!==r.raw)throw Error('format');
         if(localSessionHeld07||gate.checkCurrent().status!=='current_matches'||gate.getConfirmedRaw()!==original||
            JSON.stringify(db)!==JSON.stringify(JSON.parse(original)))throw Error('local_changed');
         saving=true;localSessionHeld07=true;
         const saved=await gate.commit(candidate);
         if(saved?.saved!==true||gate.getConfirmedRaw()!==r.raw)throw Error('save');
         // Acknowledge only after the SQLite gate has verified durable content.
         // If Drive advanced again, the next explicit check handles the discrepancy.
         try{await p.inspectPairedTrial()}catch{}
         location.reload();
       }catch(e){
         received.textContent=e?.code==='cancelled'?'Recebimento cancelado.':'Recebimento não confirmado. Nenhum arquivo do Drive foi alterado.';
         if(saving)location.reload();
       }finally{
         if(!saving){for(const event of events)document.removeEventListener(event,block,true);busy=false;receive.disabled=false}
       }
     };
     const send=document.createElement('button');send.type='button';send.textContent='Enviar atualização experimental';send.disabled=busy;
     const sent=document.createElement('p');sent.setAttribute('role','status');
     send.onclick=async()=>{
       if(busy||localSessionHeld07||localGate07.checkCurrent().status!=='current_matches')return;
       try{if(JSON.stringify(db)!==JSON.stringify(JSON.parse(localGate07.getConfirmedRaw())))throw Error('unsaved')}
       catch{sent.textContent='Conclua a edição antes de enviar.';return}
       busy=true;send.disabled=true;
       const block=e=>{e.preventDefault();e.stopImmediatePropagation()};
       const events=['click','submit','change','input','keydown','pointerdown'];
       for(const event of events)document.addEventListener(event,block,true);
       sent.textContent='Conferindo versão comum e preparando atualização…';
       try{
         const p=window.Capacitor?.Plugins?.InventoryGoogle;
         if(!p||typeof p.sendPairedTrial!=='function')throw Error('unavailable');
         const r=await p.sendPairedTrial();
         if(r?.ok!==true||r.testOnly!==true||r.inventoryWritesEnabled!==false||r.automaticSync!==false)throw Error('unconfirmed');
         const labels={equal:'O inventário já está atualizado.',unpaired:'Registre a referência comum antes de editar.',pull_candidate:'Existe uma versão mais recente no Drive. Receba antes de enviar.',conflict:'Conflito entre aparelhos. Nenhum dado substituído.'};
         if(r.action==='published'&&r.verified===true)sent.textContent='Atualização enviada e conferida: '+r.itemCount+' grupo(s). Versão anterior preservada.';
         else if(Object.hasOwn(labels,r.action))sent.textContent=labels[r.action];
         else throw Error('unconfirmed');
       }catch(e){
         sent.textContent=e?.code==='cancelled'?'Envio cancelado.':'Envio não confirmado. Confira as versões antes de editar ou tentar novamente.';
       }finally{
         for(const event of events)document.removeEventListener(event,block,true);
         busy=false;send.disabled=false;
       }
     };
     if(syncSlot){
       title.textContent='Conferir versões';
       const advanced=document.createElement('details'),summary=document.createElement('summary');
       summary.textContent='Avançado · operações manuais experimentais';
       advanced.append(summary,send,sent,receive,received,publish,publication,recover,recovery);
       box.classList.add('mi08-compact');pair.textContent='Conferir';sync.textContent='Verificar';const syncTitle=document.createElement('h3');syncTitle.textContent='Pasta no Drive';box.replaceChildren(actionRow(title,paired,pair),actionRow(syncTitle,status,sync),advanced);
     }else box.append(sync,status,publish,publication,recover,recovery,pair,paired,send,sent,receive,received);
   }
   main.prepend(box);
   if(primary&&localSlot){
     const usage=document.createElement('section');usage.className='card05 mi08-usage mi08-compact';
     const h=document.createElement('h3');h.textContent='Espaço do banco local';
     const total=document.createElement('p');total.className='mi08-usage-total';total.textContent='Medindo…';total.setAttribute('role','status');
     const meter=document.createElement('div');meter.className='mi08-usage-meter';meter.hidden=true;
     const database=document.createElement('span'),aux=document.createElement('span');meter.append(database,aux);
     const detail=document.createElement('p');detail.className='note05';
     const warning=document.createElement('p');warning.className='note05';warning.textContent='Somente arquivos SQLite. Fotos incorporadas já fazem parte do banco. Conversas, cache e outros arquivos ainda não foram medidos. Nenhuma limpeza automática é realizada.';
     const refresh=document.createElement('button');refresh.type='button';refresh.textContent='Medir';
     const fmt=n=>n<1024?n+' B':n<1048576?(n/1024).toLocaleString('pt-BR',{maximumFractionDigits:1})+' KB':(n/1048576).toLocaleString('pt-BR',{maximumFractionDigits:2})+' MB';
     let measuring=false;
     async function measure(){
       if(measuring)return;measuring=true;refresh.disabled=true;
       try{
         const r=await plugin()?.storageUsage();
         if(r?.ok!==true||r.scope!=='sqlite_files_only'||![r.databaseBytes,r.sidecarBytes,r.totalBytes].every(n=>Number.isSafeInteger(n)&&n>=0)||r.totalBytes!==r.databaseBytes+r.sidecarBytes||r.totalBytes===0)throw Error('usage_unconfirmed');
         total.textContent=fmt(r.totalBytes);database.style.width=(100*r.databaseBytes/r.totalBytes)+'%';aux.style.width=(100*r.sidecarBytes/r.totalBytes)+'%';meter.hidden=false;
         detail.textContent='Banco: '+fmt(r.databaseBytes)+' · Arquivos auxiliares: '+fmt(r.sidecarBytes);
       }catch{total.textContent='Medição não confirmada';meter.hidden=true;detail.textContent='Tente novamente quando o armazenamento estiver disponível.'}
       finally{measuring=false;refresh.disabled=false}
     }
     refresh.onclick=measure;usage.append(actionRow(h,total,refresh),meter,detail,warning);main.prepend(usage);measure();
   }
 }
 if(typeof settings05==='function'){
   const original=settings05;settings05=function(...args){const result=original.apply(this,args);mount();return result;};
   if(typeof view!=='undefined'&&view==='Ajustes')mount();
 }
})();