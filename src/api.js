import { uiText } from './locale.js'

let learnerLevel='A1',learnerAccent='en-GB'

export async function api(action, data = {}, options = {}) {
  let response
  try {
    response = await fetch('/api/speechy', {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ ...data, action }),
      signal: options.signal,
      cache: 'no-store',
    })
  } catch (error) {
    if (error.name === 'AbortError') throw error
    throw new Error('Не удалось связаться с Speechy. Проверьте подключение и попробуйте ещё раз.')
  }
  const body = await response.json().catch(() => null)
  if (!response.ok || !body || body.error) {
    const message = typeof body?.error === 'string' ? body.error : body?.error?.message || body?.message
    const error = new Error(uiText(message) || 'Сервис временно недоступен. Попробуйте ещё раз.')
    error.status = response.status
    if (response.status === 401 && !action.startsWith('telegram.') && !['login', 'register', 'recover', 'state', 'logout'].includes(action)) {
      window.dispatchEvent(new Event('speechy-session-ended'))
    }
    throw error
  }
  if (action === 'state') {
    learnerLevel=body.user?.level||'A1';learnerAccent=body.preferences?.accent||'en-GB'
    window.dispatchEvent(new CustomEvent('speechy-preferences', { detail: body.preferences ?? null }))
  }
  return body
}

let activeSpeech

// Unlock this specific media element while a tap still counts as a user
// gesture in Safari. The generated clip contains two milliseconds of silence.
const silence = 'data:audio/wav;base64,UklGRjQAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YRAAAACAgICAgICAgICAgICAgICA'

export function prepareSpeechPlayback() {
  const player=new Audio()
  player.src=silence
  const unlocked=player.play().then(()=>player.pause(),()=>{})
  return {player,unlocked}
}
export function playAudio(audio, source, signal, rate = 1, onPlayer) {
  return new Promise((resolve, reject) => {
    const finish = (error) => {
      signal.removeEventListener('abort', onAbort)
      audio.onended = null
      audio.onerror = null
      audio.pause()
      if (error) reject(error)
      else resolve()
    }
    const onAbort = () => finish(new DOMException('Остановлено', 'AbortError'))
    if (signal.aborted) return onAbort()
    signal.addEventListener('abort', onAbort, { once: true })
    audio.onended = () => finish()
    audio.onerror = () => finish(new Error('Не удалось воспроизвести запись.'))
    audio.src = source
    audio.preservesPitch = true
    audio.defaultPlaybackRate = rate
    audio.playbackRate = rate
    onPlayer?.(audio)
    audio.play().catch(finish)
  })
}

function playSystemVoice(text, options, signal) {
  if (!window.speechSynthesis || !window.SpeechSynthesisUtterance) {
    throw new Error('Сейчас озвучка недоступна. Попробуйте ещё раз позже.')
  }
  return new Promise((resolve, reject) => {
    const synth = window.speechSynthesis
    const utterance = new SpeechSynthesisUtterance(text)
    const language = options.lang || learnerAccent
    const voices = synth.getVoices()
    const voice = voices.find((item) => item.name === options.voice) ||
      voices.find((item) => item.lang.replaceAll('_', '-') === language) ||
      voices.find((item) => item.lang.startsWith(language.split('-')[0]))
    utterance.lang = language
    if (voice) utterance.voice = voice
    const levelRate=({A1:.85,A2:.90,B1:.95,B2:1,C1:1.02,C2:1.04})[options.level||learnerLevel]||.95
    utterance.rate=options.rate||(options.slow?Math.max(.7,levelRate-.19):levelRate)
    const finish = (error) => {
      signal.removeEventListener('abort', onAbort)
      utterance.onend = null
      utterance.onerror = null
      if (error) reject(error)
      else resolve()
    }
    const onAbort = () => {
      finish(new DOMException('Остановлено', 'AbortError'))
      synth.cancel()
    }
    if (signal.aborted) return onAbort()
    signal.addEventListener('abort', onAbort, { once: true })
    utterance.onend = () => finish()
    utterance.onerror = () => finish(new Error('Озвучка недоступна на этом устройстве. Попробуйте ещё раз позже.'))
    utterance.onstart = () => options.onSystemStart?.(synth)
    synth.speak(utterance)
  })
}

export async function speak(value, options = {}) {
  const text = String(value || '').trim()
  if (!text) throw new Error('Для озвучки нужен текст.')
  activeSpeech?.abort()
  const controller = new AbortController()
  const signal = controller.signal
  activeSpeech = controller
  const cancel = () => controller.abort()
  if (options.signal?.aborted) cancel()
  options.signal?.addEventListener('abort', cancel, { once: true })
  try {
    try {
      if (signal.aborted) return { source: 'cancelled' }
      const {player,unlocked}=options.playback || (navigator.maxTouchPoints>0&&navigator.userActivation?.isActive!==false ? prepareSpeechPlayback() : {player:new Audio()})
      const sample = options.voiceSample
      const { audio, playbackRate, voice, accent } = await api('speech', {
        text, slow: Boolean(options.slow), level:options.level||learnerLevel, ...(sample ? {voiceSample:sample} : {})
      }, { signal })
      if (sample && (sample.voice !== voice || sample.accent !== accent)) throw new Error('Не удалось воспроизвести выбранный голос.')
      if (typeof audio !== 'string' || !audio.startsWith('data:audio/')) throw new Error('Запись недоступна.')
      await unlocked
      await playAudio(player, audio, signal, playbackRate === .8 ? .8 : 1, options.onPlayer)
      return { source: 'ai' }
    } catch (error) {
      if (signal.aborted) return { source: 'cancelled' }
      if (error.status === 401 || options.voiceSample) throw error
      await playSystemVoice(text, options, signal)
      return { source: 'browser' }
    }
  } catch (error) {
    if (signal.aborted) return { source: 'cancelled' }
    throw error
  } finally {
    options.signal?.removeEventListener('abort', cancel)
    if (activeSpeech === controller) activeSpeech = undefined
  }
}
