import {parse} from '@babel/parser';
const hasRussian=value=>typeof value==='string' && /[А-Яа-яЁё]/.test(value);
function normalJsx(value){const lines=value.replace(/\r/g,'').split('\n');return lines.map((line,i)=>{line=line.replace(/\t/g,' ');if(i>0)line=line.trimStart();if(i<lines.length-1)line=line.trimEnd();return line;}).filter(Boolean).join(' ');}
// Transform only the application's own UI literals. User content and lesson data stay intact.
export function uiStrings(source){
 const edits=[];const tree=parse(source,{sourceType:'module',plugins:['jsx']});
 function visit(node,parent){if(!node||typeof node!=='object')return;
  if(node.type==='JSXText'&&hasRussian(node.value)){const value=normalJsx(node.value);edits.push({start:node.start,end:node.end,value,format:'jsx'});return;}
  if(node.type==='StringLiteral'&&hasRussian(node.value)&&!(parent?.key===node&&!parent.computed)&&parent?.type!=='ImportDeclaration'){
   edits.push({start:node.start,end:node.end,value:node.value,format:parent?.type==='JSXAttribute'?'jsx':'js'});return;
  }
  if(node.type==='TemplateElement'&&hasRussian(node.value.cooked)){edits.push({start:node.start,end:node.end,value:node.value.cooked,format:'template'});return;}
  for(const [k,v] of Object.entries(node))if(!['loc','extra','comments','leadingComments','trailingComments'].includes(k)){if(Array.isArray(v))v.forEach(x=>visit(x,node));else visit(v,node);}
 }
 visit(tree,null);return edits;
}
export function uiLanguage(){return {name:'speechy-interface-language',enforce:'pre',transform(source,id){if(!/\/src\/[^/?]+\.(?:jsx|js)$/.test(id)||/\/locale\.js$/.test(id))return;const edits=uiStrings(source);if(!edits.length)return;for(const e of edits.sort((a,b)=>b.start-a.start)){const call='__speechyUI('+JSON.stringify(e.value)+')';const replacement=e.format==='template'?'${'+call+'}':e.format==='jsx'?'{'+call+'}':call;source=source.slice(0,e.start)+replacement+source.slice(e.end);}return {code:"import { uiText as __speechyUI } from '/src/locale.js';\n"+source,map:null};}};}
