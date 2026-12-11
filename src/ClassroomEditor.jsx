import {LessonHistory,SourceLinks} from './LessonHistory';
import {prepareListeningClips,mergeListeningClips} from './listening-clip';
import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, Book, Camera, Check, CheckCircle, EditPencil, Eye, FilterList, FloppyDisk, MoreHoriz, Plus, Search, Trash, Xmark } from 'iconoir-react';
import { api } from './api';
import { Back, dateLabel, Empty, ErrorNote, Header, LessonMark, lessonVersion, LEVELS, Loading, Modal, Success, TYPES, uid, useClassData, VERSIONS, words } from './ClassroomCommon';
import ClassroomImport from './ClassroomImport';
import ClassroomPhotoLesson from './ClassroomPhotoLesson';
import { ItemBuilder, Preview } from './ClassroomItems';
import ClassroomPublish from './ClassroomPublish';
import ClassroomAdaptation from './ClassroomAdaptation';
import {GeneratedLesson,replaceEditorAddress,storedTeacherDraft,storeTeacherDraft} from './TeacherLessonOptions';

const blank = level=>({id:null,version:0,title:'',level:LEVELS.includes(level)?level:'A2',skill:'auto',items:[],variants:{},blocks:[],source:''});
const STEPS = [['material','Материал'],['exercises','Упражнения'],['publish','Назначение']];
const SKILLS = [['auto','По первому упражнению'],['listening','Аудирование'],['conversation','Разговор'],['writing','Письменно'],['reading','Чтение'],['grammar','Грамматика'],['puzzle','Конструктор фразы'],['vocab','Лексика']];
function Editor({initial,state,go,refresh,initialStep,backStep,classId,via,formId,sourceClass}) {
  const sessionPrefix='speechy.teacher.manual.v1.'+state.user.id+'.';
  const blankKey=sessionPrefix+'new.'+(classId||'library');
  const receiptKey=id=>sessionPrefix+'receipt.'+id;
  const [stashed]=useState(()=>{
    const local=storedTeacherDraft(initial.id?sessionPrefix+initial.id:blankKey);
    if(!local.dirty||!local.draft||initial.id&&local.draft.version!==initial.version)return null;
    return local;
  });
  const [draft,setDraft]=useState(()=>stashed?.draft||initial);
  const [clientDraftId]=useState(()=>stashed?.clientDraftId||initial.id||uid());
  const draftRef=useRef(draft),change=useRef(stashed?1:0),saved=useRef(0),pending=useRef(null),mounted=useRef(true);
  const navigating=useRef(false);
  const meta=useRef({id:initial.id,version:initial.version,lesson:initial});
  const [rev,setRev]=useState(stashed?1:0),[saving,setSaving]=useState(false),[error,setError]=useState('');
  const fromSettings=['scratch','text'].includes(via)&&Boolean(formId),fromPhoto=via==='photo'&&Boolean(initial.id);
  const sourceArgs=fromSettings?{via,formId,...(sourceClass?{sourceClass}:{})}:fromPhoto?{via}:{};
  const validStep=value=>STEPS.some(([id])=>id===value)?value:'material';
  const step=validStep(initialStep==='preview'?backStep:initialStep==='done'?'publish':initialStep);
  const preview=initialStep==='preview';
  const published=initialStep==='done'&&initial.id?storedTeacherDraft(receiptKey(initial.id)).assignments:null;
  const route=useRef({step,classId,preview});route.current={step,classId,preview};
  const [version,setVersion]=useState('main');
  const currentVersion=version==='main' || draft.variants?.[version]?version:'main';
  const activeLesson=lessonVersion(draft,currentVersion);
  const update=updater=>{
    const current=draftRef.current, next=updater(current);
    if(next===current) return;
    draftRef.current=next;change.current++;setDraft(next);setRev(change.current);setError('');
    storeTeacherDraft(meta.current.id?sessionPrefix+meta.current.id:blankKey,{dirty:true,clientDraftId,draft:next});
  };
  const updateVariant=updater=>update(c=>{
    if(currentVersion==='main')return updater(c);
    if(!c.variants?.[currentVersion])return c;
    const changed=updater(lessonVersion(c,currentVersion));
    return {...c,variants:{...c.variants,[currentVersion]:{...c.variants[currentVersion],items:changed.items}}};
  });
  const save=async()=>{
    while(pending.current) await pending.current;
    if(meta.current.id && saved.current===change.current) return meta.current.lesson;
    const captured=change.current;
    const payload={...draftRef.current,id:meta.current.id,version:meta.current.version,...(!meta.current.id?{clientDraftId}:{})};
    const wasNew=!meta.current.id;
    if(mounted.current){setSaving(true);setError('');}
    const request=prepareListeningClips(payload).then(prepared=>api('lesson.save',prepared)).then(({lesson})=>{
      meta.current={id:lesson.id,version:lesson.version,lesson};saved.current=captured;
      draftRef.current={...mergeListeningClips(draftRef.current,lesson),id:lesson.id,version:lesson.version};
      if(wasNew&&storedTeacherDraft(blankKey).clientDraftId===clientDraftId)storeTeacherDraft(blankKey,null);
      storeTeacherDraft(sessionPrefix+lesson.id,captured===change.current?null:{dirty:true,clientDraftId,draft:draftRef.current});
      if(mounted.current){
        setDraft(draftRef.current);
        const mode=new URLSearchParams(location.hash.split('?')[1]).get('mode');
        if(wasNew&&location.hash.startsWith('#/editor?')&&mode==='manual')replaceEditorAddress({id:lesson.id,step:route.current.step,classId:route.current.classId});
      }
      return lesson;
    }).catch(e=>{if(mounted.current)setError(e.message);throw e;});
    pending.current=request;
    try{return await request;}finally{if(pending.current===request)pending.current=null;if(mounted.current)setSaving(false);}
  };
  const saveRef=useRef(save);saveRef.current=save;
  useEffect(()=>{
    mounted.current=true;
    return ()=>{mounted.current=false;if(change.current!==saved.current)saveRef.current().catch(()=>{});};
  },[]);
  useEffect(()=>{
    if(!rev || published)return;
    const timer=setTimeout(()=>{saveRef.current().catch(()=>{});},1600);
    return ()=>clearTimeout(timer);
  },[rev,published]);
  useEffect(()=>{
    const protect=event=>{if(change.current!==saved.current){event.preventDefault();event.returnValue='';}};
    window.addEventListener('beforeunload',protect);
    return ()=>window.removeEventListener('beforeunload',protect);
  },[]);
  async function toStep(next,fromStep){
    if(navigating.current)return;navigating.current=true;
    try{
      if(change.current!==saved.current)await save();
      const args={...(meta.current.id?{id:meta.current.id}:{mode:'manual'}),step:next,...sourceArgs,...(fromStep?{backStep:fromStep}:{}),...(classId?{classId}:{})};
      go('editor',args);
    }catch{/* The save error is shown above the form. */}finally{navigating.current=false;}
  }
  function closePreview(){
    const previous=history.state?.speechyPrevious;
    if(previous&&new URL(previous).hash.startsWith('#/editor'))history.back();else void toStep(step);
  }
  async function back(){
    try{if(change.current!==saved.current)await save();if(fromSettings)go('editor',{mode:via,step:'design',id:initial.id,draft:formId,...(sourceClass?{classId:sourceClass}:{})});else if(fromPhoto)go('editor',{mode:'photo',step:'ready',id:initial.id,...(classId?{classId}:{})});else if(classId)go('classroom',classId);else go('library');}catch{}
  }
  function finish(assignments){
    const id=meta.current.id;if(!id||!assignments?.length)return;
    storeTeacherDraft(receiptKey(id),{assignments});go('editor',{id,step:'done',...(classId?{classId}:{})});
  }
  if(published?.length) return <div className="cc-view"><Back onClick={()=>go('library')}>В библиотеку</Back>
    <div className="cc-published"><img src="/owls/win.webp" alt=""/><span className="cc-pill cc-pill-mint"><Check/>Назначено</span><h1>{draft.title}</h1>
    <p>{words(published.length,'группа получила','группы получили','групп получили')} работу. Результаты будут доступны после сдачи.</p>
    <div className="cc-actions"><button type="button" className="cc-btn cc-primary" onClick={()=>go('classroom',{id:published[0].classId,section:'tasks'})}>Задания класса<ArrowRight/></button>
      <button type="button" className="cc-btn cc-secondary" onClick={()=>go('library')}>В библиотеку</button></div></div></div>;
  return <div className="cc-view"><Back onClick={back}>{fromSettings?'К настройкам урока':fromPhoto?'К уроку по фото':classId?'В кабинет класса':'В библиотеку'}</Back><Header title={initial.id?'Редактор урока':'Новый урок'}
    actions={<><button type="button" className="cc-btn cc-secondary" onClick={()=>toStep('preview',step)}><Eye/>Предпросмотр</button>
    <button type="button" className="cc-btn cc-primary" disabled={saving} onClick={()=>save().catch(()=>{})}><FloppyDisk/>{saving?'Сохраняем…':'Сохранить'}</button></>}/>
    <div className="cc-editor-layout" data-editor-step={step}><div className="cc-editor-main">
      <nav className="cc-tabs cc-steps" aria-label="Шаги редактирования">{STEPS.map(([key,label])=><button type="button" key={key} aria-current={step===key?'step':undefined} aria-pressed={step===key} onClick={()=>toStep(key)}>{label}</button>)}</nav>
      <section className="cc-panel cc-lesson-fields"><div className="cc-title-entry"><label className="cc-field">Название работы
        <input maxLength={150} value={draft.title} placeholder="Например, A day in London" onChange={e=>{const title=e.target.value;update(c=>({...c,title}));}}/></label></div>
        <div className="cc-lesson-meta" hidden={step!=='material'}><label className="cc-field tc-editor-topic">Тема урока<input maxLength={150} value={draft.topic||''} placeholder="Например, путешествия" onChange={e=>{const topic=e.target.value;update(c=>({...c,topic}));}}/></label>
        <div className="cc-form-grid"><label className="cc-field">Уровень<select value={draft.level} onChange={e=>{const level=e.target.value;update(c=>({...c,level}));}}>
          {LEVELS.map(level=><option key={level}>{level}</option>)}</select></label>
        <label className="cc-field">Навык урока<select value={draft.skill||'auto'} onChange={e=>{const skill=e.target.value;update(c=>({...c,skill}));}}>
          {SKILLS.map(([v,label])=><option key={v} value={v}>{label}</option>)}</select></label></div></div></section>

      <ErrorNote>{error}</ErrorNote>
      <div hidden={step!=='material'}><ClassroomImport draftId={clientDraftId} draft={draft} update={update}/></div>
      <div hidden={step!=='exercises'}><div className="cc-stack">
        <ClassroomAdaptation draft={draft} update={update} version={currentVersion} onSelect={setVersion} onPreview={()=>toStep('preview',step)} onMaterial={()=>toStep('material')}/>
        <ItemBuilder draftId={clientDraftId} key={currentVersion} draft={activeLesson} update={updateVariant}/></div></div>
      <div hidden={step!=='publish'}><ClassroomPublish draft={draft} groups={state.classes} initialClassId={classId} storageKey={sessionPrefix+'recipients.'+clientDraftId} save={save} refresh={refresh} onPublished={finish}/></div>
      <div className="cc-step-footer tc-step-footer">{step==='material'&&!initial.id?<button type="button" className="cc-link" onClick={async()=>{try{if(change.current!==saved.current)await save();go('editor',{step:'source',...(classId?{classId}:{})});}catch{}}}><ArrowLeft/>Изменить способ</button>:step!=='material'?<button type="button" className="cc-link" onClick={()=>toStep(step==='publish'?'exercises':'material')}><ArrowLeft/>{step==='publish'?'Вернуться к упражнениям':'Вернуться к материалу'}</button>:<span/>}
        {step!=='publish'&&<button type="button" className="cc-btn cc-primary" onClick={()=>toStep(step==='material'?'exercises':'publish')}>{step==='material'?'К упражнениям':'К назначению'}<ArrowRight/></button>}</div>
    </div><aside className="cc-editor-aside"><div className="cc-aside-card"><img src="/owls/word.webp" alt=""/>
      <h3>В этой работе</h3><div className="cc-fact"><span>Уровень</span><strong>{draft.level}</strong></div>
      <div className="cc-fact"><span>Упражнения</span><strong>{draft.items.length}</strong></div>
      {Object.keys(draft.variants||{}).length>0 && <div className="cc-fact"><span>Варианты</span><strong>{Object.keys(draft.variants).length+1}</strong></div>}
      <div className="cc-fact"><span>Блоки материала</span><strong>{draft.blocks.filter(b=>b.selected).length}</strong></div>
      <SourceLinks blocks={draft.blocks}/><LessonHistory id={draft.id} version={draft.version}/><p className="cc-save-state" aria-live="polite">{saving?'Сохраняем черновик…':error?'Черновик требует сохранения':change.current!==saved.current?'Есть изменения':'Черновик'+(meta.current.id?' сохранён':' ещё не сохранён')}</p></div></aside></div>
    {preview && <Preview draft={draft} initialVersion={currentVersion} onClose={closePreview}/>}
  </div>;
}
export function ClassroomEditor({arg,state,go,refresh}) {
  const id=typeof arg==='string'?arg:arg?.id;
  const data=useClassData('lesson.get',{id},!!id);
  if(data.loading)return <Loading/>;
  if(data.error)return <div><Back onClick={()=>go('library')}>В библиотеку</Back><ErrorNote retry={data.reload}>{data.error}</ErrorNote></div>;
  if(id&&!arg?.step&&!arg?.mode&&!data.value.lesson.items.length){const source=data.value.lesson.generationSettings?.sourceMode;if(source==='photo')return <ClassroomPhotoLesson arg={{id,mode:source,step:'review'}} state={state} go={go}/>;if(['text','scratch'].includes(source))return <GeneratedLesson key={id} existing={data.value.lesson} arg={{id,mode:source}} state={state} go={go}/>;}
  return <Editor key={id || 'new'} initial={id?data.value.lesson:blank(state.user.level)} initialStep={arg?.step} backStep={arg?.backStep} classId={arg?.classId} via={arg?.via} formId={arg?.formId} sourceClass={arg?.sourceClass} state={state} go={go} refresh={refresh}/>;
}

const libraryDefaults={q:'',status:'all',classId:'',type:'',topic:'',from:'',to:'',archive:''};
function libraryHref(filters){const query=new URLSearchParams(Object.entries(filters).filter(([key,value])=>value&&value!==libraryDefaults[key]));return '#/library'+(query.size?'?'+query:'');}
function libraryDate(value){const date=new Date(value);if(!Number.isFinite(date.getTime()))return '';return `${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,'0')}-${String(date.getDate()).padStart(2,'0')}`;}
function useLibraryDismissal(ref){
  useLayoutEffect(()=>{
    const current=()=>ref.current?.querySelector('.cc-menu[open]');
    const outside=event=>{
      // On Safari a press on a menu button can briefly focus its containing main before the click.
      if(event.type==='focusin'&&document.documentElement.dataset.inputMethod==='pointer')return;
      const menu=current();
      if(menu&&!menu.contains(event.target)&&!event.target.closest?.('dialog[open]'))menu.open=false;
    };
    const escape=event=>{
      if(event.key!=='Escape'||document.querySelector('dialog[open]'))return;
      const menu=current();if(!menu)return;
      event.preventDefault();menu.open=false;menu.querySelector('summary').focus({preventScroll:true});
    };
    document.addEventListener('pointerdown',outside,true);
    document.addEventListener('focusin',outside,true);
    document.addEventListener('keydown',escape,true);
    return ()=>{
      document.removeEventListener('pointerdown',outside,true);
      document.removeEventListener('focusin',outside,true);
      document.removeEventListener('keydown',escape,true);
    };
  },[ref]);
}
function placeLessonMenu(root) {
  const trigger=root.querySelector('summary'), panel=root.lastElementChild, viewport=window.visualViewport;
  const box=trigger.getBoundingClientRect(), top=viewport?.offsetTop||0;
  const above=Math.max(0,box.top-top-14), below=Math.max(0,top+(viewport?.height||innerHeight)-box.bottom-14);
  const upward=panel.scrollHeight+2>below && above>below;
  root.dataset.side=upward?'above':'below';
  panel.style.setProperty('--cc-menu-space',Math.floor(upward?above:below)+'px');
}
function LessonActionsMenu({children}) {
  const ref=useRef(null), [open,setOpen]=useState(false);
  useLayoutEffect(()=>{
    const root=ref.current;
    if(!open || !root?.open)return;
    const viewport=window.visualViewport, place=()=>placeLessonMenu(root);
    place();
    window.addEventListener('scroll',place,{capture:true,passive:true});
    window.addEventListener('resize',place);
    viewport?.addEventListener('resize',place);
    return ()=>{
      window.removeEventListener('scroll',place,true);
      window.removeEventListener('resize',place);
      viewport?.removeEventListener('resize',place);
    };
  },[open]);
  function toggle(event){
    event.preventDefault();
    const root=ref.current;
    root.open=!root.open;
    if(root.open)placeLessonMenu(root);
  }
  return <details ref={ref} name="speechy-library-actions" className="cc-menu" onToggle={e=>setOpen(e.currentTarget.open)}>
    <summary aria-label="Другие действия" onClick={toggle}><MoreHoriz aria-hidden="true" strokeWidth={2.6}/></summary><div>{children}</div>
  </details>;
}
export function Library({go,state,arg}) {
  const libraryRef=useRef(null);
  useLibraryDismissal(libraryRef);
  const key='speechy.teacher.library.v1.'+state.user.id;
  const [filters,setFilters]=useState(()=>({...libraryDefaults,...(arg&&typeof arg==='object'?arg:storedTeacherDraft(key))}));
  const [expanded,setExpanded]=useState(()=>Boolean(filters.topic||filters.type||filters.classId||filters.from||filters.to));
  const [preview,setPreview]=useState(null),[remove,setRemove]=useState(null),[busy,setBusy]=useState(null),[error,setError]=useState(''),[notice,setNotice]=useState('');
  const archived=filters.archive==='1',query=filters.q.trim().toLocaleLowerCase();
  const data=useClassData('lesson.list',{archived}),pool=data.value?.lessons||[];
  const topics=[...new Set(pool.map(lesson=>lesson.topic||lesson.title).filter(Boolean))].sort((a,b)=>a.localeCompare(b,document.documentElement.lang||'ru'));
  const activeClasses=state.classes||[];
  function update(patch){const result={...filters,...patch};setFilters(result);storeTeacherDraft(key,result);setNotice('');const hash=libraryHref(result);if(hash!==location.hash)history.replaceState({...history.state,speechyHash:hash},'',hash);}
  useEffect(()=>{const hash=libraryHref(filters);if(!arg&&location.hash==='#/library'&&hash!==location.hash)history.replaceState({...history.state,speechyHash:hash},'',hash);},[]);
  const lessons=pool.filter(d=>{const day=libraryDate(d.updatedAt),status=!d.published?'draft':d.scheduled===d.published?'scheduled':'published';return (!query||[d.title,d.topic].some(value=>(value||'').toLocaleLowerCase().includes(query)))&&(!filters.topic||(d.topic||d.title)===filters.topic)&&(!filters.classId||d.classIds?.includes(filters.classId))&&(!filters.type||d.types?.includes(filters.type))&&(!filters.from||day>=filters.from)&&(!filters.to||day<=filters.to)&&(filters.status==='all'||filters.status===status);});
  const filtered=Object.keys(libraryDefaults).some(k=>k!=='archive'&&filters[k]!==libraryDefaults[k]);
  const action=async(kind,id)=>{
    setBusy(id);setError('');setNotice('');
    try {
      if(kind==='preview')setPreview((await api('lesson.get',{id})).lesson);
      else if(kind==='duplicate'){const result=await api('lesson.duplicate',{id});go('editor',result.lesson.id);}
      else if(kind==='delete'){await api('lesson.delete',{id,version:remove?.version});setRemove(null);setNotice('Черновик удалён.');data.reload();}
      else{await api('lesson.archive',{id,archived:!archived});setNotice(archived?'Работа возвращена в библиотеку.':'Работа перемещена в архив. Ученики видят свои назначения.');data.reload();}
    }catch(e){setError(e.message);}finally{setBusy(null);}
  };
  return <div className="cc-view" ref={libraryRef}><Back onClick={()=>go('home')}>На главную</Back><Header title="Библиотека уроков" actions={
    <><button type="button" className="cc-btn cc-primary" onClick={()=>go('editor',{mode:'photo'})}><Camera/>Задание по фото</button>
    <button type="button" className="cc-btn cc-secondary" onClick={()=>go('editor')}><Plus/>Создать урок</button></>}/>
    <div className="cc-library-tools"><div className="cc-segments"><button type="button" aria-pressed={!archived} onClick={()=>update({archive:''})}>Мои уроки</button>
      <button type="button" aria-pressed={archived} onClick={()=>update({archive:'1'})}>Архив</button></div>
      <div className="cc-library-search"><label className="cc-search"><Search/><input placeholder="Тема или название" aria-label="Поиск по теме или названию" value={filters.q} maxLength={150} onChange={e=>update({q:e.target.value})}/></label>
      <select aria-label="Статус работы" value={filters.status} onChange={e=>update({status:e.target.value})}><option value="all">Все статусы</option><option value="draft">Черновики</option><option value="published">Назначенные</option><option value="scheduled">Запланированные</option></select></div></div>
    <div className="tc-library-filters"><button type="button" className="cc-link" aria-expanded={expanded} aria-controls="tc-library-facets" onClick={()=>setExpanded(!expanded)}><FilterList/>Фильтры библиотеки</button>
      {filtered&&<button type="button" className="cc-link" onClick={()=>update({...libraryDefaults,archive:filters.archive})}>Сбросить фильтры</button>}</div>
    {expanded&&<div className="tc-library-facets" id="tc-library-facets"><label className="cc-field">Тема<select name="topic" value={filters.topic} onChange={e=>update({topic:e.target.value})}><option value="">Все темы</option>{topics.map(t=><option key={t}>{t}</option>)}</select></label>
      <label className="cc-field">Класс<select name="classId" value={filters.classId} onChange={e=>update({classId:e.target.value})}><option value="">Все классы</option>{activeClasses.map(group=><option key={group.id} value={group.id}>{group.name}</option>)}</select></label>
      <label className="cc-field">Тип упражнения<select name="type" value={filters.type} onChange={e=>update({type:e.target.value})}><option value="">Все типы</option>{Object.entries(TYPES).map(([v,t])=><option key={v} value={v}>{t}</option>)}</select></label>
      <label className="cc-field">Изменён с<input type="date" name="from" max={filters.to||undefined} value={filters.from} onChange={e=>update({from:e.target.value})}/></label>
      <label className="cc-field">Изменён по<input type="date" name="to" min={filters.from||undefined} value={filters.to} onChange={e=>update({to:e.target.value})}/></label></div>}
    <ErrorNote>{error}</ErrorNote><Success>{notice}</Success>
    {data.loading?<Loading/>:data.error?<ErrorNote retry={data.reload}>{data.error}</ErrorNote>:lessons.length?<div className="cc-library-grid">{lessons.map(lesson=>
      <article key={lesson.id} className="cc-lesson-card"><div className="cc-lesson-top"><LessonMark/><span className={'cc-pill '+(lesson.published?'cc-pill-mint':'cc-pill-quiet')}>{archived?'В архиве':lesson.published&&lesson.scheduled===lesson.published?'Запланировано':lesson.published?'Назначено':'Черновик'}</span></div>
        <h2 id={'cc-library-title-'+lesson.id}>{lesson.title || 'Без названия'}</h2><p>{lesson.level} · {words(lesson.itemCount,'упражнение','упражнения','упражнений')}{lesson.adaptive?' · Есть варианты по уровню':''}</p>
        <small>Изменён {dateLabel(lesson.updatedAt)}</small>
        <div className="cc-library-card-actions" role="group" aria-labelledby={'cc-library-title-'+lesson.id}>{!archived && <button type="button" className="cc-btn cc-secondary cc-btn-small" onClick={()=>go('editor',!lesson.itemCount&&['photo','text','scratch'].includes(lesson.generationMode)?{id:lesson.id,mode:lesson.generationMode,step:lesson.generationMode==='photo'?'review':'design'}:lesson.id)}><EditPencil aria-hidden="true"/><span>Открыть</span></button>}
          <button type="button" className="cc-icon-btn" title="Предпросмотр" aria-label={'Предпросмотр '+(lesson.title || 'урока')} disabled={busy===lesson.id} onClick={()=>action('preview',lesson.id)}><Eye aria-hidden="true"/></button>
          <LessonActionsMenu>
            {!archived && <button type="button" onClick={()=>go('editor',{id:lesson.id,step:'publish'})}>Назначить</button>}
            <button type="button" disabled={busy===lesson.id} onClick={()=>action('duplicate',lesson.id)}>Дублировать</button>
            {!lesson.published&&<button type="button" className="tc-delete-link" onClick={()=>setRemove(lesson)}>Удалить черновик</button>}
            <button type="button" disabled={busy===lesson.id} onClick={()=>action('archive',lesson.id)}>{archived?'Восстановить':'В архив'}</button></LessonActionsMenu></div>
      </article>)}</div>:<Empty title={filtered?'Уроки не найдены':archived?'Архив пуст':'Создайте первый урок'} image={archived?'detective':'word'}>
        {filtered?'Измените поисковый запрос или фильтр.':archived?'Здесь будут храниться уроки, которые вы отправите в архив.':'Добавьте материал, составьте упражнения и назначьте работу группе.'}</Empty>}
    {remove&&<Modal title="Удалить черновик?" onClose={()=>{if(!busy)setRemove(null);}}><div className="cc-stack"><p>«{remove.title||'Без названия'}». Восстановить черновик после удаления не получится.</p><div className="cc-actions"><button type="button" className="cc-btn cc-secondary" disabled={!!busy} onClick={()=>setRemove(null)}>Отмена</button><button type="button" className="cc-btn tc-delete-btn" disabled={!!busy} onClick={()=>action('delete',remove.id)}><Trash/>Удалить черновик</button></div><ErrorNote>{error}</ErrorNote></div></Modal>}
    {preview && <Preview draft={preview} onClose={()=>setPreview(null)}/>}
  </div>;
}
