(() => {
 const plugin=()=>window.Capacitor?.Plugins?.InventoryGoogle;
 async function applyTop(){try{const r=await plugin()?.safeTop();if(Number.isFinite(r?.top)&&r.top>=0&&r.top<=160)document.documentElement.style.setProperty('--inventory-native-top',r.top+'px')}catch{}}
 addEventListener('resize',applyTop);addEventListener('orientationchange',applyTop);document.addEventListener('visibilitychange',()=>{if(!document.hidden)applyTop()});applyTop();
 // The legacy app still runs offline. Google credential trial is deliberately separate.
 function panel(){
  const main=document.querySelector('#main');if(!main||main.querySelector('#native-google-trial'))return;
  const box=document.createElement('section');box.id='native-google-trial';box.className='card05';
  const title=document.createElement('h3');title.textContent='Conta Google · experimental';
  const note=document.createElement('p');note.textContent='Verificando disponibilidade. Nenhum dado será enviado ao Drive.';
  const b=document.createElement('button');b.type='button';b.className='primary';b.textContent='Continuar com Google';b.disabled=true;
  const drive=document.createElement('p');drive.textContent='Google Drive: não autorizado. A sincronização ainda não está ativa.';
  box.append(title,note,b,drive);main.prepend(box);
  Promise.resolve().then(()=>plugin()?.status()).then(r=>{if(r?.configured===true){note.textContent='Teste do seletor nativo. Não vincula nem sincroniza o inventário.';b.disabled=false}else note.textContent='Aguardando configuração das credenciais Google.'}).catch(()=>{note.textContent='Integração nativa indisponível.'});
  b.onclick=async()=>{b.disabled=true;try{const r=await plugin().signIn();note.textContent=r?.credentialReceived===true?'Credencial recebida. Verificação de identidade e vínculo ainda pendentes.':'Seleção não confirmada.'}catch{note.textContent='Login não concluído. Nenhuma alteração no inventário.'}finally{b.disabled=false}};
 }
 if(typeof settings05==='function'){const original=settings05;settings05=function(...args){const r=original.apply(this,args);panel();return r};if(typeof view!=='undefined'&&view==='Ajustes')panel()}
})();
