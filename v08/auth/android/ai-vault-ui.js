(() => {
 const providers=[["gemini","Gemini","Texto e imagem"],["groq","Groq","Texto e imagem (modelos compatíveis)"],["openrouter","OpenRouter","Texto e imagem (modelos gratuitos compatíveis)"],["tavily","Tavily","Pesquisa de produtos"],["exa","Exa","Pesquisa de produtos"],["firecrawl","Firecrawl","Pesquisa e extração de páginas"]];
 const plugin=()=>window.Capacitor?.Plugins?.InventoryGoogle;
 let pending=false;
 function mount(){
  const slot=document.getElementById('mi08-ai-vault');if(!slot||slot.dataset.mounted)return;
  slot.dataset.mounted='true';
  const status=document.createElement('p');status.setAttribute('role','status');status.textContent='Verifique a conta Google para gerenciar as chaves.';
  const refresh=document.createElement('button');refresh.type='button';refresh.textContent='Verificar chaves';
  const list=document.createElement('div');list.className='list05';
  const rows=new Map();
  for(const [id,name,role] of providers){
   const row=document.createElement('div');row.className='srow05';
   const tx=document.createElement('span');tx.className='tx';
   const title=document.createElement('strong');title.textContent=name;
   const label=document.createElement('small');label.textContent=role;
   const state=document.createElement('small');state.textContent='Não verificado';
   const edit=document.createElement('button');edit.type='button';edit.className='btn05 sm06';edit.textContent='Adicionar';edit.disabled=true;
   tx.append(title,label,state);row.append(tx,edit);list.append(row);rows.set(id,{state,edit});
   edit.onclick=async()=>{
    if(pending||!slot.isConnected)return;pending=true;disable();
    try{const r=await plugin()?.aiKeyEdit({id});if(r?.cancelled===true)status.textContent='Operação cancelada.';else if(r?.ok===true)status.textContent='Chave guardada neste aparelho. Ainda não testada.';else throw Error('unconfirmed');}
    catch{status.textContent='Não foi possível confirmar a gravação. Verifique a conta Google.'}
    finally{pending=false;if(slot.isConnected)await check();}
   };
  }
  function disable(){refresh.disabled=true;for(const r of rows.values())r.edit.disabled=true;}
  async function check(){
   if(pending||!slot.isConnected)return;pending=true;disable();
   for(const r of rows.values()){r.state.textContent='A verificar';r.edit.textContent='Adicionar';}
   try{
    const r=await plugin()?.aiKeyStatus();
    if(r?.ok!==true||!Array.isArray(r.providers))throw Error('unconfirmed');
    if(!slot.isConnected)return;
    for(const p of r.providers){
     const row=rows.get(p.id);if(!row)continue;
     if(p.state==='missing'){row.state.textContent='Sem chave';row.edit.disabled=false;}
     else if(p.state==='stored_not_verified'&&p.stored===true&&typeof p.tail==='string'&&/^[!-~]{4}$/.test(p.tail)){row.state.textContent='•••• '+p.tail+' · Guardada, não testada';row.edit.textContent='Substituir';row.edit.disabled=false;}
     else row.state.textContent='Cofre indisponível';
    }
    status.textContent='Chaves locais · sincronização e uso pelas IAs ainda não habilitados.';
   }catch{status.textContent='Conecte sua conta Google e tente novamente.';for(const r of rows.values())r.state.textContent='Não confirmado';}
   finally{pending=false;if(slot.isConnected)refresh.disabled=false;}
  }
  refresh.onclick=check;slot.append(status,refresh,list);
 }
 if(typeof settings05==='function'){const original=settings05;settings05=function(...args){const r=original.apply(this,args);mount();return r;};mount();}
})();
