import React,{useRef} from 'react';
export function ExerciseText({text}){
 const value=String(text||'');
 if(!/[*\n]/.test(value))return value;
 return value.split('\n').map((line,i)=><React.Fragment key={i}>{i>0&&<br/>}{line.split(/(\*\*[^*\n]+\*\*|\*[^*\n]+\*)/g).map((part,k)=>part.startsWith('**')&&part.endsWith('**')&&part.length>4?<strong key={k}>{part.slice(2,-2)}</strong>:part.startsWith('*')&&part.endsWith('*')&&part.length>2?<em key={k}>{part.slice(1,-1)}</em>:part)}</React.Fragment>);
}
export function FormatField({value='',update}){
 const input=useRef(null);
 function apply(kind){const el=input.current;let first=el.selectionStart,last=el.selectionEnd;
   if(first===last){first=value.lastIndexOf('\n',Math.max(0,first-1))+1;const next=value.indexOf('\n',last);last=next===-1?value.length:next;}
   const selected=value.slice(first,last),mark=kind==='bold'?'**':'*';
   const replacement=kind==='list'?selected.split('\n').map((row,i)=>(i+1)+'. '+row.replace(/^\d+\.\s+/, '')).join('\n'):mark+selected+mark;
   update(value.slice(0,first)+replacement+value.slice(last));
   requestAnimationFrame(()=>{el.focus();el.setSelectionRange(first+(kind==='list'?0:mark.length),first+replacement.length-(kind==='list'?0:mark.length));});}
 return <div><label className="cc-field">Контекст перед вопросом<textarea ref={input} rows={3} value={value} maxLength={4000} onChange={e=>update(e.target.value)}/></label>
  <div className="worksheet-toolbar" aria-label="Оформление текста"><button type="button" disabled={!value} aria-label="Полужирный" onMouseDown={e=>e.preventDefault()} onClick={()=>apply('bold')}><b>B</b></button>
  <button type="button" disabled={!value} aria-label="Курсив" onMouseDown={e=>e.preventDefault()} onClick={()=>apply('italic')}><em>I</em></button>
  <button type="button" disabled={!value} aria-label="Нумерованный список" onMouseDown={e=>e.preventDefault()} onClick={()=>apply('list')}>1. 2.</button></div></div>;
}

