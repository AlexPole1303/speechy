import React, { useEffect, useRef, useState } from 'react';
import {LoadSignal} from './StatusPages'
import { ArrowLeft, ArrowRight, Book, CheckCircle, Refresh, WarningCircle, Xmark } from 'iconoir-react';
import { api } from './api';

export const LEVELS = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'];
export const TYPES = {
  gap: 'Пропуски', choice: 'Один вариант', multi: 'Несколько вариантов',
  bank: 'Банк слов', order: 'Порядок слов', match: 'Сопоставление',
  listening: 'Аудирование', pronunciation: 'Произношение', translation: 'Перевод с озвучкой', conversation: 'Разговор с ИИ'
};
export function itemMechanic(item) {
  return item?.type === 'choice' && item.presentation === 'translation' ? 'translation' : item?.type;
}
export const VERSIONS={main:'Основной',support:'С поддержкой',challenge:'Усложнённый'};
export function versionLevel(base,key) {
  const index=Math.max(0,LEVELS.indexOf(base));
  return LEVELS[Math.max(0,Math.min(LEVELS.length-1,index+(key==='support'?-1:key==='challenge'?1:0)))];
}
export function lessonVersion(draft,key) {
  const variant=key!=='main' && draft.variants?.[key];
  return variant?{...draft,...variant,title:variant.title || draft.title}:draft;
}
export const uid = () => crypto.randomUUID();
export function dateLabel(value, withTime = false) {
  if (!value) return '';
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return '';
  return new Intl.DateTimeFormat('ru-RU', { day: 'numeric', month: 'short',
    ...(withTime ? {hour: '2-digit', minute: '2-digit'} : {}) }).format(date);
}
export function words(n, one, few, many) {
  const x = Math.abs(n) % 100;
  const y = x % 10;
  return `${n} ${x > 10 && x < 20 ? many : y === 1 ? one : y >= 2 && y <= 4 ? few : many}`;
}
export function useClassData(action, params = {}, enabled = true) {
  const [stamp, setStamp] = useState(0);
  const [result, setResult] = useState({key: '', value: null, error: ''});
  const key = JSON.stringify([action,params,stamp]);
  useEffect(() => {
    if (!enabled) return;
    let active = true;
    const [request, payload] = JSON.parse(key);
    api(request, payload).then(value => {
      if (active) setResult({key,value,error:''});
    }).catch(error => {
      if (active) setResult({key,value:null,error:error.message});
    });
    return () => { active = false; };
  }, [key,enabled]);
  return {
    value: enabled && result.key === key ? result.value : null,
    error: enabled && result.key === key ? result.error : '',
    loading: enabled && result.key !== key,
    reload: () => setStamp(x => x + 1)
  };
}
export function ErrorNote({children, retry}) {
  if (!children) return null;
  return <div className="cc-notice cc-error" role="alert"><WarningCircle/><span>{children}</span>
    {retry && <button type="button" className="cc-link" onClick={retry}><Refresh/>Повторить</button>}</div>;
}
export function Success({children}) {
  if (!children) return null;
  return <div className="cc-notice cc-success" role="status"><CheckCircle/><span>{children}</span></div>;
}
export function Loading({children = 'Загружаем…'}) {
  return <LoadSignal className="cc-loading" role="status"><span className="cc-spinner"/>{children}</LoadSignal>;
}
export function Empty({image='word', title, children, action}) {
  return <div className="cc-empty"><img src={`/owls/${image}.webp`} alt="" loading="lazy"/>
    <div><h3>{title}</h3>{children && <p>{children}</p>}{action}</div></div>;
}
export function Back({children, onClick}) {
  return <button type="button" className="cc-back" onClick={onClick}><ArrowLeft/>{children}</button>;
}
export function Header({title, subtitle, actions}) {
  return <header className="cc-header"><div><h1>{title}</h1>{subtitle && <p>{subtitle}</p>}</div>
    {actions && <div className="cc-actions">{actions}</div>}</header>;
}
export function Modal({title, children, onClose, wide=false}) {
  const ref = useRef(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  useEffect(() => {
    const node = ref.current;
    const previous = document.activeElement;
    if (node.showModal) node.showModal(); else node.setAttribute('open','');
    return () => {
      if (node.open) node.close();
      if (previous?.isConnected && typeof previous.focus === 'function') previous.focus();
    };
  }, []);
  return <dialog ref={ref} className={'cc cc-dialog' + (wide ? ' cc-dialog-wide' : '')}
    aria-label={title} onCancel={event => {event.preventDefault(); closeRef.current();}}
    onClick={event => { if (event.target === event.currentTarget) closeRef.current(); }}>
    <div className="cc-dialog-inner"><header className="cc-dialog-title"><h2>{title}</h2>
      <button type="button" aria-label="Закрыть" className="cc-icon-btn" onClick={onClose}><Xmark/></button>
    </header>{children}</div>
  </dialog>;
}
export function LessonMark({color='lavender', icon:Icon=Book}) {
  return <span aria-hidden="true" className={'cc-mark cc-mark-' + color}><Icon/></span>;
}
export function TaskRow({task, teacher=false, onClick}) {
  const stopped = task.completed && task.attempts >= task.maxAttempts;
  const expired = task.overdue;
  const status = teacher ? (task.scope === 'students' ? 'Индивидуально' : 'Всей группе')
    : task.completed ? `Результат ${task.bestScore ?? 0}%` : expired ? 'Срок истёк' : task.started ? 'В процессе' : 'Назначено';
  return <button type="button" className="cc-list-row cc-task-row" onClick={onClick}>
    <LessonMark color={task.completed ? 'mint' : 'lavender'}/>
    <span className="cc-row-main"><strong>{task.title}</strong><small>{[task.level,
      words(task.itemCount || 0,'упражнение','упражнения','упражнений'),
      task.due ? 'До ' + dateLabel(task.due,true) : 'Без срока'].filter(Boolean).join(' · ')}</small></span>
    <span className={'cc-pill ' + (task.completed ? 'cc-pill-mint' : 'cc-pill-quiet')}>{status}</span>
    <ArrowRight className="cc-row-arrow" aria-label={teacher ? 'Отчёт' : stopped || expired ? 'Результаты' : 'Открыть'}/>
  </button>;
}
