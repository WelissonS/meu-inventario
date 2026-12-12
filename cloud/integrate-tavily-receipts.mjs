export function integrateTavilyReceipts07(base){
 let s=base;const once=(a,b)=>{if(s.split(a).length!==2)throw Error('receipt anchor '+a.slice(0,80));s=s.replace(a,b)};
 // Close only known successful, exactly one-credit receipts; unknown delivery remains blocked.
 once('if(!tavilyCanReconcile(rows[0],quota))return {ok:false,pending:rows.length,quota,reason:"usage_not_yet_reconciled",searchCalls:0};','if(!tavilyCanReconcile(rows[0],quota)&&!tavilyKnownReceipt07(rows[0]))return {ok:false,pending:rows.length,quota,reason:"usage_not_yet_reconciled",searchCalls:0};');
 once('return {ok:true,reconciled:true,pending:0,quota,searchCalls:0};','return {ok:true,reconciled:true,pending:0,quota,accountCounterConfirmed:tavilyCanReconcile(rows[0],quota),searchCalls:0};');
 once('async function tavilyTryReconcile(db,env){',`function tavilyKnownReceipt07(row){
 if(row?.state!=="reserved"||row.http_status!==200||row.reported_credits!==1)return false;
 try{const q=JSON.parse(row.quota_before_json);return q.verified===true&&q.allowed===true&&q.overageUsage===0&&Number.isSafeInteger(q.used)&&q.used>=0&&Number.isSafeInteger(q.keyUsage)&&q.keyUsage>=0&&q.keyUsage<=q.used&&[1000,1500].includes(q.officialLimit)&&Number.isSafeInteger(q.keyLimit)&&q.keyLimit<=q.officialLimit&&q.used+1<=q.officialLimit&&q.keyUsage+1<=q.keyLimit}catch{return false}
 }
 async function tavilyAccountFloor07(db,quota,now){
  if(!quota.allowed||!quota.verified)return quota;
  // Use the current UTC calendar month as a conservative local floor, never instead of live provider validation.
  const d=new Date(now),start=Date.UTC(d.getUTCFullYear(),d.getUTCMonth(),1);
  const r=await db.prepare("SELECT MAX(CASE WHEN json_valid(quota_before_json) THEN CAST(json_extract(quota_before_json,'$.used') AS INTEGER)+reported_credits END) AS used, MAX(CASE WHEN json_valid(quota_before_json) THEN CAST(json_extract(quota_before_json,'$.keyUsage') AS INTEGER)+reported_credits END) AS key_used FROM tavily_usage_attempts WHERE scope='live' AND http_status=200 AND reported_credits=1 AND started_ms>=?").bind(start).first();
  if(!r)throw Error("receipt_floor_unavailable");
  const used=Math.max(quota.used,r.used??0),keyUsage=Math.max(quota.keyUsage,r.key_used??0),remaining=Math.max(0,Math.min(quota.officialLimit-used,quota.keyLimit-keyUsage));
  return {...quota,providerReportedUsed:quota.used,providerReportedKeyUsage:quota.keyUsage,used,keyUsage,remaining,allowed:remaining>=1&&keyUsage<=used,reason:remaining>=1&&keyUsage<=used?null:"local_receipt_limit",projectedAccountUsage:used+1};
 }
 async function tavilyTryReconcile(db,env){`);
 const begin=s.indexOf('async function tavilyTest('),end=s.indexOf('const CF_AI_MODEL',begin);if(begin<0||end<0)throw Error('handler');let h=s.slice(begin,end);const a='const quota=await externalQuota("tavily",env);if(!quota.allowed)';if(h.split(a).length!==2)throw Error('quota anchor');h=h.replace(a,'let quota;try{quota=await tavilyAccountFloor07(db,await externalQuota("tavily",env),now)}catch{await tavilyFinish(db,id,"response",503,null);return reply({ok:false,error:"tavily_counter_unavailable",providerCallBlocked:true},503,origin);}if(!quota.allowed)');
 h=h.replace('if(reconciled||credits!==null&&credits>1','if(reconciled||res.ok&&credits===1||credits!==null&&credits>1');
 h=h.replace('requiresQuotaReview:!reconciled','requiresQuotaReview:!reconciled&&credits!==1');
 s=s.slice(0,begin)+h+s.slice(end);return s;
}