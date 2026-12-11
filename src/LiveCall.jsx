import React,{useEffect,useRef,useState} from 'react'
import {LoadSignal} from './StatusPages'
import {Airplane,ArrowRight,Book,ChatBubble,Check,CinemaOld,ClockRotateRight,Community,Cutlery,EditPencil,Gamepad,GraduationCap,Headset,Microphone,NavArrowLeft,NavArrowRight,Phone,Plus} from 'iconoir-react'
import {callGoals,callLevels,callTopics,goalName,topicName,topicSeed,validCallSelection} from '../server/call-selection.js'
import {api} from './api'
import {callTones,disposeMicrophone,openMicrophone} from './call-media'
import CallRoom from './CallRoom'
import './live-call.css'

const topicIcons={free:ChatBubble,travel:Airplane,food:Cutlery,study:GraduationCap,hobbies:Gamepad,friends:Community,film:CinemaOld}
const goalIcons={fluency:ChatBubble,vocabulary:Book,pronunciation:Microphone,grammar:EditPencil,listening:Headset}
const details={A1:['Знакомые слова и короткие вопросы','Familiar words and short questions'],A2:['Простые разговоры на каждый день','Simple everyday conversations'],B1:['Истории, причины и примеры','Stories, reasons and examples'],B2:['Сравнения и обсуждение мнений','Comparisons and points of view'],C1:['Оттенки смысла и аргументация','Nuance and sustained arguments'],C2:['Идиомы, регистр и спонтанная речь','Idioms, register and spontaneous speech']}
const stageTitles={topic:'Выберите тему разговора',goal:'Что хотите потренировать?',level:'Выберите сложность',history:'История звонков',summary:'Итоги разговора'}
const stages=['topic','goal','level']
const language=()=>document.documentElement.lang==='en'?'en':'ru'
function restore(user,seed){
  const pos=window.history.state?.speechyCall
  if(!pos||pos.user!==user||pos.hash!==location.hash)return {step:'topic',draft:seed,depth:0}
  const draft={...seed,...pos.draft};let step=pos.step
  if(step==='call')step='level'
  if((step==='level'||step==='summary')&&!validCallSelection(draft)&&!pos.callId)step='topic'
  if(step==='goal'&&!draft.topic)step='topic'
  return {step:stageTitles[step]?step:'topic',draft,depth:pos.depth||0,callId:pos.callId}
}
function Choice({Icon,title,subtitle,selected,onClick}) {
  return <button type="button" className={'lc-option'+(selected?' selected':'')} onClick={onClick} aria-pressed={selected}>
    {Icon&&<span className="lc-icon"><Icon aria-hidden="true"/></span>}<span className="lc-option-label"><strong>{title}</strong>{subtitle&&<small>{subtitle}</small>}</span>
    {selected?<Check aria-hidden="true"/>:<NavArrowRight aria-hidden="true"/>}</button>
}
function Summary({result,selection,renderRecommendations,pendingListening,newCall,exit}) {
  const turns=result.turns||[],lang=language()
  return <div className="lc-summary"><div className="lc-score"><img src="/owls/owl-phone.webp" width="92" height="92" alt=""/>
    <div><p>{result.practised?'Разговор завершён':'Звонок завершён без реплик'}</p><strong>+{Number(result.xp)||0} XP</strong></div></div>
    <dl className="lc-recap"><div><dt>Тема</dt><dd>{topicName(selection,lang)||'Разговор'}</dd></div><div><dt>Цель</dt><dd>{goalName(selection?.goal,lang)||'—'}</dd></div>
      <div><dt>Уровень</dt><dd>{selection?.level||'—'}</dd></div><div><dt>Ваших реплик</dt><dd>{result.learnerTurns?.length||0}</dd></div></dl>
    {result.practised&&renderRecommendations?.({attemptId:result.attemptId,learnerTurns:result.learnerTurns,selection,pendingListening})}
    {!!turns.length&&<details className="lc-transcript"><summary>Реплики разговора<NavArrowRight aria-hidden="true"/></summary><ol>{turns.map((t,i)=><li key={t.turnId||i}><b>{t.role==='user'?'Вы':'Speechy'}</b><span lang="en">{t.text}</span></li>)}</ol></details>}
    <div className="lc-end-links"><button className="sp-dark-button" onClick={newCall}><Phone/>Ещё один разговор</button><button className="lc-text" onClick={exit}>К тренировкам</button></div>
  </div>
}
export default function LiveCall({go,refresh,state,arg,renderRecommendations}) {
  const user=state.user,lang=language(),seed=topicSeed(arg,user.level)
  const [view,setView]=useState(()=>restore(user.id,seed)),[editing,setEditing]=useState(false),[error,setError]=useState(''),[result,setResult]=useState(null),[calls,setCalls]=useState(null),[retry,setRetry]=useState(0)
  const held=useRef(null),pending=useRef(null),title=useRef(null),customInput=useRef(null),initial=useRef(true)
  const {step,draft}=view,allowed=user.age==null||user.age>=13
  function move(next,changes={},replace=false){
    const value={step:next,draft:{...draft,...changes},depth:replace?view.depth:view.depth+1}
    if(!replace)history.replaceState({...history.state,speechyCall:{...view,draft:value.draft,user:user.id,hash:location.hash}},'')
    setError('');setEditing(false);setView(value)
    window.history[replace?'replaceState':'pushState']({...window.history.state,speechyCall:{...value,user:user.id,hash:location.hash}},'')
  }
  function showResult(saved,promise,replace){
    pending.current=promise;setResult(saved);setError('');setEditing(false)
    const value={step:'summary',draft:saved.selection||draft,depth:replace?view.depth:view.depth+1,callId:saved.callId}
    setView(value);window.history[replace?'replaceState':'pushState']({...window.history.state,speechyCall:{...value,user:user.id,hash:location.hash}},'')
  }
  function back(){
    if(view.depth>0&&window.history.state?.speechyCall?.user===user.id){window.history.back();return}
    const previous=window.history.state?.speechyPrevious
    try{if(previous&&new URL(previous).origin===location.origin&&new URL(previous).hash!==location.hash){history.back();return}}catch{}
    go(arg?.from==='training'?'training':'home')
  }
  useEffect(()=>{
    const atEntry=restore(user.id,topicSeed(arg,user.level))
    history.replaceState({...history.state,speechyCall:{...atEntry,user:user.id,hash:location.hash}},'')
    const pop=()=>{setView(restore(user.id,topicSeed(arg,user.level)));setError('');setEditing(false);setResult(null)}
    window.addEventListener('popstate',pop)
    const journalKey='speechy.call.pending.'+user.id
    try{const saved=JSON.parse(sessionStorage.getItem(journalKey));if(saved?.callId)void api('live.end',saved).then(()=>{if(JSON.parse(sessionStorage.getItem(journalKey))?.callId===saved.callId)sessionStorage.removeItem(journalKey)}).catch(()=>{})}catch{}
    return ()=>window.removeEventListener('popstate',pop)
  },[user.id])
  useEffect(()=>{
    if(initial.current){initial.current=false;return}
    title.current?.focus({preventScroll:true});window.scrollTo({top:0,behavior:'instant'})
  },[step])
  useEffect(()=>{
    let live=true
    if(step==='history'){setCalls(null);api('live.history').then(r=>{if(live)setCalls(r.calls)}).catch(e=>{if(live)setError(e.message)})}
    if(step==='summary'&&!result&&view.callId){api('live.summary',{callId:view.callId}).then(r=>{if(live)setResult(r)}).catch(e=>{if(live)setError(e.message)})}
    return ()=>{live=false}
  },[step,view.callId,result,retry])
  useEffect(()=>{if(editing)customInput.current?.focus()},[editing])
  function dial(){
    const selection=validCallSelection(draft)
    if(!allowed||!selection||held.current)return
    let resource,issue
    const tones=callTones(user.sound!==false)
    try{resource=openMicrophone()}catch(e){issue=e}
    held.current={resource,error:issue,tones};setResult(null);pending.current=null;move('call')
  }
  function completed(saved){
    held.current=null
    if(!saved.callId){move('level',{},true);setError(saved.error||'');return}
    if(saved.error&&!saved.practised){move('level',{},true);setError(saved.error);return}
    showResult(saved,saved.pendingListening,true)
  }
  useEffect(()=>{if(step!=='call'&&held.current){disposeMicrophone(held.current.resource);held.current.tones.close();held.current=null}},[step])
  function chooseTopic(topic,extra={}){move('goal',{topic,...extra})}
  const stepIndex=stages.indexOf(step)
  if(step==='call'&&held.current)return <CallRoom state={state} selection={validCallSelection(draft)} entry={held.current} onComplete={completed} refresh={refresh}/>
  return <section className={'lc-setup lc-step-'+step}><header className="lc-setup-nav"><button type="button" onClick={back} aria-label="Назад"><NavArrowLeft/></button><strong>Разговор</strong>
    {step==='topic'&&<button type="button" onClick={()=>move('history')} aria-label="История звонков"><ClockRotateRight/></button>}</header>
    <div className="lc-wizard" key={step}><div className="lc-heading">
      <h1 ref={title} tabIndex={-1}>{stageTitles[step]}</h1>
      {stepIndex>=0&&<span className="lc-step-count" aria-label={(lang==='en'?'Step ':'Шаг ')+(stepIndex+1)+' / 3'}>{stepIndex+1} / 3</span>}
    </div>
    {step==='topic'&&<><div className="lc-topic-grid">
      {draft.word&&<Choice Icon={Book} title={draft.word} subtitle="Слово из словаря" selected={draft.topic==='word'} onClick={()=>chooseTopic('word')}/>}
      {callTopics.map(t=><Choice key={t.id} Icon={topicIcons[t.id]} title={t[lang]} selected={draft.topic===t.id} onClick={()=>chooseTopic(t.id)}/>)}
      <Choice Icon={Plus} title="Своя тема" subtitle={draft.customTopic||''} selected={draft.topic==='custom'||editing} onClick={()=>setEditing(true)}/>
    </div>{(editing||draft.topic==='custom')&&<form className="lc-custom" onSubmit={e=>{e.preventDefault();if(draft.customTopic?.trim())chooseTopic('custom')}}>
      <label>О чём хотите поговорить?<input ref={customInput} maxLength={220} value={draft.customTopic||''} onChange={e=>setView({...view,draft:{...draft,customTopic:e.target.value}})}/></label>
      <button className="sp-dark-button" type="submit" disabled={!draft.customTopic?.trim()}>Продолжить<ArrowRight/></button></form>}</>}
    {step==='goal'&&<><p className="lc-chosen">{topicName(draft,lang)}</p><div className="lc-goals">{callGoals.map(g=><Choice key={g.id} Icon={goalIcons[g.id]} title={g[lang]} subtitle={lang==='en'?g.enHint:g.ruHint} selected={draft.goal===g.id} onClick={()=>move('level',{goal:g.id})}/>)}</div></>}
    {step==='level'&&<><p className="lc-chosen">{topicName(draft,lang)} · {goalName(draft.goal,lang)}</p><div className="lc-levels" role="group" aria-label="Уровень разговора">{callLevels.map(l=><button type="button" key={l} aria-pressed={draft.level===l} onClick={()=>{const value={...view,draft:{...draft,level:l}};setView(value);history.replaceState({...history.state,speechyCall:{...value,user:user.id,hash:location.hash}},'')}}><strong className="lc-level-code">{l}</strong><span className="lc-level-text">{details[l][lang==='en'?1:0]}{l===user.level&&<small>Ваш уровень</small>}</span>
      {draft.level===l&&<Check className="lc-level-check" aria-hidden="true"/>}</button>)}</div>
      {!allowed&&<p className="lc-error">Голосовой звонок доступен с 13 лет.</p>}
      <button type="button" className="sp-dark-button lc-dial" disabled={!allowed} onClick={dial}><Phone/>Начать звонок</button></>}
    {step==='history'&&<div className="lc-history">{calls===null&&!error?<LoadSignal as="p" role="status">Загружаем звонки…</LoadSignal>:calls?.length?calls.map(c=><button type="button" key={c.callId} onClick={()=>{setResult(null);pending.current=null;const value={step:'summary',draft:c.selection,depth:view.depth+1,callId:c.callId};setView(value);history.pushState({...history.state,speechyCall:{...value,user:user.id,hash:location.hash}},'')}}><span><strong>{topicName(c.selection,lang)}</strong><small>{new Date(c.createdAt).toLocaleDateString(lang,{day:'numeric',month:'short'})} · {goalName(c.selection?.goal,lang)} · {c.selection?.level}</small></span><b>+{c.xp} XP</b><NavArrowRight/></button>):!error&&<p>Здесь появятся ваши завершённые разговоры.</p>}</div>}
    {step==='summary'&&(result?<Summary result={result} selection={result.selection||draft} renderRecommendations={renderRecommendations} pendingListening={pending.current} newCall={()=>move('topic',topicSeed({},user.level))} exit={()=>go('training')}/>:!error&&<LoadSignal as="p" role="status">Загружаем итоги…</LoadSignal>)}
    {error&&<p className="lc-error" role="alert">{error}{(step==='history'||step==='summary')&&<button onClick={()=>{setError('');setRetry(n=>n+1)}}>Повторить</button>}</p>}
    </div></section>
}
