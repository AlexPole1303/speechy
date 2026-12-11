import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import {
  ArrowLeft, ArrowRight, ArrowUpRight, Book, Bookmark, BookmarkSolid, BookStack, Calendar, Camera, Check,
  ClockRotateRight, Community, Copy, Download, EditPencil, Eye, EyeClosed, FireFlame,
  Headset, HomeSimple, Learning, LightBulb, LogOut, Microphone, Minus, NavArrowDown,
  NavArrowLeft, NavArrowRight, OpenBook, PageEdit, Plus, Puzzle, Search, Settings, SoundHigh,
  SoundOff, Star, StarSolid, StatsReport, User,
} from 'iconoir-react'
import TelegramLogin, { TelegramFlow, captureTelegramEntry } from './TelegramLogin'
import { api, speak } from './api'
import StudentOnboarding from './StudentOnboarding'
import { StudentProfileDetails, detailsFrom, detailsPatch } from './StudentRanges'
import {canonicalKind,exerciseKinds} from '../server/practice-kinds.js'
import { owlFor } from './owl-poses'
import { LoadSignal, loadableSection, PageLoader, MissingPage } from './StatusPages'
import { CallInsights, HomeLesson } from './LearningRecommendations'
import {TeacherRecent} from './TeacherRecent'
import TrophyShelf from './TrophyShelf'
import { createNavigationMotion } from './navigation-motion'
import { restoreRouteScroll } from './navigation-motion-load'
import './control-focus'
import { useStatusSurface } from './status-surface'
import './base.css'
import './motion.css'
import './tablet-touch.css'

captureTelegramEntry()
const LiveCall = loadableSection(() => import('./LiveCall'))
const Practice = loadableSection(() => import('./Practice'))
const Classroom = loadableSection(() => import('./Classroom'))
const Preferences = loadableSection(() => import('./Preferences'))
const Rewards = loadableSection(() => import('./Rewards'))
const Handbook = loadableSection(() => import('./Handbook'))
const StudyLibrary = loadableSection(() => import('./StudyLibrary'))
function sectionLoader(page) {
  if (page === 'call') return LiveCall.prepare
  if (page === 'practice') return Practice.prepare
  if (classPages.has(page)) return Classroom.prepare
  if (preferencePages.has(page)) return Preferences.prepare
  if (rewardPages.has(page)) return Rewards.prepare
  if (page === 'handbook') return Handbook.prepare
  if (page === 'training') return StudyLibrary.prepare
}

const levels = [
  ['A1', 'Начальный'], ['A2', 'Базовый'], ['B1', 'Средний'],
  ['B2', 'Выше среднего'], ['C1', 'Продвинутый'], ['C2', 'Свободный'],
]

const skills = [
  { kind: 'listening', title: 'Аудирование', Icon: Headset },
  { page:'call', title: 'Разговор', Icon: Microphone },
  { kind: 'writing', title: 'Письменно', Icon: EditPencil },
  { kind: 'reading', title: 'Чтение', Icon: OpenBook },
]
const teacherTools = [
  { page: 'classroom', title: 'Мои классы', Icon: Community },
  { page: 'library', title: 'Библиотека', Icon: BookStack },
  { page: 'editor', title: 'Создать урок', Icon: EditPencil },
  { page: 'reports', title: 'Статистика', Icon: StatsReport },
]

function routeUrl(page = 'home', arg) {
  const query = new URLSearchParams()
  let path = '#/' + encodeURIComponent(page)
  if (page === 'practice') {
    const settings = typeof arg === 'string' ? { kind: arg } : arg || {}
    path += '/' + encodeURIComponent(settings.kind || 'daily')
    for (const [key, value] of Object.entries(settings)) {
      if (key !== 'kind' && value !== undefined && value !== null && value !== '') query.set(key, String(value))
    }
  } else if (arg && typeof arg === 'object') {
    for (const [key, value] of Object.entries(arg)) if (value != null) query.set(key, String(value))
  } else if (arg !== undefined && arg !== null && arg !== '') {
    path += '/' + encodeURIComponent(String(arg))
  }
  const search = query.toString()
  return path + (search ? '?' + search : '')
}

const telegramPages = new Set(['telegram', 'telegram-link'])
const telegramSteps = new Set(['open', 'wait', 'method', 'paste', 'qr', 'expired'])
const routeArguments = new Set(['dictionary','word','handbook','classroom','library','editor','reports','settings','rewards','celebration',...telegramPages])

function readRoute(raw = window.location.hash) {
  try {
    const hash = raw.replace(/^#\/?/, '')
    if (new URLSearchParams(hash).has('tgWebAppData')) return { page:'home' }
    const question = hash.indexOf('?')
    const path = question < 0 ? hash : hash.slice(0, question)
    const query = Object.fromEntries(new URLSearchParams(question < 0 ? '' : hash.slice(question + 1)))
    const parts = path.split('/').filter(Boolean).map(decodeURIComponent)
    const [page = 'home', arg, id] = parts
    if (!Object.hasOwn(pageTitles, page) || parts.some(part => part.includes('/') || part.includes('\\'))) return {page:'404'}
    if (page === 'practice') {
      const kind = canonicalKind(arg || query.kind || 'daily')
      if (!exerciseKinds.has(kind) || parts.length > 3 || (id && !['assignment','handbook'].includes(kind))) return {page:'404'}
      if(kind==='conversation')return {page:'call',arg:query}
      return {page,arg:{...query,kind,...(id ? {id} : {})}}
    }
    if (parts.length > (routeArguments.has(page) ? 2 : 1) || (telegramPages.has(page) && arg && !telegramSteps.has(arg))) return {page:'404'}
    return { page, arg: arg || (Object.keys(query).length ? query : undefined) }
  } catch {
    return { page: '404' }
  }
}

const afterAuthKey = 'speechy.after-auth.v1'
function protectedTarget(hash) {
  if (typeof hash !== 'string' || hash.length > 2000 || !hash.startsWith('#/')) return null
  const route = readRoute(hash)
  return authPages.has(route.page) || telegramPages.has(route.page) || ['home','404','onboarding'].includes(route.page) ? null : route
}
function savedTarget() {
  try { return protectedTarget(sessionStorage.getItem(afterAuthKey)) } catch { return null }
}
function storeTarget(route) {
  try {
    if (route) sessionStorage.setItem(afterAuthKey, routeUrl(route.page, route.arg))
    else sessionStorage.removeItem(afterAuthKey)
  } catch { /* The in-memory route covers this session. */ }
}

function go(page, arg) {
  const next = routeUrl(page, arg)
  if (window.location.hash === next) return
  rememberScroll()
  window.location.hash = next
}

function rememberScroll() {
  window.history.replaceState({ ...window.history.state, speechyHash: window.location.hash, speechyScroll: window.scrollY }, '')
}

function replaceRoute(page, arg, clearInvite = false) {
  const url = new URL(window.location.href)
  url.hash = routeUrl(page, arg).slice(1)
  if (clearInvite) url.searchParams.delete('join')
  window.history.replaceState({ ...window.history.state, speechyHash: url.hash, speechyPrevious: null, speechyScroll: 0 }, '', url)
  window.dispatchEvent(new Event('hashchange'))
}

function Link({ page, arg, children, onClick, ...props }) {
  return <a href={routeUrl(page, arg)} {...props} onClick={onClick}>{children}</a>
}

const owlSizes = { welcome: [707, 720], down: [657, 720], win: [720, 676], word: [720, 687], detective: [706, 720], flashcards: [680, 639] }
function Owl({ pose, className = '', priority = false }) {
  const [width, height] = owlSizes[pose] || [410,410]
  return <img className={'sp-owl ' + className} src={'/owls/' + pose + '.webp'} width={width} height={height} alt="" draggable="false" fetchPriority={priority ? 'high' : undefined} />
}

function Logo({ link = false }) {
  return link ? <Link className="sp-logo" page="home" aria-label="Speechy, главная">speechy</Link> : <span className="sp-logo" lang="en">speechy</span>
}

function ErrorNote({ error }) {
  return error ? <p className="sp-error" role="alert">{error}</p> : null
}

function BackLink({ page = 'home', arg, children = 'На главную' }) {
  return <Link className="sp-back" page={page} arg={arg} onClick={followBack}><ArrowLeft aria-hidden="true" />{children}</Link>
}

function followBack(event) {
  const previous = window.history.state?.speechyPrevious
  if (!previous || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
  const url = new URL(previous, window.location.href)
  const target = url.hash.slice(2).split(/[/?]/)[0]
  if (url.origin !== window.location.origin || !target || authPages.has(target) || target === 'onboarding') return
  event.preventDefault()
  window.history.back()
}

function plural(value, one, few, many) {
  const n = Math.abs(value) % 100
  const last = n % 10
  if (n >= 11 && n <= 14) return many
  if (last === 1) return one
  return last >= 2 && last <= 4 ? few : many
}

function timezone() {
  return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'
}

function dayInZone(zone) {
  try {
    const parts = new Intl.DateTimeFormat('en-GB', { timeZone: zone || timezone(), year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date())
    const values = Object.fromEntries(parts.map((part) => [part.type, part.value]))
    return [values.year, values.month, values.day].join('-')
  } catch {
    return new Date().toISOString().slice(0, 10)
  }
}

function longDate(iso, options = { weekday: 'long', day: 'numeric', month: 'long' }) {
  return new Intl.DateTimeFormat('ru-RU', options).format(new Date(iso + 'T12:00:00'))
}

const usernamePattern = /^[\p{L}\p{N}_.-]{3,32}$/u
const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

function Auth({ mode, finish, notice, receipt, setReceipt }) {
  const [values, setValues] = useState({ username: '', password: '', recoveryCode: '' })
  const [showPassword, setShowPassword] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [copyStatus, setCopyStatus] = useState('')
  const register = mode === 'register'
  const recover = mode === 'recover'
  const title = receipt ? 'Сохраните код' : recover ? 'Восстановить доступ' : register ? 'Создайте аккаунт' : 'С возвращением!'
  const pose = receipt ? 'win' : register ? 'down' : recover ? 'detective' : 'welcome'

  function update(event) {
    const { name, value } = event.target
    setValues((old) => ({ ...old, [name]: value }))
    if (error) setError('')
  }

  async function submit(event) {
    event.preventDefault()
    if (busy) return
    const username = values.username.trim().normalize('NFKC')
    if (register && !usernamePattern.test(username) && !(username.length <= 254 && emailPattern.test(username))) {
      return setError('Введите почту или придумайте логин из 3–32 букв, цифр, точек, дефисов и подчёркиваний.')
    }
    if ((register || recover) && (values.password.length < 8 || values.password.length > 128)) {
      return setError('Пароль должен содержать от 8 до 128 символов.')
    }
    setBusy(true)
    setError('')
    try {
      const result = await api(mode, { username, password: values.password, ...(recover ? { recoveryCode: values.recoveryCode.trim() } : {}) })
      if (result.recoveryCode) {
        setReceipt({ code: result.recoveryCode, recovered: recover })
        setValues({ username: '', password: '', recoveryCode: '' })
        window.scrollTo({ top: 0 })
      } else {
        await finish()
      }
    } catch (reason) {
      setError(reason.message)
    } finally {
      setBusy(false)
    }
  }

  async function copyCode() {
    try {
      await navigator.clipboard.writeText(receipt.code)
      setCopyStatus('Код скопирован')
    } catch {
      setCopyStatus('Выделите и скопируйте код или скачайте файл.')
    }
  }

  function downloadCode() {
    const text = 'Speechy — код восстановления доступа\n\n' + receipt.code + '\n\nХраните этот код в надёжном месте. Он понадобится для смены забытого пароля.'
    const url = URL.createObjectURL(new Blob([text], { type: 'text/plain;charset=utf-8' }))
    const anchor = document.createElement('a')
    anchor.href = url
    anchor.download = 'speechy-recovery.txt'
    anchor.click()
    window.setTimeout(() => URL.revokeObjectURL(url), 1000)
    setCopyStatus('Файл с кодом подготовлен')
  }

  async function continueAfterReceipt() {
    setBusy(true)
    setError('')
    try {
      await finish()
    } catch (reason) {
      setError(reason.message)
    } finally {
      setBusy(false)
    }
  }

  return <main className={'sp-auth ' + (recover || receipt ? 'sp-auth-utility' : '')} id="main-content">
    <section className="sp-auth-art" aria-label="Speechy — практика английского">
      <Logo />
      <Owl pose={pose} className="sp-auth-owl" priority />
      <div className="sp-auth-caption"><span>Английский<br />в своём ритме.</span></div>
    </section>
    <section className="sp-auth-side">
      <div className="sp-auth-formbox">
        <h1>{title}</h1>
        {receipt ? <>
          <p className="sp-auth-description">Этот код позволит сменить забытый пароль. {receipt.recovered ? 'Предыдущий код заменён. ' : ''}Сохраните его сейчас в надёжном месте.</p>
          <output className="sp-recovery-code" aria-label="Резервный код">{receipt.code}</output>
          <div className="sp-recovery-actions">
            <button type="button" className="sp-soft-button" onClick={copyCode}><Copy />Копировать</button>
            <button type="button" className="sp-soft-button" onClick={downloadCode}><Download />Скачать</button>
          </div>
          <p className="sp-copy-status" role="status">{copyStatus}</p>
          <ErrorNote error={error} />
          <button type="button" className="sp-dark-button sp-auth-submit" onClick={continueAfterReceipt} disabled={busy}>{busy ? 'Открываем…' : 'Я сохранил код'}</button>
        </> : <>
          <p className={'sp-auth-description ' + (recover ? '' : 'sp-desktop-only')}>{recover ? 'Введите логин или почту и резервный код, который вы сохранили при регистрации.' : register ? 'Сохраняйте свои слова, занятия и прогресс.' : 'Войдите, чтобы продолжить занятия английским.'}</p>
          {notice && <p className="sp-auth-notice" role="status">{notice}</p>}
          <form onSubmit={submit} className="sp-auth-form">
            <label className="sp-field"><span>Логин или почта</span>
              <input name="username" value={values.username} onChange={update} placeholder={register ? 'Логин или почта' : 'Введите логин или почту'} autoComplete="username" autoCapitalize="none" spellCheck="false" required maxLength={254} />
            </label>
            {recover && <label className="sp-field"><span>Код восстановления</span><input name="recoveryCode" value={values.recoveryCode} onChange={update} placeholder="Код восстановления" autoComplete="off" autoCapitalize="none" spellCheck="false" required maxLength={128} /></label>}
            <label className="sp-field"><span>{recover ? 'Новый пароль' : 'Пароль'}</span>
              <span className="sp-password-wrap">
                <input name="password" type={showPassword ? 'text' : 'password'} value={values.password} onChange={update}
                  placeholder={register ? 'Придумайте пароль' : recover ? 'Введите новый пароль' : 'Введите пароль'}
                  autoComplete={register || recover ? 'new-password' : 'current-password'} required maxLength={128} minLength={register || recover ? 8 : undefined} />
                <button type="button" className="sp-show-password" aria-label={showPassword ? 'Скрыть пароль' : 'Показать пароль'} aria-pressed={showPassword} onClick={() => setShowPassword((value) => !value)}>{showPassword ? <EyeClosed /> : <Eye />}</button>
              </span>
            </label>
            {(register || recover) && <span className="sp-password-hint">От 8 символов</span>}
            {!register && !recover && <Link className="sp-forgot" page="recover">Забыли пароль?</Link>}
            <ErrorNote error={error} />
            <button className="sp-dark-button sp-auth-submit" type="submit" disabled={busy}>{busy ? 'Подождите…' : recover ? 'Сменить пароль' : register ? 'Регистрация' : 'Войти'}<ArrowRight className="sp-desktop-only" /></button>
          </form>
          {!recover && <div className="sp-telegram-entry"><TelegramLogin onSuccess={finish} /></div>}
          <p className="sp-auth-switch">{recover ? 'Вспомнили пароль?' : register ? 'Есть аккаунт?' : 'Нет аккаунта?'}{' '}<Link page={recover || register ? 'login' : 'register'}>{recover || register ? 'Войти' : 'Зарегистрируйтесь'}</Link></p>
        </>}
      </div>
    </section>
  </main>
}

const placement = [
  { prompt: 'My sister ___ a student.', answers: ['are', 'is', 'am'], right: 1 },
  { prompt: 'We ___ the museum last Saturday.', answers: ['visit', 'have visited', 'visited'], right: 2 },
  { prompt: 'I’ve lived here ___ I was a child.', answers: ['since', 'for', 'during'], right: 0 },
  { prompt: 'If I had known about the delay, I ___ a later train.', answers: ['would take', 'had taken', 'would have taken'], right: 2 },
  { prompt: 'No sooner ___ the room than the phone rang.', answers: ['she had left', 'had she left', 'did she leave'], right: 1 },
  { prompt: 'Which phrase means “the evidence makes her account more credible”?', answers: ['The evidence lends credence to her account.', 'The evidence takes issue with her account.', 'The evidence calls her account into question.'], right: 0 },
]

function PickLevel({ value, onChange }) {
  return <fieldset className="sp-levels"><legend className="sp-sr">Уровень английского</legend>
    {levels.map(([code, title]) => <label key={code} className={'sp-level ' + (value === code ? 'is-selected' : '')}>
      <input type="radio" name="level" value={code} checked={value === code} onChange={() => onChange(code)} />
      <strong>{code}</strong><span>{title}</span><Check className="sp-level-check" aria-hidden="true" />
    </label>)}
  </fieldset>
}

function GoalPicker({ value, onChange }) {
  return <div className="sp-goal-picker" role="group" aria-label="Число занятий в день">
    <button className="sp-circle" type="button" disabled={value <= 1} aria-label="Уменьшить дневную цель" onClick={() => onChange(value - 1)}><Minus /></button>
    <output aria-live="polite"><strong>{value}</strong><span>{plural(value, 'занятие', 'занятия', 'занятий')} в день</span></output>
    <button className="sp-circle" type="button" disabled={value >= 10} aria-label="Увеличить дневную цель" onClick={() => onChange(value + 1)}><Plus /></button>
  </div>
}

function Onboarding(props) {
  return <StudentOnboarding {...props} levels={levels} placement={placement} Logo={Logo} GoalPicker={GoalPicker}
    Owl={Owl} ErrorNote={ErrorNote} timezone={timezone} />
}

function Header({ state, page, arg }) {
  const teacher = state.user.role === 'teacher'
  const links = [
    { page: 'home', title: 'Главная', Icon: HomeSimple },
    ...(!teacher ? [{ page:'training', title:'Тренировки', Icon:Puzzle }] : []),
    { page: 'classroom', title: teacher ? 'Классы' : 'Мой класс', Icon: Community },
    ...(teacher ? [{ page: 'library', title: 'Библиотека', Icon: BookStack }] : []),
    { page: 'handbook', title: 'Темы', Icon: OpenBook },
    { page: 'dictionary', title: 'Словарь', Icon: Book },
  ]
  const section = ({ word: 'dictionary', streak: 'home', practice: 'home', editor: 'library', reports: 'classroom' })[page] || page
  const classHome = page === 'classroom' && !(typeof arg === 'object' && (arg?.section || arg?.join))
  const secondary = !['home', 'account'].includes(page) && !classHome
  return <header className="sp-header"><div className="sp-header-inner">
    <div className="sp-mobile-menu">{secondary ?
      <Link page="home" className="sp-header-icon sp-header-back" onClick={followBack} aria-label="Назад"><NavArrowLeft /></Link> :
      <Link page="settings" className="sp-header-icon" aria-label="Настройки"><Settings /></Link>}</div>
    <Logo link />
    <nav className="sp-desktop-nav" aria-label="Основная навигация">{links.map(({ page: target, title }) => <Link key={target} page={target} aria-current={section === target ? 'page' : undefined}>{title}</Link>)}</nav>
    <div className={'sp-header-account ' + (secondary ? 'sp-header-secondary' : '')}><Link page="settings" className="sp-desktop-settings" aria-label="Настройки"><Settings /></Link>
    <Link page="account" className={'sp-profile-link ' + (page === 'account' ? 'is-active' : '')} aria-label="Открыть меню профиля">
      <span className="sp-avatar">{(state.user.name || state.user.username || 'S').trim().slice(0, 1).toLocaleUpperCase('ru')}</span>
      <span className="sp-header-name">{state.user.name || state.user.username}</span><NavArrowDown className="sp-header-caret" /><User className="sp-mobile-user" />
    </Link></div>
  </div></header>
}

function SpeakButton({ text, className = '', label }) {
  const [playing, setPlaying] = useState(false)
  const [error, setError] = useState('')
  const request = useRef(null)
  useEffect(() => () => request.current?.abort(), [text])
  async function toggle() {
    if (playing) { request.current?.abort(); return }
    const controller = new AbortController()
    request.current = controller
    setError(''); setPlaying(true)
    try {
      await speak(text, { signal: controller.signal })
    } catch (reason) {
      if (!controller.signal.aborted) setError(reason.message)
    } finally {
      if (request.current === controller) setPlaying(false)
    }
  }
  const title = playing ? 'Остановить озвучку' : (label || 'Послушать произношение')
  return <span className={'sp-audio-wrap ' + className}>
    <button className={'sp-audio ' + (playing ? 'is-playing' : '')} type="button" aria-label={title} title={title} onClick={toggle} disabled={!text}>{playing ? <SoundOff /> : <SoundHigh />}</button>
    {error && <span className="sp-audio-error" role="alert">{error}</span>}
  </span>
}

function StreakShortcut({ stats }) {
  const value = Number(stats?.streak) || 0
  return <Link page="streak" className="sp-streak-shortcut" aria-label={'Серия занятий, ' + value + ' ' + plural(value, 'день', 'дня', 'дней') + '. Открыть историю'}>
    <span className="sp-streak-label"><strong>{value}</strong><FireFlame /><span lang="en">Day Streak</span></span><ArrowUpRight className="sp-streak-arrow" />
  </Link>
}

function DayWord({ state }) {
  const word = state.word
  const saved = state.dictionary?.length || 0
  if (!word) return <section className="sp-dayword"><h2>Слово дня</h2><p className="sp-muted">Новое слово появится здесь.</p><Link className="sp-soft-button" page="dictionary">Открыть словарь<ArrowRight /></Link></section>
  return <section className="sp-dayword">
    <div className="sp-section-heading"><h2>Новое слово дня</h2><Link className="sp-icon-link" page="dictionary" aria-label="Открыть мой словарь" title="Открыть словарь"><Bookmark /></Link></div>
    <div className="sp-word-poster">
      <div className="sp-day-illustration">
        <Link page="word" arg={word.id} className="sp-detective-link" aria-label={'Открыть слово ' + word.term}><Owl pose="word" /></Link>
        <Link page="dictionary" className="sp-dictionary-count"><strong>{saved}</strong><span>{plural(saved, 'слово', 'слова', 'слов')}<br />в словаре</span></Link>
      </div>
      <div className="sp-day-tile">
        <Link page="word" arg={word.id} className="sp-day-term"><strong lang="en">{word.term}</strong><span lang="en">{word.ipa}</span></Link>
        <SpeakButton text={word.term} />
      </div>
    </div>
    <Link className="sp-class-strip sp-apply-word" page="call" arg={{ word: word.term }}><span>Применить в разговоре</span><ArrowUpRight /></Link>
  </section>
}

function Dashboard({ state }) {
  const teacher = state.user.role === 'teacher'
  const assignments = (state.assignments || []).filter((item) => !item.completed && (!item.due || new Date(item.due).getTime() > Date.now()))
  const done = Number(state.stats?.completedToday) || 0
  const goal = Number(state.user.goal) || 1
  const remaining = Math.max(0, goal - done)
  const count = teacher ? (state.classes || []).length : assignments.length || remaining || done
  const caption = teacher ? plural(count, 'учебный класс', 'учебных класса', 'учебных классов') :
    assignments.length ? plural(count, 'задание из класса', 'задания из класса', 'заданий из класса') :
    remaining ? plural(count, 'занятие до цели', 'занятия до цели', 'занятий до цели') : plural(count, 'занятие сегодня', 'занятия сегодня', 'занятий сегодня')
  const heroPage = teacher ? 'classroom' : 'practice'
  const heroArg = teacher ? undefined : assignments.length ? { kind: 'assignment', id: assignments[0].id } : { kind: 'daily' }
  const today = state.stats?.today || dayInZone(state.user.timezone)
  const xp = Number.isFinite(state.stats?.xp) ? state.stats.xp : null
  return <div className="sp-home">
    <div className="sp-home-title"><div><p>{longDate(today)}</p><h1>Привет, {state.user.name || state.user.username}!</h1></div>
      {!teacher && <span className="sp-level-badge" title="Уровень английского и накопленный опыт"><Learning />Уровень {state.user.level}{xp !== null && <span>· {xp} XP</span>}</span>}
    </div>
    <div className="sp-dashboard-grid">
      <div className="sp-dashboard-primary">
        <Link className="sp-hero" page={heroPage} arg={heroArg} aria-label={teacher ? 'Открыть классы' : assignments.length ? 'Открыть задание из класса' : 'Начать задание дня'}>
          <Owl pose="win" priority />
          <div className="sp-hero-info"><span className="sp-hero-count">{count}</span><span className="sp-hero-label">{caption}</span></div>
          <ArrowUpRight className="sp-hero-arrow" />
        </Link>
        <Link className="sp-class-strip" page={teacher?'editor':'classroom'} arg={teacher?{mode:'photo'}:undefined}><span>{teacher?'Задание по фото':'Перейти в класс'}</span><span className="sp-double-arrow" aria-hidden="true">{teacher?<Camera/>:<><NavArrowRight/><NavArrowRight/></>}</span></Link>
        {teacher && <TeacherRecent state={state} go={go}/>}
        <section className="sp-skills">
          <div className="sp-section-heading"><h2>{teacher ? 'Работа с классом' : 'Индивидуальные задания'}</h2>
            {!teacher && <Link className="sp-icon-link" page="practice" arg={{ kind: 'daily' }} aria-label="Начать задание дня" title="Задание дня"><LightBulb /></Link>}
          </div>
          <div className="sp-skill-grid">
            {(teacher ? teacherTools : skills).map(({ page, kind, title, Icon }) => <Link key={title} className="sp-skill-card" page={page || 'practice'} arg={kind ? { kind } : page === 'reports' ? state.classes?.[0]?.id : undefined}>
              <Icon className="sp-skill-icon" /><ArrowUpRight className="sp-card-arrow" /><span>{title}</span>
            </Link>)}
          </div>
          {teacher
            ? <Link className="sp-class-strip" page="handbook"><span>Разбор тем</span><NavArrowRight aria-hidden="true"/></Link>
            : <>
              <Link className="sp-class-strip sp-all-lessons-strip" page="training"><span>Все занятия</span><NavArrowRight aria-hidden="true"/></Link>
              <HomeLesson/>
            </>}
        </section>
      </div>
      <aside className="sp-dashboard-aside"><DayWord state={state} /><StreakShortcut stats={state.stats} /></aside>
    </div>
  </div>
}

function WordDetail({ id, state, refresh }) {
  const known = (state.word?.id === id && state.word) || state.dictionary?.find((item) => item.id === id)
  const [word, setWord] = useState(known || null)
  const [loadError, setLoadError] = useState('')
  const [retry, setRetry] = useState(0)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const saved = Boolean(state.dictionary?.some((item) => item.id === id))
  const favorite = Boolean(state.favorites?.some((item) => item.id === id))
  useEffect(() => {
    if (known) { setWord(known); setLoadError(''); return }
    const controller = new AbortController()
    setLoadError('')
    api('word.get', { id }, { signal: controller.signal }).then((result) => {
      if (!controller.signal.aborted) setWord(result.word)
    }).catch((reason) => { if (!controller.signal.aborted) setLoadError(reason) })
    return () => controller.abort()
  }, [id, known, retry])
  async function updateCollection(action) {
    if (busy) return
    setBusy(true); setError('')
    try { await api(action, { id }); await refresh() }
    catch (reason) { setError(reason.message) }
    finally { setBusy(false) }
  }
  if (loadError?.status === 404) return <MissingPage word/>
  if (loadError) return <div className="sp-content-page"><BackLink page="dictionary">В словарь</BackLink><h1>Не удалось открыть слово</h1><ErrorNote error={loadError.message} /><button className="sp-soft-button" onClick={() => setRetry((value) => value + 1)}>Попробовать ещё раз</button></div>
  if (!word) return <PageLoader label="Открываем слово…"/>
  const phrases = (Array.isArray(word.phrase) ? word.phrase : [word.phrase]).filter(Boolean)
  const senses = (word.senses || []).filter((sense) => sense?.gloss || sense?.translations?.length)
  const partsOfSpeech = { noun: 'Существительное', verb: 'Глагол', adjective: 'Прилагательное', adj: 'Прилагательное', adverb: 'Наречие', adv: 'Наречие', pronoun: 'Местоимение', preposition: 'Предлог', conjunction: 'Союз', interjection: 'Междометие', determiner: 'Определитель', phrase: 'Выражение', numeral: 'Числительное' }
  return <article className="sp-word-page">
    <div className="sp-word-head">
      <Link className="sp-word-back" page="dictionary" onClick={followBack} aria-label="Назад"><NavArrowLeft /></Link>
      <div className="sp-small-logo" lang="en">speechy</div><h1 lang="en">{word.term}</h1>
      {word.ipa && <p className="sp-ipa" lang="en">{word.ipa}</p>}<SpeakButton text={word.term} />
    </div>
    <div className="sp-word-body">
      {word.example && <div className="sp-usage"><img className="sp-owl" src={owlFor('vocabulary',word.id)} width="210" height="210" alt="" draggable="false"/><div><h2>{word.exampleSource==='learnerQuote'?'Ваша реплика':word.exampleSource==='callQuote'?'Из разговора':'Пример использования'}</h2><div className="sp-example"><p lang="en">{word.example}</p><SpeakButton label="Озвучить пример" text={word.example} /></div></div></div>}
      <div className="sp-word-description">{word.meaning && <p className="sp-meaning">{word.meaning}</p>}
        {word.example && word.translation && <div className="sp-translation"><h2>Перевод примера</h2><p>{word.translation}</p></div>}
        {senses.length > 0 && <div className="sp-senses"><h2>Значения</h2><ol>{senses.map((sense, index) => <li key={index}>
          {sense.pos && <small>{partsOfSpeech[sense.pos] || sense.pos}</small>}
          {sense.translations?.length > 0 && <p>{sense.translations.join(', ')}</p>}
          {sense.gloss && <p lang="en">{sense.gloss}</p>}
        </li>)}</ol></div>}
        {phrases.length > 0 && <div className="sp-phrases"><h2>Выражения</h2>{phrases.map((phrase, index) => <p key={index}>{typeof phrase === 'string' ? phrase : [phrase.term || phrase.en || phrase.phrase, phrase.translation || phrase.ru].filter(Boolean).join(' — ')}</p>)}</div>}
      </div>
      <div className="sp-word-actions">
        <button type="button" className={'sp-dark-button ' + (saved ? 'sp-saved-button' : '')} disabled={busy} onClick={() => updateCollection(saved ? 'word.remove' : 'word.save')} aria-pressed={saved} title={saved ? 'Убрать слово из словаря' : 'Сохранить слово в словарь'}>{saved ? <BookmarkSolid /> : <Bookmark />}{saved ? 'Убрать из словаря' : 'В словарь'}</button>
        <Link className="sp-soft-button" page="call" arg={{ word: word.term }}>Применить в разговоре<ArrowUpRight /></Link>
      </div>
      <button className="sp-favorite-word" type="button" onClick={() => updateCollection('favorite.toggle')} aria-pressed={favorite} disabled={busy}>{favorite ? <StarSolid /> : <Star />}{favorite ? 'Убрать из избранного' : 'В избранное'}</button>
      <ErrorNote error={error} />
    </div>
  </article>
}

function Dictionary({ state, arg, browseCache }) {
  const [tab, setTab] = useState(arg?.tab === 'saved' ? 'saved' : 'all')
  const [query, setQuery] = useState(arg?.q || '')
  const [restore] = useState(() => {
    const snapshot = browseCache.current
    return snapshot && snapshot.word === window.history.state?.speechyWordReturn &&
      snapshot.user === state.user.id && snapshot.tab === tab && snapshot.query === query ? snapshot : null
  })
  const restoring = useRef(Boolean(restore))
  const [catalog, setCatalog] = useState(restore?.catalog || [])
  const [busy, setBusy] = useState(tab === 'all' && !restore)
  const [error, setError] = useState('')
  const [retry, setRetry] = useState(0)
  const [offset, setOffset] = useState(restore?.offset || 0)
  const [more, setMore] = useState(Boolean(restore?.more))
  const [moreBusy, setMoreBusy] = useState(false)
  const [moreError, setMoreError] = useState('')
  const moreRequest = useRef(null)
  const historyTimer = useRef(0)
  const historyWritten = useRef(-Infinity)
  const collection = state.dictionary || []
  useEffect(() => () => window.clearTimeout(historyTimer.current), [])
  useEffect(() => {
    setTab(arg?.tab === 'saved' ? 'saved' : 'all')
    setQuery(arg?.q || '')
  }, [arg?.tab, arg?.q])
  useEffect(() => {
    if (restoring.current) { restoring.current = false; return }
    moreRequest.current?.abort()
    setMoreBusy(false); setMoreError(''); setMore(false)
    if (tab !== 'all') return
    const controller = new AbortController()
    setBusy(true); setError('')
    const timer = window.setTimeout(async () => {
      try {
        const result = await api('word.search', { query: query.trim() }, { signal: controller.signal })
        if (!controller.signal.aborted) {
          setCatalog(result.words || []); setOffset(result.words?.length || 0); setMore(Boolean(result.more))
        }
      } catch (reason) {
        if (!controller.signal.aborted) setError(reason.message)
      } finally {
        if (!controller.signal.aborted) setBusy(false)
      }
    }, query ? 220 : 0)
    return () => { window.clearTimeout(timer); controller.abort(); moreRequest.current?.abort() }
  }, [tab, query, retry])
  async function loadMore() {
    if (!more || moreBusy || moreRequest.current) return
    const request = new AbortController()
    moreRequest.current = request
    setMoreBusy(true); setMoreError('')
    try {
      const result = await api('word.search', { query: query.trim(), offset }, { signal: request.signal })
      if (request.signal.aborted) return
      const page = result.words || []
      setCatalog((old) => [...new Map([...old, ...page].map((item) => [item.id, item])).values()])
      setOffset(offset + page.length); setMore(Boolean(result.more && page.length))
    } catch (reason) {
      if (!request.signal.aborted) setMoreError(reason.message)
    } finally {
      if (moreRequest.current === request) { moreRequest.current = null; setMoreBusy(false) }
    }
  }
  const needle = query.trim().toLocaleLowerCase('ru')
  const words = tab === 'all' ? catalog : collection.filter((item) => [item.term, item.meaning].some((value) => String(value || '').toLocaleLowerCase('ru').includes(needle)))
  function writeFilter(next, text) {
    if (readRoute().page !== 'dictionary') return
    const hash = routeUrl('dictionary', { ...(next === 'saved' ? { tab: 'saved' } : {}), ...(text ? { q: text } : {}) })
    if (window.location.hash === hash) return
    window.history.replaceState({ ...window.history.state, speechyHash: hash, speechyWordReturn: null }, '', hash)
    historyWritten.current = performance.now()
  }
  function filter(next, text) {
    setTab(next); setQuery(text); setError('')
    window.clearTimeout(historyTimer.current)
    // Safari limits history writes in rapid succession. The input stays synchronous.
    if (next !== tab || performance.now() - historyWritten.current >= 400) writeFilter(next, text)
    else historyTimer.current = window.setTimeout(() => writeFilter(next, text), 400)
  }
  function rememberList(event, word) {
    if (event.metaKey || event.ctrlKey || event.altKey || event.shiftKey || event.button !== 0) return
    window.clearTimeout(historyTimer.current)
    writeFilter(tab, query)
    browseCache.current = { tab, query, catalog, offset, more, word, user: state.user.id }
    window.history.replaceState({ ...window.history.state, speechyWordReturn: word }, '')
  }
  return <section className="sp-content-page sp-dictionary-page">
    <div className="sp-dictionary-hero"><div><h1>Мой словарь</h1><p className="sp-desktop-only">{collection.length} {plural(collection.length, 'сохранённое слово', 'сохранённых слова', 'сохранённых слов')}</p></div><Owl pose="flashcards" priority /></div>
    <div className="sp-dict-tools">
      <label className="sp-search"><Search /><input type="search" maxLength={120} autoComplete="off" value={query} onChange={(event) => filter(tab, event.target.value)} aria-label={tab === 'all' ? 'Найти слово в каталоге' : 'Найти слово в моём словаре'} placeholder="Поиск слов" />{tab === 'all' && busy && catalog.length > 0 && <small className="sp-search-status" role="status">Ищем…</small>}</label>
      <div className="sp-segment" role="group" aria-label="Раздел словаря"><button type="button" aria-pressed={tab === 'all'} onClick={() => filter('all', query)}>Все слова</button><button type="button" aria-pressed={tab === 'saved'} onClick={() => filter('saved', query)}>Изучаю</button></div>
    </div>
    {collection.length > 0 && tab === 'saved' && <Link className="sp-dict-review sp-soft-button" page="practice" arg={{ kind: 'vocab' }}><Book />Тренировать слова<ArrowRight /></Link>}
    {tab === 'all' && busy && !catalog.length ? <LoadSignal as="p" className="sp-loading-text" role="status">Ищем слова…</LoadSignal> : error ? <><ErrorNote error={error} /><button className="sp-plain-link" onClick={() => setRetry((value) => value + 1)}>Повторить поиск</button></> :
      words.length > 0 ? <div className="sp-word-list" aria-busy={tab === 'all' && busy}>{words.map((item) => <div key={item.id} className="sp-word-row">
        <Link page="word" arg={item.id} onClick={(event) => rememberList(event, item.id)}><strong lang="en">{item.term}</strong><span>{item.meaning}</span></Link>
        <SpeakButton text={item.term} label={'Озвучить ' + item.term} />
      </div>)}</div> :
        <div className="sp-empty">
          <Owl pose={query ? 'owl-discover' : 'owl-study'} /><h2>{query ? 'Слово не найдено' : tab === 'saved' ? 'Соберите свой словарь' : 'В каталоге пока нет слов'}</h2>
          <p>{query ? 'Попробуйте другое слово или его перевод.' : tab === 'saved' ? 'Откройте слово, которое хотите запомнить, и нажмите «В словарь».' : 'Попробуйте заглянуть позже.'}</p>
          {tab === 'saved' && <button className="sp-soft-button" onClick={() => filter('all', query)}>Найти слова<ArrowRight /></button>}
        </div>}
    {tab === 'all' && !busy && more && !error && <div className="sp-load-more"><button type="button" className="sp-soft-button" disabled={moreBusy} onClick={loadMore}>{moreBusy ? 'Загружаем…' : 'Показать ещё'}<NavArrowDown /></button><ErrorNote error={moreError} /></div>}
  </section>
}

function Profile({ state, refresh, logout }) {
  const { user, stats } = state
  const [name, setName] = useState(user.name || '')
  const [level, setLevel] = useState(user.level || 'A1')
  const [goal, setGoal] = useState(Number(user.goal) || 1)
  const [sound, setSound] = useState(user.sound !== false)
  const [details, setDetails] = useState(() => detailsFrom(user))
  const [busy, setBusy] = useState(false)
  const [saved, setSaved] = useState(false)
  const [error, setError] = useState('')
  async function save(event) {
    event.preventDefault()
    setBusy(true); setError(''); setSaved(false)
    try {
      await api('profile', { name: name.trim() || user.username, level, goal, sound, timezone: timezone(),
        ...(user.role === 'student' ? detailsPatch(user, details) : {}) })
      const current = await refresh()
      setName(current.user.name || current.user.username); setDetails(detailsFrom(current.user)); setSaved(true)
    } catch (reason) { setError(reason.message) }
    finally { setBusy(false) }
  }
  const teacher = user.role === 'teacher'
  const ratingLabels = { pronunciation:'Произношение', listening: 'Аудирование', conversation: 'Разговор', reading: 'Чтение', writing: 'Письмо', grammar: 'Грамматика', vocab: 'Лексика', puzzle: 'Конструктор фраз' }
  const ratings = Object.entries(ratingLabels).filter(([key]) => Number.isFinite(stats?.skillRatings?.[key]))
  return <section className="sp-content-page sp-profile-page">
    <BackLink /><div className="sp-page-heading"><div><h1>Профиль</h1><p>{teacher ? 'Преподаватель' : 'Ученик'} · {user.username}</p></div><div className="sp-profile-avatar">{(user.name || user.username).slice(0, 1).toLocaleUpperCase('ru')}</div></div>
    <TrophyShelf rewards={state.rewards} user={user}/>
    <div className="sp-profile-grid">
      <form className="sp-settings-form" onSubmit={save} onChange={() => setSaved(false)}>
        <h2>Настройки</h2>
        <label className="sp-field"><span>Имя в профиле</span><input name="name" value={name} onChange={(event) => setName(event.target.value)} maxLength={60} autoComplete="given-name" placeholder="Ваше имя" /></label>
        {!teacher && <><StudentProfileDetails value={details} onChange={next => { setDetails(next); setSaved(false) }} />
          <div className="sp-setting-block"><h3>Уровень английского</h3><PickLevel value={level} onChange={(value) => { setLevel(value); setSaved(false) }} /></div>
          <div className="sp-setting-block"><h3>Дневная цель</h3><GoalPicker value={goal} onChange={(value) => { setGoal(value); setSaved(false) }} /></div></>}
        <div className="sp-setting-sound"><div><h3>Звук в упражнениях</h3><p>Автоматическая озвучка при занятиях</p></div><button className="sp-switch" type="button" role="switch" aria-label="Звук в упражнениях" aria-checked={sound} onClick={() => { setSound((value) => !value); setSaved(false) }}><i /></button></div>
        <ErrorNote error={error} />
        <button type="submit" className="sp-dark-button" disabled={busy}>{busy ? 'Сохраняем…' : saved ? 'Изменения сохранены' : 'Сохранить изменения'}{saved && <Check />}</button>
        <span className="sp-sr" role="status">{saved ? 'Изменения сохранены' : ''}</span>
      </form>
      <aside className="sp-profile-aside"><div className="sp-profile-results"><h2>Мои результаты</h2>
        {Number.isFinite(stats?.xp) && <div><span>Накопленный опыт</span><strong>{stats.xp} XP</strong></div>}
        <div><span>Завершено занятий</span><strong>{stats?.total || 0}</strong></div>
        {Number(stats?.total) > 0 && <div><span>Точность ответов</span><strong>{stats.accuracy}%</strong></div>}
        <div><span>Слов в словаре</span><strong>{state.dictionary?.length || 0}</strong></div>
        <div><span>Текущая серия</span><strong>{stats?.streak || 0} {plural(stats?.streak || 0, 'день', 'дня', 'дней')}</strong></div>
      </div>{ratings.length > 0 && <div className="sp-profile-results sp-ratings"><h2>Баллы навыков</h2>{ratings.map(([key, title]) => <div key={key}><span>{title}</span><strong>{stats.skillRatings[key]}</strong></div>)}</div>}
      <Link className="sp-wide-link" page="dictionary"><Book /><span>Мой словарь</span><NavArrowRight /></Link>
      <Link className="sp-wide-link" page="streak"><FireFlame /><span>Календарь занятий</span><NavArrowRight /></Link>
      <button className="sp-signout" type="button" onClick={logout}><LogOut />Выйти из аккаунта</button></aside>
    </div>
  </section>
}

const authPages = new Set(['login', 'register', 'recover'])
const classPages = new Set(['classroom', 'library', 'editor', 'reports'])
const rewardPages = new Set(['streak', 'rewards', 'celebration'])
const preferencePages = new Set(['account', 'settings', 'reminders', 'favorites'])
const pageTitles = {
  call: 'Как с носителем', '404': 'Страница не найдена', telegram: 'Вход через Telegram', 'telegram-link': 'Связать Telegram',
  home: 'Главная', training:'Тренировки', profile: 'Профиль', classroom: 'Класс', library: 'Библиотека', editor: 'Редактор урока', reports: 'Отчёты',
  dictionary: 'Мой словарь', word: 'Карточка слова', streak: 'Серия занятий', practice: 'Практика', onboarding: 'Настройка профиля', handbook: 'Темы',
  register: 'Регистрация', login: 'Вход', recover: 'Восстановление доступа', account: 'Меню профиля', settings: 'Настройки', reminders: 'Напоминания', favorites: 'Избранное', rewards: 'Награды', celebration: 'Результаты занятия',
}

class SectionBoundary extends React.Component {
  state = { failed: false }
  static getDerivedStateFromError() { return { failed: true } }
  render() {
    if (!this.state.failed) return this.props.children
    return <section className="sp-content-page" role="alert"><h1>Не удалось открыть раздел</h1>
      <p className="sp-muted">Проверьте подключение и обновите страницу.</p>
      <button className="sp-soft-button" type="button" onClick={() => window.location.reload()}>Обновить страницу</button></section>
  }
}

export default function App() {
  const [state, setState] = useState(null)
  const [route, setRoute] = useState(readRoute)
  const [sectionPending, setSectionPending] = useState(false)
  const [loadError, setLoadError] = useState('')
  const [notice, setNotice] = useState('')
  const [sessionError, setSessionError] = useState('')
  const [receipt, setReceipt] = useState(null)
  const version = useRef(0)
  const mainRef = useRef(null)
  const navigation = useRef(null)
  const historyIndex = useRef(window.history.state?.speechyIndex || 0)
  if (!navigation.current) navigation.current = createNavigationMotion(setSectionPending)
  const pendingScroll = useRef(null)
  const browseCache = useRef(null)
  const intended = useRef(null)
  const invite = useRef(new URLSearchParams(window.location.search).get('join')?.trim() || null)
  const refresh = useCallback(async () => {
    const request = ++version.current
    const next = await api('state')
    if (request === version.current) { setState(next); setLoadError('') }
    return next
  }, [])
  const acceptAwards = useCallback((receipts) => {
    if (!receipts?.length) return
    const earned = new Map(receipts.map(badge => [badge.id, badge]))
    setState(current => {
      if (!current?.rewards) return current
      const badges = current.rewards.badges.map(badge => earned.get(badge.id) || badge)
      return { ...current, rewards: { ...current.rewards, badges, earnedCount: badges.filter(badge => badge.earned).length } }
    })
  }, [])
  const load = useCallback(() => { setLoadError(''); refresh().catch((error) => setLoadError(error.message)) }, [refresh])
  function openInvitedClass(role, code) {
    const arg = role === 'student' ? { join: code } : undefined
    invite.current = null
    intended.current = null
    storeTarget(null)
    setRoute({ page: 'classroom', arg })
    replaceRoute('classroom', arg, true)
  }
  useLayoutEffect(() => {
    navigation.current.enter()
    if (pendingScroll.current === null) return
    const top = pendingScroll.current
    pendingScroll.current = null
    mainRef.current?.focus({ preventScroll: true })
    return restoreRouteScroll(top,mainRef.current)
  }, [route])
  useEffect(() => {
    const prepare = sectionLoader(readRoute().page)
    if (prepare) void prepare().catch(() => {})
    load()
    const nativeScroll = window.history.scrollRestoration
    window.history.scrollRestoration = 'manual'
    if (window.history.state?.speechyHash !== window.location.hash) {
      window.history.replaceState({ ...window.history.state, speechyHash: window.location.hash, speechyPrevious: null, speechyIndex:historyIndex.current }, '', window.location.href)
    }
    const onHashChange = (event) => {
      const restored = window.history.state?.speechyHash === window.location.hash
      const y = restored ? window.history.state?.speechyScroll || 0 : 0
      const index = restored ? window.history.state?.speechyIndex ?? historyIndex.current : historyIndex.current+1
      const next = readRoute()
      const backwards = index < historyIndex.current || next.page === 'home'
      historyIndex.current = index
      if (window.history.state?.speechyHash !== window.location.hash) {
        window.history.replaceState({ ...window.history.state, speechyHash: window.location.hash, speechyPrevious: event.oldURL || null, speechyScroll: 0, speechyIndex:index }, '', window.location.href)
      }
      navigation.current.change(() => {
        pendingScroll.current = y
        setRoute(next); setSessionError('')
      }, sectionLoader(next.page), backwards)
    }
    const onSessionEnd = () => {
      ++version.current
      browseCache.current = null
      setState({ user: null }); setReceipt(null); setNotice('Сессия завершилась. Войдите, чтобы продолжить.')
      const target = protectedTarget(window.location.hash)
      if (target) { intended.current = target; storeTarget(target) }
      replaceRoute('login')
    }
    const rememberLinkScroll = (event) => {
      if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
      const link = event.target instanceof Element && event.target.closest('a[href^="#/"]')
      if (link && !link.target && link.hash !== window.location.hash) rememberScroll()
    }
    document.addEventListener('click', rememberLinkScroll, true)
    window.addEventListener('hashchange', onHashChange)
    window.addEventListener('speechy-session-ended', onSessionEnd)
    const preference = matchMedia('(prefers-reduced-motion: reduce)')
    const stopMotion = () => navigation.current.respectMotionPreference()
    preference.addEventListener('change', stopMotion)
    document.addEventListener('visibilitychange', stopMotion)
    return () => {
      navigation.current.cancel()
      window.history.scrollRestoration = nativeScroll
      document.removeEventListener('click', rememberLinkScroll, true)
      window.removeEventListener('hashchange', onHashChange)
      window.removeEventListener('speechy-session-ended', onSessionEnd)
      preference.removeEventListener('change', stopMotion)
      document.removeEventListener('visibilitychange', stopMotion)
    }
  }, [load])
  useEffect(() => {
    if (!state || receipt) return
    const target = protectedTarget(routeUrl(route.page,route.arg))
    if (!state.user?.role && target) { intended.current = target; storeTarget(target) }
    if (state.user?.role && invite.current) openInvitedClass(state.user.role, invite.current)
  }, [state, route, receipt])
  const mode = authPages.has(route.page) ? route.page : route.page === 'home' ? 'register' : 'login'
  const page = authPages.has(route.page) || route.page === 'onboarding' ? 'home' : route.page
  const entry = telegramPages.has(route.page)
  const missing = route.page === '404'
  const title = missing || entry ? route.page : !state?.user ? mode : !state.user.role ? 'onboarding' : page
  useStatusSurface(missing || !state ? 'status' : entry ? 'telegram' : !state.user || receipt ? 'auth' : !state.user.role ? 'onboarding' : page)
  // Keep the address copied from the dashboard on the public sharing page.
  useEffect(() => {
    const url = new URL(window.location.href)
    if (route.page !== 'home' || url.pathname !== '/' || url.search || (url.hash && url.hash !== '#/home')) return
    url.pathname = '/school'
    window.history.replaceState(window.history.state, '', url)
  }, [route])
  useEffect(() => { document.title = (pageTitles[title] || 'Страница') + ' · Speechy' }, [title])

  async function finishEntry(destination) {
    const target = protectedTarget(destination?.returnHash)
    if (target) { intended.current = target; storeTarget(target) }
    if (typeof destination?.join === 'string' && /^[a-z0-9_-]{2,64}$/i.test(destination.join)) invite.current = destination.join
    const inviteCode = invite.current
    const next = await refresh()
    if (!next.user) throw new Error('Войдите ещё раз, чтобы продолжить.')
    setNotice(''); setReceipt(null)
    if (!next.user.role) { replaceRoute('onboarding'); return }
    if (inviteCode) {
      openInvitedClass(next.user.role, inviteCode)
    } else {
      const target = intended.current || savedTarget()
      intended.current = null; storeTarget(null)
      replaceRoute(target?.page || 'home', target?.arg)
    }
  }
  async function logout() {
    setSessionError('')
    try {
      await api('logout')
      ++version.current
      browseCache.current = null
      setState({ user: null }); setReceipt(null); setNotice(''); intended.current = null; storeTarget(null)
      replaceRoute('login')
    } catch (error) { setSessionError(error.message) }
  }
  if (missing) return <MissingPage/>
  if (!state) return <PageLoader full error={loadError} retry={load}/>
  if (entry && (route.page === 'telegram' || state.user)) {
    const link = route.page === 'telegram-link'
    return <TelegramFlow key={route.page} intent={link ? 'link' : 'login'} step={typeof route.arg === 'string' ? route.arg : 'open'}
      onCancel={() => replaceRoute(link ? 'account' : 'login')}
      onSuccess={link ? async () => { await refresh(); replaceRoute('account') } : finishEntry}/>
  }
  if (!state.user || receipt) return <Auth key={mode} mode={mode} finish={finishEntry} notice={notice} receipt={receipt} setReceipt={setReceipt} />
  if (!state.user.role) return <>{sessionError && <p className="sp-session-error" role="alert">{sessionError}</p>}<Onboarding state={state} finish={finishEntry} logout={logout} /></>
  if (invite.current) return <PageLoader full/>
  const shared = { state, refresh, go }
  return <div className={'sp-app sp-route-' + page} data-account-role={state.user.role}>
    <a className="sp-skip-to-content" href="#main-content" onClick={(event) => { event.preventDefault(); mainRef.current?.focus() }}>К содержанию</a>
    <Header state={state} page={page} arg={route.arg} />
    <div className="sp-route-wait" data-pending={sectionPending ? '' : undefined} aria-hidden={!sectionPending}><span className="sp-wheel" role="status" aria-label="Открываем раздел…"/></div>
    <main id="main-content" className="sp-main" ref={mainRef} tabIndex={-1}>
      {sessionError && <p className="sp-session-error" role="alert">{sessionError}</p>}
      <SectionBoundary key={page}>
      {page === 'home' ? <Dashboard state={state} /> :
        page === 'call' ? <LiveCall key={routeUrl(page,route.arg)} {...shared} arg={route.arg} renderRecommendations={({attemptId,pendingListening})=><CallInsights key={attemptId} attemptId={attemptId} pendingListening={pendingListening} refresh={refresh}/>}/> :
        page === 'training' ? <StudyLibrary {...shared} /> :
        page === 'dictionary' ? <Dictionary state={state} arg={route.arg} browseCache={browseCache} /> :
        page === 'word' ? <WordDetail key={String(route.arg || state.word?.id)} id={route.arg || state.word?.id} {...shared} /> :
        page === 'profile' ? <Profile {...shared} logout={logout} /> :
        page === 'handbook' ? <Handbook arg={route.arg} {...shared} /> :
        preferencePages.has(page) ? <Preferences page={page} {...shared} /> :
        rewardPages.has(page) ? <Rewards page={page} arg={route.arg} {...shared} /> :
        page === 'practice' ? <Practice acceptAwards={acceptAwards} key={routeUrl(page, route.arg)} kind={route.arg?.kind || 'daily'} arg={route.arg || { kind: 'daily' }} {...shared} /> :
        classPages.has(page) ? <Classroom page={page} arg={route.arg} {...shared} /> :
        <section className="sp-content-page sp-missing"><Owl pose="detective" /><h1>Страница не найдена</h1><Link className="sp-dark-button" page="home">На главную<ArrowRight /></Link></section>}
      </SectionBoundary>
    </main>
  </div>
}
