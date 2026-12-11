import React, { useId, useRef, useState } from 'react'
import { Minus, Plus } from 'iconoir-react'
import './student-onboarding.css'

const descriptions = [
  'Начинаю с отдельных слов и коротких фраз.',
  'Могу рассказать о себе и задать простой вопрос.',
  'Могу поддержать беседу на знакомую тему.',
  'Могу обосновать своё мнение и обсудить разные точки зрения.',
  'Могу понимать неявный смысл и свободно говорить на сложные темы.',
  'Могу точно передавать тонкие оттенки смысла и менять стиль речи.',
]

const ageRules = new Map()
function ageUnit(age) {
  const locale = document.documentElement.lang || 'ru'
  if (!ageRules.has(locale)) ageRules.set(locale, new Intl.PluralRules(locale))
  const category = ageRules.get(locale).select(age)
  if (category === 'one') return 'год'
  if (category === 'few') return 'года'
  return 'лет'
}

function Range({ label, describe, min, max, value, onChange, decrease, increase, marks }) {
  const id = useId()
  const rail = useRef(null)
  const output = useRef(null)
  const gesture = useRef(null)
  const feedback = useRef(null)
  const [preview, setPreview] = useState(null)
  const current = preview ?? value
  const { display, unit, valueText, detail } = describe(current)

  function commit(next, discrete) {
    if (next === value) return
    onChange(next)
    if (!discrete || matchMedia('(prefers-reduced-motion: reduce)').matches) return
    feedback.current?.cancel()
    feedback.current = output.current?.animate?.([
      { transform: 'translateY(' + (next > value ? 4 : -4) + 'px)', opacity: .68 },
      { transform: 'translateY(0)', opacity: 1 },
    ], { duration: 170, easing: 'cubic-bezier(.2,.8,.25,1)' })
  }
  function previewValue(next) {
    const active = gesture.current
    if (!active) return commit(next, true)
    if (active.axis === 'y') return
    active.next = next
    if ((active.touch && !active.axis) || active.preview === next) return
    active.preview = next
    setPreview(next)
  }
  function start(event) {
    if (!event.isPrimary || event.button !== 0 || gesture.current) return
    const { left, width } = rail.current.getBoundingClientRect()
    gesture.current = { id:event.pointerId, x:event.clientX, y:event.clientY, left, width, next:value, preview:value, axis:'', touch:event.pointerType === 'touch' }
    if (event.isTrusted) event.currentTarget.setPointerCapture(event.pointerId)
  }
  function move(event) {
    const active = gesture.current
    if (!active || active.id !== event.pointerId || !active.width) return
    if (!active.axis) {
      const dx = Math.abs(event.clientX - active.x), dy = Math.abs(event.clientY - active.y)
      if (Math.max(dx, dy) < 4) return
      active.axis = event.pointerType === 'touch' && dy > dx ? 'y' : 'x'
      if (active.axis === 'x') rail.current.dataset.tracking = ''
    }
    if (active.axis !== 'x') return
    const ratio = Math.max(0, Math.min(1, (event.clientX - active.left) / active.width))
    rail.current.style.setProperty('--student-drag', String(ratio))
    previewValue(Math.round(min + ratio * (max - min)))
  }
  function finish(event, cancelled) {
    const active = gesture.current
    if (!active || (event.pointerId != null && event.pointerId !== active.id)) return
    gesture.current = null
    delete rail.current.dataset.tracking
    rail.current.style.removeProperty('--student-drag')
    setPreview(null)
    if (!cancelled && active.axis !== 'y') commit(active.next, active.axis !== 'x')
  }
  return <div className="student-range">
    <label htmlFor={id}>{label}</label>
    <div className="student-range-value" aria-hidden="true"><strong ref={output}>{display}</strong>{unit && <span>{unit}</span>}</div>
    <div className="student-range-control">
      <button className="student-adjust" type="button" aria-label={decrease} disabled={current <= min} onClick={() => commit(value - 1, true)}><Minus aria-hidden="true" /></button>
      <div className="student-range-scale">
        <div className="student-range-touch">
          <input id={id} type="range" min={min} max={max} step="1" value={current}
            onChange={event => previewValue(Number(event.currentTarget.value))}
            onPointerDown={start} onPointerMove={move} onPointerUp={event => finish(event, false)}
            onPointerCancel={event => finish(event, true)} onLostPointerCapture={event => finish(event, true)}
            onBlur={event => finish(event, true)} aria-valuetext={valueText}
            aria-describedby={detail ? id + '-detail' : undefined} />
          <div className="student-range-paint" aria-hidden="true">
            <div className="student-range-rail" ref={rail} style={{'--student-value': (current - min) / (max - min)}}>
              <i className="student-range-fill" /><i className="student-range-carriage"><i className="student-range-thumb"/></i>
            </div>
          </div>
        </div>
        <div className="student-range-marks" aria-hidden="true">{(marks || [min, max]).map(mark => <span key={mark}>{mark}</span>)}</div>
      </div>
      <button className="student-adjust" type="button" aria-label={increase} disabled={current >= max} onClick={() => commit(value + 1, true)}><Plus aria-hidden="true" /></button>
    </div>
    {detail && <p id={id + '-detail'}>{detail}</p>}
  </div>
}

function describeAge(value) {
  const unit = ageUnit(value)
  return { display: value, unit, valueText: value + ' ' + unit }
}
function describeGrade(value) {
  return { display: value, valueText: ['Класс', value].join(' ') }
}
export function AgeRange({ value, onChange }) {
  return <Range label="Возраст" min={1} max={120} value={value} onChange={onChange}
    describe={describeAge}
    decrease="Уменьшить возраст" increase="Увеличить возраст" />
}

function GradeRange({ value, onChange }) {
  return <Range label="Школьный класс" min={1} max={11} value={value} onChange={onChange}
    describe={describeGrade}
    decrease="Уменьшить класс" increase="Увеличить класс" />
}

export function LevelRange({ value, levels, onChange }) {
  const index = Math.max(0, levels.findIndex(([code]) => code === value))
  return <Range label="Уровень английского" min={1} max={levels.length} value={index + 1}
    onChange={number => onChange(levels[number - 1][0])} describe={number => {
      const [code, title] = levels[number - 1]
      return {display: code, unit: title, valueText: code + ' — ' + title, detail: descriptions[number - 1]}
    }} decrease="Предыдущий уровень" increase="Следующий уровень"
    marks={levels.map(([level]) => level)} />
}

export function SchoolOptions({ status, grade, onStatus, onGrade }) {
  const radioName = useId()
  const schoolId = useId()
  return <div className="student-school-options">
    <fieldset className="student-school-choice">
      <legend className="sp-sr">Вы учитесь в школе?</legend>
      {[
        ['school', 'Учусь в школе', 'Можно выбрать свой класс с 1-го по 11-й.'],
        ['not_in_school', 'Не учусь в школе', 'Для взрослых, студентов и тех, кто пока не учится в школе.'],
      ].map(([key, title, caption]) =>
        <label key={key} className={status === key ? 'is-selected' : undefined}>
          <input type="radio" name={radioName} value={key} checked={status === key} onChange={() => onStatus(key)}
            aria-controls={key === 'school' ? schoolId : undefined} />
          <span><strong>{title}</strong><small>{caption}</small></span>
        </label>
      )}
    </fieldset>
    <div id={schoolId} hidden={status !== 'school'}>
      <GradeRange value={grade ?? 7} onChange={onGrade} />
    </div>
  </div>
}

export function detailsFrom(user) {
  return { age: user.age ?? null, schoolStatus: user.schoolStatus ?? null, schoolGrade: user.schoolGrade ?? null }
}

export function detailsPatch(user, value) {
  const previous = detailsFrom(user)
  const patch = {}
  if (previous.age !== value.age) patch.age = value.age
  if (previous.schoolStatus !== value.schoolStatus || previous.schoolGrade !== value.schoolGrade) {
    patch.schoolStatus = value.schoolStatus
    patch.schoolGrade = value.schoolGrade
  }
  return patch
}

export function StudentProfileDetails({ value, onChange }) {
  const { age, schoolStatus, schoolGrade } = value
  const summary = [
    age !== null && [age, ageUnit(age)].join(' '),
    schoolStatus === 'school' ? ['Класс', schoolGrade].join(' ') : schoolStatus === 'not_in_school' ? 'Не учусь в школе' : '',
  ].filter(Boolean).join(' · ')
  function update(partial) { onChange({ ...value, ...partial }) }
  return <details className="student-profile-details">
    <summary><span>Возраст и класс</span><small>{summary || 'Не указано'}</small></summary>
    <div className="student-profile-controls">
      {age === null ? <button className="student-edit-link" type="button" onClick={() => update({age: 14})}>Указать возраст</button>
        : <><AgeRange value={age} onChange={next => update({age: next})} />
          <button type="button" className="student-edit-link" onClick={() => update({age: null})}>Убрать возраст</button></>}
      <SchoolOptions status={schoolStatus} grade={schoolGrade} onGrade={next => update({schoolGrade: next})}
        onStatus={next => update({schoolStatus: next, schoolGrade: next === 'school' ? schoolGrade ?? 7 : null})} />
      {schoolStatus && <button className="student-edit-link" type="button" onClick={() => update({schoolStatus:null, schoolGrade:null})}>Убрать сведения о школе</button>}
    </div>
  </details>
}
