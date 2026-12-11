import React, {useEffect,useLayoutEffect,useRef,useState} from 'react';
import {ArrowLeft,ArrowRight,Book,ChatBubble,Check,CheckCircle,EditPencil,FilterList,Headset,LightBulb,Link,Microphone,NavArrowDown,NavArrowRight,OpenBook,PageEdit,Search,SoundHigh,Square,WarningCircle,Xmark} from 'iconoir-react';
import {handbookChapters,handbookChapter,handbookLevels,handbookSkills,searchHandbook} from '../server/handbook-content.js';
import {speak} from './api';
import {uiText} from './locale';
import {catalogueFilters,catalogueUrl,plainNavigation,recalledCatalogue,rememberCatalogue,updateCatalogueAddress} from './HandbookNavigation';
import './handbook.css';

const icons={grammar:PageEdit,listening:Headset,reading:OpenBook,writing:EditPencil,conversation:ChatBubble,vocab:Book,pronunciation:Microphone};
const levels={A1:'Начальный',A2:'Элементарный',B1:'Средний',B2:'Выше среднего',C1:'Продвинутый',C2:'Свободное владение'};
const sections=[['rule','Разбор темы',LightBulb],['examples','Примеры',OpenBook],['mistake','Частая ошибка',WarningCircle],['check','Проверьте себя',CheckCircle]];
const allFilters={level:'all',skill:'all',q:''};
const chapterUrl=id=>'#/handbook/'+encodeURIComponent(id);
const practiceUrl=id=>'#/practice/handbook/'+encodeURIComponent(id);
function quantity(n,one,few,many){
  const form=new Intl.PluralRules(document.documentElement.lang || 'ru').select(n);
  return n+' '+(form==='one'?one:form==='few'?few:many);
}
const topicCount=n=>quantity(n,'тема','темы','тем');
const taskCount=n=>quantity(n,'задание','задания','заданий');

function CheckQuestion({check}){
  const [picked,pick]=useState(null),[checked,finish]=useState(false);
  return <section className="hb-section hb-self" id="hb-check" tabIndex={-1}>
    <h2><CheckCircle aria-hidden="true"/>Проверьте себя</h2><p>{check.question}</p>
    <div className="hb-answer-options" role="group" aria-label="Варианты ответа">
      {check.options.map((answer,index)=><button type="button" key={answer} disabled={checked} aria-pressed={picked===index}
        className={picked===index?'hb-is-picked':''} onClick={()=>pick(index)}>
        <span aria-hidden="true">{picked===index?<Check/>:String.fromCharCode(65+index)}</span>{answer}</button>)}
    </div>
    {checked?<div className="hb-response" role="status"><strong>{picked===check.correct?'Верно.':'Разбор ответа'}</strong> {check.explanation}
      {picked!==check.correct&&<button type="button" onClick={()=>{pick(null);finish(false);}}>Попробовать ещё раз</button>}</div>:
      <button type="button" className="hb-check" disabled={picked===null} onClick={()=>finish(true)}>Проверить ответ</button>}
  </section>;
}
function Examples({chapter}){
  const active=useRef(null),[speaker,setSpeaker]=useState(null),[error,setError]=useState('');
  useEffect(()=>()=>{active.current?.abort();},[]);
  async function listen(index,text){
    active.current?.abort();
    if(speaker===index){active.current=null;setSpeaker(null);return;}
    const controller=new AbortController();active.current=controller;setSpeaker(index);setError('');
    try{await speak(text,{signal:controller.signal,level:chapter.level});}
    catch(reason){if(!controller.signal.aborted)setError(reason.message);}
    finally{if(active.current===controller){active.current=null;setSpeaker(null);}}
  }
  return <section className="hb-section hb-examples" id="hb-examples" tabIndex={-1}><h2><OpenBook aria-hidden="true"/>Примеры</h2>
    <div className="hb-example-list">{chapter.examples.map(([en,ru],index)=><div className="hb-example" key={en}>
      <div><p lang="en">{en}</p><small lang="ru">{ru}</small></div>
      <button type="button" className="hb-audio" onClick={()=>listen(index,en)} aria-label={speaker===index?'Остановить озвучку':'Прослушать пример'+' '+(index+1)} title="Синтез речи">
        {speaker===index?<Square/>:<SoundHigh/>}</button></div>)}</div>
    {error&&<p role="alert" className="hb-audio-error">{error}</p>}
  </section>;
}
function CopyChapter({id}){
  const [copied,setCopied]=useState(false),[manual,setManual]=useState('');
  const input=useRef(null),timer=useRef(0);
  useEffect(()=>()=>clearTimeout(timer.current),[]);
  async function copy(){
    const url=new URL('/school',location.origin);url.hash=chapterUrl(id);
    try{
      await navigator.clipboard.writeText(url.href);
      setCopied(true);setManual('');clearTimeout(timer.current);timer.current=setTimeout(()=>setCopied(false),2200);
    }catch{setManual(url.href);requestAnimationFrame(()=>{input.current?.focus({preventScroll:true});input.current?.select();});}
  }
  return <div className="hb-copy"><button type="button" onClick={copy} className="hb-icon-button" aria-label={copied?'Ссылка скопирована':'Скопировать ссылку'} title="Скопировать ссылку">
    {copied?<Check/>:<Link/>}</button><span className="sp-sr" role="status">{copied?'Ссылка скопирована':''}</span>
    {manual&&<label>Ссылка на тему<input ref={input} readOnly value={manual}/></label>}</div>;
}
function practiceLink(chapter){return <a className="hb-primary" href={practiceUrl(chapter.id)}>Начать практику<ArrowRight aria-hidden="true"/></a>;}
function Reader({chapter,storage}){
  const Icon=icons[chapter.skill]||Book;
  const from=recalledCatalogue(storage),origin=from&&(from.chapter===chapter.id||from.trail?.includes(chapter.id))?from:null;
  const home=origin?.hash||'#/handbook';
  const position=handbookChapters.findIndex(c=>c.id===chapter.id);
  const next=handbookChapters[position+1];
  function returnToTopics(event){
    if(!origin||!plainNavigation(event))return;
    rememberCatalogue(storage,{...origin,restore:true});
    const previous=history.state?.speechyPrevious;
    if(previous && new URL(previous,location.href).hash===home){event.preventDefault();history.back();}
  }
  function followNext(event){
    if(origin&&plainNavigation(event))rememberCatalogue(storage,{...origin,trail:[...new Set([...(origin.trail||[]),chapter.id,next.id])]});
  }
  function jump(id){
    const target=document.getElementById('hb-'+id);
    target?.focus({preventScroll:true});
    target?.scrollIntoView({block:'start',behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'});
  }
  return <>
    <nav className="hb-top-nav" aria-label="Каталог тем"><a className="hb-back" href={home} onClick={returnToTopics}><ArrowLeft/>К темам</a><CopyChapter id={chapter.id}/></nav>
    <article className="hb-reader">
      <header className="hb-reader-heading"><div className="hb-eyebrow"><span className="hb-level-tag">{chapter.level}</span><Icon/>{uiText(handbookSkills[chapter.skill])}</div>
        <h1>{chapter.title}</h1><p>{chapter.goal}</p><div className="hb-begin">{practiceLink(chapter)}{!!chapter.practiceCount&&<small>{taskCount(chapter.practiceCount)}</small>}</div></header>
      <div className="hb-reader-layout"><div className="hb-lessons">
        <section className="hb-section hb-prose" id="hb-rule" tabIndex={-1}><h2><LightBulb aria-hidden="true"/>Разбор темы</h2>
          {chapter.paragraphs.map(p=><p key={p}>{p}</p>)}</section>
        <Examples chapter={chapter}/>
        {chapter.mistake&&<section className="hb-section hb-mistake" id="hb-mistake" tabIndex={-1}><h2><WarningCircle aria-hidden="true"/>Частая ошибка</h2>
          <blockquote>{chapter.mistake.example}</blockquote><p>{chapter.mistake.explanation}</p></section>}
        <CheckQuestion check={chapter.check}/>
        <div className="hb-reader-actions">{practiceLink(chapter)}{next&&<a href={chapterUrl(next.id)} className="hb-next" onClick={followNext}>Следующая тема<NavArrowRight/></a>}</div>
      </div><aside className="hb-outline"><h2>В этой теме</h2><nav aria-label="В этой теме">{sections.filter(([id])=>id!=='mistake'||chapter.mistake).map(([id,title,Symbol])=>
        <button type="button" key={id} onClick={()=>jump(id)}><Symbol/>{title}</button>)}</nav></aside></div>
    </article>
  </>;
}
function Catalogue({storage,arg}){
  const [filters,setFilters]=useState(()=>catalogueFilters(arg||location.hash,handbookLevels,handbookSkills));
  const search=useRef(null);
  const results=searchHandbook(filters.q.trim(),{level:filters.level==='all'?undefined:filters.level,skill:filters.skill==='all'?undefined:filters.skill});
  const filtered=filters.level!=='all'||filters.skill!=='all'||Boolean(filters.q);
  useLayoutEffect(()=>{
    const saved=recalledCatalogue(storage);
    if(!saved||saved.hash!==location.hash||(!saved.restore&&!history.state?.speechyScroll))return;
    const frame=requestAnimationFrame(()=>{
      window.scrollTo({top:saved.top,behavior:'instant'});
      if(saved.keyboard)document.querySelector('[data-hb-id="'+CSS.escape(saved.chapter)+'"]')?.focus({preventScroll:true});
      rememberCatalogue(storage,{...saved,restore:false});
    });
    return ()=>cancelAnimationFrame(frame);
  },[storage]);
  function update(patch){
    const next={...filters,...patch};setFilters(next);updateCatalogueAddress(next);
  }
  function open(event,id){
    if(plainNavigation(event))rememberCatalogue(storage,{hash:catalogueUrl(filters),top:Math.round(scrollY),chapter:id,keyboard:event.detail===0,restore:false});
  }
  return <>
    <nav className="hb-top-nav"><a className="hb-back" href="#/home"><ArrowLeft/>На главную</a></nav>
    <header className="hb-intro"><div><h1>Темы английского</h1><p>{topicCount(handbookChapters.length)}{' · A1–C2'}</p></div>
      <img src="/owls/read-glasses.webp" alt="" width="334" height="354"/></header>
    <div className="hb-filters">
      <div className="hb-search-line"><div className="hb-search"><Search aria-hidden="true"/><input ref={search} type="search" autoComplete="off" maxLength={160} enterKeyHint="search" aria-label="Найти тему" placeholder="Найти тему или фразу"
        value={filters.q} onChange={event=>update({q:event.target.value})}/>{filters.q&&<button type="button" aria-label="Очистить поиск" onClick={()=>{update({q:''});search.current?.focus({preventScroll:true});}}><Xmark/></button>}</div>
        <label className="hb-skill-filter"><FilterList aria-hidden="true"/><span className="sp-sr">Навык</span><select value={filters.skill} onChange={e=>update({skill:e.target.value})}><option value="all">Все навыки</option>
          {Object.entries(handbookSkills).map(([id,title])=><option value={id} key={id}>{uiText(title)}</option>)}</select><NavArrowDown aria-hidden="true"/></label></div>
      <fieldset><legend>Уровень английского</legend><div className="hb-levels">{['all',...handbookLevels].map(level=><button type="button" key={level} aria-pressed={filters.level===level}
        onClick={()=>update({level})}>{level==='all'?'Все':level}</button>)}</div></fieldset>
    </div>
    <div className="hb-results-head"><span role="status" aria-live="polite">{filtered?topicCount(results.length):''}</span>
      {filtered&&<button type="button" className="hb-reset" onClick={()=>update(allFilters)}>Сбросить фильтры</button>}</div>
    {!results.length?<div className="hb-empty"><Search/><h2>По вашему запросу тем не найдено</h2><p>Попробуйте другое название или снимите фильтры.</p></div>:
    handbookLevels.map(level=>{
      const list=results.filter(item=>item.level===level);
      if(!list.length)return null;
      return <section className="hb-group" key={level} aria-labelledby={'hb-group-'+level}><div className="hb-group-head">
        <h2 id={'hb-group-'+level}><span>{level}</span>{levels[level]}</h2><small>{topicCount(list.length)}</small></div>
        <div className="hb-chapters">{list.map(chapter=>{const Icon=icons[chapter.skill]||Book;return <a key={chapter.id} className="hb-row" data-hb-id={chapter.id}
          onClick={event=>open(event,chapter.id)} href={chapterUrl(chapter.id)}><span className="hb-row-icon"><Icon aria-hidden="true"/></span>
          <div><small>{uiText(handbookSkills[chapter.skill])}</small><h3>{chapter.title}</h3><p>{chapter.goal}</p></div><NavArrowRight aria-hidden="true"/></a>;})}</div>
      </section>;
    })}
  </>;
}
export default function Handbook({state,arg}){
  const id=typeof arg==='string'?arg:arg?.id,chapter=handbookChapter(id);
  const storage='speechy.handbook.return.v2.'+(state?.user?.id||'reader');
  useEffect(()=>{
    const frame=requestAnimationFrame(()=>{document.title=(chapter?.title||(id?'Тема не найдена':'Темы английского'))+' · Speechy';});
    return ()=>cancelAnimationFrame(frame);
  },[id,chapter]);
  return <section className="hb-page">{id?chapter?<Reader key={id} chapter={chapter} storage={storage}/>:<div className="hb-missing"><OpenBook/><h1>Тема не найдена</h1>
    <p>Выберите другую тему в каталоге.</p><a className="hb-back" href="#/handbook"><ArrowLeft/>К темам</a></div>:
    <Catalogue key={typeof arg==='object'?JSON.stringify(arg):'all'} storage={storage} arg={arg}/>}</section>;
}
