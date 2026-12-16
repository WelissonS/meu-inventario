// Android-only opt-in reminder controls; no product data leaves the device.
(()=>{
 if(window.__inventoryNativeBoot?.primaryStorage!=='sqlite')return;
 const plugin=()=>window.Capacitor?.Plugins?.InventoryExpiry;
 function mount(){
  if(view!=='Ajustes'||set06!=='alertas')return;
  const main=document.getElementById('main');
  if(!main||main.querySelector('#mi08-expiry-settings'))return;
  const box=document.createElement('section');box.id='mi08-expiry-settings';box.className='card05 mi08-compact';
  box.innerHTML='<h3>Notificações Android</h3><p class="note05">Lembretes locais de vencimento, mesmo com o aplicativo fechado. O horário depende do Android.</p><div class="srow05"><span class="tx"><strong>Lembretes de vencimento</strong></span><button type="button" class="sw05" role="switch" aria-label="Lembretes de vencimento" aria-checked="false" disabled></button></div><div class="srow05"><label class="tx" for="mi08-expiry-days">Avisar com antecedência</label><select id="mi08-expiry-days" disabled><option value="7">7 dias</option><option value="30">30 dias</option></select></div><div class="g2_05"><button type="button" class="btn05" data-test disabled>Testar notificação</button><button type="button" class="btn05" data-system>Som e permissões</button></div><p role="status" class="note05"></p>';
  main.prepend(box);
  const toggle=box.querySelector('[role=switch]'),days=box.querySelector('select'),test=box.querySelector('[data-test]'),system=box.querySelector('[data-system]'),note=box.querySelector('[role=status]');
  let enabled=false,busy=false;
  function render(r){
   if(!box.isConnected)return;
   if(r?.ok!==true)throw Error('state');
   enabled=r.enabled===true;
   toggle.setAttribute('aria-checked',String(enabled));
   days.value=r.days===30?'30':'7';
   toggle.disabled=false;days.disabled=!enabled;test.disabled=!enabled||r.allowed!==true;
   note.textContent=enabled?(r.allowed?(r.scheduled===true?'Ativadas · até um lembrete de vencimento por dia. Horário definido pelo Android.':'Ativadas, mas agendamento não confirmado. Volte a esta tela para verificar novamente.'):'Permissão bloqueada nas configurações do Android.'):'Desativadas neste aparelho.';
  }
  async function run(action,params){
   if(busy)return;busy=true;toggle.disabled=days.disabled=test.disabled=system.disabled=true;
   try{render(await plugin()[action](params));if(action==='test')note.textContent='Notificação de teste solicitada.'}
   catch(e){
    try{render(await plugin().status())}catch{}
    note.textContent=e?.code==='permission_denied'?'Permita notificações nas configurações do Android.':'Não foi possível confirmar a operação. Confira as permissões.';
   }finally{busy=false;if(box.isConnected)system.disabled=false}
  }
  toggle.onclick=()=>run('configure',{enabled:!enabled,days:Number(days.value)});
  days.onchange=()=>run('configure',{enabled:true,days:Number(days.value)});
  test.onclick=()=>run('test');
  system.onclick=()=>run('openSettings');
  // Re-read system permission and job state after returning from Settings.
  const refresh=()=>{if(box.isConnected&&!document.hidden)run('status')};
  document.addEventListener('visibilitychange',refresh);
  const observer=new MutationObserver(()=>{if(!box.isConnected){document.removeEventListener('visibilitychange',refresh);observer.disconnect()}});
  observer.observe(document.body,{childList:true,subtree:true});
  run('status');
 }
 const original=settings05;settings05=function(...args){const r=original.apply(this,args);mount();return r};
 if(view==='Ajustes')mount();
 function check(){try{plugin()?.checkSoon().catch(()=>{})}catch{}}
 addEventListener('inventory-local-saved',check);
 document.addEventListener('visibilitychange',()=>{if(!document.hidden)check()});
 check();
})();
