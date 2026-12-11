import React,{useEffect,useRef,useState} from 'react';
import {ArrowRight,Camera,EditPencil,FloppyDisk,MagicWand,NavArrowRight,Page,Settings,User} from 'iconoir-react';
import {api} from './api';
import {Back,ErrorNote,Header,LEVELS,Loading,Success,uid,useClassData} from './ClassroomCommon';
import './teacher-lesson.css';

export function storedTeacherDraft(key){try{return JSON.parse(sessionStorage.getItem(key))||{};}catch{return {};}}
export function storeTeacherDraft(key,value){try{if(value)sessionStorage.setItem(key,JSON.stringify(value));else sessionStorage.removeItem(key);}catch{}}
export function defaultsFor(user,initialClassId){return {topic:'',level:LEVELS.includes(user.level)?user.level:'A2',difficulty:'standard',count:6,vocabulary:'',classId:initialClassId||'',personal:false,studentId:''};}
export function lessonOptions(form){
  const count=Number(form.count);if(!Number.isInteger(count)||count<1||count>12)throw new Error('Укажите от 1 до 12 заданий.');
  const vocabulary=[...new Set(String(form.vocabulary||'').split(/[,;\n]+/).map(x=>x.trim()).filter(Boolean))];
  if(vocabulary.length>20)throw new Error('Можно добавить до 20 слов или выражений.');
  if(form.personal&&(!form.classId||!form.studentId))throw new Error('Выберите ученика из списка группы или отключите адаптацию.');
  return {topic:form.topic.trim(),level:form.level,difficulty:form.difficulty,count,vocabulary,...(form.classId?{classId:form.classId}:{}),...(form.personal?{studentId:form.studentId}:{})};
}
export function generationRecord(opts,sourceMode){return {sourceMode,difficulty:opts.difficulty,count:opts.count,vocabulary:opts.vocabulary,...(opts.classId?{classId:opts.classId}:{}),...(opts.studentId?{studentId:opts.studentId}:{})};}
export function sameGeneration(a,b){return ['sourceMode','difficulty','count','classId','studentId'].every(k=>a?.[k]===b?.[k])&&JSON.stringify(a?.vocabulary||[])===JSON.stringify(b?.vocabulary||[]);}
export function restoredSettings(lesson,state,classId){
  const options=lesson?.generationSettings||{},target=state.classes?.find(g=>g.id===(options.classId||classId));
  return {...defaultsFor(state.user,target?.id),topic:lesson?.topic||'',level:lesson?.level||state.user.level||'A2',difficulty:options.difficulty||'standard',count:options.count||6,vocabulary:(options.vocabulary||[]).join(', '),personal:Boolean(target&&options.studentId),studentId:target?options.studentId||'':''};
}
export function editorAddress(arg){const params=new URLSearchParams(Object.entries(arg||{}).filter(([,v])=>v!==undefined&&v!==null&&v!==''));return '#/editor'+(params.size?'?'+params:'');}
export function replaceEditorAddress(arg){const hash=editorAddress(arg);if(location.hash!==hash)history.replaceState({...history.state,speechyHash:hash},'',hash);}
const methods=[['photo','По фотографии','Снимок страницы, доски или упражнения',Camera],['text','По тексту','Упражнения на основе вашего материала',Page],['scratch','С нуля с ИИ','Задания по теме, которую вы выберете',MagicWand],['manual','Вручную','Добавьте свои материалы и упражнения',EditPencil]];
export function LessonMethods({arg,go}){
  const classId=arg?.classId;
  return <div className="cc-view tc-methods"><Back onClick={()=>classId?go('classroom',classId):go('library')}>{classId?'В кабинет класса':'В библиотеку'}</Back>
    <div className="tc-method-layout"><header className="cc-header tc-method-hero"><h1>Создать урок</h1><img src="/owls/professor.webp" width="168" height="168" alt=""/></header>
    <nav className="tc-method-list" aria-label="Способ создания">{methods.map(([key,title,description,Icon])=><a key={key} href={editorAddress({mode:key,step:key==='manual'?'material':key==='photo'?'choose':'design',classId})}>
      <span className="tc-method-icon"><Icon aria-hidden="true"/></span><div><h3>{title}</h3><p>{description}</p></div><NavArrowRight aria-hidden="true"/></a>)}</nav></div></div>;
}
export function LessonOptions({form,onChange,state,disabled=false,requiredTopic=false}){
  const groups=state.classes||[], members=useClassData('class.members',{id:form.classId},Boolean(form.personal&&form.classId));
  const update=(key,value)=>onChange({...form,[key]:value});
  return <fieldset className="tc-options" disabled={disabled}><legend><Settings aria-hidden="true"/>Параметры урока</legend>
    <label className="cc-field">Тема урока<input value={form.topic} name="topic" maxLength={150} required={requiredTopic} placeholder="Например, A trip to the market" onChange={e=>update('topic',e.target.value)}/></label>
    <div className="tc-fields"><label className="cc-field cq-level">Уровень учеников<select name="level" value={form.level} onChange={e=>update('level',e.target.value)}>{LEVELS.map(v=><option key={v}>{v}</option>)}</select></label>
      <label className="cc-field">Сложность заданий<select name="difficulty" value={form.difficulty} onChange={e=>update('difficulty',e.target.value)}><option value="easier">С поддержкой</option><option value="standard">Обычная</option><option value="harder">С вызовом</option></select></label>
      <label className="cc-field">Количество заданий<input type="number" inputMode="numeric" name="count" min={1} max={12} required value={form.count} onChange={e=>update('count',e.target.value)}/></label></div>
    <label className="cc-field">Слова и выражения<input name="vocabulary" value={form.vocabulary} maxLength={1800} placeholder="До 20 слов или выражений через запятую" onChange={e=>update('vocabulary',e.target.value)}/></label>
    {groups.length>0&&<div className="tc-person"><label className="cc-checkbox"><input type="checkbox" name="personal" checked={form.personal} onChange={e=>onChange({...form,personal:e.target.checked,studentId:e.target.checked?form.studentId:'',classId:form.classId||(groups.length===1?groups[0].id:'')})}/><User aria-hidden="true"/>Подобрать под ученика</label>
      {form.personal&&<><div className="cc-form-grid"><label className="cc-field">Группа<select name="classId" value={form.classId} onChange={e=>onChange({...form,classId:e.target.value,studentId:''})}><option value="">Выберите группу</option>{groups.map(g=><option key={g.id} value={g.id}>{g.name}</option>)}</select></label>
        <label className="cc-field">Ученик<select name="studentId" required value={form.studentId} disabled={!form.classId||members.loading||!!members.error} onChange={e=>update('studentId',e.target.value)}><option value="">Выберите ученика</option>
          {(members.value?.students||[]).map(s=><option key={s.id} value={s.id}>{s.name||s.username}{s.level?' · '+s.level:''}</option>)}</select></label></div>
        {members.loading?<Loading/>:members.error?<ErrorNote retry={members.reload}>{members.error}</ErrorNote>:<p className="cc-help">Учитываются уровень и учебный прогресс выбранного ученика.</p>}</>}
    </div>}
  </fieldset>;
}
export function GeneratedLessonRoute({arg,state,go}){
  const data=useClassData('lesson.get',{id:arg.id},Boolean(arg.id));
  if(data.loading)return <Loading/>;
  if(data.error)return <div className="cc-view"><Back onClick={()=>go('library')}>В библиотеку</Back><ErrorNote retry={data.reload}>{data.error}</ErrorNote></div>;
  return <GeneratedLesson key={arg.mode+':'+(arg.id||arg.draft||'')+':'+(arg.classId||'')} arg={arg} state={state} go={go} existing={arg.id?data.value.lesson:null}/>;
}
export function GeneratedLesson({arg,state,go,existing}){
  const mode=arg.mode,classId=arg?.classId||'',prefix='speechy.teacher.lesson.v2.'+state.user.id+'.'+mode+'.'+classId+'.';
  const [values,setValues]=useState(()=>{
    const local=storedTeacherDraft(prefix+(arg.draft||existing?.id||'open'));
    const current=existing&&(!local.savedVersion||local.savedVersion!==existing.version)?{}:local;
    return {...restoredSettings(existing,state,classId),source:existing?.source||'',formId:arg.draft||existing?.id||uid(),clientDraftId:existing?.id||uid(),savedId:existing?.id,savedVersion:existing?.version,completedId:existing?.items?.length?existing.id:null,...current};
  });
  const storage=prefix+values.formId;
  const [error,setError]=useState(''),[notice,setNotice]=useState(''),[busy,setBusy]=useState('');
  const request=useRef(null),alive=useRef(true);
  useEffect(()=>{
    alive.current=true;
    if(!arg.draft)replaceEditorAddress({mode,step:'design',draft:values.formId,id:values.savedId,classId});
    return()=>{alive.current=false;request.current?.abort();};
  },[]);
  function keep(value){storeTeacherDraft(storage,value);storeTeacherDraft(prefix+'open',value.savedId?null:value);setValues(value);}
  function update(next){const value={...values,...next,generated:null,completedId:null,...(values.completedId?{clientDraftId:uid(),savedId:null,savedVersion:null}:{})};keep(value);setError('');setNotice('');}
  function openEditor(id,selectedClass){go('editor',{id,step:'exercises',via:mode,formId:values.formId,...(classId?{sourceClass:classId}:{}),...(selectedClass?{classId:selectedClass}:{})});}
  async function submit(generate){
    if(request.current)return;
    if(values.completedId){openEditor(values.completedId,values.classId);return;}
    const controller=new AbortController();request.current=controller;setError('');setNotice('');setBusy(generate?'generate':'save');
    try{
      const opts=lessonOptions(values),source=mode==='text'?values.source.trim():'';
      if(generate&&mode==='scratch'&&!opts.topic)throw new Error('Введите тему урока.');
      if(generate&&mode==='text'&&source.length<18)throw new Error('Добавьте не менее 18 знаков исходного текста.');
      const response=generate?(values.generated||await api('ai.generate',{workflow:'teacher-lesson',sourceMode:mode,source,...opts},{signal:controller.signal})):null;
      if(generate&&!response?.items?.length)throw new Error('Не удалось получить упражнения. Попробуйте ещё раз.');
      if(!alive.current||controller.signal.aborted)return;
      if(response)keep({...values,generated:response});
      const draft={topic:opts.topic,generationSettings:generationRecord(opts,mode),title:response?.title||opts.topic||(mode==='scratch'?'Урок по теме':'На основе текста'),level:opts.level,skill:'auto',items:response?.items||[],variants:response?.variants||{},blocks:response?.blocks||[],source:source||response?.source||''};
      const signal={signal:controller.signal};
      let {lesson}=await api('lesson.save',{...draft,...(values.savedId?{id:values.savedId,version:values.savedVersion}:{clientDraftId:values.clientDraftId})},signal);
      if(!values.savedId&&!lesson.items.length&&(response||lesson.source!==draft.source||lesson.topic!==draft.topic||!sameGeneration(lesson.generationSettings,draft.generationSettings)))({lesson}=await api('lesson.save',{...draft,id:lesson.id,version:lesson.version},signal));
      if(!alive.current||controller.signal.aborted)return;
      keep({...values,generated:response,savedId:lesson.id,savedVersion:lesson.version,completedId:generate?lesson.id:null});
      replaceEditorAddress({mode,step:'design',draft:values.formId,id:lesson.id,classId});
      if(generate)openEditor(lesson.id,opts.classId);else setNotice('Параметры сохранены в библиотеке.');
    }catch(failure){if(alive.current&&!controller.signal.aborted)setError(failure.message);}finally{request.current=null;if(alive.current)setBusy('');}
  }
  return <div className="cc-view tc-generate"><Back onClick={()=>go('editor',{step:'source',...(classId?{classId}:{})})}>К выбору способа</Back><Header title={mode==='scratch'?'Урок по теме':'На основе текста'}/>
    <form className="cc-panel tc-generate-form" onSubmit={event=>{event.preventDefault();submit(true);}}>{mode==='text'&&<label className="cc-field tc-source">Материал для урока<textarea name="source" placeholder="Вставьте текст, диалог или отрывок для упражнений…" rows={6} value={values.source} maxLength={12000} required disabled={!!busy} onChange={e=>update({source:e.target.value})}/></label>}
      <LessonOptions form={values} onChange={update} state={state} disabled={!!busy} requiredTopic={mode==='scratch'}/>
      <ErrorNote>{error}</ErrorNote><Success>{notice}</Success><div className="tc-submit">{!values.completedId&&<button type="button" className="cc-btn cc-secondary tc-save-settings" disabled={!!busy} onClick={()=>submit(false)}><FloppyDisk/>{busy==='save'?'Сохраняем…':'Сохранить параметры'}</button>}
        <button type="submit" className="cc-btn cc-primary" disabled={!!busy}><MagicWand/>{busy==='generate'?'Создаём черновик…':values.completedId?'Продолжить редактирование':'Подготовить черновик'}{!busy&&<ArrowRight/>}</button></div></form></div>;
}
