import React, { useEffect, useRef, useState } from 'react'
import { ArrowLeft, ArrowRight, Check, Community, Learning, LightBulb, NavArrowRight } from 'iconoir-react'
import { api } from './api'
import { AgeRange, LevelRange, SchoolOptions } from './StudentRanges'

export default function StudentOnboarding({ state, finish, logout, levels, placement, Logo, GoalPicker, Owl, ErrorNote, timezone }) {
  const [step, setStep] = useState('role')
  const [role, setRole] = useState(null)
  const [level, setLevel] = useState(state.user.level || 'A1')
  const [age, setAge] = useState(state.user.age ?? 14)
  const [schoolStatus, setSchoolStatus] = useState(state.user.schoolStatus ?? null)
  const [schoolGrade, setSchoolGrade] = useState(state.user.schoolGrade ?? 7)
  const heading = useRef(null)
  const lastStep = useRef('role')
  useEffect(() => {
    if (lastStep.current !== step) heading.current?.focus({preventScroll: true})
    lastStep.current = step
  }, [step])
  const [name, setName] = useState(state.user.name || '')
  const [goal, setGoal] = useState(1)
  const [answers, setAnswers] = useState([])
  const [choice, setChoice] = useState(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const currentQuestion = placement[answers.length]
  const totalCorrect = answers.filter((answer, index) => answer === placement[index].right).length
  const recommended = levels[Math.max(0, totalCorrect - 1)][0]
  const totalSteps = role === 'teacher' ? 2 : 5
  const index = { role: 1, age: 2, school: 3, level: 4, quiz: 4, result: 4, goal: totalSteps }[step]
  const title = { role: 'Как вы будете заниматься?', age: 'Сколько вам лет?', school: 'Вы учитесь в школе?', level: 'Какой у вас уровень?', quiz: 'Выберите ответ', result: 'Ваш стартовый уровень', goal: role === 'teacher' ? 'Как вас называть?' : 'Сколько заниматься в день?' }[step]
  function back() {
    if (step === 'quiz' && answers.length) {
      setChoice(answers.at(-1))
      setAnswers((items) => items.slice(0, -1))
    } else {
      const previous = { age: 'role', school: 'age', level: 'school', quiz: 'level', result: 'level', goal: role === 'teacher' ? 'role' : 'level' }
      setStep(previous[step])
    }
    setError('')
  }
  async function submit(event) {
    event.preventDefault()
    setBusy(true)
    setError('')
    try {
      await api('onboarding', {
        role, level: role === 'student' ? level : 'A1', goal, name: name.trim() || state.user.username, timezone: timezone(),
        ...(role === 'student' ? { age, schoolStatus, schoolGrade: schoolStatus === 'school' ? schoolGrade : null } : {}),
      })
      await finish()
    } catch (reason) {
      setError(reason.message)
    } finally {
      setBusy(false)
    }
  }
  return <div className="sp-wizard">
    <header className="sp-wizard-header"><Logo /><button type="button" className="sp-plain-link" onClick={logout}>Выйти</button></header>
    <main className="sp-wizard-main" id="main-content">
      <div className="sp-wizard-top"><span>Настройка профиля</span><span>{index} из {totalSteps}</span></div>
      <div className="sp-step-bars" aria-hidden="true">{Array.from({ length: totalSteps }, (_, i) => <i key={i} className={i < index ? 'is-on' : ''} />)}</div>
      {step !== 'role' && <button className="sp-back" type="button" onClick={back}><ArrowLeft />Назад</button>}
      <h1 ref={heading} tabIndex={-1}>{title}</h1>
      {step === 'role' && <>
        <p>Выберите, какие материалы и инструменты открыть в вашем профиле.</p>
        <div className="sp-roles">
          {[['student', 'Я учусь', 'Тренировки, словарь и задания от учителя', Learning], ['teacher', 'Я преподаю', 'Классы, свои уроки и результаты учеников', Community]].map(([key, label, description, Icon]) =>
            <button className={'sp-role ' + (role === key ? 'is-selected' : '')} aria-pressed={role === key} key={key} type="button" onClick={() => setRole(key)}>
              <Icon className="sp-role-icon" /><span><strong>{label}</strong><small>{description}</small></span><i className="sp-role-mark">{role === key && <Check />}</i>
            </button>)}
        </div>
        <button className="sp-dark-button" disabled={!role} onClick={() => setStep(role === 'student' ? 'age' : 'goal')}>Дальше<ArrowRight /></button>
      </>}
      {step === 'age' && <>
        <p>Укажите возраст в полных годах.</p>
        <AgeRange value={age} onChange={setAge} />
        <button type="button" className="sp-dark-button" onClick={() => setStep('school')}>Дальше<ArrowRight /></button>
      </>}
      {step === 'school' && <>
        <SchoolOptions status={schoolStatus} grade={schoolGrade} onStatus={setSchoolStatus} onGrade={setSchoolGrade} />
        <button type="button" className="sp-dark-button" disabled={!schoolStatus} onClick={() => setStep('level')}>Дальше<ArrowRight /></button>
      </>}
      {step === 'level' && <>
        <p>Выберите знакомый уровень или пройдите короткий тест.</p>
        <LevelRange value={level} levels={levels} onChange={setLevel} />
        <button type="button" className="sp-wide-link" onClick={() => { setChoice(null); setAnswers([]); setStep('quiz') }}><LightBulb /><span>Определить уровень<small>6 вопросов</small></span><NavArrowRight /></button>
        <button className="sp-dark-button" disabled={!level} onClick={() => setStep('goal')}>Дальше<ArrowRight /></button>
      </>}
      {step === 'quiz' && currentQuestion && <>
        <p>Вопрос {answers.length + 1} из {placement.length}</p>
        <h2 key={answers.length} className="sp-question" lang="en">{currentQuestion.prompt}</h2>
        <div className="sp-quiz-options">{currentQuestion.answers.map((answer, i) => <button key={answer} type="button" lang="en" aria-pressed={choice === i} className={'sp-quiz-option ' + (i === choice ? 'is-selected' : '')} onClick={() => setChoice(i)}>{answer}{i === choice && <Check />}</button>)}</div>
        <button type="button" disabled={choice === null} className="sp-dark-button" onClick={() => {
          setAnswers((items) => [...items, choice]); setChoice(null)
          if (answers.length === placement.length - 1) setStep('result')
        }}>{answers.length === placement.length - 1 ? 'Узнать результат' : 'Следующий вопрос'}<ArrowRight /></button>
        <button type="button" className="sp-plain-link sp-skip" onClick={() => setStep('level')}>Выбрать уровень самостоятельно</button>
      </>}
      {step === 'result' && <>
        <div className="sp-placement-result"><Owl pose="win" /><strong>{recommended}</strong></div>
        <p>Правильных ответов — {totalCorrect} из {placement.length}. Это ориентир для первых занятий. Уровень можно изменить в профиле.</p>
        <button className="sp-dark-button" onClick={() => { setLevel(recommended); setStep('goal') }}>Начать с {recommended}<ArrowRight /></button>
        <button className="sp-plain-link sp-skip" onClick={() => setStep('level')}>Выбрать другой уровень</button>
      </>}
      {step === 'goal' && <form className="sp-wizard-fields" onSubmit={submit}>
        {role === 'student' && <><p>Каждое завершённое задание приближает к дневной цели. Цель можно поменять в профиле.</p><GoalPicker value={goal} onChange={setGoal} /></>}
        <label className="sp-field"><span>{role === 'teacher' ? 'Имя для учеников' : 'Как к вам обращаться?'}</span><input value={name} onChange={(event) => setName(event.target.value)} maxLength={60} placeholder="Ваше имя" autoComplete="given-name" /></label>
        <ErrorNote error={error} />
        <button type="submit" className="sp-dark-button" disabled={busy}>{busy ? 'Сохраняем…' : 'Готово'}<Check /></button>
      </form>}
    </main>
  </div>
}
