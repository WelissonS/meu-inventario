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
   box.append(title,note,button);main.prepend(box);
 }
 if(typeof settings05==='function'){
   const original=settings05;settings05=function(...args){const result=original.apply(this,args);mount();return result;};
   if(typeof view!=='undefined'&&view==='Ajustes')mount();
 }
})();