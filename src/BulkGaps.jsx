import React,{useState} from 'react';
import {Check,Plus} from 'iconoir-react';
import {api} from './api';
import {localGaps} from '../server/gap-tools';

export function BulkGaps({initial,remaining,onAdd,draftId}){
 const [mode,setMode]=useState('articles'),[text,setText]=useState(null),[terms,setTerms]=useState(''),[list,setList]=useState(null),[error,setError]=useState(''),[busy,setBusy]=useState(false);
 const source=text??initial,reset=action=>{action();setList(null);setError('');};
 async function propose(){if(busy)return;setBusy(true);setError('');
   try{const values=['verbs','nouns','adjectives'].includes(mode)?(await api('ai.gaps',{source,mode,draftId})).items:localGaps(source,mode,terms);
     setList(values.map((it,i)=>({...it,chosen:i<remaining})));if(!values.length)setError('Совпадений пока нет. Измените правило или исходный текст.');}
   catch(e){setError(e.message);}finally{setBusy(false);}}
 return <details className="cc-detail worksheet-bulk"><summary>Создать несколько пропусков</summary><div className="cc-stack">
  <label className="cc-field">Текст упражнения<textarea maxLength="12000" value={source} onChange={e=>reset(()=>setText(e.target.value))} rows="4"/></label>
  <label className="cc-field">Что превратить в пропуски<select value={mode} onChange={e=>reset(()=>setMode(e.target.value))}>
    {Object.entries({articles:'Артикли',prepositions:'Предлоги',verbs:'Глаголы',nouns:'Существительные',adjectives:'Прилагательные',parentheses:'Слова в скобках',terms:'Мои слова и выражения'}).map(([v,n])=><option key={v} value={v}>{n}</option>)}</select></label>
  {mode==='terms'&&<label className="cc-field">Слова через запятую<input maxLength="500" value={terms} onChange={e=>reset(()=>setTerms(e.target.value))}/></label>}
  <button type="button" className="cc-btn cc-secondary" onClick={propose} disabled={!source.trim()||busy||(mode==='terms'&&!terms.trim())}>{busy?'Ищем пропуски…':'Предложить пропуски'}</button>
  {list?.map((row,i)=><div className="cc-block" key={i}><label className="cc-checkbox"><input type="checkbox" checked={row.chosen} onChange={e=>setList(v=>v.map((r,j)=>i===j?{...r,chosen:e.target.checked}:r))}/><span lang="en">{row.prompt}</span></label>
    {row.chosen&&<label className="cc-field">Ключ<input value={row.answer} placeholder={row.cue||'Ответ'} onChange={e=>setList(v=>v.map((r,j)=>i===j?{...r,answer:e.target.value}:r))}/></label>}</div>)}
  {list?.length>0&&<button type="button" className="cc-btn cc-primary" disabled={!list.some(r=>r.chosen)||list.filter(r=>r.chosen).some(r=>!r.answer.trim())||list.filter(r=>r.chosen).length>remaining} onClick={()=>{onAdd(list.filter(r=>r.chosen).map(({chosen,cue,...item})=>item));setList(null);}}><Plus/>Добавить выбранные</button>}
  {error&&<p role="status">{error}</p>}</div></details>;
}
