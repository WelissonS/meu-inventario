export function integrateProductLookup07(base){
 let s=base;
 const once=(a,b)=>{if(s.split(a).length!==2)throw Error('product_lookup_anchor: '+a.slice(0,70));s=s.replace(a,b)};
 once('function tavilyProductConfig(b){',"// Product name lookup, not a general-purpose search proxy. All results require review.\nfunction tavilyAnyProduct07(b){\n if(!b||b.mode!=='product_lookup'||b.freeConfirmed!==true||Object.keys(b).sort().join(',')!=='field,freeConfirmed,mode,productName'||!Object.hasOwn(TAVILY_FIELDS,b.field)||typeof b.productName!=='string')return null;\n const name=b.productName.trim().normalize('NFC');\n if(name.length<3||name.length>100||!/^[\\p{L}\\p{N}][\\p{L}\\p{N} .,+%°()&'’/-]*$/u.test(name)||!/\\p{L}/u.test(name)||/https?|www\\.|[0-9]{11,}/i.test(name))return null;\n return {mode:'product_lookup',productId:null,field:b.field,label:name,query:name+' '+TAVILY_FIELDS[b.field]+' Brasil',domains:[],terms:[],exclude:[],stage:'initial'};\n}\nfunction tavilyPublicSource07(u){\n const h=u.hostname.toLowerCase();\n return u.protocol==='https:'&&!u.username&&!u.password&&!u.port&&h.length<=253&&/^[a-z0-9-]+(?:\\.[a-z0-9-]+)+$/.test(h)&&/[a-z]{2,}$/.test(h)&&!/\\.(?:local|localhost|internal|test|invalid|example|onion|home|lan)$/.test(h)&&!h.split('.').some(x=>!x||x.startsWith('-')||x.endsWith('-'));\n}\n"+'\nfunction tavilyProductConfig(b){\n if(b?.mode==="product_lookup")return tavilyAnyProduct07(b);');
 once('...(cfg.mode==="product_research"?{country:"brazil"}:{}),include_domains:[...cfg.domains],include_domains_mode:"restrict",','...(["product_research","product_lookup"].includes(cfg.mode)?{country:"brazil"}:{}),...(cfg.mode==="product_lookup"?{}:{include_domains:[...cfg.domains],include_domains_mode:"restrict"}),');
 once('||!cfg.domains.some(d=>h===d||h.endsWith("."+d)))return null;', '||(cfg.mode==="product_lookup"?!tavilyPublicSource07(u):!cfg.domains.some(d=>h===d||h.endsWith("."+d))))return null;');
 once('sourceType:"official_domain_candidate",verifiedProductMatch:false','sourceType:cfg.mode==="product_lookup"?"unverified_web_candidate":"official_domain_candidate",verifiedProductMatch:false');
 once('productMatch:cfg.mode==="product_research"?tavilyRegionalMatch(source,cfg):tavilyMatchHint(source,cfg)','productMatch:cfg.mode==="product_lookup"?{classification:"insufficient_evidence",identityVerified:false,formulaVersionVerified:false}:cfg.mode==="product_research"?tavilyRegionalMatch(source,cfg):tavilyMatchHint(source,cfg)');
 const begin=s.indexOf('async function tavilyTest('),end=s.indexOf('const CF_AI_MODEL',begin);
 if(begin<0||end<0)throw Error('tavily_handler_missing');
 const handler=s.slice(begin,end),a='>512)throw Error("too_large");b=await readLimited(req);';
 if(handler.split(a).length!==2)throw Error('tavily_body_anchor');
 s=s.slice(0,begin)+handler.replace(a,'>512)throw Error("too_large");b=await readLimited(req,512);')+s.slice(end);
 return s;
}
