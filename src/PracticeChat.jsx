import React, { useEffect, useRef, useState } from 'react';
import { Airplane, ArrowRight, ChatBubble, Check, CinemaOld, Community, Cutlery, Gamepad, GraduationCap, NavArrowRight, Plus, SendDiagonal, SoundHigh, Square, TextBox, Xmark } from 'iconoir-react';
import { api, prepareSpeechPlayback } from './api';
import { usePracticeAudio, usePracticeRecorder, voiceData } from './PracticeAudio';
import { speechPcm } from './pcm';
import {TopicSuggestion} from './LearningRecommendations';

const topics = [
  ['Путешествия', 'Planning a day trip and choosing transport', Airplane],
  ['Еда', 'Ordering food at a café', Cutlery],
  ['Учёба', 'Choosing a course at school', GraduationCap],
  ['Хобби', 'Trying a new hobby', Gamepad],
  ['Друзья', 'Making weekend plans with friends', Community],
  ['Фильмы', 'Discussing a film and choosing what to watch', CinemaOld],
];

export function topicLabel(value) {
  return value==='Free conversation'?'Свободный разговор':topics.find(([, topic]) => topic === value)?.[0] || value;
}

export function TopicPicker({changeMode, start}) {
  const [custom, setCustom] = useState(false);
  const [text, setText] = useState('');
  return <section className="talk-topics">
    <h2>Выберите тему разговора</h2>
    <div className="pr-topic-list talk-topic-list">{topics.map(([title, topic, Icon]) => <button type="button" key={topic} onClick={() => start(topic)}>
      <Icon aria-hidden="true"/><strong>{title}</strong><NavArrowRight aria-hidden="true"/></button>)}</div>
    {!custom && <button className="talk-custom" type="button" onClick={()=>setCustom(true)}><Plus/>Своя тема</button>}
    {custom && <form className="pr-custom-form" onSubmit={event => {event.preventDefault(); if(text.trim()){changeMode('free');start(text.trim());}}}>
      <label className="pr-write-label">Своя тема<input maxLength={300} value={text} onChange={event=>setText(event.target.value)} placeholder="Например, выбор книги для клуба"/></label>
      <button className="pr-primary" type="submit" disabled={!text.trim()}>Начать разговор<ArrowRight/></button></form>}
  </section>;
}

const greetings = [
  'Where would you like to go?', 'What would you like to order?', 'What would you like to study?',
  'Which hobby would you like to try?', 'What shall we do this weekend?', 'What kind of film would you choose?',
];
function Bars({live=false}) {
  return <span className={'talk-bars'+(live?' is-live':'')} aria-hidden="true">{[8,14,24,34,25,16,9].map((n,i)=><i key={i} style={{'--height':n+'px','--delay':i*-85+'ms'}}/>)}</span>;
}

function usableMessages(value) {
  return Array.isArray(value) ? value.filter(message => ['user', 'assistant'].includes(message.role) && typeof message.text === 'string') : [];
}

export function PracticeChat({attempt, item, index, mode, changeMode, parentBusy, parentError, onComplete, onReload, onChooseTopic, onFree, openConversation, onExit, soundEnabled}) {
  const [messages, setMessages] = useState(() => usableMessages(attempt.messages));
  const [choices, setChoices] = useState(() => attempt.suggestions || []);
  const [entry, setEntry] = useState('voice');
  const hold = useRef(null), handoff = useRef(null), lastBlob = useRef(null);
  const retryMessage = useRef(null);
  const encodedRecording = useRef(null);
  const sendCurrent = useRef(null);
  const recorder = useRef(null);
  const [canRetry,setCanRetry] = useState(false);
  const inputRef = useRef(null);
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState(null);
  const scroller = useRef(null);
  const pending = useRef(null);
  const sound = usePracticeAudio();
  const voice = usePracticeRecorder({holdToTalk:true});
  const topic = attempt.topic || item?.topic || item?.prompt;
  const embedded = Number.isInteger(index);
  const count = messages.filter(message => message.role === 'user').length;
  const limit = !openConversation && count >= 18;
  const canFinish = count >= (openConversation?1:2);
  const busy = sending || parentBusy;
  const recording = ['recording', 'requesting', 'processing'].includes(voice.phase);
  useEffect(() => () => {pending.current?.abort(); pending.current = null;}, []);
  useEffect(() => {
    if (scroller.current) scroller.current.scrollTop = scroller.current.scrollHeight;
  }, [messages.length, sending]);

  recorder.current=voice;
  useEffect(()=>{
    function cancelHold() { if(hold.current){hold.current=null;recorder.current.discard();} }
    const hide=()=>{if(document.hidden)cancelHold();};
    window.addEventListener('blur',cancelHold);
    document.addEventListener('visibilitychange',hide);
    return ()=>{window.removeEventListener('blur',cancelHold);document.removeEventListener('visibilitychange',hide);};
  },[]);
  useEffect(()=>{
    const blob=voice.recording?.blob;
    if(!blob){lastBlob.current=null;return;}
    if(lastBlob.current===blob)return;
    lastBlob.current=blob;
    hold.current=null;
    void sendCurrent.current({audio:blob});
  },[voice.recording]);
  function setMode(next) {
    voice.discard(); sound.stop(); setError(null);
    if(next==='preset'){setText('');setEntry('cards');}
    changeMode(next);
  }
  async function send({preset, message, audio, clientId = crypto.randomUUID()} = {}) {
    if (pending.current || parentBusy || limit) return;
    if (!Number.isInteger(preset) && !audio && !message?.trim()) return;
    const controller = new AbortController();
    pending.current = controller;
    setError(null);setCanRetry(false);
    retryMessage.current={preset,message,audio,clientId};
    setSending(true);
    sound.stop();
    try {
      const request = {id:attempt.id,clientId,...(embedded?{index}:{})};
      if (Number.isInteger(preset)) request.preset = preset;
      else {
        request.ageEligible = true;
        if (audio) {
          if (encodedRecording.current?.blob !== audio) {
            encodedRecording.current={blob:audio,data:speechPcm(audio,{preserveWhole:true}).then(voiceData)};
          }
          request.audio = await encodedRecording.current.data;
        }
        else request.message = message?.trim();
      }
      const result = await api('chat.turn', request, {signal: controller.signal});
      if (controller.signal.aborted) return;
      const updated = usableMessages(result.messages);
      setMessages(updated);
      setChoices(Array.isArray(result.suggestions) ? result.suggestions : []);
      if (audio) { voice.discard(); encodedRecording.current=null; }
      if (message) setText('');
      if (audio && soundEnabled && result.reply) void sound.play('reply-' + (updated.length - 1), {text:result.reply,level:attempt.level,playback:handoff.current});
      retryMessage.current=null;
    } catch (failure) {
      if (!controller.signal.aborted) {setError(failure);setCanRetry(true);}
    } finally {
      if (pending.current === controller) { pending.current = null; setSending(false); }
    }
  }
  sendCurrent.current=send;
  const general = !embedded && (!topic || topic==='Getting to know one another');
  const topicIndex = topics.findIndex(([,value]) => value===topic);
  const openers={A1:'Hi! How are you today?',A2:'Hi! What would you like to talk about?',B1:'What have you been up to lately?',B2:'What has been on your mind recently?',C1:'Has anything recently changed the way you think about something?',C2:'What would you enjoy exploring in conversation today?'};
  const opening = openConversation ? (openers[attempt.level]||openers.B1) : embedded && item?.prompt ? item.prompt : topicIndex>=0 ? greetings[topicIndex] : topicLabel(topic);
  function chooseText() {
    if (busy||recording) return;
    sound.stop();changeMode('free');setEntry('text');
    requestAnimationFrame(()=>inputRef.current?.focus({preventScroll:true}));
  }
  function beginHold(event) {
    if(event.type==='keydown'){
      if(![' ','Enter'].includes(event.key)||event.repeat)return;
    }else if(!event.isPrimary||event.button!==0)return;
    event.preventDefault();
    if(hold.current||busy||limit||['requesting','recording','processing'].includes(voice.phase))return;
    if(event.pointerId!=null)event.currentTarget.setPointerCapture?.(event.pointerId);
    sound.stop();setError(null);setCanRetry(false);retryMessage.current=null;
    if(voice.recording)voice.discard();
    changeMode('free');setEntry('voice');
    hold.current={key:event.pointerId??'keyboard',since:performance.now()};
    handoff.current=prepareSpeechPlayback();
    void voice.start();
  }
  function endHold(event,cancelled=false) {
    if(event.type==='keyup'&&![' ','Enter'].includes(event.key))return;
    const active=hold.current;
    if(!active||active.key!==(event.pointerId??'keyboard'))return;
    event.preventDefault();hold.current=null;
    if(cancelled||performance.now()-active.since<180)voice.discard();
    else voice.stop();
  }
  function finishOrExit() { if (canFinish) onComplete(); else onExit(); }
  const voiceLabel=voice.phase==='recording'?'Отпустите, чтобы отправить':'Удерживайте микрофон, чтобы говорить';
  return <section className={'talk-body'+(messages.length?' has-turns':'')}>
    <div className="talk-log" ref={scroller} role="log" aria-label="Диалог" aria-live="polite">
      <img className="talk-owl" src="/owls/headphones.webp" alt="" width="174" height="172"/>
      <div className="talk-greeting">
        {general ? <><p>Привет! Давай потренируем английский.</p>{onChooseTopic&&<button type="button" disabled={busy||recording} onClick={onChooseTopic}>О чём поговорим?<NavArrowRight/></button>}</> :
          <>{embedded&&<small>Тема занятия</small>}<p lang={/[а-яё]/i.test(opening||'')?'ru':'en'}>{opening||'Shall we begin?'}</p>{onChooseTopic&&<button type="button" disabled={busy||recording} onClick={onChooseTopic}>Сменить тему<NavArrowRight/></button>}</>}
      </div>
      {general&&onFree&&<button type="button" className="talk-free" onClick={onFree}><ChatBubble/>Свободный разговор<NavArrowRight/></button>}
      {messages.map((message,i)=><div key={i} className={'talk-bubble talk-'+message.role}>
        <small>{message.role==='user'?'Вы':'Speechy'}</small><p lang="en">{message.text}</p>
        {message.recommendation&&<TopicSuggestion compact item={message.recommendation}/>}
        {message.role==='assistant'&&<button type="button" className="talk-play" aria-label={sound.playing==='reply-'+i?'Остановить озвучку ответа':'Озвучить ответ '+(i+1)}
          onClick={()=>sound.playing==='reply-'+i?sound.stop():sound.play('reply-'+i,{text:message.text,level:attempt.level})}>{sound.playing==='reply-'+i?<Square/>:<SoundHigh/>}</button>}
      </div>)}
      {sending&&<p className="talk-pending" role="status">Собеседник отвечает…</p>}
    </div>
    <div className="talk-bottom">
      {(sound.error||voice.error)&&<p className="pr-error" role="alert">{sound.error||voice.error}</p>}
      {(error||parentError)&&<div className="pr-error" role="alert">{(error||parentError).message||String(error||parentError)}
        {canRetry&&retryMessage.current&&<button type="button" className="pr-inline" onClick={()=>send(retryMessage.current)}>Повторить отправку</button>}{(error||parentError).status===409&&<button type="button" className="pr-inline" onClick={onReload}>Обновить диалог</button>}</div>}
      {!limit && !openConversation && mode==='preset' && <div className="talk-suggestions">
        {choices.slice(0,3).map((choice,i)=><button type="button" key={i} lang="en" disabled={busy} onClick={()=>send({preset:i})}>{choice}<ArrowRight/></button>)}
        {!choices.length&&<button type="button" onClick={onReload}>Обновить варианты</button>}</div>}
      {!limit && mode==='free' && entry==='text' && <form className="talk-input" onSubmit={e=>{e.preventDefault();if(text.trim()&&!busy)send({message:text});}}>
        <textarea ref={inputRef} lang="en" aria-label="Ваша реплика" rows={2} placeholder="Ответьте по-английски…" maxLength={1400} value={text} disabled={busy}
          onChange={e=>setText(e.target.value)} onKeyDown={e=>{if(e.key==='Enter'&&!e.shiftKey&&!e.nativeEvent.isComposing){e.preventDefault();if(text.trim()&&!busy)send({message:text});}}}/>
        <button type="submit" className="talk-send" disabled={!text.trim()||busy} aria-label="Отправить реплику"><SendDiagonal/></button></form>}
      <>
        {!limit&&<div className="talk-utility">
          {!openConversation&&<button type="button" disabled={busy||recording} onClick={()=>mode==='preset'?chooseText():setMode('preset')}>{mode==='preset'?'Своя реплика':'Готовые реплики'}</button>}
          {canFinish&&<button type="button" disabled={busy||recording} onClick={onComplete}><Check/>Завершить разговор</button>}</div>}
        {!openConversation&&mode!=='free'&&mode!=='preset'&&<small className="talk-age">Самостоятельная голосовая практика с 13 лет по достижении возраста цифрового согласия.</small>}
        {openConversation&&!count&&!sending&&entry==='voice'&&<p className="talk-hold-hint">{voiceLabel}</p>}
        {limit?<button className="pr-primary" type="button" disabled={busy} onClick={onComplete}>Завершить разговор<Check/></button> :
          <div className="talk-dock">
            <button type="button" className="talk-round" aria-label="Ответить текстом" disabled={busy||recording} onClick={chooseText}><TextBox/></button>
            <button type="button" className={'talk-mic'+(recording?' is-live':'')} aria-label={voiceLabel} title={voiceLabel} disabled={busy||limit} onPointerDown={beginHold} onPointerUp={endHold} onPointerCancel={e=>endHold(e,true)} onLostPointerCapture={e=>endHold(e,true)} onKeyDown={beginHold} onKeyUp={endHold} onContextMenu={e=>e.preventDefault()}>
              {voice.phase==='recording'?<><Bars live/>{voice.seconds} с</>:<Bars/>}</button>
            <button type="button" className="talk-round" aria-label={canFinish?'Завершить разговор':'Выйти из разговора'} disabled={busy||recording} onClick={finishOrExit}><Xmark/></button>
          </div>}
      </>
    </div>
  </section>;
}
