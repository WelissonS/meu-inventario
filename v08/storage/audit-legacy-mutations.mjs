// Build-time only: identify direct and transitive inventory mutations in the
// classic script. Do not install generated code until every reported boundary
// (top-level, indirect callback, inline handler, alias) has been reviewed.
import {parse} from 'acorn';
import {readFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';

const fnTypes=new Set(['FunctionDeclaration','FunctionExpression','ArrowFunctionExpression']);
const parseScript=source=>parse(source,{ecmaVersion:'latest',sourceType:'script',locations:true});
function walk(node,ancestors,visit){
 if(!node||typeof node.type!=='string')return;
 visit(node,ancestors);
 for(const [key,value] of Object.entries(node)){
  if(key==='loc'||key==='start'||key==='end')continue;
  if(Array.isArray(value))for(const child of value)walk(child,[...ancestors,node],visit);
  else if(value&&typeof value.type==='string')walk(value,[...ancestors,node],visit);
 }
}
function functionName(node,parent){
 if(node.id?.name)return node.id.name;
 if(parent?.type==='VariableDeclarator'&&parent.id.type==='Identifier')return parent.id.name;
 if(parent?.type==='AssignmentExpression'&&parent.left.type==='Identifier')return parent.left.name;
 return null;
}
export function auditLegacyMutations(source){
 const ast=parseScript(source), functions=new Map(),calls=[],references=[],inline=[];
 walk(ast,[],(n,parents)=>{
  const parent=parents.at(-1);
  if(fnTypes.has(n.type))functions.set(n,{name:functionName(n,parent),parent});
  if(n.type==='CallExpression'&&n.callee.type==='Identifier'){
   const owner=parents.findLast(a=>fnTypes.has(a.type))??null;
   calls.push({node:n,owner,name:n.callee.name,awaited:parent?.type==='AwaitExpression'});
  }
  if(n.type==='Identifier')references.push({n,parent});
  if(n.type==='TemplateElement'&&/\b(?:save|change)\s*\(/.test(n.value.raw))
   inline.push({line:n.loc.start.line,kind:'template_handler',count:[...n.value.raw.matchAll(/\b(?:save|change)\s*\(/g)].length});
 });
 const names=new Set(['save','change','save06b']), affected=new Set();
 // Conservative closure over names, including overwritten declarations.
 // It is an audit, not a scope-resolved compiler: shadowing can over-report.
 let changed=true;
 while(changed){
  changed=false;
  for(const c of calls){
   if(!names.has(c.name)||!c.owner||affected.has(c.owner))continue;
   affected.add(c.owner);changed=true;
   const name=functions.get(c.owner)?.name;
   if(name)names.add(name);
  }
 }
 const sites=calls.filter(c=>names.has(c.name)).map(c=>({
  line:c.node.loc.start.line,callee:c.name,owner:c.owner?functions.get(c.owner)?.name??'(callback)':'(top-level)',
  awaited:c.awaited,ownerAsync:c.owner?.async===true
 }));
 const indirect=references.filter(({n,parent})=>{
  if(!names.has(n.name))return false;
  if(parent?.type==='CallExpression'&&parent.callee===n)return false;
  if(fnTypes.has(parent?.type)&&parent.id===n)return false;
  if(parent?.type==='VariableDeclarator'&&parent.id===n)return false;
  if(parent?.type==='AssignmentExpression'&&parent.left===n)return false;
  if(parent?.type==='MemberExpression'&&parent.property===n&&!parent.computed)return false;
  if(parent?.type==='Property'&&parent.key===n&&!parent.computed&&!parent.shorthand)return false;
  return true;
 }).map(({n,parent})=>({line:n.loc.start.line,name:n.name,kind:parent?.type??'unknown'}));
 return {names:[...names].sort(),sites,inline,indirect,functions:[...affected].map(n=>({line:n.loc.start.line,name:functions.get(n)?.name??'(callback)',async:n.async===true,generator:n.generator===true}))};
}
export function planDirectAwait(source){
 const ast=parseScript(source), edits=new Map(), unresolved=[];
 const roots=new Set(['save','change','save06b']);
 const add=(index,value)=>{if(edits.has(index)&&edits.get(index)!==value)throw Error('overlapping_edit');edits.set(index,value)};
 walk(ast,[],(n,parents)=>{
  if(n.type!=='CallExpression'||n.callee.type!=='Identifier'||!roots.has(n.callee.name))return;
  if(parents.at(-1)?.type==='AwaitExpression')return;
  const owner=parents.findLast(a=>fnTypes.has(a.type));
  if(!owner){unresolved.push({line:n.loc.start.line,reason:'top_level_call'});return;}
  const parent=parents[parents.indexOf(owner)-1];
  if(owner.generator||parent?.type==='MethodDefinition'||(parent?.type==='Property'&&parent.method)){
   unresolved.push({line:n.loc.start.line,reason:'special_function'});return;
  }
  if(!owner.async)add(owner.start,'async ');
  add(n.start,'await ');
 });
 let output=source;
 for(const [index,value] of [...edits].sort((a,b)=>b[0]-a[0]))output=output.slice(0,index)+value+output.slice(index);
 parseScript(output);
 return {output,edits:edits.size,unresolved};
}
if(process.argv[1]===fileURLToPath(import.meta.url)){
 const html=await readFile(new URL('../../index.html',import.meta.url),'utf8');
 const start=html.indexOf('<script>'),end=html.lastIndexOf('</script>');
 if(start<0||end<=start)throw Error('legacy_script_missing');
 const script=html.slice(start+8,end);
 const audit=auditLegacyMutations(script);
 const plan=planDirectAwait(script);
 console.log(JSON.stringify({audit,plannedEdits:plan.edits,unresolved:plan.unresolved,activationEnabled:false},null,2));
}
