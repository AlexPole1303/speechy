import React, { useEffect, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, Book, Calendar, ChatBubble, CheckCircle, EditPencil, FireFlame, GraduationCap, Headset, LightBulb, Medal, Microphone, NavArrowLeft, OpenBook, PageEdit, Puzzle, Refresh, Restart } from 'iconoir-react';
import { api } from './api';
import { Feedback, PracticeExercise } from './PracticeTasks';
import { PracticeChat, TopicPicker, topicLabel } from './PracticeChat';
import './practice.css';
import './exercise-stage.css';
import './talk.css';
import './skill-exercises.css';
import {owlFor} from './owl-poses';
import {PageLoader} from './StatusPages';
import {uiText} from './locale';

const kinds = {
  'level-test':['Тест на уровень',GraduationCap],
  recommended:['Рекомендованный урок',Book],
  mix:['Смешанная тренировка',Puzzle], pronunciation:['Произношение',Microphone], translation:['Перевод',Book], handbook:['Практика по теме',Book], daily:['Урок дня',Calendar], listening:['Аудирование',Headset], conversation:['Разговор',Microphone], reading:['Чтение',OpenBook],
  grammar:['Грамматика',PageEdit], writing:['Письменно',EditPencil], puzzle:['Конструктор фраз',Puzzle],
  vocab:['Лексика',Book], review:['Повторение',Restart], assignment:['Задание класса',GraduationCap],
};

function stored(key) {
  try { return localStorage.getItem(key) || ''; } catch { return ''; }
}
function remember(key, value) {
  try { if (value) localStorage.setItem(key, value); else localStorage.removeItem(key); } catch {}
}
function visit(user, kind, day) {
  const saved = window.history.state?.speechyPractice;
  return saved && saved.user === user && saved.kind === kind && saved.hash === window.location.hash &&
    (!['daily','puzzle'].includes(kind) || saved.day === day) ? saved : null;
}
function markVisit(record) {
  try { window.history.replaceState({...window.history.state, speechyPractice:record}, ''); } catch {}
}
function wordUsed(attempt, word) {
  if (!word) return false;
  const lower = word.trim().toLowerCase();
  return attempt.messages?.some(message => {
    if (message.role !== 'user') return false;
    const text = message.text?.toLowerCase().replace(/[^\p{L}\p{M}\p{N}\s'-]/gu, ' ').replace(/\s+/g,' ').trim() || '';
    return (' ' + text + ' ').includes(' ' + lower + ' ');
  });
}

function uiScore(points){return document.documentElement.lang==='en'?'Score · '+points.earned+' / '+points.possible:'Баллы за работу · '+points.earned+' / '+points.possible;}
function Result({attempt, summary, word, onBack, onRetry, classMode, onBadge}) {
  const conversation = attempt.kind === 'conversation';
  const correct = summary?.correct ?? attempt.score;
  const total = summary?.total ?? attempt.total ?? attempt.items.length;
  const count = attempt.messages?.filter(message => message.role === 'user').length || 0;
  const privateFeedback = attempt.showAnswers === false && attempt.feedbackMode!=='score';
  const xp = Number.isFinite(attempt.xp) ? attempt.xp : summary?.xp;
  const badges = Array.isArray(summary?.newBadges) ? summary.newBadges : [];
  const changes = summary?.ratingChanges || [];
  if(attempt.kind==='level-test') {
    const passed=correct>=attempt.passScore;
    return <section className="pr-result pr-level-result">
      <img className="pr-result-owl" src={passed?'/trophies/level-'+attempt.level+'.webp':'/owls/owl-retry.webp'} alt=""/>
      <h2>{passed?'Кубок '+attempt.level+' ваш!':'До кубка ещё немного'}</h2>
      <p className="pr-result-title">{correct} из {total} · {passed?'Тест пройден':'Для кубка нужно '+attempt.passScore+' верных ответов.'}</p>
      <div className="pr-result-actions">{passed?<button type="button" className="pr-primary" onClick={()=>onBadge('level-'+attempt.level)}>Посмотреть награду<ArrowRight/></button>:
        <button type="button" className="pr-primary" onClick={onRetry}>Попробовать ещё раз<Refresh/></button>}
        <button type="button" className="pr-text-button" onClick={onBack}>К кубкам</button></div>
    </section>;
  }
  if(attempt.free || attempt.topic==='Free conversation') return <section className="pr-result talk-free-result">
    <img className="pr-result-owl" src={owlFor('speaking',attempt.id)} alt=""/>
    <h2>Разговор завершён!</h2>
    <div className="pr-result-actions"><button type="button" className="pr-primary" onClick={onBack}>Продолжить<ArrowRight/></button>
      {onRetry&&<button type="button" className="pr-text-button" onClick={onRetry}><Refresh/>Начать новый разговор</button>}</div>
  </section>;
  return <section className="pr-result">
    <img className="pr-result-owl" src={owlFor('success',attempt.id)} alt=""/>
    <h2>{conversation ? 'Разговор завершён!' : classMode ? 'Задание сдано!' : 'Занятие завершено!'}</h2>
    {!conversation && <p className="pr-result-title">{attempt.title}</p>}
    {attempt.points?.weighted && <p className="pr-result-title">{uiScore(attempt.points)}</p>}
    {conversation ? <div className="pr-chat-result">
      <h3><ChatBubble/>Основные моменты</h3>
      <dl><div><dt>Тема</dt><dd>{topicLabel(attempt.topic) || 'Разговорная практика'}</dd></div><div><dt>Ваших реплик</dt><dd>{count}</dd></div>
        {wordUsed(attempt, word) && <div><dt>Использовано слово</dt><dd lang="en">{word}</dd></div>}</dl>
    </div> : <div className="pr-score-grid">
      <div><CheckCircle/><span>{privateFeedback || correct == null ? 'Заданий выполнено' : 'Верных ответов'}</span><strong>{privateFeedback || correct == null ? total : correct + ' из ' + total}</strong></div>
      {Number.isFinite(summary?.streak) && <div><FireFlame/><span>Серия занятий</span><strong>{summary.streak} {summary.streak % 10 === 1 && summary.streak % 100 !== 11 ? 'день' : summary.streak % 10 >= 2 && summary.streak % 10 <= 4 && ![12,13,14].includes(summary.streak % 100) ? 'дня' : 'дней'}</strong></div>}
    </div>}
    {Number.isFinite(xp) && <div className="pr-xp-summary"><div><Medal/><strong>+{xp} XP</strong><span>за занятие</span></div>
      {summary?.bonusXp > 0 && <p>За награды · {summary.bonusXp} XP</p>}
      {Number.isFinite(summary?.totalXp) && <p>Всего · {summary.totalXp} XP</p>}</div>}
    {changes.length > 0 && <details className="pr-rating-change"><summary>Изменения рейтинга навыков</summary>
      <dl>{changes.map(([skill,value,delta]) => <div key={skill}><dt>{kinds[skill]?.[0] || skill}</dt><dd>{value} ({delta>0?'+':''}{delta})</dd></div>)}</dl></details>}
    {badges.length > 0 && <div className="pr-new-badges">{badges.map(badge => <button key={badge.id} type="button" className="pr-badge-action" onClick={()=>onBadge(badge.id)}>
      <Medal/><span><small>{uiText(badge.title)}</small><strong>Посмотреть награду</strong></span><ArrowRight/></button>)}</div>}
    <div className="pr-result-actions"><button type="button" className="pr-primary" onClick={onBack}>{classMode ? 'Вернуться в класс' : 'Продолжить'}<ArrowRight/></button>
      {onRetry && <button type="button" className="pr-text-button" onClick={onRetry}><Refresh/>{conversation ? 'Ещё один разговор' : 'Ещё одна попытка'}</button>}</div>
  </section>;
}

export default function Practice({kind:kindProp, arg = {}, state, go, refresh,acceptAwards}) {
  const kind = kindProp === 'chat' ? 'conversation' : kindProp || arg.kind || 'daily';
  const isChat = kind === 'conversation';
  const classMode = kind === 'assignment';
  const user = state.user.id || state.user.username;
  const day = state.stats?.today || '';
  const modeKey = 'speechy:dialogue-mode:' + user;
  const topicKey = 'speechy:unfinished-topic:' + user;
  const [mode, setMode] = useState(() => {const old = stored(modeKey); return ['free','preset'].includes(old) ? old : '';});
  const [topic, setTopic] = useState(() => arg.free==='1'?'Free conversation':arg.topic || (isChat && (visit(user, kind, day)?.topic || stored(topicKey))) || '');
  const [picker, setPicker] = useState(false);
  const [attempt, setAttempt] = useState(null);
  const [feedback, setFeedback] = useState(null);
  const [summary, setSummary] = useState(null);
  const [loadError, setLoadError] = useState(null);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const [revision, setRevision] = useState(0);
  const action = useRef(null);
  const root = useRef(null);
  const task = state.assignments?.find(entry => entry.id === (attempt?.assignmentId || arg.id));
  const classId = attempt?.classId || arg.classId || task?.classId;
  useEffect(() => () => {action.current?.abort(); action.current = null;}, []);
  useEffect(() => {
    if (picker) return;
    const controller = new AbortController();
    const saved = visit(user, kind, day);
    setLoadError(null); setError(null); setFeedback(null); setAttempt(null); setSummary(null);
    api('practice.start', {kind, ...(kind==='level-test'?{level:arg.level}:{}), ...(arg.id ? {id:arg.id} : {}), ...(saved?.id ? {attemptId:saved.id} : {}),
      ...(topic ? {topic,...(topic==='Free conversation'?{free:true}:{})} : {}), ...(arg.length ? {length:Number(arg.length)} : {}), ...(arg.theme ? {theme:arg.theme} : {}), ...(arg.word ? {word:arg.word} : {})}, {signal:controller.signal})
      .then(result => {
        if (controller.signal.aborted) return;
        const next = result.attempt;
        if (!next?.id) throw new Error('Не удалось прочитать занятие. Попробуйте открыть его ещё раз.');
        markVisit({user, hash:window.location.hash, kind, day, id:next.id, topic:next.topic || ''});
        if (isChat && !arg.topic) remember(topicKey, next.finished ? '' : next.topic);
        setAttempt(next);
      }).catch(failure => {if (!controller.signal.aborted) setLoadError(failure);});
    return () => controller.abort();
  }, [kind, arg.id, arg.topic, arg.word, arg.length, arg.theme, arg.level, topic, revision, picker, user, day, isChat, topicKey]);

  function changeMode(value) {setMode(value); remember(modeKey, value);}
  function back() {
    if(kind==='level-test') go('rewards','level');
    else if (classMode) go('classroom', classId || undefined);
    else if(kind==='handbook') go('handbook',arg.id);
    else if(arg.from==='training') go('training');
    else go('home');
  }
  function reload() { setError(null); setRevision(value => value + 1); }
  function openPicker() {
    markVisit(null);
    remember(topicKey, '');
    setTopic(''); setAttempt(null); setFeedback(null); setSummary(null); setError(null); setLoadError(null); setPicker(true);
  }
  function selectTopic(value) {
    markVisit(null); remember(topicKey, value); setTopic(value); setPicker(false);
  }
  function retry() {
    markVisit(null);
    if (isChat && !arg.topic && !arg.word && topic!=='Free conversation') return openPicker();
    reload();
  }
  async function submit(answer, options = {}) {
    if (!attempt || action.current) return;
    const index = attempt.position;
    const controller = new AbortController();
    action.current = controller;
    setBusy(true); setError(null);
    try {
      const result = await api('practice.answer', {id:attempt.id, index, answer, ...(options.skip?{skip:true}:{}), ...(options.spokenCheck?{spokenCheck:options.spokenCheck}:{}), ...(options.ageEligible ? {ageEligible:true} : {})}, {signal:controller.signal});
      if (controller.signal.aborted) return;
      if(kind==='level-test' && result.attempt.position===result.attempt.total) {
        try { await finishRequest(controller); }
        catch(failure) { if(!controller.signal.aborted)setAttempt(result.attempt);throw failure; }
        return;
      }
      setAttempt(result.attempt);
      if(kind==='level-test' || options.skip || options.advanceCorrect && result.correct!==false && index+1<result.attempt.items.length){
        setFeedback(null);root.current?.scrollIntoView({block:'start'});
      } else setFeedback({...result, attempt:undefined, index});
    } catch (failure) { if (!controller.signal.aborted) setError(failure); }
    finally { if (action.current === controller) {action.current = null; setBusy(false);} }
  }
  async function finishRequest(controller) {
      const result = await api('practice.finish', {id:attempt.id}, {signal:controller.signal});
      if (controller.signal.aborted) return;
      acceptAwards?.(result.newBadges);
      setAttempt(result.attempt); setSummary({attemptId:attempt.id,correct:result.correct,total:result.total,streak:result.streak,
        xp:result.xp,bonusXp:result.bonusXp,newBadges:result.newBadges,priorTries:Number(task?.attempts) || 0});
      setFeedback(null);
      if (isChat && !arg.topic) remember(topicKey, '');
      if (refresh) void refresh().then(updated => {
        const ratings=updated?.stats?.skillRatings || {};
        const changes=Object.entries(ratings).filter(([skill,value])=>Number.isFinite(state.stats?.skillRatings?.[skill]) && value!==state.stats.skillRatings[skill])
          .map(([skill,value])=>[skill,value,value-state.stats.skillRatings[skill]]);
        setSummary(current=>current?.attemptId===attempt.id?{...current,totalXp:updated?.stats?.xp,ratingChanges:changes}:current);
      }).catch(() => {});
      root.current?.scrollIntoView({block:'start'});
  }
  async function finish() {
    if (!attempt || action.current) return;
    const controller = new AbortController();
    action.current = controller;
    setBusy(true); setError(null);
    try { await finishRequest(controller); }
    catch (failure) { if (!controller.signal.aborted) setError(failure); }
    finally { if (action.current === controller) {action.current = null; setBusy(false);} }
  }
  const visibleIndex = feedback?.index ?? attempt?.position ?? 0;
  const item = attempt?.items?.[visibleIndex];
  const total = attempt?.items?.length || 0;
  const last = visibleIndex === total - 1;
  function next() {
    if (last || attempt.position >= total) return finish();
    setFeedback(null); setError(null);
    root.current?.scrollIntoView({block:'start'});
  }
  const [defaultTitle, Icon] = kinds[kind] || kinds.daily;
  let title = (classMode || kind==='handbook' || kind==='recommended') && attempt?.title ? attempt.title : defaultTitle;
  if(kind==='level-test' && attempt?.level)title=defaultTitle+' '+attempt.level;
  if (picker) title = 'Выбор темы';
  if (isChat && attempt?.finished) title = 'Результаты разговора';
  const completedTries = Math.max(Number(task?.attempts) || 0, summary?.priorTries == null ? 0 : summary.priorTries + 1);
  const canRetry = kind!=='daily' && (kind!=='puzzle'||Boolean(arg.length)) && (!classMode || Boolean(task && !task.overdue && completedTries < Number(task.maxAttempts)));
  const stage = !isChat && !picker && !attempt?.finished && !loadError && item?.type!=='conversation';
  const skillStage = stage && (kind==='listening' || item?.type==='listening' || item?.type==='composition' || kind==='writing');
  const skillTitle = kind==='listening' || item?.type==='listening' ? 'Аудирование' : 'Письменно';
  const SkillIcon = kind==='listening' || item?.type==='listening' ? Headset : EditPencil;
  const talk = isChat || item?.type==='conversation';
  const openConversation = isChat && (topic==='Free conversation' || attempt?.free);
  const backLabel = classMode ? 'Вернуться в класс' : kind==='level-test'?'К кубкам':kind==='handbook' ? 'Вернуться к теме' : arg.from==='training' ? 'К тренировкам' : 'На главную';
  return <section ref={root} className={'pr-page'+(stage?' pr-stage':'')+(talk?' pr-talk-route':'')+(skillStage?' pr-skill-stage':'')}>
    {talk ? <header className="talk-nav"><button type="button" onClick={picker?()=>setPicker(false):back} aria-label={picker?'Назад к разговору':backLabel}><NavArrowLeft/></button><h1>{!picker&&!attempt?.finished&&<Microphone/>}{!picker&&!attempt?.finished?(openConversation?'Свободный разговор':'Разговор'):title}</h1></header> : stage ? <header className="ex-nav"><button type="button" onClick={back} aria-label={backLabel}><ArrowLeft/></button>{skillStage ? <h1 className="sk-nav-title"><SkillIcon/>{skillTitle}</h1> : <><span>speechy</span><h1 className="sp-sr">{title}</h1></>}</header> : <header className="pr-navigation">
      <button type="button" className="pr-back" onClick={back} aria-label={backLabel}><ArrowLeft/><span>{backLabel}</span></button>
      <h1><Icon/>{title}</h1>
      <span className="pr-level" title="Уровень английского">{attempt?.level || state.user.level}</span>
    </header>}
    {picker ? <TopicPicker changeMode={changeMode} start={selectTopic}/> : loadError ? <section className="pr-status-card" role="alert">
      <LightBulb/><h2>Не удалось открыть занятие</h2><p>{loadError.message}</p><button className="pr-primary" type="button" onClick={() => {if (loadError.status === 404) markVisit(null); reload();}}>Попробовать ещё раз<Refresh/></button>
    </section> : !attempt ? <PageLoader label="Загружаем занятие…"/> : attempt.finished ?
      <Result attempt={attempt} summary={summary || {streak:state.stats?.streak,totalXp:state.stats?.xp}} word={arg.word} onBack={back} onRetry={canRetry ? retry : null} classMode={classMode} onBadge={id=>go('celebration',id)}/> : <>
      {!isChat && total > 0 && <div className="ex-progress"><div role="progressbar" aria-label="Прогресс занятия" aria-valuemin={0} aria-valuemax={total} aria-valuenow={Math.min(visibleIndex+1,total)}><i style={{transform:'scaleX('+Math.min(1,(visibleIndex+1)/total)+')'}}/></div><span>{Math.min(visibleIndex+1,total)}/{total}</span></div>}
      {isChat || item?.type === 'conversation' ? feedback ? <div className="pr-card"><Feedback feedback={feedback} item={item}/>
        {error && <p className="pr-error" role="alert">{error.message}</p>}<div className="pr-footer"><button type="button" className="pr-primary" disabled={busy} onClick={next}>{last ? 'Результат' : 'Дальше'}<ArrowRight/></button></div></div> :
        <PracticeChat key={attempt.id + '-' + visibleIndex} attempt={attempt} item={item} index={isChat ? undefined : visibleIndex}
          mode={mode} changeMode={changeMode} parentBusy={busy} parentError={error} onReload={reload}
          onChooseTopic={isChat && !arg.word && !arg.topic && !openConversation ? () => setPicker(true) : undefined} onFree={isChat&&!arg.word&&!arg.topic&&!openConversation ? ()=>selectTopic('Free conversation') : undefined}
          openConversation={openConversation} onExit={back} allowCall={state.user.age==null||state.user.age>=13} soundEnabled={state.user.sound !== false}
          onComplete={isChat ? finish : () => submit('__conversation__')}/> :
        item ? <PracticeExercise key={attempt.id + '-' + visibleIndex} attemptId={attempt.id} level={attempt.level} kind={kind} index={visibleIndex}
          item={item} feedback={feedback} busy={busy} error={error} onReload={reload} onSubmit={submit} onNext={next} last={last}/> :
        <div className="pr-status-card"><CheckCircle/><h2>Все ответы сохранены</h2><p>Завершите занятие, чтобы увидеть результат.</p>
          {error && <p className="pr-error" role="alert">{error.message}</p>}<button type="button" className="pr-primary" disabled={busy} onClick={finish}>Завершить занятие<ArrowRight/></button></div>}
      {item?.required===false && !feedback && !attempt.finished && <button type="button" className="pr-text-button" disabled={busy} onClick={()=>submit('',{skip:true})}>Пропустить необязательное задание</button>}
    </>}
  </section>;
}
