import React, { useEffect, useRef, useState } from 'react';
import { Check, Lock, Medal, NavArrowLeft, NavArrowRight, Sparks, Trophy, Xmark } from 'iconoir-react';
import { api } from './api';
import {earnedDate,TrophyArt,trophyTitle} from './TrophyShelf';
import './rewards.css';

const PATHS={
  streak:{tab:'Серия',title:'Награды за серию',units:['день','дня','дней']},
  practice:{tab:'Практика',title:'Награды за практику',units:['занятие','занятия','занятий']},
  conversation:{tab:'Разговор',title:'Награды за разговор',units:['диалог','диалога','диалогов']},
  class:{tab:'Класс',title:'Награды за работу в классе',units:['работа','работы','работ']},
  exercises:{tab:'Упражнения',title:'Награды за упражнения',units:['верный ответ','верных ответа','верных ответов']},
  level:{tab:'Уровни',title:'Кубки за английский'}
};
const weekNames=['Пн','Вт','Ср','Чт','Пт','Сб','Вс'];
function unit(n,forms){
  const teen=n%100;return teen>=11 && teen<=14?forms[2]:n%10===1?forms[0]:n%10>=2 && n%10<=4?forms[1]:forms[2];
}
function label(n,forms) {return n+' '+unit(n,forms);}
function badgeLabel(b){return b.path==='level'?trophyTitle(b):label(b.target,PATHS[b.path].units);}
function Flame({muted=false}){return <span className={'rw-flame'+(muted?' rw-flame-muted':'')} aria-hidden="true">🔥</span>;}
function Top({go,back,celebration=false}) {
  return <header className="rw-top">{back && <button type="button" className="rw-back" aria-label="Назад" onClick={()=>go(back)}><NavArrowLeft/></button>}
    <button type="button" className="rw-logo" aria-label="Speechy, главная" onClick={()=>go('home')}>speechy</button></header>;
}
function Progress({value,max,label}) {
  const ratio=max>0?Math.min(1,Math.max(0,value/max)):0;
  return <span className="rw-progress" role="progressbar" aria-label={label} aria-valuemin={0} aria-valuenow={value} aria-valuemax={max}><i style={{transform:'scaleX('+ratio+')'}}/></span>;
}
function simpleInstruction(b) {
  if(b.path==='level')return 'Тест '+b.level+' · '+b.testSize+' заданий. Для кубка нужно '+b.target+' верных ответов.';
  const n=badgeLabel(b);
  if(b.path==='streak')return 'Занимайтесь '+n+' подряд.';
  if(b.path==='practice')return 'Завершите '+n+' в индивидуальной практике.';
  if(b.path==='conversation')return 'Завершите '+n+' в разговорной практике или заданиях класса.';
  if(b.path==='exercises')return 'Дайте '+n+' в завершённых занятиях.';
  return 'Сдайте '+n+' от преподавателя. Каждая отдельная работа учитывается один раз.';
}
function nextBadge(rewards){
  const unseen=rewards.badges.filter(b=>b.earned && !b.seen);
  return unseen.filter(b=>b.path==='streak').sort((a,b)=>b.target-a.target)[0] || unseen[0];
}
function Streak({rewards,go}) {
  const count=rewards.currentStreak,{target,progress}=rewards.goal;
  const next=nextBadge(rewards);
  const continueFlow=()=>next?go('celebration',next.id):count?go('rewards','streak'):go('practice',{kind:'daily'});
  return <section className="rw-screen rw-streak"><Top go={go} back="home"/>
    <div className="rw-streak-layout"><div className="rw-streak-left"><h1>Day Streak</h1>
      <div className="rw-hero"><img className="rw-hero-owl" src="/owls/streak-wink.webp" alt=""/>
        <div className="rw-current"><Flame/><strong>{count}</strong><span>{unit(count,PATHS.streak.units)} подряд</span></div></div></div>
      <div className="rw-streak-right"><section className="rw-week rw-panel" aria-label="Занятия на этой неделе">{rewards.week.map((day,i)=>
        <div key={day.date} className={'rw-weekday'+(day.active?' rw-completed':'')+(day.today?' rw-today':'')} aria-current={day.today?'date':undefined}
          aria-label={day.date+' · '+(day.active?'Занятие выполнено':day.future?'Предстоящий день':'Без занятия')}>
          <span>{weekNames[i]}</span><i>{day.active?<Check/>:<span/>}</i></div>)}</section>
        <section className="rw-goal rw-panel"><span className="rw-target" aria-hidden="true">🎯</span>
          <div className="rw-goal-main"><h2>Цель · {label(target,PATHS.streak.units)}</h2><div className="rw-goal-track"><Progress value={progress} max={target} label="Цель серии"/><span>{progress}/{target}</span></div></div>
        </section>
        <div className="rw-record-line"><span><Trophy/>Рекорд · {label(rewards.bestStreak,PATHS.streak.units)}</span>
          <button type="button" className="rw-text" onClick={()=>go('rewards','streak')}>Награды<NavArrowRight/></button></div>
        <button type="button" className="rw-primary" onClick={continueFlow}>{count || next?'Продолжить':'Начать занятие'}</button>
      </div></div></section>;
}
function BadgeDetail({badge,onClose,go}) {
  const ref=useRef(null);
  useEffect(()=>{
    const node=ref.current,previous=document.activeElement;node.showModal();
    return()=>{if(node.open)node.close();if(previous?.isConnected)previous.focus();};
  },[]);
  const start=()=>{onClose();if(badge.earned)go('celebration',badge.id);else if(badge.path==='level')go('practice',{kind:'level-test',level:badge.level});else if(badge.path==='class')go('classroom');
    else go('practice',{kind:badge.path==='conversation'?'conversation':'daily'});};
  return <dialog className="rw-detail" ref={ref} aria-label="Достижение" onCancel={e=>{e.preventDefault();onClose();}} onClick={e=>{if(e.target===e.currentTarget)onClose();}}>
    <div className="rw-detail-inner"><button type="button" aria-label="Закрыть" className="rw-detail-close" onClick={onClose}><Xmark/></button>
      <TrophyArt badge={badge}/><small>{PATHS[badge.path].tab}</small><h2>{trophyTitle(badge) || badgeLabel(badge)}</h2>
      <p>{simpleInstruction(badge)}</p>
      {badge.earned?<div className="rw-detail-facts"><span>Получено</span><strong>{earnedDate(badge.earnedAt)}</strong></div>:
        badge.path!=='level'&&<><div className="rw-detail-facts"><span>Прогресс</span><strong>{badge.progress}/{badge.target}</strong></div>
        <Progress value={badge.progress} max={badge.target} label="Прогресс достижения"/></>}
      <div className="rw-detail-facts"><span>Бонус</span><strong>+{badge.xp} XP</strong></div>
      <button type="button" className="rw-primary" onClick={start}>{badge.earned?'Посмотреть награду':badge.path==='level'?'Пройти тест':badge.path==='class'?'Перейти в класс':'Начать занятие'}</button></div></dialog>;
}
function RewardsCollection({rewards,arg,go}) {
  const initial=typeof arg==='string' && (arg==='all'||Object.hasOwn(PATHS,arg))?arg:'streak';
  const [path,setPath]=useState(initial),[expanded,setExpanded]=useState(false),[selected,setSelected]=useState(null);
  const list=path==='all'?[...rewards.badges].sort((a,b)=>Number(b.earned)-Number(a.earned)||(Date.parse(b.earnedAt)||0)-(Date.parse(a.earnedAt)||0)):rewards.badges.filter(b=>b.path===path);
  const limit=path==='all'?9:5;
  const showAll=expanded || path==='level' || list.some((b,i)=>i>=limit && b.earned);
  const visible=showAll?list:list.slice(0,limit);
  return <section className="rw-screen rw-collection"><Top go={go} back={initial==='streak'?'streak':'profile'}/><div className="rw-collection-content">
    <h1>{path==='all'?'Мои награды':PATHS[path].title}</h1>
    <div className="rw-filters" aria-label="Группа наград">{Object.entries({all:{tab:'Все'},...PATHS}).map(([id,p])=><button type="button" key={id}
      aria-pressed={path===id} onClick={()=>{setPath(id);setExpanded(false);}}>{p.tab}</button>)}</div>
    <div className="rw-badge-stack">{visible.map(b=><button type="button" key={b.id} className={'rw-badge'+(b.earned?' rw-earned':'')}
      onClick={()=>setSelected(b)}><span className="rw-badge-icon"><TrophyArt badge={b} muted={!b.earned}/></span>
      <span className="rw-badge-label"><strong>{trophyTitle(b) || badgeLabel(b)}</strong><small>{b.path==='level'?(b.earned?'Тест пройден':'Тест на уровень'):badgeLabel(b)} · {b.earned?earnedDate(b.earnedAt):b.path==='level'?'+'+b.xp+' XP':b.progress+' / '+b.target}</small></span>
      <span className="rw-badge-status" aria-label={b.earned?'Награда получена':'Пока закрыто'}>{b.earned?<Check/>:<Lock/>}</span></button>)}
      {!showAll && list.length>limit && <button type="button" className="rw-show-all" onClick={()=>setExpanded(true)}>Показать ещё {list.length-limit}<NavArrowRight/></button>}
    </div><div className="rw-collection-total"><Medal/>{rewards.earnedCount} / {rewards.totalCount}<span>·</span>{rewards.bonusXp} XP за награды</div>
    <div className="rw-peek"><img src="/owls/welcome.webp" alt=""/></div></div>
    {selected && <BadgeDetail badge={selected} go={go} onClose={()=>setSelected(null)}/>}</section>;
}
function Celebration({rewards,arg,go,refresh}) {
  const id=typeof arg==='string'?arg:arg?.id;
  const [picked]=useState(()=>id || nextBadge(rewards)?.id || rewards.badges.find(b=>b.earned)?.id);
  const badge=rewards.badges.find(b=>b.id===picked);
  const [error,setError]=useState(''),[retry,setRetry]=useState(0);
  useEffect(()=>{
    if(!badge?.earned || badge.seen)return;
    let active=true;setError('');
    api('reward.seen',{id:badge.id}).then(()=>refresh?.()).catch(e=>{if(active)setError(e.message);});
    return()=>{active=false;};
  },[badge?.id,badge?.earned,badge?.seen,refresh,retry]);
  const earned=!!badge?.earned,streak=badge?.path==='streak';
  return <section className="rw-screen rw-celebration"><Top go={go} back={earned?null:'rewards'}/>
    <div className="rw-party-content"><div className={'rw-party-picture'+(earned?' rw-party-active':'')}><div className="rw-rays"/>
      {earned&&!streak?<TrophyArt badge={badge}/>:<img src={earned?'/owls/streak-party.webp':'/owls/streak-wink.webp'} alt=""/>}</div>
      <div className="rw-congrats">{earned?<>{streak&&<div className="rw-party-number"><Flame/><strong>{badge.target}</strong></div>}
        <h1>{streak?'Дней подряд!':trophyTitle(badge)}</h1>
        <p>{streak?trophyTitle(badge):badge.path==='level'?'Тест пройден':badgeLabel(badge)}</p><span className="rw-bonus"><Sparks/>+{badge.xp} XP</span></>:
        <><h1>{badge?'Цель впереди':'Первая награда впереди'}</h1><p>{badge?simpleInstruction(badge):'Завершите занятие, чтобы открыть первое достижение.'}</p></>}</div>
      {error && <div className="rw-error" role="alert">{error} <button type="button" onClick={()=>setRetry(x=>x+1)}>Повторить</button></div>}
      <button type="button" className="rw-primary" onClick={()=>earned?go('rewards',badge.path):go('rewards','streak')}>{earned?'Продолжить':'Коллекция наград'}</button></div>
  </section>;
}
export default function Rewards({page,arg,state,go,refresh}) {
  const rewards=state.rewards;
  if(!rewards)return <section className="rw-screen rw-empty"><Top go={go} back="home"/><h1>Награды</h1><p>Данные о прогрессе пока не загрузились.</p>
    <button type="button" className="rw-primary" onClick={()=>refresh?.()}>Обновить</button></section>;
  return <div className="rw">{page==='celebration'?<Celebration key={typeof arg==='string'?arg:arg?.id || 'last'} rewards={rewards} arg={arg} go={go} refresh={refresh}/>:
    page==='rewards'?<RewardsCollection key={typeof arg==='string'?arg:'collection'} rewards={rewards} arg={arg} go={go}/>:<Streak rewards={rewards} go={go}/>}</div>;
}
