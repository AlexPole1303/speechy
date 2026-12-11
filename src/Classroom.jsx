import React, { useState } from 'react';
import { ArrowLeft, ArrowRight, Book, Calendar, Camera, ChatBubble, Check, CheckCircle, Copy, EditPencil, GraphUp, Group, Headset, Microphone, NavArrowRight, OpenBook, PageEdit, Plus, UserPlus } from 'iconoir-react';
import { api } from './api';
import { Back, dateLabel, Empty, ErrorNote, Header, LessonMark, Loading, Modal, Success, TaskRow, useClassData, words } from './ClassroomCommon';
import { ClassroomEditor, Library } from './ClassroomEditor';
import ClassroomPhotoLesson from './ClassroomPhotoLesson';
import {GeneratedLessonRoute,LessonMethods} from './TeacherLessonOptions';
import {SubgroupPage} from './ClassroomSubgroups';
import ClassroomReports, { SelfResults } from './ClassroomReports';
import Community from './ClassroomCommunity';
import './classroom.css';

const SECTIONS=[['tasks','Задания класса',Group],['materials','Материалы',OpenBook],['chat','Общение с классом',ChatBubble],['schedule','Расписание',Calendar]];
const SKILLS=[
  ['listening','Аудирование','Понимание на слух',Headset],['conversation','Разговор','Практика речи',Microphone],
  ['writing','Письменно','Написание текста',EditPencil],['reading','Чтение','Работа с текстом',OpenBook]
];
function JoinCreate({teacher,code='',onClose,onSuccess}) {
  const [value,setValue]=useState(code),[busy,setBusy]=useState(false),[error,setError]=useState('');
  const submit=async event=>{
    event.preventDefault();setError('');setBusy(true);
    try {const response=await api(teacher?'class.create':'class.join',teacher?{name:value.trim()}:{code:value.trim()});
      await onSuccess(response.class);
    } catch(e) {setError(e.message);} finally {setBusy(false);}
  };
  return <Modal title={teacher?'Новая группа':'Вступить в группу'} onClose={()=>{if(!busy)onClose();}}>
    <form className="cc-stack" onSubmit={submit}><label className="cc-field">{teacher?'Название группы':'Код приглашения'}
      <input value={value} onChange={e=>setValue(teacher?e.target.value:e.target.value.toUpperCase())} placeholder={teacher?'Например, English B1':'Код от преподавателя'}
        required autoFocus autoComplete="off" maxLength={teacher?90:32}/></label>
      <ErrorNote>{error}</ErrorNote><div className="cc-actions"><button type="submit" className="cc-btn cc-primary" disabled={busy || !value.trim()}>
        {teacher?<Plus/>:<UserPlus/>}{busy?'Сохраняем…':teacher?'Создать группу':'Вступить'}</button>
      <button type="button" className="cc-btn cc-secondary" disabled={busy} onClick={onClose}>Отмена</button></div></form></Modal>;
}
function GroupPicker({groups,teacher,onPick,onNew,onClose}) {
  return <Modal title="Выберите группу" onClose={onClose}><div className="cc-stack">
    {groups.length?<div className="cc-picker-list">{groups.map(group=><button type="button" key={group.id} className="cc-list-row" onClick={()=>onPick(group.id)}>
      <LessonMark icon={Group}/><span className="cc-row-main"><strong>{group.name}</strong><small>{words(group.count || 0,'ученик','ученика','учеников')}</small></span><NavArrowRight/></button>)}</div>:
      <p className="cc-help">{teacher?'Создайте первую группу, чтобы начать работу с классом.':'Введите код преподавателя, чтобы присоединиться к группе.'}</p>}
      <button type="button" className="cc-btn cc-secondary" onClick={onNew}><Plus/>{teacher?'Создать группу':'Вступить по коду'}</button></div></Modal>;
}
function Invite({group,onClose}) {
  const [copied,setCopied]=useState(''),[error,setError]=useState('');
  const link=new URL('/school',window.location.origin);link.searchParams.set('join',group.code);
  const copy=async (value,info)=>{
    setError('');try{if(!navigator.clipboard?.writeText)throw new Error();await navigator.clipboard.writeText(value);setCopied(info);}
    catch{setError('Выделите значение в поле и скопируйте его.');}
  };
  return <Modal title="Пригласить учеников" onClose={onClose}><div className="cc-stack"><p className="cc-help">По ссылке или коду ученики смогут вступить в группу «{group.name}».</p>
    <label className="cc-field">Код группы<div className="cc-copy-field"><input className="cc-code" value={group.code} readOnly onFocus={e=>e.target.select()}/>
      <button type="button" className="cc-icon-btn" onClick={()=>copy(group.code,'Код скопирован.')} aria-label="Скопировать код"><Copy/></button></div></label>
    <label className="cc-field">Ссылка приглашения<div className="cc-copy-field"><input value={link.href} readOnly onFocus={e=>e.target.select()}/>
      <button type="button" className="cc-icon-btn" onClick={()=>copy(link.href,'Ссылка скопирована.')} aria-label="Скопировать ссылку"><Copy/></button></div></label>
    <Success>{copied}</Success><ErrorNote>{error}</ErrorNote></div></Modal>;
}
function TeacherHub({group,state,open,choose,create,go}) {
  const teacher=state.user.role==='teacher';
  return <div className="cc-reference-view"><div className="cc-hub-main">
    <div className="cc-hub-hero"><img src="/owls/professor.webp" alt=""/><h1>{document.documentElement.lang==='en'?'Teacher’s':'Класс'}{' '}<span>{document.documentElement.lang==='en'?'class':'преподавателя'}</span></h1></div>
    <nav className="cc-hub-links" aria-label="Разделы класса">{SECTIONS.map(([key,label,Icon])=><button type="button" key={key} onClick={()=>open(key)}>
      <Icon aria-hidden="true"/><span>{label}</span><NavArrowRight aria-hidden="true"/></button>)}
      {teacher && <button type="button" onClick={()=>go('reports',group?.id)}><GraphUp aria-hidden="true"/><span>Статистика</span><NavArrowRight aria-hidden="true"/></button>}</nav>
    {teacher&&<div className="tc-hub-actions"><button type="button" className="cc-btn cc-primary" onClick={()=>go('editor',{step:'source',...(group?{classId:group.id}:{})})}><PageEdit/>Создать урок</button><button type="button" className="cc-btn cc-secondary cq-hub-button" onClick={()=>go('editor',{mode:'photo',...(group?{classId:group.id}:{})})}><Camera/>Задание по фото</button></div>}
    <div className="cc-hub-foot"><img src="/owls/laptop.webp" alt=""/><button type="button" onClick={()=>open('manage')}>Перейти в класс</button></div>
  </div><aside className="cc-hub-aside"><div className="cc-aside-card"><span className="cc-mini-symbol"><Group/></span>
    <h2>{group?.name || 'Мои группы'}</h2><p>{group?words(group.count || 0,'ученик','ученика','учеников'):words(state.classes?.length || 0,'группа','группы','групп')}</p>
    <button type="button" className="cc-link" onClick={()=>choose('manage')}>Выбрать группу<ArrowRight/></button>
    <button type="button" className="cc-link" onClick={()=>create('manage')}><Plus/>{teacher?'Создать группу':'Вступить по коду'}</button>
    {teacher && <><div className="cc-divider"/><button type="button" className="cc-link" onClick={()=>go('editor')}><PageEdit/>Создать урок</button>
      <button type="button" className="cc-link" onClick={()=>go('library')}><Book/>Библиотека уроков</button></>}
  </div></aside></div>;
}
function SkillBanner() {
  return <div className="cc-skill-hero"><h1>Задания класса</h1><div aria-hidden="true" className="cc-clipboard"><i/><b><Check/> <span/></b><b><Check/> <span/></b></div></div>;
}
function AssignmentModal({task,teacher,go,onClose}) {
  const [results,setResults]=useState(false);
  const canStart=!task.overdue && (task.started || task.attempts<task.maxAttempts);
  return <Modal title={task.title} onClose={onClose} wide={results}><div className="cc-stack">
    <div className="cc-task-facts"><span className="cc-pill">{task.level}</span><span>{words(task.itemCount,'упражнение','упражнения','упражнений')}</span></div>
    <div className="cc-detail-facts"><div className="cc-fact"><span>Срок сдачи</span><strong>{task.due?dateLabel(task.due,true):'Без срока'}</strong></div>
      <div className="cc-fact"><span>Попытки</span><strong>{teacher?task.maxAttempts:`${task.attempts || 0} из ${task.maxAttempts}`}</strong></div>
      {!teacher && task.completed && <div className="cc-fact"><span>Лучший результат</span><strong>{task.bestScore}%</strong></div>}</div>
    {teacher?<div className="cc-actions">{task.lessonId && <button type="button" className="cc-btn cc-primary" onClick={()=>go('editor',task.lessonId)}><EditPencil/>Редактировать урок</button>}
      <button type="button" className="cc-btn cc-secondary" onClick={()=>go('reports',{id:task.classId,assignment:task.id})}><GraphUp/>Отчёт</button></div>:
      <div className="cc-actions">{canStart && <button type="button" className="cc-btn cc-primary" onClick={()=>go('practice',{kind:'assignment',id:task.id})}>
        {task.started?'Продолжить':task.completed?'Начать ещё раз':'Начать работу'}<ArrowRight/></button>}
      {task.completed && <button type="button" className="cc-btn cc-secondary" onClick={()=>setResults(!results)}>Мои ответы</button>}
      {!canStart && <small className="cc-help">{task.overdue?'Срок сдачи прошёл.':'Все попытки использованы.'}</small>}</div>}
    {results && <SelfResults classId={task.classId} assignmentId={task.id}/>}</div></Modal>;
}
function SkillsPage({group,skill,tasks,teacher,go,choose}) {
  const [active,setActive]=useState(null);
  const current=SKILLS.find(row=>row[0]===skill);
  const groupId=group?.id;
  const category=skill=>({grammar:'writing',puzzle:'writing',vocab:'reading'})[skill] || skill;
  const filtered=tasks.filter(task=>(!groupId || task.classId===groupId) && (!current || category(task.skill)===current[0]));
  const navigate=(section,extra={})=>go('classroom',{...(groupId?{id:groupId}:{}),section,...extra});
  if (!current) return <div className="cc-reference-view cc-skills-view"><div className="cc-hub-main">
    <Back onClick={()=>go('classroom',groupId)}>В класс</Back><SkillBanner/>
    <nav className="cc-skill-links" aria-label="Навыки">{SKILLS.map(([key,label,detail,Icon])=><button type="button" key={key} onClick={()=>navigate('tasks',{skill:key})}>
      <Icon aria-hidden="true"/><span><strong>{label}</strong><small>{detail}</small></span><NavArrowRight aria-hidden="true"/></button>)}</nav>
    <img className="cc-checklist-owl" src="/owls/checklist.webp" alt=""/></div>
    <aside className="cc-hub-aside"><div className="cc-aside-card"><h2>{group?.name || 'Задания'}</h2><p>{words(filtered.length,'работа','работы','работ')}</p>
      {teacher && <button type="button" className="cc-link" onClick={()=>go('editor')}><Plus/>Создать урок</button>}
      <button type="button" className="cc-link" onClick={()=>go('reports',groupId)}><GraphUp/>{teacher?'Статистика':'Мои результаты'}</button></div></aside></div>;
  return <div className="cc-view"><Back onClick={()=>navigate('tasks')}>Задания класса</Back><Header title={current[1]} subtitle={group?.name || current[2]} actions={teacher&&
    <button type="button" className="cc-btn cc-primary" onClick={()=>go('editor')}><Plus/>Создать урок</button>}/>
    {filtered.length?<div className="cc-list">{filtered.map(task=><div className="cc-task-entry" key={task.id}>
      <TaskRow task={task} teacher={teacher} onClick={()=>setActive(task)}/>
      {teacher && task.lessonId && <button type="button" className="cc-task-edit cc-icon-btn" aria-label={'Редактировать '+task.title} title="Редактировать урок" onClick={()=>go('editor',task.lessonId)}><EditPencil/></button>}
    </div>)}</div>:<Empty title="Заданий пока нет" action={teacher?<button type="button" className="cc-link" onClick={()=>go('library')}>Библиотека уроков<ArrowRight/></button>:
      !group && <button type="button" className="cc-link" onClick={()=>choose('manage')}>Вступить в группу<ArrowRight/></button>}>
      {teacher?'Создайте урок или назначьте работу из библиотеки.':'Здесь появятся задания по этому навыку от вашего преподавателя.'}</Empty>}
    {active && <AssignmentModal task={active} teacher={teacher} go={go} onClose={()=>setActive(null)}/>}
  </div>;
}
function ManageGroup({group,data,state,go,choose,create}) {
  const teacher=state.user.role==='teacher';
  const [tab,setTab]=useState('tasks'),[invite,setInvite]=useState(false),[task,setTask]=useState(null);
  return <div className="cc-view"><Back onClick={()=>go('classroom',group.id)}>В кабинет класса</Back>
    <Header title={group.name} subtitle={words(group.count || 0,'ученик','ученика','учеников')} actions={<>
      {teacher && <button type="button" className="cc-btn cc-primary" onClick={()=>setInvite(true)}><UserPlus/>Пригласить</button>}
      <button type="button" className="cc-btn cc-secondary" onClick={()=>choose('manage')}><Group/>Все группы</button></>}/>
    <div className="cc-group-toolbar"><button type="button" className="cc-link" onClick={()=>create('manage')}><Plus/>{teacher?'Новая группа':'Вступить по коду'}</button>
      <button type="button" className="cc-link" onClick={()=>go('reports',group.id)}><GraphUp/>{teacher?'Статистика группы':'Мои результаты'}</button>
      {teacher&&<button type="button" className="cc-link" onClick={()=>go('classroom',{id:group.id,section:'subgroups'})}><Group/>Подгруппы</button>}
      {teacher && <button type="button" className="cc-link" onClick={()=>go('library')}><Book/>Библиотека</button>}</div>
    <div className="cc-tabs"><button type="button" aria-pressed={tab==='tasks'} onClick={()=>setTab('tasks')}>Задания</button>
      <button type="button" aria-pressed={tab==='people'} onClick={()=>setTab('people')}>{teacher?'Ученики':'Мои ответы'}</button></div>
    {data.loading?<Loading/>:data.error?<ErrorNote retry={data.reload}>{data.error}</ErrorNote>:tab==='tasks'?<>
      {data.value?.assignments?.length?<div className="cc-list">{data.value.assignments.map(a=><TaskRow key={a.id} task={a} teacher={teacher} onClick={()=>setTask(a)}/>)}</div>:
      <Empty title="Заданий пока нет" image="checklist" action={teacher && <button type="button" className="cc-btn cc-primary" onClick={()=>go('editor')}><Plus/>Создать урок</button>}>
        {teacher?'Создайте урок и выберите эту группу на шаге назначения.':'Преподаватель назначит работу, и вы сможете начать её здесь.'}</Empty>}</>:
      teacher?(data.value?.students?.length?<div className="cc-list">{data.value.students.map(s=><button type="button" className="cc-list-row" key={s.id}
        onClick={()=>go('reports',{id:group.id,student:s.id})}><span className="cc-avatar">{(s.name || s.username).slice(0,1).toUpperCase()}</span>
        <span className="cc-row-main"><strong>{s.name || s.username}</strong><small>@{s.username}</small></span><span className="cc-pill">{s.level}</span><NavArrowRight/></button>)}</div>:
        <Empty image="welcome" title="Пригласите первых учеников" action={<button type="button" className="cc-link" onClick={()=>setInvite(true)}>Показать приглашение<ArrowRight/></button>}>Ученики смогут вступить по ссылке или коду группы.</Empty>):
      <SelfResults classId={group.id}/>}
    {invite && <Invite group={group} onClose={()=>setInvite(false)}/>}
    {task && <AssignmentModal task={task} teacher={teacher} go={go} onClose={()=>setTask(null)}/>}</div>;
}
function ClassroomRoute({arg,state,go,refresh}) {
  const groups=state.classes || [],teacher=state.user.role==='teacher';
  const id=typeof arg==='string'?arg:arg?.id;
  const section=typeof arg==='object'?arg.section:null;
  const fallback=groups.find(g=>g.id===id) || (!id && groups.length===1?groups[0]:null);
  const data=useClassData('class.get',{id},!!id);
  const group=data.value?.class || fallback;
  const [picker,setPicker]=useState(null),[form,setForm]=useState(arg?.join && !teacher?'manage':null);
  const activate=(id,section)=>go('classroom',{id,section});
  const open=key=>{
    if(group)activate(group.id,key);
    else if(key==='tasks' && !groups.length)go('classroom',{section:'tasks'});
    else if(groups.length)setPicker(key);
    else setForm(key);
  };
  const joined=async newGroup=>{
    const target=form || 'manage';await refresh?.();setForm(null);setPicker(null);activate(newGroup.id,target);
  };
  if(id && data.error)return <div className="cc-view"><Back onClick={()=>go('classroom')}>Мои группы</Back><ErrorNote retry={data.reload}>{data.error}</ErrorNote></div>;
  const triggers={choose:setPicker,create:setForm,go};
  return <>{section==='tasks'?<SkillsPage group={group} skill={arg.skill} tasks={data.value?.assignments || state.assignments || []} teacher={teacher} go={go} choose={setForm}/>:
    group && ['materials','chat','schedule'].includes(section)?<Community key={group.id+section} section={section} group={group} user={state.user} go={go}/>:
    group && teacher && section==='subgroups'?<SubgroupPage group={group} go={go}/>:group && section==='manage'?<ManageGroup group={group} data={data} state={state} {...triggers}/>:
    id && !group && data.loading?<Loading/>:<TeacherHub group={group} state={state} open={open} {...triggers}/>}
    {picker && <GroupPicker groups={groups} teacher={teacher} onPick={id=>{activate(id,picker);setPicker(null);}}
      onNew={()=>{setForm(picker);setPicker(null);}} onClose={()=>setPicker(null)}/>}
    {form && <JoinCreate teacher={teacher} code={arg?.join || ''} onClose={()=>setForm(null)} onSuccess={joined}/>}</>;
}
export default function Classroom({page,arg,state,go,refresh}) {
  const teacher=state.user.role==='teacher';
  const restricted=!teacher && ['library','editor'].includes(page);
  return <div className="cc">{restricted?<div className="cc-view"><Back onClick={()=>go('classroom')}>В класс</Back><Empty title="Раздел преподавателя">Ваши работы доступны в заданиях класса.</Empty></div>:
    page==='editor'&&['text','scratch'].includes(arg?.mode)?<GeneratedLessonRoute arg={arg} state={state} go={go}/>: 
    page==='editor'&&(!arg||typeof arg==='object'&&!arg.id&&!arg.mode&&(!arg.step||arg.step==='source'))?<LessonMethods arg={arg} go={go}/>: 
    page==='editor'&&arg?.mode==='photo'?<ClassroomPhotoLesson arg={arg} state={state} go={go}/>: 
    page==='editor'?<ClassroomEditor arg={arg} state={state} go={go} refresh={refresh}/>:
    page==='library'?<Library go={go} state={state} arg={arg}/>:page==='reports'?<ClassroomReports arg={arg} state={state} go={go}/>:
    <ClassroomRoute key={JSON.stringify(arg || '')} arg={arg} state={state} go={go} refresh={refresh}/>}</div>;
}
