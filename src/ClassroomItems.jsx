import {ExerciseText,FormatField} from './ExerciseText';
import './listening-playback.css';
import React, { useEffect, useRef, useState } from 'react';
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, Check, ChatBubble, Copy, EditPencil, Eye, MagicWand, Microphone, NavArrowDown, Plus, SoundHigh, Sparks, Square, Trash, Upload, Xmark } from 'iconoir-react';
import { api } from './api';
import { gradeAnswer } from '../server/grading.js';
import { Empty, ErrorNote, itemMechanic, lessonVersion, Modal, TYPES, uid, VERSIONS } from './ClassroomCommon';
import { PhraseSpeaker } from './PracticeVoice';
import { usePracticeRecorder } from './PracticeAudio';

const SCENARIOS = [
  ['В кафе','Ordering food and drinks at a café'],
  ['В путешествии','Checking in at a hotel and asking about local sights'],
  ['Собеседование','A job interview: experience, strengths and goals'],
  ['Знакомство','Meeting a new neighbour and finding shared interests']
];
const placeholder = {
  gap:'Yesterday she ___ to school.',choice:'Which word completes the sentence?',
  multi:'Select all the adjectives.',order:'Put the words in the correct order.',
  bank:'Build a sentence using the word bank.',match:'Match the words with their meanings.',
  listening:'Listen and write what you hear.',conversation:'Talk to your tutor about the topic.',
  pronunciation:'Произнесите фразу',translation:'Выберите правильный перевод'
};
import {BulkGaps} from './BulkGaps';
function blankItem(mechanic='gap') {
  const type=mechanic==='translation'?'choice':mechanic;
  return {id:uid(),type,prompt:'',answer:'',alternatives:[],explanation:'',hint:'',options:[],
    ...(type==='match' ? {pairs:[['',''],['','']]} : {}),
    ...(type==='conversation' ? {prompt:placeholder.conversation,topic:SCENARIOS[0][1]} : {}),
    ...(mechanic==='translation'?{presentation:'translation',prompt:placeholder.translation,audioText:''}:{}),
    ...(mechanic==='pronunciation'?{prompt:placeholder.pronunciation,audioText:''}:{}),
    caseSensitive:false,ignorePunctuation:true,allowTypos:false};
}
function parseChoices(answer) {
  try { const values=JSON.parse(answer || '[]');return Array.isArray(values)?values:[]; } catch {return [];}
}
export function tidyAI(item) {
  const mechanic=itemMechanic(item);
  const initial=blankItem(TYPES[mechanic]?mechanic:'gap'),type=initial.type;
  const base={...initial,...item,type,id:initial.id};
  base.answer=Array.isArray(base.answer) ? JSON.stringify(base.answer) : String(base.answer || '');
  if(type==='pronunciation') base.answer=base.audioText=base.audioText || base.answer;
  if (!Array.isArray(base.options)) base.options=[];
  if (!Array.isArray(base.alternatives)) base.alternatives=[];
  if (type==='match') base.pairs=(base.pairs || []).map(p=>Array.isArray(p)?p:[p.left || '',p.right || '']);
  return base;
}
function Lines({value, onChange, ...props}) {
  return <textarea rows={3} value={(value || []).join('\n')} onChange={event=>onChange(event.target.value.split('\n'))} {...props}/>;
}
function Scenario({value,onChange}) {
  const preset = SCENARIOS.find(option=>option[1]===value);
  return <div className="cc-stack cc-compact"><label className="cc-field">Сценарий разговора
    <select value={preset?.[1] || '_custom'} onChange={e=>onChange(e.target.value==='_custom'?'':e.target.value)}>
      {SCENARIOS.map(([title,topic])=><option key={topic} value={topic}>{title}</option>)}<option value="_custom">Своя тема</option></select></label>
    {!preset && <label className="cc-field">Тема и роли<textarea rows={2} placeholder="Например, ученик заказывает билет, ассистент работает в кассе." value={value || ''}
      maxLength={4000} onChange={e=>onChange(e.target.value)}/></label>}</div>;
}
function AudioField({item,onChange}) {
  const inputRef=useRef(null);
  const [busy,setBusy]=useState(false),[error,setError]=useState('');
  const settings=item.listening||{}, latest=useRef(settings);latest.current=settings;
  const [duration,setDuration]=useState(0);
  const updateSettings=patch=>onChange({listening:{...latest.current,...patch}});
  const changeSource=url=>{setDuration(0);onChange({audioUrl:url,listening:{...latest.current,start:0,end:null,clipUrl:''}});};
  const upload=async file=>{
    if (!file) return;
    setError('');setBusy(true);
    try {
      if (file.size>3*1024*1024) throw new Error('Выберите аудиофайл размером до 3 МБ.');
      const audio=await new Promise((resolve,reject)=>{
        const reader=new FileReader();reader.onload=()=>resolve(reader.result);
        reader.onerror=()=>reject(new Error('Не удалось прочитать аудиофайл.'));reader.readAsDataURL(file);
      });
      const data=await api('media.upload',{audio});
      changeSource(data.url);
    } catch(e) {setError(e.message);} finally {setBusy(false);if(inputRef.current)inputRef.current.value='';}
  };
  return <div className="cc-stack cc-compact cc-listening-editor">{!item.audioUrl&&<label className="cc-field">Текст для озвучивания
    <textarea rows={2} maxLength={4000} value={item.audioText || ''} placeholder="Например, The next train leaves at quarter past nine."
      onChange={e=>onChange({audioText:e.target.value})}/></label>}
    <input ref={inputRef} tabIndex={-1} className="cc-visually-hidden" type="file" accept="audio/*" aria-label="Аудиовложение" onChange={e=>upload(e.target.files?.[0])}/>
    {item.audioUrl && <><div className="cc-filebar"><audio controls preload="metadata" src={item.audioUrl} onLoadedMetadata={e=>setDuration(Number.isFinite(e.currentTarget.duration)?e.currentTarget.duration:0)}/>
      <button type="button" className="cc-icon-btn" onClick={()=>changeSource('')} aria-label="Убрать аудиофайл"><Trash/></button></div>
      <div className="cc-audio-range"><label className="cc-field">Начало фрагмента, с<input type="number" step=".1" min="0" max={duration||undefined}
        value={settings.start??0} onChange={e=>updateSettings({start:e.target.value,clipUrl:''})}/></label>
      <label className="cc-field">Конец фрагмента, с<input type="number" step=".1" min="0" max={duration||undefined} placeholder="До конца записи"
        value={settings.end??''} onChange={e=>updateSettings({end:e.target.value===''?null:e.target.value,clipUrl:''})}/></label></div>
      {duration>0&&<small className="cc-help">Длительность записи · {Math.round(duration*10)/10} с</small>}</>}
    <div><button type="button" className="cc-btn cc-secondary cc-btn-small" disabled={busy} onClick={()=>inputRef.current?.click()}><Upload/>
      {busy?'Загружаем…':item.audioUrl?'Заменить аудиофайл':'Загрузить аудиофайл'}</button> <small className="cc-help">До 3 МБ</small></div>
    <label className="cc-field">Прослушивания<select aria-label="Прослушивания" value={settings.limit==null?'unlimited':'limited'} onChange={e=>updateSettings({limit:e.target.value==='limited'?2:null})}>
      <option value="unlimited">Без ограничений</option><option value="limited">С ограничением</option></select></label>
    {settings.limit!=null&&<label className="cc-field">Число прослушиваний<input type="number" min="1" max="99" step="1" value={settings.limit} onChange={e=>updateSettings({limit:e.target.value})}/></label>}
    <label className="cc-field">Внутренняя расшифровка<textarea rows={2} maxLength={4000} value={settings.transcript||''} placeholder="Только для преподавателя" onChange={e=>updateSettings({transcript:e.target.value})}/></label>
    <ErrorNote>{error}</ErrorNote></div>;
}
function ItemForm({item,onChange}) {
  const textRef=useRef(null);
  const [selection,setSelection]=useState([0,0]);
  const rememberSelection=event=>{
    const text=event.currentTarget;
    setSelection([text.selectionStart,text.selectionEnd]);
  };
  const type=item.type;
  const mechanic=itemMechanic(item),translation=mechanic==='translation',pronunciation=mechanic==='pronunciation';
  const options=(item.options || []).filter(x=>x.trim());
  const isWritten=['gap','listening','bank','order'].includes(type);
  const convert=()=>{
    const [start,end]=selection, prompt=item.prompt;
    if (start===end || !prompt.slice(start,end).trim()) return;
    const target=prompt.slice(start,end);
    onChange({prompt:prompt.slice(0,start) + '___' + prompt.slice(end),answer:target.trim()});
    setSelection([0,0]);textRef.current?.focus();
  };
  const setPairs=pairs=>onChange({pairs,answer:JSON.stringify(pairs.map(p=>p[1]))});
  return <div className="cc-item-form">
    <label className="cc-field">{type==='gap'?'Фраза с пропуском':'Инструкция для ученика'}
      <textarea ref={textRef} rows={2} maxLength={4000} value={item.prompt || ''} placeholder={placeholder[mechanic]}
        onSelect={rememberSelection} onPointerUp={rememberSelection} onKeyUp={rememberSelection}
        onChange={e=>onChange({prompt:e.target.value})}/></label>
    {type==='gap' && <div className="cc-gap-tools"><button type="button" className="cc-link" disabled={selection[0]===selection[1]}
      onMouseDown={e=>e.preventDefault()} onClick={convert}><EditPencil/>Сделать пропуск</button><small>Выделите слово или фразу в тексте выше.</small></div>}
    {type==='conversation' && <Scenario value={item.topic || ''} onChange={topic=>onChange({topic})}/>}
    {type==='listening' && <AudioField item={item} onChange={onChange}/>}
    {(pronunciation || translation) && <div className="cc-stack cc-compact">
      <label className="cc-field">{pronunciation?'Английская фраза для повторения':'Английское слово или выражение'}
        <textarea rows={2} lang="en" maxLength={1400} spellCheck={false} value={item.audioText || ''} placeholder={pronunciation?'They possess a large house in the countryside.':'possess'}
          onChange={e=>{const audioText=e.target.value;onChange(pronunciation?{audioText,answer:audioText}:{audioText});}}/>
        {pronunciation && <small>Ученик услышит эту фразу и повторит её. По ней проверяется ответ.</small>}</label>
      {item.audioText?.trim() && <PhraseSpeaker key={item.audioText} text={item.audioText} url={item.audioUrl}/>}</div>}
    {['choice','multi','bank','order'].includes(type) && <label className="cc-field">{translation?'Переводы, по одному в строке':['bank','order'].includes(type)?'Слова или фрагменты, по одному в строке':'Варианты ответа, по одному в строке'}
      <Lines value={item.options} placeholder={translation?'обладать\nтерять\nискать\nсоздавать':'goes\nwent\ngone'} onChange={options=>onChange({options})}/></label>}
    {type==='choice' && <label className="cc-field">Правильный вариант<select value={item.answer || ''} onChange={e=>onChange({answer:e.target.value})}>
      <option value="">Выберите ответ</option>{options.map((op,i)=><option key={i} value={op}>{op}</option>)}</select></label>}
    {type==='multi' && <fieldset className="cc-fieldset"><legend>Верные варианты</legend>{options.length?options.map((op,i)=>{
      const selected=parseChoices(item.answer);return <label key={i} className="cc-checkbox"><input type="checkbox" checked={selected.includes(op)}
        onChange={e=>onChange({answer:JSON.stringify(e.target.checked?[...new Set([...selected,op])]:selected.filter(o=>o!==op))})}/>{op}</label>;
    }):<small className="cc-help">Введите варианты выше.</small>}</fieldset>}
    {isWritten && <><label className="cc-field">Правильный ответ<input maxLength={4000} value={item.answer || ''} placeholder={type==='gap'?'went':'Ответ ученика'} onChange={e=>onChange({answer:e.target.value})}/></label>
      {['bank','order'].includes(type) && <button type="button" className="cc-link" disabled={!item.answer?.trim()} onClick={()=>onChange({options:item.answer.trim().split(/\s+/)})}>Разбить ответ на слова</button>}
      <label className="cc-field">Другие допустимые ответы <small>По одному в строке</small><Lines value={item.alternatives} rows={2} onChange={alternatives=>onChange({alternatives})}/></label></>}
    {type==='match' && <fieldset className="cc-fieldset"><legend>Пары для сопоставления</legend>
      {(item.pairs || []).map((pair,i)=><div className="cc-pair" key={i}>{[0,1].map(side=><input key={side}
        aria-label={`Пара ${i+1}, ${side?'справа':'слева'}`} placeholder={side?'Соответствие':'Слово'} value={pair[side] || ''} maxLength={500}
        onChange={e=>setPairs(item.pairs.map((p,j)=>j===i?p.map((w,k)=>k===side?e.target.value:w):p))}/>)}
        <button type="button" className="cc-icon-btn" aria-label={`Удалить пару ${i+1}`} onClick={()=>setPairs(item.pairs.filter((_,j)=>j!==i))}><Xmark/></button></div>)}
      <button type="button" className="cc-link" onClick={()=>setPairs([...(item.pairs||[]),['','']])}><Plus/>Добавить пару</button></fieldset>}
    <details className="cc-detail cc-settings"><summary>Контекст, подсказка и обратная связь</summary>
      <div className="cc-stack cc-compact">
        <FormatField value={item.context || ''} update={context=>onChange({context})}/>
        <label className="cc-field">Подсказка перед ответом<input value={item.hint || ''} maxLength={1800} onChange={e=>onChange({hint:e.target.value})}/></label>
        <label className="cc-field">Объяснение после проверки<textarea rows={2} value={item.explanation || ''} maxLength={4000} onChange={e=>onChange({explanation:e.target.value})}/></label>
        </div></details>
    {isWritten && <details className="cc-detail cc-settings"><summary>Правила проверки</summary><div className="cc-stack cc-compact">
      <label className="cc-field">Баллы за ответ<input type="number" min="1" max="10" value={item.weight??1} onChange={e=>onChange({weight:e.target.value===''?'':Math.max(1,Math.min(10,Number(e.target.value)))})} onBlur={()=>{if(!item.weight)onChange({weight:1});}}/></label>
      {[['required','Обязательный ответ',true],['caseSensitive','Учитывать регистр',false],['ignorePunctuation','Игнорировать пунктуацию',true],['allowTypos','Допускать опечатку',false],['expandContractions','Принимать сокращения',true],['spellingVariants','Принимать британское и американское написание',false]].map(([key,label,initial])=>
        <label key={key} className="cc-checkbox"><input type="checkbox" checked={item[key] ?? initial} onChange={e=>onChange({[key]:e.target.checked})}/>{label}</label>)}</div></details>}
  </div>;
}
export function ItemBuilder({draft,update,draftId}) {
  const [mechanic,setMechanic]=useState('gap'),[topic,setTopic]=useState(SCENARIOS[0][1]);
  const [expanded,setExpanded]=useState(null),[busy,setBusy]=useState(false),[error,setError]=useState('');
  const pendingRef=useRef(null);
  const added=(items)=>{
    if (!items.length) return;
    setExpanded(items[0].id);
    pendingRef.current=items[0].id;
  };
  useEffect(()=>{
    if (!pendingRef.current) return;
    document.getElementById('cc-item-'+pendingRef.current)?.scrollIntoView({block:'nearest'});
    pendingRef.current=null;
  },[draft.items]);
  const add=()=>{const item=blankItem(mechanic);if (mechanic==='conversation') item.topic=topic;
    update(d=>({...d,items:[...d.items,item]}));added([item]);};
  const generate=async()=>{
    setError('');setBusy(true);
    try {
      const blocks=draft.blocks.filter(b=>b.selected && b.text.trim());
      const source=[draft.source?.trim(),...blocks.map(b=>b.title+'\n'+b.text)].filter(Boolean).join('\n\n');
      if (!source && mechanic!=='conversation') throw new Error('Добавьте исходный текст на шаге «Материал» или создайте упражнение вручную.');
      if (mechanic==='conversation' && !topic.trim()) throw new Error('Укажите тему разговора.');
      const data=await api('ai.generate',{source:source || topic,mechanic,level:draft.level,...(mechanic==='conversation'?{topic}: {})});
      const items=(data.items || []).map(tidyAI);
      if (!items.length) throw new Error('Упражнений в ответе нет. Измените материал или добавьте упражнение вручную.');
      if (items.length+draft.items.length>100) throw new Error('В работе может быть до 100 упражнений.');
      update(d=>({...d,title:d.title.trim()?d.title:(data.title || ''),items:[...d.items,...items]}));added(items);
    } catch(e) {setError(e.message);} finally {setBusy(false);}
  };
  const patchItem=(id,patch)=>update(d=>({...d,items:d.items.map(item=>item.id===id?{...item,...patch}:item)}));
  const move=(id,direction)=>update(d=>{
    const items=[...d.items], index=items.findIndex(i=>i.id===id), next=index+direction;
    if(index<0 || next<0 || next>=items.length) return d;
    [items[index],items[next]]=[items[next],items[index]];return {...d,items};
  });
  return <div className="cc-stack"><section className="cc-panel"><div className="cc-panel-title"><div><h2>Добавить упражнения</h2>
    <p>Выберите формат, затем создайте задание сами или по своему материалу с ИИ.</p></div><span className="cc-mini-symbol"><Sparks/></span></div>
    <label className="cc-field">Формат<select value={mechanic} onChange={e=>setMechanic(e.target.value)}>{Object.entries(TYPES).map(([v,n])=><option key={v} value={v}>{n}</option>)}</select></label>
    {mechanic==='conversation' && <div className="cc-section-gap"><Scenario value={topic} onChange={setTopic}/></div>}
    <div className="cc-actions cc-section-gap"><button type="button" className="cc-btn cc-primary" disabled={busy || draft.items.length>=100} onClick={generate}><MagicWand/>{busy?'Генерируем…':'Создать с ИИ'}</button>
      <button type="button" className="cc-btn cc-secondary" disabled={busy || draft.items.length>=100} onClick={add}><Plus/>Добавить вручную</button></div>
    <BulkGaps draftId={draftId} initial={[draft.source,...(draft.blocks||[]).filter(b=>b.selected).map(b=>b.text)].filter(Boolean).join('\n\n')} remaining={100-draft.items.length} onAdd={rows=>{const items=rows.map(tidyAI);update(d=>({...d,items:[...d.items,...items]}));added(items);}}/>
    <ErrorNote>{error}</ErrorNote></section>
    {draft.items.length>0 && <div className="cc-section-title"><h2>Упражнения</h2><span className="cc-count">{draft.items.length}</span></div>}
    {draft.items.map((item,index)=><section id={'cc-item-'+item.id} className={'cc-item' + (expanded===item.id?' cc-item-open':'')} key={item.id}>
      <div className="cc-item-bar"><button type="button" className="cc-item-label" aria-expanded={expanded===item.id} onClick={()=>setExpanded(expanded===item.id?null:item.id)}>
        <span className="cc-item-number">{index+1}</span><span><small>{TYPES[itemMechanic(item)]}</small><strong>{item.prompt || 'Новое упражнение'}</strong></span></button>
        <button type="button" className="cc-icon-btn" aria-label={expanded===item.id?'Свернуть упражнение':'Редактировать упражнение'} onClick={()=>setExpanded(expanded===item.id?null:item.id)}>{expanded===item.id?<NavArrowDown/>:<EditPencil/>}</button></div>
      {expanded===item.id && <><ItemForm item={item} onChange={patch=>patchItem(item.id,patch)}/>
        <div className="cc-item-footer"><div className="cc-actions">
          <button type="button" className="cc-icon-btn" disabled={index===0} aria-label="Поднять упражнение" onClick={()=>move(item.id,-1)}><ArrowUp/></button>
          <button type="button" className="cc-icon-btn" disabled={index===draft.items.length-1} aria-label="Опустить упражнение" onClick={()=>move(item.id,1)}><ArrowDown/></button>
          <button type="button" className="cc-icon-btn" disabled={draft.items.length>=100} aria-label="Дублировать упражнение" onClick={()=>{const copy={...item,id:uid()};
            update(d=>({...d,items:d.items.flatMap(x=>x.id===item.id?[x,copy]:[x])}));added([copy]);}}><Copy/></button></div>
          <button type="button" className="cc-link cc-danger" onClick={()=>update(d=>({...d,items:d.items.filter(x=>x.id!==item.id)}))}><Trash/>Удалить</button></div></>}
    </section>)}</div>;
}

function AudioPreview({item}) {
  const [error,setError]=useState('');
  useEffect(()=>()=>{window.speechSynthesis?.cancel();},[]);
  if (item.audioUrl) {
    const settings=item.listening||{},from=Number(settings.start||0),to=settings.end==null||settings.end===''?null:Number(settings.end)
    return <audio controls preload="metadata" src={settings.clipUrl||item.audioUrl} onLoadedMetadata={e=>{if(!settings.clipUrl&&from)e.currentTarget.currentTime=from}}
      onPlay={e=>{if(!settings.clipUrl&&(e.currentTarget.currentTime<from||to!==null&&e.currentTarget.currentTime>=to))e.currentTarget.currentTime=from}}
      onTimeUpdate={e=>{if(!settings.clipUrl&&to!==null&&e.currentTarget.currentTime>=to&&!e.currentTarget.paused)e.currentTarget.pause()}}/>
  }
  if (!item.audioText) return null;
  return <div><button type="button" className="cc-btn cc-secondary cc-btn-small" onClick={()=>{
    if (!window.speechSynthesis) {setError('Озвучивание недоступно в этом браузере.');return;}
    window.speechSynthesis.cancel();const sound=new SpeechSynthesisUtterance(item.audioText);sound.lang='en-GB';window.speechSynthesis.speak(sound);
  }}><SoundHigh/>Прослушать</button><ErrorNote>{error}</ErrorNote></div>;
}
function PronunciationPreview({value,onChange}) {
  const recorder=usePracticeRecorder();
  const [typing,setTyping]=useState(false);
  const recording=recorder.phase==='recording', waiting=['requesting','processing'].includes(recorder.phase);
  return <div className="cc-stack cc-compact">
    {typing?<label className="cc-field">Повторите фразу письменно
      <input lang="en" value={value} onChange={event=>onChange(event.target.value)} autoCapitalize="off" spellCheck={false}/></label>
      :<><button type="button" className="cc-btn cc-secondary" disabled={waiting} aria-pressed={recording}
        onClick={()=>{if(recording) recorder.stop();else {recorder.discard();void recorder.start();}}}>
        {recording?<Square/>:<Microphone/>}{recording?'Остановить запись':recorder.recording?'Записать ещё раз':'Записать пробу'}</button>
        {recorder.recording && <audio controls src={recorder.recording.url} aria-label="Прослушать свою запись"/>}
        <small className="cc-help">В предпросмотре вы можете прослушать свою запись. Ученик получит проверку распознанной фразы.</small>
        <ErrorNote>{recorder.error}</ErrorNote></>}
    <button type="button" className="cc-link" disabled={recording || waiting} onClick={()=>{recorder.discard();onChange('');setTyping(!typing);}}>
      {typing?'Вернуться к микрофону':'Ответить без микрофона'}</button>
  </div>;
}
function PreviewExercise({item}) {
  const [value,setValue]=useState(''),[selected,setSelected]=useState([]),[pairs,setPairs]=useState({}),[shown,setShown]=useState(false);
  const mechanic=itemMechanic(item);
  const options=item.options || [];
  const choice=item.type==='choice'||(item.type==='listening' && options.length>0);
  const candidate=item.type==='match'?(item.pairs || []).map((_,i)=>pairs[i] || ''):
    ['bank','order','multi'].includes(item.type)?selected.map(i=>options[i]):value;
  const tried=Array.isArray(candidate)?candidate.length>0 && candidate.every(Boolean):!!candidate.trim();
  const order=options.map((v,i)=>({v,i}));
  if (order.length>1) order.push(order.shift());
  const solution=item.type==='match'?(item.pairs || []).map(p=>p.join(' → ')).join(' · ')
    :item.type==='multi'?parseChoices(item.answer).join(' · '):item.answer || '';
  return <div className="cc-preview-exercise"><span className="cc-pill">{TYPES[mechanic]}</span>
    {item.context && <p className="cc-context"><ExerciseText text={item.context}/></p>}<h3>{item.prompt || 'Инструкция пока не добавлена'}</h3>
    {item.type==='listening' && <AudioPreview item={item}/>}
    {['pronunciation','translation'].includes(mechanic) && item.audioText && <PhraseSpeaker text={item.audioText} url={item.audioUrl}/>}
    {item.type==='conversation'?<div className="cc-chat-preview"><ChatBubble/><div><strong>Тема беседы</strong><p>{item.topic || item.prompt}</p>
      <small>Во время занятия ученик может вести диалог с ИИ.</small></div></div>
    :mechanic==='pronunciation'?<PronunciationPreview value={value} onChange={text=>{setShown(false);setValue(text);}}/>
    :choice||item.type==='multi'?<div className="cc-options">{options.map((op,i)=>
      <label key={i} className="cc-option"><input type={choice?'radio':'checkbox'} name="cc-preview-answer"
        checked={choice?value===op:selected.includes(i)} onChange={e=>{setShown(false);if(choice)setValue(op);else setSelected(prev=>e.target.checked?[...prev,i]:prev.filter(x=>x!==i));}}/>{op}</label>)}</div>
    :item.type==='bank'||item.type==='order'?<div className="cc-stack cc-compact"><div className="cc-answer-bank">{selected.length?selected.map((i,n)=>
      <button type="button" key={i} onClick={()=>setSelected(selected.filter((_,j)=>j!==n))}>{options[i]} <Xmark/></button>):<small>Выбранные слова появятся здесь</small>}</div>
      <div className="cc-chips">{order.map(({v,i})=><button type="button" key={i} disabled={selected.includes(i)}
        onClick={()=>setSelected([...selected,i])}>{v}</button>)}</div></div>
    :item.type==='match'?<div className="cc-stack cc-compact">{(item.pairs || []).map(([left],i)=><label className="cc-match-line" key={i}>{left}
      <select value={pairs[i] || ''} onChange={e=>setPairs({...pairs,[i]:e.target.value})}><option value="">Выберите пару</option>
        {[...(item.pairs || [])].reverse().map((p,j)=><option key={j} value={p[1]}>{p[1]}</option>)}</select></label>)}</div>
    :<label className="cc-field">Ваш ответ<input value={value} onChange={e=>setValue(e.target.value)} placeholder="Введите ответ"/></label>}
    {item.hint && <details className="cc-detail"><summary>Подсказка</summary><p>{item.hint}</p></details>}
    {item.type!=='conversation' && <><button type="button" className="cc-link" onClick={()=>setShown(!shown)}><Eye/>{shown?'Скрыть проверку':tried?'Проверить ответ':'Посмотреть правильный ответ'}</button>
      {shown && <div className="cc-preview-answer">{tried && <p><b>{gradeAnswer(item,candidate)?'Верно':'Ответ отличается'}</b></p>}<strong>{solution || 'Ответ пока не заполнен'}</strong>
        {!!item.alternatives?.filter(Boolean).length && <p>Также принимается {item.alternatives.filter(Boolean).join(' · ')}</p>}
        {item.explanation && <p>{item.explanation}</p>}</div>}</>}
  </div>;
}
export function Preview({draft:base,initialVersion='main',initialIndex=0,onClose}) {
  const [index,setIndex]=useState(()=>Math.max(0,Math.min(initialIndex,base.items.length-1)));
  const [version,setVersion]=useState(base.variants?.[initialVersion]?initialVersion:'main');
  const draft=lessonVersion(base,version);
  return <Modal title="Предпросмотр для ученика" wide onClose={onClose}>
    {Object.keys(base.variants || {}).length>0 && <div className="cc-version-tabs cc-preview-tabs" aria-label="Вариант предпросмотра">
      {Object.entries(VERSIONS).filter(([key])=>key==='main' || base.variants[key]).map(([key,label])=><button type="button" key={key}
        aria-pressed={version===key} onClick={()=>{setIndex(0);setVersion(key);}}>{label}<small>{lessonVersion(base,key).level}</small></button>)}</div>}
    <div className="cc-preview-heading"><div><span className="cc-help">{draft.level}</span><h2>{draft.title || 'Без названия'}</h2></div>
      {!!draft.items.length && <span className="cc-pill cc-pill-quiet">{index+1} / {draft.items.length}</span>}</div>
    {draft.items.length?<><PreviewExercise key={version+draft.items[index].id} item={draft.items[index]}/><div className="cc-preview-nav">
      <button type="button" className="cc-btn cc-secondary" disabled={!index} onClick={()=>setIndex(index-1)}><ArrowLeft/>Назад</button>
      {index<draft.items.length-1?<button type="button" className="cc-btn cc-primary" onClick={()=>setIndex(index+1)}>Дальше<ArrowRight/></button>
      :<button type="button" className="cc-btn cc-primary" onClick={onClose}><Check/>Готово</button>}</div></>:
      <Empty title="Здесь появятся упражнения">Добавьте упражнение на шаге «Упражнения».</Empty>}
  </Modal>;
}
