// General text chat, staged source only. Mount AFTER the existing Worker owner Access check.
const CHAT_MODEL07='nvidia/nemotron-3.5-super-vl:free';
const CHAT_PATH07='/v1/assistant/openrouter/chat';
const CHAT_STATUS07='/v1/assistant/openrouter/status';
const CHAT_SYSTEM07='Você é o assistente do Meu Inventário. Responda em português do Brasil, de forma clara e concisa. Não afirme conhecer dados do inventário não fornecidos. Não execute ações, não invente dados de produtos, não recomende uso de medicamentos. Não peça chaves ou senhas. Não pesquise na internet.';
function chatInput07(b){
 if(!b||typeof b!=='object'||Array.isArray(b)||Object.keys(b).sort().join(',')!=='freeConfirmed,messages'||b.freeConfirmed!==true||!Array.isArray(b.messages)||b.messages.length<1||b.messages.length>9||b.messages.length%2!==1)return null;
 let bytes=0;const out=[];
 for(let i=0;i<b.messages.length;i++){const m=b.messages[i];if(!m||Object.keys(m).sort().join(',')!=='role,text'||m.role!==(i%2?'assistant':'user')||typeof m.text!=='string'||!m.text.trim()||m.text.length>1600)return null;bytes+=new TextEncoder().encode(m.text).length;if(bytes>6000)return null;out.push({role:m.role,content:m.text});}
 return out;
}
async function assistantChatRoute07(req,env,origin,dep){
 const result=(status,body)=>dep.reply({automaticRetry:false,paidFallback:false,inventoryWritesEnabled:false,...body},status,origin);
 const ready=env.ASSISTANT_OPENROUTER_ENABLED==='1'&&!!env.OPENROUTER_API_KEY&&dep.model===CHAT_MODEL07;
 if(req.method==='GET')return result(200,{ok:true,enabled:ready,provider:'openrouter',model:CHAT_MODEL07,accountBillingVerified:false});
 if(!ready)return result(503,{ok:false,error:'chat_not_released',providerCallBlocked:true});
 if(req.method!=='POST'||req.headers.get('Origin')!==dep.selfOrigin||req.headers.get('X-Inventory-Intent')!=='assistant-chat-v1'||new URL(req.url).search)return result(403,{ok:false,error:'chat_intent_required',providerCallBlocked:true});
 let messages;try{if(!/^application\/json(?:;|$)/i.test(req.headers.get('Content-Type')||''))throw Error();const reader=req.body?.getReader();if(!reader)throw Error();const dec=new TextDecoder('utf-8',{fatal:true});let raw='',size=0;try{while(true){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>18000){await reader.cancel();throw Error()}raw+=dec.decode(value,{stream:true})}raw+=dec.decode()}finally{reader.releaseLock()}messages=chatInput07(JSON.parse(raw))}catch{}
 if(!messages)return result(400,{ok:false,error:'chat_input_invalid',providerCallBlocked:true});
 let admission;try{admission=await dep.admission(env)}catch{}
 if(!admission?.allowed)return result(503,{ok:false,error:'storage_admission_denied',providerCallBlocked:true});
 const db=env.INVENTORY_DB,id=crypto.randomUUID(),now=Date.now();
 // Reuse the production OpenRouter reservation SQL/table; no new storage resource.
 let reservation;try{reservation=await db.prepare(dep.reserveSql).bind(id,'live',now).run()}catch{}
 if(reservation?.success!==true||reservation?.meta?.changes!==1)return result(429,{ok:false,error:'chat_quota_or_counter_guard',providerCallBlocked:true});
 const finish=async(state,status,usage)=>{try{const r=await db.prepare("UPDATE openrouter_usage_attempts SET state=?,http_status=?,input_tokens=?,output_tokens=?,total_tokens=? WHERE id=? AND scope='live' AND state='reserved'").bind(state,status,dep.tokenCount(usage?.prompt_tokens),dep.tokenCount(usage?.completion_tokens),dep.tokenCount(usage?.total_tokens),id).run();return r?.success===true&&r.meta?.changes===1}catch{return false}};
 let quota;try{quota=await dep.quota('openrouter',env)}catch{}
 if(quota?.allowed!==true||quota?.verified!==true){await finish('response',429,null);return result(429,{ok:false,error:'chat_free_quota_unconfirmed',providerCallBlocked:true})}
 let response,j=null;
 try{
  response=await dep.transport('https://openrouter.ai/api/v1/chat/completions',{method:'POST',headers:{Authorization:'Bearer '+env.OPENROUTER_API_KEY,'Content-Type':'application/json'},redirect:'manual',signal:AbortSignal.timeout(35000),body:JSON.stringify({model:CHAT_MODEL07,messages:[{role:'system',content:CHAT_SYSTEM07},...messages],max_tokens:512,stream:false,provider:{allow_fallbacks:false,max_price:{prompt:0,completion:0,request:0,image:0},require_parameters:true}})});
 }catch(e){await finish('transport_error',null,null);return result(502,{ok:false,error:'chat_delivery_unconfirmed',transportIssue:e?.name==='TimeoutError'||e?.name==='AbortError'?'timeout':'connection_or_runtime',requiresReview:true})}
 if(response.ok){try{j=await response.json()}catch{await finish('response',response.status,null);return result(502,{ok:false,error:'chat_provider_invalid_json',upstreamStatus:response.status,requiresReview:true})}}else if(response.body)await response.body.cancel().catch(()=>{});
 const saved=await finish('response',response.status,j?.usage);
 if(!saved)return result(503,{ok:false,error:'chat_usage_unconfirmed',requiresReview:true});
 if(!response.ok)return result(response.status===429?429:502,{ok:false,error:'chat_provider_unavailable',upstreamStatus:response.status});
 if(j?.usage?.cost!==undefined&&Number(j.usage.cost)!==0)return result(502,{ok:false,error:'unexpected_reported_cost',requiresReview:true});
 const answer=j?.choices?.[0]?.message?.content;
 if(typeof answer!=='string'||!answer.trim()||answer.length>12000)return result(502,{ok:false,error:'chat_response_invalid'});
 return result(200,{ok:true,provider:'openrouter',model:CHAT_MODEL07,answer,reportedCost:j?.usage?.cost===undefined?null:0,accountBillingVerified:false});
}
