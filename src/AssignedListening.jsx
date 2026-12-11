import React,{useEffect,useRef,useState} from 'react'
import {Check,Pause,Play,Restart} from 'iconoir-react'
import {api,prepareSpeechPlayback} from './api'
import './listening-playback.css'

const bars=[12,22,17,28,37,23,12,30,40,26,18,33,24,13,35,27,42,24,16,29,39,22,13,30,36,19,10,26,17,11]
function stamp(value){const n=Math.max(0,Math.floor(value||0));return Math.floor(n/60)+':'+String(n%60).padStart(2,'0')}
function remembered(key){try{return JSON.parse(sessionStorage.getItem(key))||{}}catch{return {}}}
function remember(key,value){try{if(value)sessionStorage.setItem(key,JSON.stringify(value));else sessionStorage.removeItem(key)}catch{}}
export default function AssignedListening({item,attemptId,index,heard,onHeard}){
  const key='speechy.listening.'+attemptId+'.'+index
  const [stats,setStats]=useState(null),[phase,setPhase]=useState('loading'),[error,setError]=useState(''),[rate,setRate]=useState(1),[time,setTime]=useState({now:0,total:0})
  const ref=useRef({active:null,player:null,alive:true,speed:1,serial:0,lastSave:0,busy:false}),notify=useRef(onHeard);notify.current=onHeard
  const request=(mode,extra={})=>api('practice.playback',{id:attemptId,index,mode,...extra})
  function apply(next){if(!ref.current.alive)return;setStats(next);ref.current.active=next.active;if(next.heard)notify.current()}
  async function load(){
    const next=await request('status');if(!ref.current.alive)return
    const saved=remembered(key)
    if(saved.ended&&next.active?.id===saved.playId){await complete(saved.playId,saved.positionMs);return}
    apply(next);setPhase(next.active?'paused':next.heard?'ended':'idle');if(next.active)setTime({now:Math.max(next.active.positionMs,saved.playId===next.active.id?saved.positionMs||0:0)/1000,total:0})
  }
  async function complete(playId,positionMs){
    const c=ref.current;c.busy=true;setPhase('saving');remember(key,{playId,positionMs,ended:true})
    try{const next=await request('finish',{playId,positionMs});remember(key,null);if(!c.alive)return;apply(next);setPhase('ended');setError('');notify.current()}
    catch(e){if(c.alive){setError(e.message);setPhase('unsaved')}}finally{c.busy=false}
  }
  function checkpoint(keepalive=false){
    const c=ref.current,p=c.player,id=c.active?.id
    if(!p||!id||p.ended||!Number.isFinite(p.currentTime)||!p.currentTime)return
    const positionMs=Math.round(p.currentTime*1000);remember(key,{playId:id,positionMs})
    if(keepalive){void fetch('/api/speechy',{method:'POST',credentials:'same-origin',keepalive:true,headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'practice.playback',id:attemptId,index,mode:'progress',playId:id,positionMs})}).catch(()=>{});return}
    void request('progress',{playId:id,positionMs}).catch(()=>{})
  }
  function release(){
    const c=ref.current,p=c.player
    if(!p)return
    p.onended=p.onplaying=p.onpause=p.onerror=p.ontimeupdate=p.onloadedmetadata=null;p.pause();p.removeAttribute('src');p.load();c.player=null
  }
  useEffect(()=>{
    const c=ref.current;c.alive=true
    load().catch(e=>{if(c.alive){setPhase('failed');setError(e.message)}})
    const hide=()=>checkpoint(true);window.addEventListener('pagehide',hide)
    return ()=>{c.serial++;c.alive=false;window.removeEventListener('pagehide',hide);checkpoint(true);release()}
  },[attemptId,index])
  async function begin(){
    const c=ref.current;if(c.busy)return
    c.busy=true;const serial=++c.serial
    release();setError('');setPhase('loading')
    try{
      const playback=prepareSpeechPlayback()
      const cached=remembered(key)
      // A retry after a lost response keeps its original idempotency key.
      const requestId=cached.requestId||crypto.randomUUID()
      let ticket=c.active
      if(!ticket){
        remember(key,{requestId});let next=await request('open',{requestId})
        const startedAt=Date.now()
        while(next.preparing&&c.alive&&serial===c.serial&&Date.now()-startedAt<70000){
          await new Promise(resolve=>setTimeout(resolve,1500))
          if(!c.alive||serial!==c.serial)break
          next=await request('open',{requestId})
        }
        if(!c.alive||serial!==c.serial){playback.player.pause();return}
        if(next.preparing)throw new Error('Запись ещё готовится. Попробуйте снова.')
        apply(next);ticket=next.active
      }
      if(!ticket)throw new Error('Все доступные прослушивания использованы.')
      const p=playback.player;await playback.unlocked
      if(!c.alive||serial!==c.serial){p.pause();return}
      c.player=p;c.active=ticket
      const positionMs=Math.max(ticket.positionMs||0,cached.playId===ticket.id?cached.positionMs||0:0)
      remember(key,{playId:ticket.id,positionMs})
      p.playbackRate=c.speed;p.preload='auto'
      p.onloadedmetadata=()=>{if(positionMs>0)p.currentTime=Math.max(0,Math.min(positionMs/1000,Math.max(0,(p.duration||Infinity)-.04)));setTime({now:p.currentTime,total:p.duration||0})}
      p.ontimeupdate=()=>{setTime({now:p.currentTime,total:Number.isFinite(p.duration)?p.duration:0});if(Date.now()-c.lastSave>2800){c.lastSave=Date.now();checkpoint()}}
      p.onplaying=()=>{setPhase('playing');setError('');if(!ticket.served)void request('status').then(next=>{if(c.alive&&c.player===p&&next.active?.id===ticket.id)apply(next)}).catch(()=>{})}
      p.onpause=()=>{if(!p.ended&&c.player===p){checkpoint();setPhase('paused')}}
      p.onended=()=>{if(c.player===p)void complete(ticket.id,Math.round((p.duration||p.currentTime)*1000))}
      p.onerror=()=>{if(c.player===p){setError('Не удалось воспроизвести запись. Можно повторить с того же места.');setPhase('failed')}}
      p.src=ticket.url;await p.play()
    }catch(e){if(c.alive&&serial===c.serial){setError(e.message||'Не удалось воспроизвести запись.');setPhase('failed')}}
    finally{if(serial===c.serial)c.busy=false}
  }
  function toggle(){
    const c=ref.current
    if(phase==='unsaved'){const saved=remembered(key);if(saved.playId)void complete(saved.playId,saved.positionMs);return}
    if(phase==='failed'&&!stats){setPhase('loading');load().then(()=>setError('')).catch(e=>{setPhase('failed');setError(e.message)});return}
    if(phase==='playing'){c.player?.pause();return}
    if(phase==='paused'&&c.player&&!c.player.error){c.player.play().catch(e=>{setError(e.message);setPhase('failed')});return}
    void begin()
  }
  function speed(){const next=rate===1?.8:1;ref.current.speed=next;setRate(next);if(ref.current.player)ref.current.player.playbackRate=next}
  const limit=stats?.limit??item.listening.limit,remaining=stats?.remaining??limit
  const exhausted=stats?.remaining===0&&!stats.active,disabled=phase==='loading'||phase==='saving'||exhausted
  const label=phase==='playing'?'Пауза':phase==='paused'?'Продолжить запись':phase==='unsaved'?'Повторить сохранение':phase==='ended'?'Прослушать ещё раз':phase==='failed'?'Повторить':'Прослушать запись'
  const progress=phase==='ended'?1:time.total?time.now/time.total:0
  return <section className="sk-player sk-assigned-listening" aria-label="Аудиозапись"><div className="sk-transport"><button type="button" className="sk-play" disabled={disabled} onClick={toggle} aria-label={label}>{['loading','saving'].includes(phase)?<i className="sk-play-spinner"/>:phase==='playing'?<Pause/>:phase==='ended'?<Restart/>:<Play/>}</button>
    <div className="sk-track"><div className="sk-wave" aria-hidden="true">{bars.map((height,i)=><i key={i} style={{'--wave-height':height+'px'}} data-passed={i/bars.length<progress}/>)}</div>
    <span className="sk-time">{time.total?stamp(time.now)+' / '+stamp(time.total):time.now?stamp(time.now):phase==='ended'?'Прослушано':'Аудиозапись'}</span></div>
    <button type="button" className="sk-rate" aria-label="Замедлить воспроизведение" aria-pressed={rate===.8} onClick={speed}>{rate===1?'1×':'0,8×'}</button></div>
    <p className="sk-listen-cue" aria-live="polite">{limit==null?'Без ограничений':<>Осталось прослушиваний · {remaining}</>}{(stats?.heard||heard)&&<><Check/>Можно ответить</>}</p>
    {error&&<p className="pr-error" role="alert">{error}</p>}</section>
}
