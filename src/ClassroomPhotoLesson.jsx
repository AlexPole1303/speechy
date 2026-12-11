import React,{useEffect,useRef,useState} from 'react';
import {ArrowRight,Camera,CheckCircle,EditPencil,Eye,FloppyDisk,MediaImage,Page,Send} from 'iconoir-react';
import {api} from './api';
import {Back,ErrorNote,Header,Loading,Success,TYPES,uid,useClassData} from './ClassroomCommon';
import {FileImport} from './ClassroomImport';
import {SourceLinks} from './LessonHistory';
import {Preview} from './ClassroomItems';
import {generationRecord,LessonOptions,lessonOptions,replaceEditorAddress,restoredSettings,sameGeneration,storedTeacherDraft,storeTeacherDraft} from './TeacherLessonOptions';
import './classroom-photo.css';

const bands={lighter:'Проще среднего',medium:'Средняя плотность',denser:'Повышенная плотность',insufficient:'Недостаточно связного английского текста для оценки'};
const strands={reading:'Работа с текстом',grammar:'Грамматика в контексте',dialogue:'Диалог',vocabulary:'Лексика'};
function recoverText(key) {try{return JSON.parse(sessionStorage.getItem(key))||{};}catch{return {};}}
function Plan({plan}) {
  return plan&&<div className="cq-plan"><div><strong>{strands[plan.kind]}</strong><span>{plan.level}</span></div>
    <p>{plan.readability.band==='list'?<>Английских слов в списке · {plan.englishWordCount}</>:bands[plan.readability.band]}{plan.readability.passages>0&&<small> · Относительная сложность английского текста</small>}</p>
    <p>{[...new Set(plan.formats)].map(type=>TYPES[type]).join(' · ')}</p></div>;
}
function Builder({existing,state,go,classId,routeStep,routeIndex}){
  const key='speechy.photo-lesson.v1.'+state.user.id+'.'+(existing?.id||classId||'new');
  const [recovered]=useState(()=>recoverText(key));
  const [source,setSource]=useState(()=>recovered.source&&(!existing||recovered.version===existing.version)?recovered.source:existing?.source||'');
  const [blocks,setBlocks]=useState(existing?.blocks||recovered.blocks||[]);
  const [options,setOptions]=useState(()=>({...restoredSettings(existing,state,classId),...(recovered.options&&(!existing||recovered.version===existing.version)?recovered.options:{}),level:existing?.level||recovered.options?.level||recovered.level||state.user.level||'A2'}));
  const level=options.level;
  const [lesson,setLesson]=useState(existing);
  const fallback=lesson?.items?.length?'ready':lesson?.source||recovered.source?'review':'choose';
  const mode=lesson?.items?.length?'ready':['choose','review'].includes(routeStep)?routeStep:fallback;
  const recap='speechy.photo.review.'+state.user.id+'.'+existing?.id;
  const [cachedReview]=useState(()=>{const stored=storedTeacherDraft(recap);return existing&&stored.version===existing.version?stored:{};});
  const [plan,setPlan]=useState(cachedReview.plan||null),[planError,setPlanError]=useState(''),[error,setError]=useState(''),[notice,setNotice]=useState('');
  const [process,setProcess]=useState(''),[review,setReview]=useState(cachedReview.review||null);
  const storageKey=lesson?.id?'speechy.photo-lesson.v1.'+state.user.id+'.'+lesson.id:key;
  const [draftKey]=useState(()=>existing?.id || recovered.clientDraftId || uid());
  const photoKey='speechy.photo-reference.v1.'+state.user.id;
  const [paper,setPaper]=useState(()=>{const stored=recoverText(photoKey);return stored.id===draftKey?stored.image:'';});
  const record=useRef(existing),lock=useRef(false),alive=useRef(true);
  const group=state.classes?.find(c=>c.id===classId);
  const needsPlan=mode==='review'&&source.trim().length>=18&&Number.isInteger(Number(options.count))&&Number(options.count)>=1&&Number(options.count)<=12;
  const path=(step,extra={})=>({mode:'photo',step,...(record.current?.id?{id:record.current.id}:{}),...(classId?{classId}:{}),...extra});
  const setMode=step=>go('editor',path(step));
  const preview=routeStep==='preview'&&lesson?.items?.length?Math.min(Math.max(0,Number(routeIndex)||0),lesson.items.length-1):null;
  function setPreview(index){
    if(index!==null)go('editor',path('preview',{item:index}));
    else if(history.state?.speechyPrevious&&new URL(history.state.speechyPrevious).hash.includes('mode=photo'))history.back();
    else setMode('ready');
  }
  useEffect(()=>{alive.current=true;return()=>{alive.current=false;};},[]);
  useEffect(()=>{
    if(mode==='ready')return;
    try{if(mode==='review'||source||blocks.length)sessionStorage.setItem(storageKey,JSON.stringify({source,blocks,level,options,version:record.current?.version,clientDraftId:draftKey}));}catch{}
  },[storageKey,source,blocks,level,options,mode,draftKey]);
  useEffect(()=>{
    if(mode!=='review')return;
    setPlan(null);setPlanError('');
    if(!needsPlan)return;
    let current=true;const controller=new AbortController();
    const timer=setTimeout(async()=>{
      try{
        const result=await api('ai.generate',{workflow:'photo-plan',source,level,count:Number(options.count)},{signal:controller.signal});
        if(current)setPlan(result.plan);
      }catch(e){if(current)setPlanError(e.message);}
    },380);
    return()=>{current=false;controller.abort();clearTimeout(timer);};
  },[source,level,options.count,mode,needsPlan]);
  function useBlocks(next,image){
    setPaper(image||'');
    try{if(image)sessionStorage.setItem(photoKey,JSON.stringify({id:draftKey,image}));}catch{}
    setBlocks(next.map(b=>({...b,selected:false})));
    setSource(next.map(b=>b.text).join('\n\n'));setError('');setMode('review');
  }
  async function save(){
    const before=record.current,value=source.trim(),generationSettings=generationRecord(lessonOptions(options),'photo');
    if(!value)throw new Error('Добавьте материал для черновика.');
    if(before?.source===value && before.level===level && (before.topic||'')===options.topic.trim() && sameGeneration(before.generationSettings,generationSettings) && JSON.stringify(before.blocks)===JSON.stringify(blocks))return before;
    const payload={...(before||{}),title:before?.title||'Урок по материалу',topic:options.topic.trim(),generationSettings,level,source:value,blocks,
      items:before?.items||[],variants:before?.variants||{},skill:before?.skill||'auto',...(!before?{clientDraftId:draftKey}:{})};
    let {lesson:saved}=await api('lesson.save',payload);
    // Recover an earlier successful insert when its HTTP response was lost.
    if(!before && !saved.items.length && (saved.source!==value||saved.level!==level)){
      ({lesson:saved}=await api('lesson.save',{...payload,id:saved.id,version:saved.version}));
    }
    record.current=saved;
    if(!before && recoverText(key).clientDraftId===saved.id)try{sessionStorage.removeItem(key);}catch{}
    if(alive.current){setLesson(saved);replaceEditorAddress(path('review'));}
    return saved;
  }
  async function run(generate){
    if(lock.current)return;lock.current=true;setNotice('');setError('');setProcess('save');
    try{
      const controls=generate?lessonOptions(options):null;
      if(generate && (source.trim().length<18||source.trim().length>12000))throw new Error('Для урока нужен фрагмент от 18 до 12 000 знаков.');
      const saved=await save();
      if(!generate){if(alive.current)setNotice('Черновик сохранён в библиотеке.');return;}
      if(alive.current)setProcess('generate');
      const result=await api('ai.generate',{workflow:'photo-lesson',draftId:saved.id,version:saved.version,...controls});
      record.current=result.lesson;
      storeTeacherDraft('speechy.photo.review.'+state.user.id+'.'+result.lesson.id,{version:result.lesson.version,plan:result.plan,review:result.review});
      try{sessionStorage.removeItem(storageKey);sessionStorage.removeItem('speechy.photo-lesson.v1.'+state.user.id+'.'+saved.id);}catch{}
      if(alive.current){setLesson(result.lesson);setPlan(result.plan);setReview(result.review||null);setMode('ready');}
    }catch(e){if(alive.current)setError(e.message);}
    finally{lock.current=false;if(alive.current)setProcess('');}
  }
  const edit=(step)=>go('editor',{id:lesson.id,step,via:'photo',...(classId||options.classId?{classId:classId||options.classId}:{})});
  const back=()=>{if(mode==='review'&&!lesson?.id){setMode('choose');return;}if(mode==='choose')go('editor',{step:'source',...(classId?{classId}:{})});else if(group)go('classroom',group.id);else go('library');};
  return <div className="cc-view cq-view"><Back onClick={back}>{mode==='choose'?'К выбору способа':mode==='review'&&!lesson?.id?'Способ создания':group?'В кабинет класса':'В библиотеку'}</Back>
    {mode!=='choose'&&<Header title={mode==='ready'?lesson.title:'Задание по фото'} subtitle={mode==='ready'?'Черновик готов. Попробуйте задания от лица ученика или назначьте урок классу.':'Проверьте материал и выберите уровень учеников.'}/>}
    {mode==='choose'?<div className="cq-start"><header className="cc-header tc-method-hero cq-choice-hero"><h1>Задание по фото</h1><img className="cq-camera-owl" src="/owls/owl-camera.webp" width="168" height="168" alt=""/></header><section className="cc-panel cq-source"><FileImport quick draftId={draftKey} onBlocks={useBlocks}/>
      <button type="button" className="cc-btn cc-secondary" onClick={()=>{setBlocks([]);setPaper('');try{if(recoverText(photoKey).id===draftKey)sessionStorage.removeItem(photoKey);}catch{}setMode('review');setError('');}}><Page/>Вставить текст</button></section></div>:
    mode==='review'?<div className="cq-layout"><section className="cc-panel cq-review">
      <SourceLinks blocks={blocks} preview={paper}/>
      <label className="cc-field"><strong>{blocks.length?'Распознанный текст':'Текст урока'}</strong><textarea className="cq-transcript" rows="9" maxLength="40000" value={source} disabled={!!process}
        placeholder="Вставьте упражнение, диалог или фрагмент текста…" onChange={event=>{setSource(event.target.value);setNotice('');setError('');}}/></label>
      {blocks.some(b=>b.uncertain)&&<p className="cc-help">На фотографии есть неразборчивые фрагменты. Проверьте их в тексте перед созданием урока.</p>}
      <button type="button" className="cc-link" disabled={!!process} onClick={()=>setMode('choose')}><MediaImage/>Выбрать другой источник</button>
      <LessonOptions form={options} state={state} disabled={!!process} onChange={next=>{setOptions(next);setNotice('');setError('');}}/>
      <div className="cc-actions"><button type="button" className="cc-btn cc-primary" disabled={!!process||!source.trim()} onClick={()=>run(true)}><Camera/>Собрать урок</button>
        <button type="button" className="cc-btn cc-secondary" disabled={!!process||!source.trim()} onClick={()=>run(false)}><FloppyDisk/>Сохранить черновик</button></div>
      {process&&<p className="cq-status" role="status">{process==='save'?'Сохраняем исходный материал…':'Создаём упражнения и проверяем ответы по исходному тексту…'}</p>}
      <ErrorNote>{error}</ErrorNote><Success>{notice}</Success></section>
      <aside className="cc-panel cq-aside"><h2>План урока</h2>{plan?<Plan plan={plan}/>:<p className="cc-help">{planError||'После ввода материала здесь появятся форматы заданий и оценка сложности текста.'}</p>}
      {group&&<p className="cc-help">Выбранный класс · {group.name}</p>}</aside></div>:
    <div className="cq-layout"><section className="cc-panel cq-result"><div className="cq-result-heading"><CheckCircle aria-hidden="true"/><h2>Упражнения урока</h2></div>
      <ol className="cq-items">{lesson.items.map((item,i)=><li key={item.id}><button type="button" onClick={()=>setPreview(i)}><span>{i+1}</span><div><strong>{TYPES[item.type]}</strong><small>{item.prompt}</small></div><ArrowRight/></button></li>)}</ol>
      <div className="cc-actions"><button type="button" className="cc-btn cc-primary" onClick={()=>edit('publish')}><Send/>Назначить классу</button>
        <button type="button" className="cc-btn cc-secondary" onClick={()=>setPreview(0)}><Eye/>Предпросмотр</button></div>
      <button type="button" className="cc-link" onClick={()=>edit('exercises')}><EditPencil/>Редактировать упражнения</button></section>
      <aside className="cc-panel cq-aside"><h2>Материал урока</h2><Plan plan={plan}/>{review&&<p className="cc-help">{review.validated} / {lesson.items.length} · Проверены ответы и цитаты</p>}
        <SourceLinks blocks={blocks}/><details><summary>Посмотреть исходный текст</summary><p className="cq-source-text">{source}</p></details>
        {lesson.items.every(item=>item.sourceQuote)&&<details><summary>Цитаты к упражнениям</summary><ol className="cq-evidence">{lesson.items.map(item=><li key={item.id}>{item.sourceQuote}</li>)}</ol></details>}
      </aside></div>}
    {preview!==null&&<Preview draft={lesson} initialIndex={preview} onClose={()=>setPreview(null)}/>}
  </div>;
}
export default function ClassroomPhotoLesson({arg,state,go}){
  const id=arg?.id;const data=useClassData('lesson.get',{id},Boolean(id));
  if(data.loading)return <Loading/>;
  if(data.error)return <div className="cc-view"><Back onClick={()=>go('library')}>В библиотеку</Back><ErrorNote retry={data.reload}>{data.error}</ErrorNote></div>;
  return <Builder key={id||'new'} existing={id?data.value.lesson:null} state={state} go={go} classId={arg?.classId} routeStep={arg?.step} routeIndex={arg?.item}/>;
}
