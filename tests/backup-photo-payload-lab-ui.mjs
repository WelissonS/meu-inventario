import {runNativePayloadLab} from './backup-photo-payload-lab.mjs';
const by=id=>document.getElementById(id);let attempted=false;
by('run').addEventListener('click',async()=>{
 if(attempted)return;attempted=true;by('run').disabled=true;by('status').textContent='Verificando…';
 try{
  if(!globalThis.isSecureContext||typeof globalThis.createImageBitmap!=='function'||!globalThis.crypto?.subtle)throw Error('native_decoder_unavailable');
  const r=await runNativePayloadLab();
  if(r.nativeDecoderUsed!==true||r.passed!==r.total||r.total!==14)throw Error('native_verification_unconfirmed');
  by('count').textContent=r.passed+'/'+r.total;by('decoder').textContent='createImageBitmap — confirmado';
  for(const f of ['json','single-json-zip','split-zip']){const m=r.measurements[f];by(f).textContent='Aprovado · '+m.candidateBytes+' bytes reconstruídos · '+m.elapsedMs+' ms'}
  by('limit').textContent='Bloqueio confirmado nos três formatos';by('pixels').textContent='Cabeçalho de 12 MP retido';
  by('status').textContent='Todas as verificações concluídas. Nenhum dado do inventário foi alterado.';
 }catch(e){by('status').textContent='Teste não confirmado: '+(e instanceof Error?e.message:'erro desconhecido')}
});
