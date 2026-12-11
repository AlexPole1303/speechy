import React,{useEffect,useRef,useState} from 'react';
import {LoadSignal} from './StatusPages'
import {ArrowRight,Check,NavArrowRight,Plus,Refresh,SoundHigh,Square} from 'iconoir-react';
import {api,speak} from './api';
import {uiText} from './locale';
import './learning-recommendations.css';

function useRemote(action,dataKey,waitFor){
  const [value,setValue]=useState(null),[error,setError]=useState(''),[run,setRun]=useState(0);
  useEffect(()=>{
    let active=true;const c=new AbortController();
    const update=()=>api(action,dataKey?{attemptId:dataKey}:{},{signal:c.signal})
      .then(result=>{if(active){setValue(result);setError('');}})
      .catch(e=>{if(active&&e.name!=='AbortError')setError(e.message);});
    const initial=update();
    if(waitFor?.then)Promise.allSettled([initial,waitFor]).then(()=>{if(active)void update();});
    return ()=>{active=false;c.abort();};
  },[action,dataKey,run,waitFor]);
  return {value,error,retry:()=>setRun(n=>n+1)};
}

function Again({error,retry}){
  return <div className="lr-error" role="alert"><span>{error}</span><button type="button" onClick={retry}><Refresh aria-hidden="true"/>Повторить</button></div>;
}

export function HomeLesson(){
  const {value,error,retry}=useRemote('recommendation.home');
  return <section className="lr-home" aria-label="Рекомендованный урок">
    {value?<a className="sp-class-strip lr-home-card" href="#/practice/recommended">
      <span className="lr-home-main">
        <span>{value.reason==='resume'?'Продолжить урок':'Рекомендованный урок'}</span>
        <small className="lr-home-detail">{value.title}{' · '}<span>{value.level}{' · '}{value.count} {uiText('упр.')}</span></small>
      </span>
      <NavArrowRight aria-hidden="true"/>
    </a>:error?<div className="sp-class-strip"><Again error={error} retry={retry}/></div>:
      <LoadSignal className="sp-class-strip lr-skeleton" aria-label="Подбираем упражнения…" role="status"><i/><i/></LoadSignal>}
  </section>;
}

export function TopicSuggestion({item,compact=false}){
  if(!item?.id)return null;
  const url=encodeURIComponent(item.id);
  return <article className={'lr-topic'+(compact?' lr-compact':'')}>
    <header className="lr-topic-heading"><h3>{item.title}</h3><span className="lr-level">{item.level}</span></header>
    {item.quote&&item.revision&&<p className="lr-recast">
      <span className="lr-original" lang="en">{item.quote}</span>{' '}
      <span className="lr-revision" lang="en"><ArrowRight aria-hidden="true"/>{item.revision}</span>
    </p>}
    <div className="lr-topic-actions">
      <a href={'#/handbook/'+url}>Разобрать тему</a>
      <a href={'#/practice/handbook?id='+url}>Потренироваться</a>
    </div>
  </article>;
}

function Replay({text}){
  const [active,setActive]=useState(false),[error,setError]=useState('');const controller=useRef(null);
  useEffect(()=>()=>controller.current?.abort(),[]);
  async function play(){
    if(active){controller.current?.abort();return;}
    const c=new AbortController();controller.current=c;setActive(true);setError('');
    try{await speak(text,{signal:c.signal});}catch(e){if(!c.signal.aborted)setError(e.message);}
    finally{if(controller.current===c){setActive(false);controller.current=null;}}
  }
  const label=uiText(active?'Остановить озвучку':'Послушать произношение')+' '+text;
  return <span className="lr-replay">
    <button type="button" className="lr-icon" aria-label={label} title={label} aria-pressed={active} onClick={play}>
      {active?<Square aria-hidden="true"/>:<SoundHigh aria-hidden="true"/>}
    </button>
    {error&&<small className="lr-control-error" role="alert">{error}</small>}
  </span>;
}

export function CallInsights({attemptId,pendingListening,refresh}){
  const {value,error,retry}=useRemote('recommendation.call',attemptId,pendingListening);
  const [saved,setSaved]=useState({}),[working,setWorking]=useState({}),[saveError,setSaveError]=useState(null);
  async function add(word){
    if(working[word.id]||saved[word.id]||word.saved)return;
    setWorking(v=>({...v,[word.id]:true}));setSaveError(null);
    try{await api('word.save',{id:word.id,attemptId});setSaved(v=>({...v,[word.id]:true}));if(refresh)void refresh().catch(()=>{});}
    catch(e){setSaveError({id:word.id,message:e.message});}finally{setWorking(v=>({...v,[word.id]:false}));}
  }
  if(!value)return error?<Again error={error} retry={retry}/>:<LoadSignal className="lr-insights-loading" role="status"><Refresh aria-hidden="true"/>Собираем разбор разговора…</LoadSignal>;
  return <div className="lr-insights">
    {value.words.length>0&&<section className="lr-section"><h2>Слова из разговора</h2><ul className="lr-list">
      {value.words.map(w=>{
        const isSaved=Boolean(w.saved||saved[w.id]);
        return <li key={w.id} className="lr-word">
          <div className="lr-word-heading"><a href={'#/word/'+encodeURIComponent(w.id)} lang="en">{w.term}</a><Replay text={w.term}/></div>
          <button type="button" className="lr-save" aria-disabled={isSaved||Boolean(working[w.id])} aria-busy={Boolean(working[w.id])}
            aria-label={uiText(isSaved?'В словаре':'Сохранить слово в словарь')+' '+w.term} onClick={()=>add(w)}>
            {isSaved?<Check aria-hidden="true"/>:<Plus aria-hidden="true"/>}<span aria-live="polite">{isSaved?'В словаре':'В словарь'}</span>
          </button>
          <p className="lr-meaning">{w.meaning}</p>
          {w.example&&<p className="lr-example">{w.exampleSource==='learnerQuote'&&<>{uiText('Ваша реплика')} · </>}<span lang="en">{w.example}</span></p>}
          {saveError?.id===w.id&&<small className="lr-control-error" role="alert">{saveError.message}</small>}
        </li>;
      })}
    </ul></section>}
    {value.pronunciation.length>0&&<section className="lr-section"><h2>Произношение</h2><ul className="lr-list">
      {value.pronunciation.map(w=><li key={w.word+w.quote} className="lr-word">
        <div className="lr-word-heading"><strong lang="en">{w.word}</strong><Replay text={w.word}/></div>
        <p className="lr-meaning">{uiText('В записи ударение на слоге')} {w.heard}. {uiText('В образце — на слоге')} {w.expected}.</p>
        {w.quote&&<p className="lr-example" lang="en">{w.quote}</p>}
      </li>)}
    </ul></section>}
    {value.suggestions.length>0&&<section className="lr-section"><h2>Что потренировать</h2><ul className="lr-list">
      {value.suggestions.map(item=><li key={item.id}><TopicSuggestion item={item}/></li>)}
    </ul></section>}
    {error&&<Again error={error} retry={retry}/>}
  </div>;
}
