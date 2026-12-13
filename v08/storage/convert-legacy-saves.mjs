// APK-only conversion of the classic HTML script. The reviewed call targets
// exclude the audit's false positives: local "go" callback and chat archive save.
import {parse} from 'acorn';
const fnTypes=new Set(['FunctionDeclaration','FunctionExpression','ArrowFunctionExpression']);
const targets=new Set(['save','change','save06b','applyPhoto06','useLink06','keepImages05']);
const astOf=source=>parse(source,{ecmaVersion:'latest',sourceType:'script',locations:true});
function walk(n,parents,visit){
 if(!n||typeof n.type!=='string')return;
 visit(n,parents);
 for(const [key,v] of Object.entries(n)){
  if(['loc','start','end'].includes(key))continue;
  if(Array.isArray(v))for(const child of v)walk(child,[...parents,n],visit);
  else if(v&&typeof v.type==='string')walk(v,[...parents,n],visit);
 }
}
export function convertLegacySaves(source){
 const ast=astOf(source),edits=new Map();
 const add=(i,s)=>{if(edits.has(i)&&edits.get(i)!==s)throw Error('overlapping_edit');edits.set(i,s)};
 let sites=0;
 walk(ast,[],(n,parents)=>{
  if(n.type!=='CallExpression'||n.callee.type!=='Identifier'||!targets.has(n.callee.name))return;
  if(parents.at(-1)?.type==='AwaitExpression')return;
  const owner=parents.findLast(a=>fnTypes.has(a.type));
  if(!owner)throw Error('top_level_save:'+n.loc.start.line);
  const parent=parents[parents.indexOf(owner)-1];
  if(owner.generator||parent?.type==='MethodDefinition'||(parent?.type==='Property'&&parent.method))throw Error('special_save_function');
  if(!owner.async)add(owner.start,'async ');
  add(n.start,'await ');sites++;
 });
 // Calls in template literal event handlers are not script AST calls.
 // They are terminal statements; save handles failure itself before rejecting.
 // The existing submitAdd aliases already await their predecessors.
 let output=source;
 for(const [i,value] of [...edits].sort((a,b)=>b[0]-a[0]))output=output.slice(0,i)+value+output.slice(i);
 // The native save gate is asynchronous, while the legacy gate can still
 // return a plain value; await supports both during the transition.
 const old='const result=localGate07.commit(db);';
 if(output.split(old).length!==2)throw Error('save_gate_anchor_changed');
 if(output.split('function save(){if(localSessionHeld07)').length!==2)throw Error('save_declaration_anchor_changed');
 output=output.replace('function save(){if(localSessionHeld07)','async function save(){if(localSessionHeld07)').replace(old,'const result=await localGate07.commit(db);');
 astOf(output);
 return {output,sites,edits:edits.size};
}
