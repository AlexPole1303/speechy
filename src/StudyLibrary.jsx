import React, { useEffect, useState } from 'react'
import { ArrowRight, Book, Calendar, Check, ClockRotateRight, EditPencil, Headset, Microphone, NavArrowDown, NavArrowRight, OpenBook, PageEdit, Phone, Puzzle, Shuffle, SoundHigh } from 'iconoir-react'
import { curriculumThemes } from '../server/curriculum-themes.js'
import './study-library.css'

const formats = [
  ['mix','Смешанная тренировка',Shuffle], ['listening','Аудирование',Headset],
  ['reading','Чтение',OpenBook], ['grammar','Грамматика',PageEdit],
  ['writing','Письмо',EditPencil], ['puzzle','Порядок слов',Puzzle],
  ['vocab','Лексика',Book], ['pronunciation','Произношение',Microphone], ['translation','Перевод',SoundHigh],
]
const thematic = new Set(['mix','listening','reading','grammar','writing','puzzle'])
const lengths = [5,10,15]
function trainingChoice(key) {
  let saved
  try { saved = JSON.parse(sessionStorage.getItem(key) || '{}') } catch {}
  return {
    kind: formats.some(([id]) => id === saved?.kind) ? saved.kind : 'mix',
    theme: curriculumThemes.some(item => item.id === saved?.theme) ? saved.theme : '',
    length: lengths.includes(saved?.length) ? saved.length : 10,
  }
}

export default function StudyLibrary({ state, go }) {
  const key = 'speechy-training-choice.' + state.user.id
  const [choice, setChoice] = useState(() => trainingChoice(key))
  const {kind,theme,length} = choice
  useEffect(() => { try { sessionStorage.setItem(key, JSON.stringify(choice)) } catch {} }, [key,choice])
  const update = patch => setChoice(previous => ({...previous,...patch}))
  const begin = () => go('practice', { kind, length, ...(theme && thematic.has(kind) ? { theme } : {}), from:'training' })
  return <section className="sl-page">
    <header className="sl-head"><div><p>{state.user.level}</p><h1>Тренировки</h1>
      <a className="sl-catalog" href="#/handbook">Разбор тем<NavArrowRight aria-hidden="true"/></a></div>
      <img src="/owls/checklist.webp" alt="" width="102" height="102"/></header>
    <fieldset className="sl-field"><legend>Что потренируем?</legend>
      <div className="sl-formats">{formats.map(([id,label,Icon]) => <button type="button" key={id} aria-pressed={kind===id} onClick={() => update({kind:id})}>
        <Icon aria-hidden="true"/><span>{label}</span><span className="sl-check-slot" aria-hidden="true">{kind===id && <Check className="sl-check"/>}</span></button>)}</div>
    </fieldset>
    {thematic.has(kind) && <div className="sl-field"><label htmlFor="sl-theme">Тема</label><div className="sl-select">
      <select id="sl-theme" value={theme} onChange={event=>update({theme:event.target.value})}><option value="">Все темы</option>
        {curriculumThemes.map(item=><option key={item.id} value={item.id}>{item.title}</option>)}</select><NavArrowDown aria-hidden="true"/>
    </div></div>}
    <fieldset className="sl-field"><legend>Сколько упражнений?</legend><div className="sl-length" style={{'--sl-position':lengths.indexOf(length)}}>
      {lengths.map(value => <button type="button" aria-pressed={length===value} key={value} onClick={() => update({length:value})}><span className="sl-length-label"><span className="sl-choice-check" aria-hidden="true"><Check/></span>{value}</span></button>)}
    </div></fieldset>
    <button className="sp-dark-button sl-start" type="button" onClick={begin}>Начать тренировку<ArrowRight/></button>
    <div className="sl-additional"><button type="button" onClick={() => go('practice',{kind:'daily',from:'training'})}><Calendar/>Урок дня<NavArrowRight/></button>
      <button type="button" onClick={() => go('practice',{kind:'review',from:'training'})}><ClockRotateRight/>Повторить ошибки<NavArrowRight/></button>
      <button type="button" onClick={()=>go('call',{from:'training'})}><Phone/>Разговор<NavArrowRight/></button></div>
  </section>
}
