import React,{useEffect,useRef,useState} from 'react';
import {Bell,Book,Bookmark,Calendar,Check,Download,HalfMoon,Language,NavArrowLeft,NavArrowRight,Settings,SoundHigh,Square,User} from 'iconoir-react';
import {api,speak} from './api';
import {usePreferenceWrites} from './preference-writes';
import TelegramLogin from './TelegramLogin';
import './preferences.css';

const weekdays=['Вс','Пн','Вт','Ср','Чт','Пт','Сб'];
const daysOrder=[1,2,3,4,5,6,0];
const initial={theme:'light',language:'ru',voice:'marin',accent:'en-GB',reminders:false,reminderTime:'19:00',weekdays:[1,3,5]};
const voiceChoices=[
  ['marin','Мягкий и выразительный'],
  ['cedar','Низкий и тёплый'],
  ['coral','Высокий и звонкий'],
  ['sage','Лёгкий и светлый'],
  ['ash','Низкий и чёткий'],
];
const accentChoices=[['en-GB','Британское'],['en-US','Американское'],['en-AU','Австралийское'],['en-IE','Ирландское']];
function Row({Icon,label,detail,onClick}){return <button className="pref-row" onClick={onClick}><Icon aria-hidden="true"/><span>{label}</span>{detail&&<small>{detail}</small>}<NavArrowRight className="pref-arrow"/></button>}
function Heading({title,back}){return <header className="pref-heading"><button type="button" className="pref-back" aria-label="Назад" onClick={back}><NavArrowLeft/></button><h1>{title}</h1></header>}
function calendarFile(settings,zone){
  const local=new Intl.DateTimeFormat('sv-SE',{timeZone:zone,year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
  const current=new Date(local+'T12:00:00Z');while(!settings.weekdays.includes(current.getUTCDay()))current.setUTCDate(current.getUTCDate()+1);
  const date=current.toISOString().slice(0,10).replaceAll('-',''),time=settings.reminderTime.replace(':','')+'00', stamp=new Date().toISOString().replace(/[-:]/g,'').replace(/\.\d{3}/,'');
  const rr=settings.weekdays.map(d=>['SU','MO','TU','WE','TH','FR','SA'][d]).join(',');
  const rows=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Speechy//Practice//RU','CALSCALE:GREGORIAN','METHOD:PUBLISH',`X-WR-TIMEZONE:${zone}`,'BEGIN:VEVENT',`UID:${crypto.randomUUID()}@speechy`, `DTSTAMP:${stamp}`,`DTSTART;TZID=${zone}:${date}T${time}`,'DURATION:PT10M',`RRULE:FREQ=WEEKLY;BYDAY=${rr}`,'SUMMARY:Speechy — английский',`URL:${location.origin}/#/practice/daily`,'BEGIN:VALARM','ACTION:DISPLAY','DESCRIPTION:Speechy','TRIGGER:-PT0M','END:VALARM','END:VEVENT','END:VCALENDAR'];
  const url=URL.createObjectURL(new Blob([rows.join('\r\n')+'\r\n'],{type:'text/calendar;charset=utf-8'}));const a=document.createElement('a');a.href=url;a.download='Speechy.ics';a.click();setTimeout(()=>URL.revokeObjectURL(url),2000);
}
function keyBytes(key){return Uint8Array.from(atob(key.replace(/-/g,'+').replace(/_/g,'/').padEnd(Math.ceil(key.length/4)*4,'=')),c=>c.charCodeAt(0))}
export default function Preferences({page,state,go,refresh}){
 const [section,sectionTo]=useState(''),[working,work]=useState(false),[error,setError]=useState(''),[sub,setSub]=useState(null),[notice,setNotice]=useState('');
 const [writer,writes]=usePreferenceWrites(state.user.id);
 const [sampling,setSampling]=useState(false),sampleController=useRef(null);
 const s={...initial,...state.preferences,sound:state.user.sound,...writes.pending};
 const voice=voiceChoices.some(([id])=>id===s.voice)?s.voice:initial.voice;
 const accent=accentChoices.some(([id])=>id===s.accent)?s.accent:initial.accent;
 useEffect(()=>{sectionTo('');setError('');setNotice('');writer.clearFeedback();},[page,writer]);
 useEffect(()=>{let mounted=true;if('serviceWorker' in navigator&&'PushManager' in window)navigator.serviceWorker.getRegistration('/').then(r=>r?.pushManager.getSubscription()).then(v=>{if(mounted)setSub(v||null)}).catch(()=>{});return()=>{mounted=false};},[page]);
 function writeSetting(action,changes){
   setError('');setNotice('');
   return writer.write(action,changes,refresh);
 }
 const save=changes=>writeSetting('preferences.save',changes);
 const sound=value=>writeSetting('profile',{sound:value});
 useEffect(()=>{
   setSampling(false);
   return()=>{sampleController.current?.abort();sampleController.current=null;};
 },[voice,accent,section,page]);
 async function playSample(){
   if(sampleController.current){sampleController.current.abort();return;}
   const controller=new AbortController();
   sampleController.current=controller;
   setSampling(true);setError('');writer.clearFeedback();
   try{
     await speak('Hello! Shall we practise English together?',{
       voiceSample:{voice,accent},signal:controller.signal,
     });
   }catch(reason){if(!controller.signal.aborted)setError(reason.message);}
   finally{
     if(sampleController.current===controller){sampleController.current=null;setSampling(false);}
   }
 }
 async function push(){work(true);setError('');setNotice('');writer.clearFeedback();try{
  if(!('serviceWorker' in navigator)||!('PushManager' in window)||!window.Notification)throw new Error('В этом браузере можно добавить напоминание в календарь. Для push на iPhone откройте Speechy с домашнего экрана.');
  if(sub){await api('push.unsubscribe',{endpoint:sub.endpoint});await sub.unsubscribe();setSub(null);return;}
  if(!state.pushPublicKey)throw new Error('Уведомления на этом устройстве пока недоступны. Можно добавить расписание в календарь.');
  const permission=await Notification.requestPermission();if(permission!=='granted')throw new Error('Разрешите уведомления в настройках браузера или добавьте занятие в календарь.');
  await navigator.serviceWorker.register('/sw.js');const r=await navigator.serviceWorker.ready;const next=await r.pushManager.getSubscription()||await r.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:keyBytes(state.pushPublicKey)});await api('push.subscribe',{subscription:next.toJSON()});setSub(next);await api('preferences.save',{reminders:true});await refresh();setNotice('Уведомления на этом устройстве включены.');
 }catch(e){setError(e.message)}finally{work(false)}}
 const problem=error||writes.error,feedback=notice||writes.notice;
 const messages=<>{problem&&<p role="alert" className="pref-error">{problem}</p>}{feedback&&<p role="status" className="pref-notice">{feedback}</p>}</>;
 const list=(items,selected,cb)=><div className="pref-choices">{items.map(([value,label])=><button type="button" disabled={working} key={value} aria-pressed={selected===value} onClick={()=>{if(selected!==value)cb(value);}}>{label}{selected===value&&<Check/>}</button>)}</div>;
 if(page==='account')return <section className="prefs pref-account"><div className="pref-avatar"><img src="/owls/welcome.webp" alt=""/></div><h1>{state.user.name}</h1><div className="pref-list"><Row Icon={User} label="Профиль" onClick={()=>go('profile')}/><Row Icon={Book} label="Мой словарь" onClick={()=>go('dictionary')}/><Row Icon={Bookmark} label="Избранное" onClick={()=>go('favorites')}/><Row Icon={Bell} label="Напоминания" onClick={()=>go('reminders')}/><Row Icon={Settings} label="Настройки" onClick={()=>go('settings')}/></div>{state.telegramLinked?<p className="pref-notice">Telegram привязан</p>:<TelegramLogin link onSuccess={refresh}/>}</section>;
 if(page==='favorites')return <section className="prefs"><Heading title="Избранное" back={()=>go('account')}/>{state.favorites?.length?<div className="pref-list">{state.favorites.map(w=><Row key={w.id} Icon={Bookmark} label={w.term} detail={w.meaning} onClick={()=>go('word',w.id)}/>)}</div>:<div className="pref-empty"><img src="/owls/flashcards.webp" alt=""/><h2>Пока нет избранных слов</h2><p>Откройте карточку слова и нажмите на звезду.</p><button className="pref-primary" onClick={()=>go('dictionary')}>Открыть словарь</button></div>}</section>;
 if(page==='reminders')return <section className="prefs"><Heading title="Напоминания" back={()=>go('account')}/><div className="pref-mascot"><img src="/owls/calendar.webp" alt=""/><h2>Не пропускайте занятия</h2></div><div className="pref-list"><label className="pref-control"><span>Напоминать о занятиях</span><input type="checkbox" role="switch" checked={s.reminders} disabled={working} onChange={e=>save({reminders:e.target.checked})}/></label><label className="pref-control"><span>Время</span><input type="time" aria-label="Время напоминания" defaultValue={s.reminderTime} onBlur={e=>{if(e.target.value&&e.target.value!==s.reminderTime)save({reminderTime:e.target.value})}}/></label><div className="pref-week"><span>Дни недели</span><div>{daysOrder.map(d=><button key={d} type="button" aria-pressed={s.weekdays.includes(d)} disabled={working} onClick={()=>{const vals=s.weekdays.includes(d)?s.weekdays.filter(x=>x!==d):[...s.weekdays,d];if(vals.length)save({weekdays:vals});else setError('Выберите хотя бы один день.')}}>{weekdays[d]}</button>)}</div></div></div><p className="pref-hint">Часовой пояс · {state.user.timezone}</p>{s.reminders&&<><button className="pref-primary" disabled={working} onClick={push}><Bell/>{sub?'Отключить на устройстве':'Включить на устройстве'}</button><button className="pref-text" onClick={()=>calendarFile(s,state.user.timezone)}><Download/>Добавить в календарь</button></>}{messages}</section>;
 const sections={audio:'Звук и голоса',language:'Язык интерфейса',theme:'Оформление'};
 return <section className="prefs">
   <Heading title={sections[section]||'Настройки'} back={()=>section?sectionTo(''):go('account')}/>
   {!section?<div className="pref-list">
     <Row Icon={SoundHigh} label={sections.audio} onClick={()=>sectionTo('audio')}/>
     <Row Icon={Bell} label="Уведомления" onClick={()=>go('reminders')}/>
     <Row Icon={Language} label={sections.language} onClick={()=>sectionTo('language')}/>
     <Row Icon={HalfMoon} label={sections.theme} onClick={()=>sectionTo('theme')}/>
   </div>:section==='theme'
     ?list([['system','Как на устройстве'],['light','Светлое'],['dark','Тёмное']],s.theme,v=>save({theme:v}))
     :section==='language'?<>
       {list([['ru','Русский'],['en','English']],s.language,v=>save({language:v}))}
       <p className="pref-hint">Учебные переводы и пояснения к английскому даны на русском.</p>
     </>:<>
       <label className="pref-control"><span>Автоматическая озвучка</span>
         <input role="switch" type="checkbox" checked={s.sound} disabled={working} onChange={event=>sound(event.target.checked)}/>
       </label>
       <h2 className="pref-subtitle">Голос</h2>
       {list(voiceChoices,voice,v=>save({voice:v}))}
       <label className="pref-accent">Произношение в образцах
         <select value={accent} onChange={event=>save({accent:event.target.value})} disabled={working}>
           {accentChoices.map(([id,label])=><option key={id} value={id}>{label}</option>)}
         </select>
       </label>
       <button type="button" className="pref-text" onClick={playSample}>
         {sampling?<Square aria-hidden="true"/>:<SoundHigh aria-hidden="true"/>}
         {sampling?'Остановить образец':'Послушать пример'}
       </button>
       <p className="pref-help">В образцах звучит синтезированная речь.</p>
     </>}
   {messages}
 </section>;
}
