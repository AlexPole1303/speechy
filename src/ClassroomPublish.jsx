import React, { useEffect, useRef, useState } from 'react';
import { Calendar, Check, CheckCircle, Group, Plus, Send } from 'iconoir-react';
import { api } from './api';
import {storedTeacherDraft,storeTeacherDraft} from './TeacherLessonOptions';
import {SubgroupRecipients} from './ClassroomSubgroups';
import { ErrorNote, Loading, uid, useClassData, VERSIONS, words } from './ClassroomCommon';

function Recipients({group,selected,onChange}) {
  const individual=selected?.scope==='students',subgroup=selected?.scope==='subgroup';
  const members=useClassData('class.members',{id:group.id},individual);
  const toggleStudent=id=>{
    const current=selected.studentIds || [];
    onChange({...selected,studentIds:current.includes(id)?current.filter(x=>x!==id):[...current,id]});
  };
  return <div className={'cc-recipient' + (selected?' cc-recipient-selected':'')}>
    <label className="cc-checkbox cc-group-check"><input type="checkbox" checked={!!selected}
      onChange={event=>onChange(event.target.checked?{classId:group.id,scope:'class',studentIds:[]}:null)}/>
      <span><strong>{group.name}</strong><small>{words(group.count || 0,'ученик','ученика','учеников')}</small></span></label>
    {selected && <div className="cc-recipient-options"><div className="cc-segments cc-recipient-scopes" role="group" aria-label="Кому назначить">
      <button type="button" aria-pressed={!individual&&!subgroup} onClick={()=>onChange({...selected,scope:'class'})}>Всей группе</button>
      <button type="button" aria-label="Отдельным ученикам" aria-pressed={individual} onClick={()=>onChange({...selected,scope:'students'})}>Ученикам</button>
      <button type="button" aria-pressed={subgroup} onClick={()=>onChange({...selected,scope:'subgroup',studentIds:[]})}>Подгруппе</button></div>
      {subgroup&&<SubgroupRecipients group={group} selected={selected} onChange={onChange}/>}
      {individual && <div className="cc-member-checks">{members.loading?<Loading/>:members.error?<ErrorNote retry={members.reload}>{members.error}</ErrorNote>:
        members.value?.students?.length?members.value.students.map(student=><label key={student.id} className="cc-checkbox">
          <input type="checkbox" checked={selected.studentIds.includes(student.id)} onChange={()=>toggleStudent(student.id)}/>
          {student.name || student.username}<small>@{student.username}</small></label>):<p className="cc-help">В группе пока нет учеников. Пригласите их по коду группы.</p>}</div>}</div>}
  </div>;
}
export default function ClassroomPublish({draft,save,groups=[],initialClassId,refresh,onPublished,storageKey}) {
  const [restored]=useState(()=>storageKey?storedTeacherDraft(storageKey):{});
  const [targets,setTargets]=useState(()=>{
    const eligible=new Set(groups.map(g=>g.id));
    if(restored.targets)return Object.fromEntries(Object.entries(restored.targets).filter(([id])=>eligible.has(id)));
    return eligible.has(initialClassId)?{[initialClassId]:{classId:initialClassId,scope:'class',studentIds:[]}}:{};
  });
  const [due,setDue]=useState(restored.due||''),[availableFrom,setAvailableFrom]=useState(restored.availableFrom||'');
  const [max,setMax]=useState(restored.max||1),[shuffle,setShuffle]=useState(restored.shuffle===true);
  const [mode,setMode]=useState(restored.feedbackMode||(restored.reveal===false?'score':'explanations'));
  const [error,setError]=useState(''),[busy,setBusy]=useState(false),[newName,setNewName]=useState(''),[creating,setCreating]=useState(false),[extra,setExtra]=useState([]);
  const token=useRef(restored.token||uid());
  useEffect(()=>{if(storageKey)storeTeacherDraft(storageKey,{targets,due,availableFrom,max,shuffle,feedbackMode:mode,token:token.current});},[storageKey,targets,due,availableFrom,max,shuffle,mode]);
  const allGroups=[...groups,...extra.filter(g=>!groups.some(group=>group.id===g.id))];
  const setTarget=(id,value)=>setTargets(previous=>{const next={...previous};if(value)next[id]=value;else delete next[id];return next;});
  const createGroup=async()=>{
    setError('');setBusy(true);
    try {
      const data=await api('class.create',{name:newName});
      setExtra(prev=>[data.class,...prev]);
      setTarget(data.class.id,{classId:data.class.id,scope:'class',studentIds:[]});
      setNewName('');setCreating(false);await refresh?.();
    } catch(e) {setError(e.message);} finally {setBusy(false);}
  };
  const publish=async()=>{
    setError('');setBusy(true);
    try {
      if (!draft.title.trim()) throw new Error('Укажите название работы вверху страницы.');
      if (!draft.items.length) throw new Error('Добавьте упражнения на предыдущем шаге.');
      const list=Object.values(targets);
      if (!list.length) throw new Error('Выберите группу для назначения.');
      if(list.some(t=>t.scope==='subgroup'&&!t.subgroupId))throw new Error('Выберите подгруппу для назначения.');
      if (list.some(t=>t.scope==='students' && !t.studentIds.length)) throw new Error('Отметьте учеников в каждой выбранной группе.');
      const deadline=due?new Date(due):null,opens=availableFrom?new Date(availableFrom):null;
      if(opens&&!Number.isFinite(opens.getTime()))throw new Error('Проверьте дату и время открытия.');
      if(opens&&deadline&&opens>=deadline)throw new Error('Срок сдачи должен быть позже открытия.');
      if (deadline && (!(deadline.getTime()>Date.now()))) throw new Error('Укажите будущие дату и время сдачи.');
      const lesson=await save();
      const data=await api('assignment.publish',{lessonId:lesson.id,version:lesson.version,targets:list,maxAttempts:Number(max),
        availableFrom:opens?.toISOString()||null,due:deadline?.toISOString()||null,shuffleExercises:shuffle,feedbackMode:mode,showAnswers:mode!=='score',publishToken:token.current});
      await refresh?.();
      if(storageKey)storeTeacherDraft(storageKey,null);
      onPublished(data.assignments);
    } catch(e) {setError(e.message);} finally {setBusy(false);}
  };
  return <div className="cc-stack">
    {Object.keys(draft.variants || {}).length>0 && <section className="cc-panel cc-adapt-panel"><div className="cc-panel-title"><div><h2>Адаптация урока</h2>
      <p>При старте ученик получает подходящий вариант. Содержание фиксируется на всю попытку.</p></div></div>
      <div className="cc-stage-list">{Object.entries(VERSIONS).filter(([key])=>key==='main' || draft.variants[key]).map(([key,title])=>{
        const selected=key==='main'?draft:draft.variants[key];return <div key={key}><span><strong>{title}</strong> · {selected.level}</span>
          <small>{words(selected.items.length,'упражнение','упражнения','упражнений')}</small></div>;
      })}</div></section>}
    <section className="cc-panel"><div className="cc-panel-title"><div><h2>Кому назначить</h2><p>Выберите одну или несколько групп.</p></div><Group/></div>
      <div className="cc-stack cc-compact">{allGroups.map(group=><Recipients key={group.id} group={group} selected={targets[group.id]} onChange={value=>setTarget(group.id,value)}/>)}</div>
      {(creating || !allGroups.length)?<div className="cc-inline-form"><label className="cc-field">Название новой группы<input value={newName} maxLength={90} placeholder="Например, English B1" onChange={e=>setNewName(e.target.value)}/></label>
        <button type="button" className="cc-btn cc-secondary" disabled={!newName.trim() || busy} onClick={createGroup}><Plus/>Создать группу</button></div>
        :<button type="button" className="cc-link cc-section-gap" onClick={()=>setCreating(true)}><Plus/>Новая группа</button>}
    </section>
    <section className="cc-panel"><div className="cc-panel-title"><div><h2>Условия сдачи</h2></div><Calendar/></div>
      <div className="cc-form-grid"><label className="cc-field">Доступно с<input type="datetime-local" value={availableFrom} onChange={e=>setAvailableFrom(e.target.value)}/>
        <small>Оставьте пустым, чтобы открыть работу сразу.</small></label>
        <label className="cc-field">Срок сдачи<input type="datetime-local" value={due} onChange={e=>setDue(e.target.value)}/>
          <small>Можно оставить без срока. Даты и время местные.</small></label>
        <label className="cc-field">Попытки на ученика<input type="number" min={1} max={30} value={max} onChange={e=>setMax(e.target.value)}/></label>
        <label className="cc-field">Что увидит ученик<select value={mode} onChange={e=>setMode(e.target.value)}>
          <option value="score">Только общий балл</option><option value="correctness">Верно или неверно</option>
          <option value="answers">Правильные ответы</option><option value="explanations">Ответы с объяснениями</option></select></label></div>
      <label className="cc-checkbox cc-section-gap"><input type="checkbox" checked={shuffle} onChange={e=>setShuffle(e.target.checked)}/>
        Перемешивать упражнения в каждой попытке</label>
    </section>
    <div className="cc-submit-panel"><div><h3>Назначить работу</h3><p>Ученики получат текущую версию упражнений.</p></div>
      <button type="button" className="cc-btn cc-primary" disabled={busy} onClick={publish}><CheckCircle/>{busy?'Сохраняем…':'Назначить'}</button></div>
    <ErrorNote>{error}</ErrorNote>
  </div>;
}
