import React,{useEffect,useRef,useState} from 'react'
import { Microphone, MicrophoneMute, NavArrowLeft, PhoneDisabled } from 'iconoir-react'
import {api} from './api'
import {disposeMicrophone} from './call-media'
import {topicName,goalName} from '../server/call-selection.js'
import './live-call.css'

const idleMilliseconds=6*60*1000
function waitForIce(peer,signal) {
  if(peer.iceGatheringState==='complete')return Promise.resolve()
  return new Promise((resolve,reject)=>{
    const done=error=>{
      clearTimeout(timer);peer.removeEventListener('icegatheringstatechange',changed);signal.removeEventListener('abort',cancel)
      error?reject(error):resolve()
    }
    const changed=()=>{if(peer.iceGatheringState==='complete')done()}
    const cancel=()=>done(new DOMException('Closed','AbortError'))
    const timer=setTimeout(()=>done(),2000)
    peer.addEventListener('icegatheringstatechange',changed);signal.addEventListener('abort',cancel,{once:true})
    if(signal.aborted)cancel();else changed()
  })
}
function transcriptTurns(call) {
  const turns=[],latest={}
  for(const event of [...call.events].sort((a,b)=>a.start_ms-b.start_ms)){
    const role=event.type==='session.input_transcript.delta'?'user':'assistant',prior=latest[role],other=latest[role==='user'?'assistant':'user']
    const end=Number.isFinite(event.end_ms)?event.end_ms:event.start_ms
    // Both transcript tracks can overlap. A tutor's first syllable must not split
    // the learner's last word into a new turn when the remote timestamps interleave.
    const completedInterruption=prior&&other&&other.start>=prior.end&&other.end<=event.start_ms&&other.end-other.start>550
    if(prior&&event.start_ms-prior.end<1500&&!completedInterruption){prior.text+=event.delta;prior.end=Math.max(prior.end,end);prior.received=Math.max(prior.received,event.received);continue}
    const key=event.event_id||role+':'+event.start_ms
    if(!call.turnIds.has(key))call.turnIds.set(key,crypto.randomUUID())
    const turn={role,text:event.delta,turnId:call.turnIds.get(key),start:event.start_ms,end,received:event.received}
    latest[role]=turn;turns.push(turn)
  }
  return turns.map(turn=>({...turn,text:turn.text.trim()})).filter(turn=>turn.text)
}
function endData(call) {return {callId:call.id,turns:transcriptTurns(call).map(({role,text,turnId})=>({role,text,turnId})),cancelPending:!call.started}}
function listenToCompletedTurns(call,closing=false){
  if(call.jobs.length>=2||!call.attemptId||!call.media?.capture)return
  const turns=transcriptTurns(call),now=performance.now()
  for(let i=0;i<turns.length&&call.jobs.length<2;i++){
    const turn=turns[i]
    if(turn.role!=='user'||call.sent.has(turn.turnId)||!/[a-z]{2}/i.test(turn.text))continue
    const next=turns.slice(i+1).some(t=>t.role==='assistant')
    if(!closing&&now-turn.received<(next&&/[.!?][”"']?$/u.test(turn.text)?900:1850))continue
    const audio=call.media.capture.take(turn.received,turn.end-turn.start)
    if(!audio)continue
    call.sent.add(turn.turnId)
    call.jobs.push(api('recommendation.listen',{attemptId:call.attemptId,callId:call.id,turnId:turn.turnId,transcript:turn.text,audio}).catch(()=>null))
  }
}
function journal(key, payload) {
  try {
    if (payload === undefined) return JSON.parse(sessionStorage.getItem(key))
    if (payload) sessionStorage.setItem(key,JSON.stringify(payload))
    else sessionStorage.removeItem(key)
  } catch { /* The active call also keeps its own copy. */ }
}
function release(call) {
  clearTimeout(call.connect);clearTimeout(call.closing);clearTimeout(call.disconnected);clearTimeout(call.sampleTimer)
  disposeMicrophone(call.media)
  call.abort.abort()
  call.channel?.close();call.peer?.close()
}
export default function CallRoom({entry,selection,onComplete,refresh,state}) {
  const active=useRef(null),mounted=useRef(true),retrySave=useRef(null),orbit=useRef(null)
  const [phase,setPhase]=useState('idle'),[error,setError]=useState(''),[muted,setMuted]=useState(false),[unheard,setUnheard]=useState(false)
  const [clock,setClock]=useState(0)
  const completed=useRef(onComplete);completed.current=onComplete
  const startRef=useRef(null),finishRef=useRef(null)
  const journalKey='speechy.call.pending.'+state.user.id
  const allowed=state.user.age==null||state.user.age>=13
  const calling=['connecting','active','closing'].includes(phase)
  async function finish(call,reason='') {
    if(active.current!==call || call.finalising)return
    call.finalising=true
    listenToCompletedTurns(call,true)
    const payload=endData(call)
    active.current=null;call.tones?.hangup();release(call)
    if(call.requested)journal(journalKey,payload)
    if(!mounted.current)return
    const pendingListening=Promise.allSettled(call.jobs)
    setPhase('ended');setError(reason)
    if(!call.requested){completed.current({practised:false,error:reason,pendingListening});return}
    try {
      const saved=await api('live.end',payload)
      if(journal(journalKey)?.callId===payload.callId)journal(journalKey,null)
      if(mounted.current)completed.current({...saved,error:reason,pendingListening})
      if(saved.practised)void refresh().catch(()=>{})
    }catch{retrySave.current={payload,pendingListening};if(mounted.current)setError('Итог звонка пока не сохранён.')}

  }
  finishRef.current=finish
  function hangup() {
    const call=active.current
    if(!call||call.ending)return
    call.ending=true;setPhase('closing')
    // Stop capturing on the very first tap while final transcript events drain.
    call.media?.stream?.getTracks().forEach(track=>track.stop())
    if(call.channel?.readyState==='open') {
      try {call.channel.send(JSON.stringify({type:'session.close',event_id:crypto.randomUUID()}))} catch {}
      call.closing=setTimeout(()=>finishRef.current(call),1800)
    } else void finishRef.current(call)
  }
  async function start(entry) {
    if(active.current || !allowed){disposeMicrophone(entry?.resource);return}
    const call={id:crypto.randomUUID(),abort:new AbortController(),events:[],seen:new Set(),turnIds:new Map(),sent:new Set(),jobs:[],tones:entry.tones,requested:false,started:0}
    active.current=call;setError('');setClock(0);setMuted(false);setUnheard(false);setPhase('connecting')
    const valid=()=>mounted.current && active.current===call && !call.ending
    try {
      if(entry?.error)throw entry.error
      call.media=entry.resource
      const previous=journal(journalKey)
      const resume=previous?.callId ? api('live.end',previous).then(()=>{journal(journalKey,null)}) : Promise.resolve()
      const [stream]=await Promise.all([call.media.ready,resume])
      if(!valid()){disposeMicrophone(call.media);return}
      call.tones?.ring()
      const peer=new RTCPeerConnection();call.peer=peer
      const player=call.media.playback.player
      player.autoplay=true;player.playsInline=true
      peer.ontrack=async event=>{
        call.receiver=event.receiver
        await call.media.playback.unlocked
        if(!valid())return
        player.srcObject=new MediaStream([event.track])
        player.play().catch(()=>{if(valid())setUnheard(true)})
      }
      stream.getAudioTracks().forEach(track=>peer.addTrack(track,stream))
      const channel=peer.createDataChannel('oai-events');call.channel=channel
      channel.onmessage=event=>{
        let data;try{data=JSON.parse(event.data)}catch{return}
        if(active.current!==call)return
        if(data.type==='session.started' && !call.started) {
          clearTimeout(call.connect);call.started=Date.now();call.lastActivity=Date.now();call.tones?.connected();setPhase('active')
        } else if(data.type==='session.closed') void finishRef.current(call)
        else if(data.type==='session.input_transcript.delta'||data.type==='session.output_transcript.delta'){
          if(typeof data.delta!=='string'||!Number.isFinite(data.start_ms)||call.seen.has(data.event_id))return
          if(data.type==='session.output_transcript.delta')call.lastVoiceAt=performance.now()
          call.lastActivity=Date.now();call.seen.add(data.event_id);call.events.push({...data,received:performance.now()})
          listenToCompletedTurns(call);clearTimeout(call.sampleTimer);call.sampleTimer=setTimeout(()=>listenToCompletedTurns(call),1900)
          if(!call.journalAt || Date.now()-call.journalAt>2500) {call.journalAt=Date.now();journal(journalKey,endData(call))}
        }
      }
      channel.onclose=()=>{if(active.current===call)void finishRef.current(call,call.ending?'':'Связь прервалась. Можно позвонить снова.')}
      peer.onconnectionstatechange=()=>{
        clearTimeout(call.disconnected)
        if(!valid())return
        if(peer.connectionState==='failed')void finishRef.current(call,'Связь прервалась. Можно позвонить снова.')
        if(peer.connectionState==='disconnected')call.disconnected=setTimeout(()=>finishRef.current(call,'Связь прервалась. Можно позвонить снова.'),7000)
      }
      await peer.setLocalDescription(await peer.createOffer());await waitForIce(peer,call.abort.signal)
      if(!valid())return
      call.requested=true
      journal(journalKey,endData(call))
      const result=await api('live.start',{callId:call.id,sdp:peer.localDescription.sdp,selection},{signal:call.abort.signal})
      if(!valid())return
      call.attemptId=result.attemptId
      await peer.setRemoteDescription({type:'answer',sdp:result.sdp})
      if(!call.started && valid())call.connect=setTimeout(()=>finishRef.current(call,'Соединение заняло слишком много времени. Попробуйте ещё раз.'),18000)
    } catch(failure) {
      if(!valid())return
      const issue = failure.name==='NotAllowedError' ? 'Разрешите микрофон в настройках браузера, чтобы позвонить.' :
        failure.name==='NotFoundError' ? 'Подключите микрофон и попробуйте ещё раз.' : failure.message || 'Не удалось соединить звонок.'
      await finishRef.current(call,issue)
    }
  }
  startRef.current=start
  useEffect(()=>{
    mounted.current=true
    void startRef.current(entry)
    const leave=()=>{
      const call=active.current
      if(!call)return
      active.current=null;listenToCompletedTurns(call,true);call.tones?.close()
      if(call.channel?.readyState==='open'){try{call.channel.send(JSON.stringify({type:'session.close'}))}catch{}}
      if(call.requested) {
        const state=endData(call);journal(journalKey,state)
        const payload=JSON.stringify({...state,action:'live.end'})
        if(payload.length<=58000)void fetch('/api/speechy',{method:'POST',credentials:'same-origin',keepalive:true,headers:{'Content-Type':'application/json'},body:payload}).catch(()=>{})
      }
      release(call)
    }
    window.addEventListener('pagehide',leave)
    return ()=>{mounted.current=false;window.removeEventListener('pagehide',leave);leave()}
  },[])
  useEffect(()=>{
    if(phase!=='active')return
    const timer=setInterval(()=>{
      const call=active.current
      if(!call?.started)return
      if(Date.now()-call.lastActivity>=idleMilliseconds)hangup()
      else setClock(Math.floor((Date.now()-call.started)/1000))
    },1000)
    return ()=>clearInterval(timer)
  },[phase])
  useEffect(()=>{
    if(phase!=='active')return
    const ring=orbit.current,motion=matchMedia('(prefers-reduced-motion: reduce)')
    let timer
    function sample() {
      const call=active.current,now=performance.now()
      const source=call?.receiver?.getSynchronizationSources?.()[0]
      const speaking=typeof source?.audioLevel==='number'
        ? now-source.timestamp<500 && source.audioLevel>.012
        : now-(call?.lastVoiceAt??-Infinity)<440
      ring.classList.toggle('lc-voice',Boolean(speaking && !call?.media?.playback.player.paused))
    }
    function update() {
      clearInterval(timer)
      ring.classList.remove('lc-voice')
      if(!motion.matches && !document.hidden) {sample();timer=setInterval(sample,140)}
    }
    update()
    document.addEventListener('visibilitychange',update);motion.addEventListener('change',update)
    return ()=>{clearInterval(timer);ring.classList.remove('lc-voice');document.removeEventListener('visibilitychange',update);motion.removeEventListener('change',update)}
  },[phase])
  function toggleMute() {
    const tracks=active.current?.media?.stream?.getAudioTracks()||[]
    if(!tracks.length)return
    tracks.forEach(t=>{t.enabled=muted});setMuted(!muted)
  }
  async function saveAgain(){
    try {const {payload,pendingListening}=retrySave.current;const result=await api('live.end',payload);journal(journalKey,null);retrySave.current=null;setError('');completed.current({...result,pendingListening});if(result.practised)void refresh().catch(()=>{})}
    catch {setError('Итог звонка пока не сохранён.')}
  }
  const time=Math.floor(clock/60)+':'+String(clock%60).padStart(2,'0')
  return <section className="lc-view">
    <header className="lc-nav"><button onClick={hangup} aria-label="Завершить звонок и выйти"><NavArrowLeft/></button><h1>Разговор</h1></header>
    <div className="lc-scene"><div className="lc-orbit" ref={orbit}><img src="/owls/owl-phone.webp" width="270" height="270" alt=""/></div>
      <h2>{phase==='active'?'Вы на связи':phase==='closing'?'Завершаем звонок…':phase==='ended'?'Сохраняем разговор…':'Соединяем…'}</h2>
      <p className="lc-subject">{topicName(selection,document.documentElement.lang)} · {goalName(selection.goal,document.documentElement.lang)} · {selection.level}</p>
      <p aria-live={phase==='active'?'off':'polite'}>{phase==='active'?time:''}</p>
    </div>
    {error && <div className="lc-error" role="alert">{error}{retrySave.current&&<button type="button" onClick={saveAgain}>Повторить сохранение</button>}</div>}
    {unheard&&calling&&<button type="button" className="sp-soft-button" onClick={()=>active.current?.media?.playback.player.play().then(()=>setUnheard(false),()=>{})}>Включить звук</button>}
    <div className="lc-actions">{calling&&<><button className="lc-mute" aria-pressed={muted} aria-label={muted?'Включить микрофон':'Выключить микрофон'} disabled={phase!=='active'} onClick={toggleMute}>{muted?<MicrophoneMute/>:<Microphone/>}</button><button className="lc-end" disabled={phase==='closing'} onClick={hangup}><PhoneDisabled/>Завершить</button></>}</div>
  </section>
}
