import React, { useEffect, useRef, useState } from 'react';
import { ArrowRight, Book, Calendar, ChatBubble, Check, NavArrowRight, Plus, Refresh, Send, Trash } from 'iconoir-react';
import { api } from './api';
import { Back, dateLabel, Empty, ErrorNote, Header, Loading, Modal, uid, useClassData } from './ClassroomCommon';

function validUrl(text) {
  if(!text?.trim())return '';
  try{const parsed=new URL(text.trim());return ['http:','https:'].includes(parsed.protocol)&&!parsed.username&&!parsed.password?parsed.href:null;}catch{return null;}
}
function Materials({id,teacher}) {
  const request=useClassData('class.materials',{id});
  const [adding,setAdding]=useState(false),[title,setTitle]=useState(''),[body,setBody]=useState(''),[url,setUrl]=useState('');
  const [error,setError]=useState(''),[busy,setBusy]=useState(false);
  const close=()=>{if(!busy){setAdding(false);setError('');}};
  const save=async event=>{
    event.preventDefault();setError('');
    if(!title.trim() || (!body.trim() && !url.trim())){setError('Добавьте название и текст или ссылку.');return;}
    const link=validUrl(url);
    if(link===null){setError('Укажите полную ссылку, начинающуюся с https:// или http://.');return;}
    setBusy(true);
    try{await api('class.material.add',{id,title:title.trim(),body:body.trim(),url:link});setTitle('');setBody('');setUrl('');setAdding(false);request.reload();}
    catch(e){setError(e.message);}finally{setBusy(false);}
  };
  return <div className="cc-stack">{teacher && <div><button type="button" className="cc-btn cc-primary" onClick={()=>setAdding(true)}><Plus/>Добавить материал</button></div>}
    {request.loading?<Loading/>:request.error?<ErrorNote retry={request.reload}>{request.error}</ErrorNote>:request.value?.materials?.length?
      <div className="cc-resource-grid">{request.value.materials.map(material=><article key={material.id} className="cc-resource"><span className="cc-mini-symbol"><Book/></span><small>{dateLabel(material.createdAt)}</small>
        <h2>{material.title}</h2>{material.body && <p>{material.body}</p>}{validUrl(material.url) && <a className="cc-link" href={validUrl(material.url)} target="_blank" rel="noopener noreferrer">Открыть ссылку<ArrowRight/></a>}</article>)}</div>:
      <Empty title="Материалов пока нет">{teacher?'Добавьте текст урока или ссылку, чтобы ученики могли вернуться к ним после занятия.':'Здесь появятся материалы, которыми поделится преподаватель.'}</Empty>}
    {adding && <Modal title="Новый материал" onClose={close}><form className="cc-stack" onSubmit={save}>
      <label className="cc-field">Название<input value={title} autoFocus required maxLength={150} onChange={e=>setTitle(e.target.value)}/></label>
      <label className="cc-field">Текст<textarea rows={5} value={body} maxLength={15000} onChange={e=>setBody(e.target.value)}/></label>
      <label className="cc-field">Ссылка<input type="url" value={url} placeholder="https://" maxLength={2000} onChange={e=>setUrl(e.target.value)}/></label>
      <ErrorNote>{error}</ErrorNote><div className="cc-actions"><button className="cc-btn cc-primary" type="submit" disabled={busy}><Check/>{busy?'Добавляем…':'Добавить'}</button>
      <button className="cc-btn cc-secondary" type="button" disabled={busy} onClick={close}>Отмена</button></div></form></Modal>}
  </div>;
}
function Chat({id,user}) {
  const [messages,setMessages]=useState(null),[error,setError]=useState(''),[text,setText]=useState(''),[busy,setBusy]=useState(false);
  const [stamp,setStamp]=useState(0),[sendError,setSendError]=useState('');
  const client=useRef(uid()),listRef=useRef(null),stick=useRef(true);
  useEffect(()=>{
    let active=true,inFlight=false;
    const load=async()=>{
      if(inFlight || document.visibilityState==='hidden')return;
      inFlight=true;
      try{const result=await api('class.messages',{id});
        if(active){setMessages(previous=>previous?.length===result.messages.length && previous?.at(-1)?.id===result.messages.at(-1)?.id?previous:result.messages);setError('');}
      }catch(e){if(active)setError(e.message);}finally{inFlight=false;}
    };
    load();const timer=setInterval(load,10000);
    window.addEventListener('focus',load);document.addEventListener('visibilitychange',load);
    return()=>{active=false;clearInterval(timer);window.removeEventListener('focus',load);document.removeEventListener('visibilitychange',load);};
  },[id,stamp]);
  useEffect(()=>{if(stick.current && listRef.current)listRef.current.scrollTop=listRef.current.scrollHeight;},[messages]);
  const send=async event=>{
    event.preventDefault();if(!text.trim() || busy)return;
    setSendError('');setBusy(true);
    try{await api('class.message.send',{id,text:text.trim(),clientId:client.current});client.current=uid();setText('');stick.current=true;setStamp(v=>v+1);}
    catch(e){setSendError(e.message);}finally{setBusy(false);}
  };
  return <section className="cc-chat"><div className="cc-chat-bar"><span><GroupMark/>Чат группы</span>
      <button type="button" className="cc-icon-btn" onClick={()=>setStamp(v=>v+1)} aria-label="Обновить сообщения"><Refresh/></button></div>
    <div className="cc-messages" ref={listRef} role="log" aria-label="Сообщения группы" onScroll={e=>{const el=e.currentTarget;stick.current=el.scrollHeight-el.scrollTop-el.clientHeight<70;}}>
      {messages===null && !error?<Loading/>:messages?.length?messages.map(m=><div key={m.id} className={'cc-message' + (m.authorId===user.id?' cc-message-own':'')}>
        <small>{m.authorId===user.id?'Вы':m.authorName}{m.role==='teacher'?' · Преподаватель':''}</small><p>{m.text}</p><time dateTime={m.createdAt}>{dateLabel(m.createdAt,true)}</time></div>):
        <Empty image="welcome" title="Начните общение">Сообщения в этом чате видят преподаватель и участники группы.</Empty>}
    </div><ErrorNote retry={()=>setStamp(v=>v+1)}>{error}</ErrorNote>
    <form className="cc-compose" onSubmit={send}><label className="cc-field"><span className="cc-visually-hidden">Сообщение группе</span><textarea rows={2} placeholder="Сообщение группе…" maxLength={4000} value={text} onChange={e=>{setText(e.target.value);client.current=uid();}}/></label>
      <button type="submit" className="cc-btn cc-primary" disabled={busy || !text.trim()}><Send/><span>{busy?'Отправляем…':'Отправить'}</span></button></form>
    <ErrorNote>{sendError}</ErrorNote></section>;
}
function GroupMark(){return <ChatBubble aria-hidden="true"/>;}
function Schedule({id,teacher}) {
  const request=useClassData('class.schedule',{id});
  const [adding,setAdding]=useState(false),[title,setTitle]=useState(''),[starts,setStarts]=useState(''),[note,setNote]=useState('');
  const [error,setError]=useState(''),[busy,setBusy]=useState(false),[removal,setRemoval]=useState(null);
  const close=()=>{if(!busy){setAdding(false);setRemoval(null);setError('');}};
  const submit=async event=>{
    event.preventDefault();setError('');setBusy(true);
    try{
      if(removal){await api('class.event.remove',{id,eventId:removal.id});setRemoval(null);}
      else{const time=new Date(starts);if(!Number.isFinite(time.getTime()))throw new Error('Укажите дату и время занятия.');
        await api('class.event.add',{id,title:title.trim(),startsAt:time.toISOString(),note:note.trim()});
        setTitle('');setStarts('');setNote('');setAdding(false);}
      request.reload();
    }catch(e){setError(e.message);}finally{setBusy(false);}
  };
  return <div className="cc-stack">{teacher && <div><button type="button" className="cc-btn cc-primary" onClick={()=>setAdding(true)}><Plus/>Добавить занятие</button></div>}
    {request.loading?<Loading/>:request.error?<ErrorNote retry={request.reload}>{request.error}</ErrorNote>:request.value?.events?.length?
      <div className="cc-list">{request.value.events.map(ev=><article className="cc-event" key={ev.id}><div className="cc-day"><strong>{new Date(ev.startsAt).getDate()}</strong><small>{new Date(ev.startsAt).toLocaleDateString('ru-RU',{month:'short'})}</small></div>
        <div className="cc-row-main"><strong>{ev.title}</strong><small>{dateLabel(ev.startsAt,true)}</small>{ev.note && <p>{ev.note}</p>}</div>
        {teacher && <button type="button" className="cc-icon-btn" aria-label={'Удалить занятие '+ev.title} onClick={()=>setRemoval(ev)}><Trash/></button>}</article>)}</div>:
      <Empty title="Занятий в расписании пока нет">{teacher?'Добавьте тему и время следующего занятия.':'Преподаватель опубликует здесь даты следующих занятий.'}</Empty>}
    {(adding || removal) && <Modal title={removal?'Удалить занятие?':'Новое занятие'} onClose={close}><form onSubmit={submit} className="cc-stack">
      {removal?<p>Занятие «{removal.title}» исчезнет из расписания группы.</p>:<>
        <label className="cc-field">Тема занятия<input value={title} onChange={e=>setTitle(e.target.value)} required maxLength={150} autoFocus/></label>
        <label className="cc-field">Дата и местное время<input type="datetime-local" value={starts} required onChange={e=>setStarts(e.target.value)}/></label>
        <label className="cc-field">Заметка<textarea rows={3} value={note} maxLength={3000} onChange={e=>setNote(e.target.value)}/></label></>}
      <ErrorNote>{error}</ErrorNote><div className="cc-actions"><button type="submit" className="cc-btn cc-primary" disabled={busy}>{removal?'Удалить':'Добавить'}</button>
        <button type="button" className="cc-btn cc-secondary" disabled={busy} onClick={close}>Отмена</button></div></form></Modal>}
  </div>;
}
export default function Community({section,group,user,go}) {
  const teacher=user.role==='teacher',id=group.id;
  const title={materials:'Материалы',chat:'Общение с классом',schedule:'Расписание'}[section];
  return <div className="cc-view"><Back onClick={()=>go('classroom',id)}>В класс</Back><Header title={title} subtitle={group.name}/>
    {section==='materials'?<Materials id={id} teacher={teacher}/>:section==='chat'?<Chat id={id} user={user}/>:<Schedule id={id} teacher={teacher}/>}</div>;
}
