import React,{useEffect,useState} from 'react';
import {LoadSignal} from './StatusPages'
import {api} from './api';
const names={'lesson.save':'Сохранение','ai.extract':'Распознавание','ai.generate':'Подготовка упражнений','ai.gaps':'Подбор пропусков','assignment.publish':'Назначение','lesson.archive':'Изменение статуса','lesson.duplicate':'Копирование'};
export function LessonHistory({id,version}){
  const [open,setOpen]=useState(false),[rows,setRows]=useState(null),[error,setError]=useState('');
  useEffect(()=>{if(!open||!id)return;const c=new AbortController();setError('');
    api('lesson.history',{id},{signal:c.signal}).then(v=>{if(!c.signal.aborted)setRows(v.events);}).catch(e=>{if(!c.signal.aborted)setError(e.message);});return()=>c.abort();},[id,open,version]);
  if(!id)return null;
  return <details className="cc-detail worksheet-history" onToggle={e=>setOpen(e.currentTarget.open)}><summary>История работы</summary>
    {error?<p role="alert">{error}</p>:!rows?<LoadSignal as="p" role="status">Загружаем историю…</LoadSignal>:rows.length?<ol>{rows.map((event,i)=><li key={i}><span>{names[event.operation]||event.operation}{event.status==='failed'?' · Не завершено':''}</span><small>{new Date(event.createdAt).toLocaleString(document.documentElement.lang,{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'})}{event.result?.version?' · v'+event.result.version:''}</small></li>)}</ol>:<p>Здесь появятся следующие изменения работы.</p>}
  </details>;
}
export function SourceLinks({blocks,preview}){
 const unique=new Map();for(const b of blocks||[]){if(b.sourceId&&!unique.has(b.sourceId))unique.set(b.sourceId,b.sourceName||'Исходный материал');}
 if(!unique.size&&!preview)return null;
 return <details className={'cc-detail worksheet-history'+(preview?' cq-paper':'')}><summary>{preview?'Сверить с исходной страницей':'Исходные файлы'}</summary>
   {preview&&<img src={preview} alt="Исходная страница для сверки текста"/>}
   {unique.size>0&&<ul>{[...unique].map(([id,name])=><li key={id}><a target="_blank" rel="noopener" href={'/api/media?sheet='+encodeURIComponent(id)}>{name}</a></li>)}</ul>}
 </details>;
}
