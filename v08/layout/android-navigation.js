// Native back navigation. Keep the original routes, edit actions and save gates.
(()=>{
 // Tabs are siblings, never a chronological browsing trail.
 const originalGo=go;
 go=function(v,...args){if(v!=='Ajustes'||view!=='Ajustes')set06=null;return originalGo.call(this,v,...args)};
 function blocked(){
  try{return localSessionHeld07||document.body.hasAttribute('aria-busy')||
    localGate07.checkCurrent().status==='pending'}catch{return true}
 }
 function closeDialog(d){
  if(d.id==='native-update-prompt'||d.id==='confirm04'){
   d.dispatchEvent(new Event('cancel',{cancelable:true}));return;
  }
  const editing=!!d.querySelector('input:not([type=hidden]):not([type=button]):not([readonly]):not([disabled]),textarea:not([readonly]):not([disabled]),select:not([disabled]),[contenteditable=true]');
  if(editing&&!confirm('Voltar e descartar alterações que ainda não foram salvas nesta tela?'))return;
  if(d.id==='dlg'){
   const back=d.querySelector('.dtop05 button[aria-label="Voltar"],button.back[onclick],button[aria-label="Fechar foto"]');
   if(back&&!back.disabled){back.click();return}
   closeDlg();return;
  }
  if(d.id==='dlg06'){close2();return}
  if(d.dispatchEvent(new Event('cancel',{cancelable:true}))&&d.open)d.close();
 }
 // Track modal opening order, including reused dialogs.
 const dialogs=[];
 const nativeShow=HTMLDialogElement.prototype.showModal;
 HTMLDialogElement.prototype.showModal=function(...args){
  const result=nativeShow.apply(this,args);
  const ix=dialogs.indexOf(this);if(ix>=0)dialogs.splice(ix,1);dialogs.push(this);
  return result;
 };
 window.__inventoryAndroidBack=function(){
  if(blocked())return 'handled';
  const open=dialogs.filter(d=>d.isConnected&&d.open);
  const modal=open.at(-1)||Array.from(document.querySelectorAll('dialog[open]')).at(-1);
  if(modal){closeDialog(modal);return 'handled'}
  const popup=document.querySelector('.mi08-history[open],.mi08-attachments[open]');
  if(popup){popup.open=false;return 'handled'}
  if(view==='Assistente'&&chatRemoteBusy07)return 'handled';
  if(view==='Ajustes'&&set06){closeSet06();return 'handled'}
  if(view!=='Início'){go('Início');return 'handled'}
  return confirm('Sair do Meu Inventário? Seus dados salvos serão mantidos.')?'exit':'handled';
 };
})();
