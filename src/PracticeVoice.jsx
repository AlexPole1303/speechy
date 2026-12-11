import React, {useEffect, useRef, useState} from 'react';
import {TextBox as Keyboard, Microphone, SoundHigh, Square, Refresh} from 'iconoir-react';
import {api} from './api';
import {speechPcm} from './pcm';
import {usePracticeAudio, usePracticeRecorder, voiceData} from './PracticeAudio';

export function PhraseSpeaker({text, url, audio,level}) {
  const own=usePracticeAudio(),sound=audio||own;
  return <div className="ex-sample-wrap"><button type="button" className="ex-sample" aria-label={'Прослушать: '+text} aria-pressed={Boolean(sound.playing)} onClick={()=>sound.playing?sound.stop():sound.play('sample',{text,url,level})}>
    {sound.playing?<Square/>:<SoundHigh/>}<span lang="en">{text}</span></button>{sound.error&&<p className="pr-error" role="alert">{sound.error}</p>}</div>;
}
function Wave({recording}) {return <span aria-hidden="true" className={'ex-mic-wave'+(recording?' is-live':'')}>{[12,22,32,49,32,22,12].map((n,i)=><i key={i} style={{'--bar':n+'px','--delay':i*-65+'ms'}}/>)}</span>;}
export function RepeatPhrase({item,attemptId,index,level,draft,update,disabled,feedback}) {
  const voice=usePracticeRecorder(),sample=usePracticeAudio();
  const [dialog,setDialog]=useState(false),[sending,setSending]=useState(false),[error,setError]=useState('');
  const consentKey='speechy:voice:'+attemptId;
  const request=useRef(null),currentUpdate=useRef(update),started=useRef(null);
  currentUpdate.current=update;
  const typing=Boolean(draft.typing), recording=voice.phase==='recording';
  useEffect(()=>()=>{request.current?.abort();},[]);
  useEffect(()=>{
    const audio=voice.recording;
    if(!audio||audio===started.current||disabled||typing)return;
    started.current=audio;const controller=new AbortController();request.current=controller;setSending(true);setError('');
    speechPcm(audio.blob).then(voiceData).then(data=>api('practice.transcribe',{id:attemptId,index,audio:data,ageEligible:true},{signal:controller.signal})).then(({transcript,assessment,checkId})=>{
      if(!controller.signal.aborted)currentUpdate.current({value:transcript,assessment,checkId,typing:false});
    }).catch(reason=>{if(!controller.signal.aborted)setError(reason.message||'Не удалось распознать речь.');}).finally(()=>{if(request.current===controller){request.current=null;setSending(false);}});
  },[voice.recording,attemptId,index,disabled,typing]);
  function begin(){sample.stop();setDialog(false);setError('');voice.discard();currentUpdate.current({value:'',assessment:null,checkId:null,typing:false});void voice.start();}
  function press(){
    if(recording){voice.stop();return;}
    let agreed=false;try{agreed=sessionStorage.getItem(consentKey)==='yes';}catch{}
    if(agreed)begin();else setDialog(true);
  }
  function switchEntry(){request.current?.abort();request.current=null;setSending(false);setError('');voice.discard();setDialog(false);update({value:'',assessment:null,checkId:null,typing:!typing});}
  const label=sending?'Распознаём фразу…':voice.phase==='requesting'?'Открываем микрофон…':recording?'Нажмите, чтобы остановить':draft.value?'Записать ещё раз':'Нажмите и говорите';
  return <div className="ex-voice"><PhraseSpeaker text={item.audioText||item.context} url={item.audioUrl} level={level} audio={sample}/>
    {!typing&&!feedback&&<><div className="ex-mic-row"><Wave recording={recording}/><button type="button" className={'ex-mic'+(recording?' is-live':'')} disabled={disabled||sending||['requesting','processing'].includes(voice.phase)} onClick={press} aria-label={label}>{recording?<Square/>:<Microphone/>}</button><Wave recording={recording}/></div>
      <p className="ex-mic-label" aria-live="polite">{label}{recording?' · '+voice.seconds+' с':''}</p></>}
    {dialog&&<div className="ex-voice-consent" role="group" aria-label="Включить распознавание речи"><strong>Распознавание голоса</strong><p>Для самостоятельной голосовой практики подтвердите, что вам есть 13 лет и вы достигли возраста цифрового согласия в своей стране.</p><button type="button" className="pr-primary" onClick={()=>{try{sessionStorage.setItem(consentKey,'yes');}catch{}begin();}}>Включить микрофон</button></div>}
    {!typing&&draft.value&&<p className="ex-transcript" role="status">Распознано <strong lang="en">{draft.value}</strong></p>}
    {!typing && (draft.assessment||feedback?.voice) && <SpeechCoaching data={draft.assessment||feedback.voice}/>}
    {typing&&<label className="pr-write-label">Повторите фразу письменно<textarea rows={2} lang="en" spellCheck={false} autoCorrect="off" autoCapitalize="off" value={draft.value||''} disabled={disabled&&!draft.value} readOnly={disabled} onChange={event=>update({value:event.target.value})}/></label>}
    {(error||voice.error)&&<p className="pr-error" role="alert">{error||voice.error}</p>}
    {!feedback&&<button type="button" className="ex-alt" disabled={disabled||recording} onClick={switchEntry}>{typing?<Refresh/>:<Keyboard/>}{typing?'Вернуться к микрофону':'Ответить без микрофона'}</button>}
    {!feedback&&!typing&&!draft.value&&!dialog&&<div className="ex-voice-bottom"><button type="button" className="ex-reset" aria-label="Повторить образец медленно" disabled={disabled||recording||sending} onClick={()=>sample.play('slow',{text:item.audioText||item.context,url:item.audioUrl,level,slow:true})}><Refresh/></button><img className="ex-voice-owl" width={680} height={574} src="/owls/streak-party.webp" alt=""/></div>}
  </div>;
}

function SpeechCoaching({data}) {
 const scores=data.available?data.scores:null;
 return <div className="ex-coach" aria-label="Разбор речи"><h3>Разбор речи</h3>
  {scores&&<div className="ex-coach-score">{[['fluency','Плавность фразы'],['accuracy','Чёткость произношения'],['prosody','Ритм и интонация']].filter(([key])=>Number.isFinite(scores[key])).map(([key,title])=><p key={key}><span>{title}</span><strong>{Math.round(scores[key])} <small>/ 100</small></strong></p>)}</div>}
  {data.reason==='different_words'&&<p>В записи распознаны другие слова. Послушайте образец и повторите его для разбора звучания.</p>}
  {data.tip&&<p>{data.tip}</p>}
  {data.glossary?.length>0&&<details><summary>Как произнести слова</summary><ul>{data.glossary.slice(0,3).map(w=><li key={w.word}><strong lang="en">{w.word}</strong> <span>{w.ipa}</span>{w.tip&&<p>{w.tip}</p>}</li>)}</ul></details>}
  {scores&&<small>Ориентировочная оценка по звучанию записи.</small>}
 </div>;
}
