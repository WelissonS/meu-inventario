(()=>{
 const plugin=()=>window.Capacitor?.Plugins?.InventoryLocal;
 let busy=false;
 function mount(){
   const main=document.querySelector('#main');
   if(!main||main.querySelector('#native-sqlite-diagnostic'))return;
   const box=document.createElement('section');box.id='native-sqlite-diagnostic';box.className='card05';
   const title=document.createElement('h3');title.textContent='Armazenamento local · experimental';
   const note=document.createElement('p');note.setAttribute('role','status');note.textContent='O inventário ainda utiliza o armazenamento anterior. SQLite em validação.';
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
   const copy=document.createElement('button');copy.type='button';copy.textContent='Preparar cópia SQLite';copy.disabled=busy;
   const copyNote=document.createElement('p');copyNote.setAttribute('role','status');
   copy.onclick=async()=>{
     if(busy)return;
     busy=true;button.disabled=copy.disabled=true;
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
       copyNote.textContent='Cópia SQLite conferida: '+r.itemCount+' grupos. Armazenamento anterior preservado e ainda ativo.';
     }catch{copyNote.textContent='Cópia não confirmada. Nenhum dado anterior foi substituído. A ativação permanece bloqueada.'}
     finally{busy=false;button.disabled=copy.disabled=false;}
   };
   box.append(title,note,button,copy,copyNote);main.prepend(box);
 }
 if(typeof settings05==='function'){
   const original=settings05;settings05=function(...args){const result=original.apply(this,args);mount();return result;};
   if(typeof view!=='undefined'&&view==='Ajustes')mount();
 }
})();