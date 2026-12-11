import React, { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Pause, Play, Restart, Check, EditPencil } from 'iconoir-react'
import { prepareSpeechPlayback } from './api'
import { usePracticeAudio } from './PracticeAudio'
import AssignedListening from './AssignedListening'

const bars = [12,22,17,28,37,23,12,30,40,26,18,33,24,13,35,27,42,24,16,29,39,22,13,30,36,19,10,26,17,11]
function clock(value) {
  const whole = Math.max(0, Math.floor(value || 0))
  return Math.floor(whole / 60) + ':' + String(whole % 60).padStart(2,'0')
}

export function ListeningPlayer(props) {
  return props.item.listening?.managed?<AssignedListening {...props}/>:<OpenListeningPlayer {...props}/>
}
function OpenListeningPlayer({item, level, heard, onHeard}) {
  const sound = usePracticeAudio()
  const [phase,setPhase] = useState('idle')
  const [rate,setRate] = useState(1)
  const [time,setTime] = useState({current:0,total:0})
  const control = useRef({generation:0})
  const chosenRate = useRef(1)
  const complete = useRef(onHeard)
  complete.current = onHeard
  useEffect(() => () => { control.current.generation++; control.current.off?.() }, [])
  function attach(player) {
    const handle = control.current
    handle.off?.()
    handle.player = player
    handle.system = null
    function progress() {
      setTime({current:Number.isFinite(player.currentTime) ? player.currentTime : 0,total:Number.isFinite(player.duration) ? player.duration : 0})
    }
    function playing() { setPhase('playing') }
    function paused() { if (!player.ended) setPhase('paused') }
    const events = {playing,pause:paused,timeupdate:progress,durationchange:progress,loadedmetadata:progress}
    for (const [name,fn] of Object.entries(events)) player.addEventListener(name,fn)
    handle.off = () => {for (const [name,fn] of Object.entries(events)) player.removeEventListener(name,fn)}
    player.playbackRate = chosenRate.current
  }
  async function begin() {
    const handle = control.current
    const serial = ++handle.generation
    handle.off?.()
    handle.player = handle.system = null
    setTime({current:0,total:0}); setPhase('loading')
    const result = await sound.play('listen',{text:item.audioText,url:item.audioUrl,level,slow:chosenRate.current === .8,
      playback:prepareSpeechPlayback(),onPlayer:attach,onSystemStart:synth => {
        handle.off?.(); handle.player=null; handle.system=synth; setTime({current:0,total:0}); setPhase('playing')
      }})
    if (handle.generation !== serial) return
    handle.off?.()
    handle.player = handle.system = null
    if (result) { complete.current(); setPhase('ended') } else setPhase('idle')
  }
  function toggle() {
    const {player,system} = control.current
    if (phase === 'playing') { player?.pause(); system?.pause(); setPhase('paused') }
    else if (phase === 'paused') {
      if (system) { system.resume(); setPhase('playing') }
      else player?.play().catch(() => begin())
    } else if (phase !== 'loading') void begin()
  }
  function changeRate() {
    const next = rate === 1 ? .8 : 1
    chosenRate.current=next; setRate(next)
    if (control.current.player) control.current.player.playbackRate=next
  }
  const progress = phase === 'ended' ? 1 : time.total ? time.current/time.total : 0
  const label = phase === 'playing' ? 'Пауза' : phase === 'paused' ? 'Продолжить запись' : phase === 'ended' ? 'Прослушать ещё раз' : 'Прослушать запись'
  return <section className="sk-player" aria-label="Аудиозапись">
    <div className="sk-transport">
      <button type="button" className="sk-play" disabled={phase==='loading'} onClick={toggle} aria-label={label}>
        {phase==='loading' ? <i className="sk-play-spinner"/> : phase==='playing' ? <Pause/> : phase==='ended' ? <Restart/> : <Play/>}
      </button>
      <div className="sk-track"><div className="sk-wave" aria-hidden="true">{bars.map((height,i)=>
        <i key={i} style={{'--wave-height':height+'px'}} data-passed={i/bars.length < progress}/>)}</div>
        <span className="sk-time">{time.total ? clock(time.current)+' / '+clock(time.total) : phase==='playing' ? 'Звучит запись' : phase==='ended' ? 'Прослушано' : 'Аудиозапись'}</span>
      </div>
      <button type="button" className="sk-rate" aria-label="Замедлить воспроизведение" aria-pressed={rate===.8} disabled={Boolean(control.current.system)} onClick={changeRate}>{rate===1?'1×':'0,8×'}</button>
    </div>
    {sound.error ? <p className="pr-error" role="alert">{sound.error}</p> :
      <p className="sk-listen-cue">{heard ? <><Check/>Можно ответить</> : 'Прослушайте до конца, затем ответьте.'}</p>}
  </section>
}

export function WritingField({item,composition,value,update,disabled,submit}) {
  const ref = useRef(null)
  const goal = item.writingGoal
  const count = (value.match(/[A-Za-z]+(?:['’-][A-Za-z]+)*/g)||[]).length
  useLayoutEffect(() => {
    const field = ref.current
    if (!field) return
    field.style.height='auto'
    const max = Math.min(205,window.innerHeight * .3)
    const height = Math.min(max,field.scrollHeight+2)
    field.style.height=height+'px'; field.style.overflowY=field.scrollHeight > max ? 'auto' : 'hidden'
  },[value])
  return <div className="sk-writing">
    <label className="sk-write-label" htmlFor="skill-written-answer"><EditPencil/>Ваш ответ</label>
    <textarea id="skill-written-answer" ref={ref} rows={composition ? 2 : 1} lang="en" autoCapitalize={composition?'sentences':'off'} autoComplete="off" autoCorrect="off" spellCheck={false}
      placeholder={composition ? 'Начните фразу по-английски…' : 'Введите ответ…'} maxLength={4000} value={value}
      disabled={disabled && !value} readOnly={disabled} onChange={event=>update(event.target.value)} onKeyDown={event=>{
        if(!disabled && event.key==='Enter' && !event.nativeEvent.isComposing && (!composition && !event.shiftKey || event.metaKey || event.ctrlKey)) {event.preventDefault();submit()}
      }}/>
    {composition && <div className="sk-write-foot"><span>{goal ? goal.maxSentences===1 ? 'Одно предложение' : 'Одна-две фразы' : 'Следуйте условию задания'}</span><span aria-label="Количество слов">{(document.documentElement.lang === 'en' ? 'Words' : 'Слов')+' · '+count}</span></div>}
  </div>
}
