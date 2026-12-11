import {ExerciseText} from './ExerciseText';
import React, { useEffect, useId, useRef, useState } from 'react';
import { ArrowRight, Check, CheckCircle, EditPencil, Headset, LightBulb, Play, Puzzle, Restart, ShieldCheck, SoundHigh, Square, Xmark } from 'iconoir-react';
import { PhraseSpeaker, RepeatPhrase } from './PracticeVoice';
import { ListeningPlayer, WritingField } from './PracticeSkills';
import { owlFor } from './owl-poses';
import { useTileDrag, useWordPositions } from './tile-drag';
import {uiText} from './locale';

function BuildPhrase({item, selected, change, disabled}) {
  const list = item.options || [];
  const layout=useWordPositions(selected);
  const directions=useId();
  const tokenNode=index=>layout.root.current?.querySelector('[data-pr-token="'+index+'"]:not(.pr-tile-placeholder)');
  function remove(token, dragged) {
    layout.remember(dragged);
    change(selected.filter(index => index !== token));
  }
  function move(token, target, after, dragged) {
    if (token === target) return;
    const updated = selected.filter(index => index !== token);
    const targetPos = updated.indexOf(target);
    const insert = targetPos < 0 ? updated.length : targetPos + (after ? 1 : 0);
    updated.splice(insert, 0, token);
    if(updated.length===selected.length&&updated.every((value,i)=>value===selected[i]))return;
    layout.remember(dragged);
    change(updated);
  }
  const bind = useTileDrag(disabled, (from, target, side) => {
    if(target.dataset.prDrop==='pool')remove(from.index,from.index);
    if(target.dataset.prDrop==='sequence')move(from.index,-1,false,from.index);
    if(target.dataset.prDrop==='piece')move(from.index,Number(target.dataset.index),side==='after',from.index);
    return ()=>tokenNode(from.index);
  });
  function tapToken(index, keyboard, action) {
    action();
    if (keyboard) requestAnimationFrame(() => tokenNode(index)?.focus({preventScroll:true}));
  }
  function keyboardMove(event, index) {
    if(disabled)return;
    if(['Backspace','Delete'].includes(event.key)){
      event.preventDefault();tapToken(index,true,()=>remove(index));return;
    }
    if (!['ArrowLeft', 'ArrowRight','Home','End'].includes(event.key)) return;
    const old = selected.indexOf(index);
    const next=event.key==='Home'?0:event.key==='End'?selected.length-1:old+(event.key==='ArrowLeft'?-1:1);
    event.preventDefault();
    if (next < 0 || next >= selected.length) return;
    move(index,selected[next],next>old);
  }
  return <div className="pr-builder" data-pr-tiles ref={layout.root} role="group" aria-describedby={directions}>
    <p className="pr-drag-hint" id={directions}>Нажмите на слово или удерживайте и перетащите.</p>
    <p className="sp-sr">Нажимайте или перетаскивайте слова. На телефоне удерживайте слово перед перетаскиванием. Стрелки влево и вправо меняют порядок собранных слов.</p>
    <div className="pr-word-pool" role="group" data-pr-drop="pool" aria-label="Доступные фрагменты">
      {list.map((label, index) => <button key={index} type="button" disabled={disabled || selected.includes(index)}
        className={'pr-tile ' + (selected.includes(index) ? 'pr-tile-placeholder' : '')}
        data-pr-token={index} aria-label={label + ', добавить во фразу'} {...bind('pool', index, label, keyboard => tapToken(index, keyboard, () => move(index, -1, false)))}>{label}</button>)}
    </div>
    <div className={'pr-sequence ' + (!selected.length ? 'pr-empty' : '')} role="group" data-pr-drop="sequence" aria-label="Собранная фраза">
      {selected.map((index,position) => <button key={index} type="button" className="pr-tile pr-tile-used" disabled={disabled}
        style={{order:(position+1)*2}} aria-keyshortcuts="ArrowLeft ArrowRight Home End Backspace Delete"
        data-pr-drop="piece" data-index={index} data-pr-token={index} aria-label={list[index] + ', убрать из фразы'} onKeyDown={event => keyboardMove(event, index)}
        {...bind('sequence', index, list[index], keyboard => tapToken(index, keyboard, () => remove(index)))}>{list[index]}</button>)}
      <i className="pr-drop-slot" data-pr-slot aria-hidden="true"/>
      {Array.from({length:Math.max(0,(item.type==='order'?list.length:1)-selected.length)},(_,i)=><i className="ex-empty-slot" key={'slot'+i}
        data-pr-spare={!i?'':undefined} style={{order:10000+i,'--slot-grow':Math.min(7,Math.max(3,(list[i]||'').length))}} aria-hidden="true"/>)}
    </div>
    <span className="sp-sr" role="status" aria-atomic="true">{selected.map(i=>list[i]).join(' ')}</span>
  </div>;
}

function PairWords({item, selected, change, disabled}) {
  const [active, setActive] = useState(null);
  const [notice,setNotice]=useState('');
  const root=useRef(null),directions=useId();
  const left = item.left || [];
  const right = item.right || [];
  function link(l, r) {
    const updated = left.map((_, i) => selected[i] === r ? -1 : selected[i] ?? -1);
    updated[l] = r;
    change(updated);
    setActive(null);
    setNotice(left[l]+' — '+right[r]);
  }
  function unlink(l){
    if(disabled||l<0||!(selected[l]>=0))return;
    change(selected.map((r,i)=>i===l?-1:r));setActive(null);
    setNotice(uiText('Пара разъединена')+' · '+left[l]);
  }
  function focus(side,index){
    root.current?.querySelector('[data-pr-drop="'+side+'"][data-index="'+index+'"]')?.focus();
  }
  function keys(event,side,index){
    if(disabled)return;
    const items=side==='left'?left:right,opposite=side==='left'?'right':'left';
    const partner=side==='left'?selected[index]:selected.indexOf(index);
    if(['Backspace','Delete'].includes(event.key)){event.preventDefault();unlink(side==='left'?index:partner);return;}
    if(event.key==='Escape'){event.preventDefault();setActive(null);return;}
    const cross=side==='left'&&event.key==='ArrowRight'||side==='right'&&event.key==='ArrowLeft';
    if(cross){event.preventDefault();focus(opposite,partner>=0?partner:Math.min(index,(side==='left'?right:left).length-1));return;}
    if(!['ArrowUp','ArrowDown','Home','End'].includes(event.key))return;
    event.preventDefault();
    const target=event.key==='Home'?0:event.key==='End'?items.length-1:index+(event.key==='ArrowUp'?-1:1);
    if(target>=0&&target<items.length)focus(side,target);
  }
  function choose(side, index) {
    if (active && active.side !== side) {
      if (side === 'left') link(index, active.index);
      else link(active.index, index);
    } else setActive(active?.index === index && active?.side === side ? null : {side, index});
  }
  const bind = useTileDrag(disabled, (from, to) => {
    const side = to.dataset.prDrop;
    if (from.origin === 'left' && side === 'right') link(from.index, Number(to.dataset.index));
    if (from.origin === 'right' && side === 'left') link(Number(to.dataset.index), from.index);
    return ()=>to;
  });
  return <div className="pr-match" data-pr-tiles ref={root} role="group" aria-describedby={directions} data-pr-selected-side={active?.side}>
    <p className="pr-instruction" id={directions}>Выберите по одному элементу из каждого столбца или перетащите их друг на друга.</p>
    <div className="pr-match-grid">{['left', 'right'].map(side => <div key={side} className="pr-match-col" data-pr-column={side}>
      {(side === 'left' ? left : right).map((text, index) => {
        const assigned = side === 'left' ? selected[index] >= 0 : selected.includes(index);
        const isActive = active?.side === side && active.index === index;
        const clear=side==='left'&&assigned&&!disabled;
        return <div className={'pr-pair-row'+(clear?' pr-pair-clearable':'')} key={index}><button type="button" disabled={disabled} data-pr-drop={side} data-index={index}
          aria-pressed={isActive} className={'pr-pair' + (isActive ? ' pr-pair-active' : '') + (assigned ? ' pr-pair-assigned' : '')}
          aria-keyshortcuts="ArrowLeft ArrowRight ArrowUp ArrowDown Home End Backspace Delete Escape" onKeyDown={event=>keys(event,side,index)}
          {...bind(side, index, text, () => choose(side, index))}>
          <strong>{text}</strong>
          {side === 'left' && assigned ? <small><ArrowRight/>{right[selected[index]]}</small> : assigned ? <Check className="pr-paired-check"/> : null}
        </button>{clear&&<button type="button" className="pr-unpair" aria-label={uiText('Разъединить пару')+' '+text}
          onClick={()=>{unlink(index);focus('left',index);}}><Xmark aria-hidden="true"/></button>}</div>;
      })}</div>)}</div>
    <span className="sp-sr" role="status" aria-atomic="true">{notice}</span>
  </div>;
}

function initialDraft(key) {
  try { return JSON.parse(sessionStorage.getItem(key)) || {}; } catch { return {}; }
}

function answerFrom(item, draft) {
  const chosen = Array.isArray(draft.selected) ? draft.selected : [];
  if (item.type === 'multi') return chosen.length ? JSON.stringify(chosen.map(i => item.options[i])) : '';
  if (item.type === 'bank' || item.type === 'order') {
    if (!chosen.length || (item.type === 'order' && chosen.length !== item.options?.length)) return '';
    return chosen.map(i => item.options[i]).join(' ');
  }
  if (item.type === 'match') {
    if (!item.left?.length || item.left.some((_, i) => !Number.isInteger(chosen[i]) || chosen[i] < 0 || item.right[chosen[i]] == null)) return '';
    return JSON.stringify(chosen.map(i => item.right[i]));
  }
  return (draft.value || '').trim();
}

function shownAnswer(value) {
  if (!value) return '';
  if (Array.isArray(value)) return value.join(' · ');
  try { const parsed = JSON.parse(value); if (Array.isArray(parsed)) return parsed.join(' · '); } catch { /* Plain answers stay as written. */ }
  return value;
}

function Feedback({feedback, item}) {
  const hidden = feedback.correct == null;
  const correct = feedback.correct === true;
  const Icon = hidden ? ShieldCheck : correct ? CheckCircle : LightBulb;
  const title = hidden ? 'Ответ сохранён' : item.type === 'composition'
    ? feedback.method === 'form' ? 'Проверены форма и длина текста' : 'Разбор текста готов'
    : correct ? 'Верно!' : 'Разберём ответ';
  const showExpected = !hidden && !correct && feedback.expected && feedback.expected !== '__conversation__';
  return <div className={'pr-feedback ' + (hidden ? 'pr-fb-private' : correct ? 'pr-fb-good' : 'pr-fb-learn')} role="status" aria-live="polite">
    {hidden ? <Icon/> : <img className="sk-feedback-owl" src={correct ? owlFor('success',item.id) : '/owls/owl-retry.webp'} width="42" height="42" alt=""/>}<div><strong>{title}</strong>
      {hidden ? <p>Учитель скрыл разбор ответов для этого задания.</p> : <>
        {showExpected && <p><b>{item.type === 'composition' ? 'Пример текста' : 'Правильный ответ'}</b> {shownAnswer(feedback.expected)}</p>}
        {feedback.explanation && <p>{feedback.explanation}</p>}
        {item.type === 'listening' && item.audioText && <details><summary>Текст записи</summary><p lang="en">{item.audioText}</p></details>}
      </>}
    </div>
  </div>;
}

export function PracticeExercise({attemptId, kind, level,item, index, feedback, busy, onSubmit, onNext, last, error, onReload}) {
  const storageKey = 'speechy:answer:' + attemptId + ':' + index;
  const [draft, setDraft] = useState(() => initialDraft(storageKey));
  const [hint, setHint] = useState(false);
  const selected = Array.isArray(draft.selected) ? draft.selected : [];
  const disabled = Boolean(feedback || busy);
  const listening = item.type === 'listening';
  const composition = item.type === 'composition';
  const canAnswer = !listening || Boolean(draft.heard);
  const choice = ['choice', 'multi'].includes(item.type) || (listening && item.options?.length > 0);
  const tiles = item.type === 'bank' || item.type === 'order';
  const answer = answerFrom(item, draft);
  const nextRef = useRef(null);
  useEffect(() => {
    if (feedback) {
      try { sessionStorage.removeItem(storageKey); } catch {}
      nextRef.current?.focus({preventScroll: true});
    }
  }, [Boolean(feedback), storageKey]);
  function update(patch) {
    setDraft(old => {
      const value = {...old, ...patch};
      try { sessionStorage.setItem(storageKey, JSON.stringify(value)); } catch {}
      return value;
    });
  }
  function choose(option, position) {
    if (!canAnswer || disabled) return;
    if (item.type === 'multi') update({selected: selected.includes(position) ? selected.filter(i => i !== position) : [...selected, position]});
    else update({value: option});
  }
  const typeNames = {choice:'Выбор ответа', multi:'Несколько ответов', gap:'Письменный ответ', composition:'Свободное письмо', bank:'Банк слов', order:'Порядок слов', match:'Найдите пары', listening:'Аудирование'};
  const Icon = tiles || item.type === 'match' ? Puzzle : listening ? Headset : (item.type === 'gap' || composition) ? EditPencil : CheckCircle;
  const owl = listening ? 'listening' : composition || kind === 'writing' ? 'writing' : kind === 'reading' ? 'reading' : null;
  const voice = item.type === 'pronunciation';
  const translation = item.presentation === 'translation';
  const submit = () => {if (!disabled && canAnswer && answer) onSubmit(answer, {ageEligible:composition && draft.ai === true,advanceCorrect:translation,spokenCheck:voice&&!draft.typing?draft.checkId:null});};
  return <form className={'pr-card ex-card ex-kind-'+item.type+(translation?' ex-translation':'')} onSubmit={event => {event.preventDefault(); submit();}}>
    {!(listening || composition || kind==='writing') && <h2 className="pr-prompt">{item.prompt}</h2>}
    {tiles && <div className="ex-order-cue"><img src={owlFor('building',attemptId,index)} width={707} height={720} alt=""/><div className={'ex-speech-bubble'+(!item.context?' is-silent':'')}>{item.context || <><i/><i/></>}</div></div>}
    {owl && !tiles && !translation && !voice && <img className="pr-task-owl" src={owlFor(owl,attemptId,index)} alt=""/>}
    {listening && <ListeningPlayer key={attemptId+':'+index} item={item} attemptId={attemptId} index={index} level={level} heard={canAnswer || feedback} onHeard={() => update({heard: true})}/>}
    {(listening || composition || kind==='writing') && <h2 className="pr-prompt">{item.prompt}</h2>}
    {translation && <PhraseSpeaker text={item.audioText} level={level} url={item.audioUrl}/>}
    {voice && <RepeatPhrase item={item} level={level} attemptId={attemptId} index={index} draft={draft} update={update} disabled={disabled} feedback={feedback}/>}
    {item.context && !tiles && !voice && <div className="pr-context" dir="auto"><ExerciseText text={item.context}/></div>}
    {choice && <div className={'pr-options' + (item.type === 'multi' ? ' pr-multiple' : '')} role="group" aria-label="Варианты ответа">
      {(item.options || []).map((option, i) => {
        const picked = item.type === 'multi' ? selected.includes(i) : draft.value === option;
        return <button type="button" className={'pr-option' + (picked ? ' pr-picked' : '')}
          aria-pressed={picked} disabled={disabled || !canAnswer} onClick={() => choose(option, i)} key={i}>
          <span>{option}</span><span className="pr-option-mark" aria-hidden="true">{picked && <Check/>}</span>
        </button>;
      })}
    </div>}
    {tiles && <BuildPhrase item={item} selected={selected} change={value => update({selected:value})} disabled={disabled}/>}
    {item.type === 'match' && <PairWords item={item} selected={selected} change={value => update({selected:value})} disabled={disabled}/>}
    {!choice && !tiles && !voice && item.type !== 'match' && <WritingField item={item} composition={composition} value={draft.value||''}
      disabled={disabled||!canAnswer} update={value=>update({value})} submit={submit}/>}
    {composition && !feedback && <div className="pr-composition-options">
      <label><input type="checkbox" checked={Boolean(draft.ai)} disabled={disabled} onChange={event=>update({ai:event.target.checked})}/> Подробный разбор</label>
      {draft.ai && <p>Для самостоятельной проверки с ИИ необходимо достичь 13 лет и возраста цифрового согласия в своей стране.</p>}
    </div>}
    {item.hint && !feedback && <div className="pr-hint"><button type="button" className="pr-text-button" aria-expanded={hint} onClick={() => setHint(!hint)}><LightBulb/>{hint ? 'Скрыть подсказку' : 'Подсказка'}</button>
      {hint && <p>{item.hint}</p>}</div>}
    {error && <div className="pr-error" role="alert">{error.message || error}{error.status === 409 && <button className="pr-inline" type="button" onClick={onReload}>Обновить занятие</button>}</div>}
    {feedback && <Feedback feedback={feedback} item={item}/>}
    <div className="pr-footer">
      {tiles && !feedback && <button className="ex-reset" type="button" disabled={busy} onClick={()=>update({selected:[]})} aria-label="Сбросить порядок слов"><Restart/></button>}
      {feedback ? <button type="button" ref={nextRef} className="pr-primary" disabled={busy} onClick={onNext}>{busy ? 'Сохраняем…' : last ? 'Результат' : 'Далее'}</button>
        : (!voice || answer) && <button type="submit" className="pr-primary" disabled={!canAnswer || !answer || busy}>{busy ? 'Сохраняем…' : composition ? 'Проверить текст' : translation ? 'Далее' : 'Проверить'}</button>}
    </div>
  </form>;
}

export { Feedback };
