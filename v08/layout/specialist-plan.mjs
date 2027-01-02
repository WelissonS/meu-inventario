// Candidate task plan only. Never calls providers or reserves quota. A configured key is NOT permission.
const order=Object.freeze({
 purchase:['groq','gemini','openrouter'],
 label:['gemini','openrouter','groq'],
 research:['tavily','exa','firecrawl'],
 page:['firecrawl','exa','tavily'],
 image:['gemini','openrouter','groq']
});
export function planSpecialists(task,states){
 if(!Object.hasOwn(order,task))throw Error('product_task_invalid');
 const candidates=order[task].filter(id=>states?.[id]?.stored===true);
 return Object.freeze({task,candidates:Object.freeze(candidates),providerCallsEnabled:false,requiresCentralQuota:true,requiresExplicitConsent:true,paidFallback:false,automaticRetry:false,inventoryWritesEnabled:false});
}
