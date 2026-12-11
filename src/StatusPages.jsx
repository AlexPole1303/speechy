import React, {useEffect, useLayoutEffect, useRef, useSyncExternalStore} from 'react'
import {watchLoading} from './navigation-motion-load'

export function LoadSignal({as:Element = 'div', scope = 'inline', children, ...props}) {
  const ref = useRef(null)
  useLayoutEffect(() => watchLoading(ref.current, scope === 'boot'), [scope])
  return <Element {...props} ref={ref} data-load-wait={scope}>{children}</Element>
}

// The router and the mounted view share the same import. A warm module renders synchronously.
export function loadableSection(importView) {
  let request, snapshot = null
  const listeners = new Set()
  function subscribe(notify) { listeners.add(notify); return () => listeners.delete(notify) }
  function publish(value) { snapshot = value; for (const notify of listeners) notify() }
  function prepare() {
    if (!request) request = importView().then(module => {
      publish({View:module.default})
    }, error => { publish({error}); throw error })
    return request
  }
  function Section(props) {
    const result = useSyncExternalStore(subscribe, () => snapshot)
    useEffect(() => { if (!result) void prepare().catch(() => {}) }, [result])
    if (result?.error) throw result.error
    if (!result) return <PageLoader label="Открываем раздел…"/>
    return <result.View {...props}/>
  }
  Section.prepare = prepare
  return Section
}

export function PageLoader({ full = false, error, retry, label = 'Загружаем Speechy…' }) {
  const Container = full ? 'main' : 'div'
  const className = full ? 'sp-boot-screen' : 'sp-loader-slot'
  if (error) return <Container className={className}><div className="sp-status-error" role="alert"><p>{error}</p><button onClick={retry} type="button">Повторить</button></div></Container>
  return <LoadSignal as={Container} className={className} scope={full ? 'boot' : 'page'}><span className="sp-wheel" role="status" aria-label={label}/></LoadSignal>
}

export function MissingPage({ word = false }) {
  const Container = word ? 'div' : 'main'
  return <Container className="sp-not-found"><section className="sp-not-found-scene">
    <img src="/owls/not-found.webp" alt="404" width="1040" height="510" fetchPriority="high"/>
    <h1>{word ? 'Слово не найдено' : 'Страница не найдена'}</h1>
    <p>{word ? 'Попробуйте найти слово по написанию в словаре.' : 'Проверьте ссылку или вернитесь к занятиям.'}</p>
    <a href={word ? '#/dictionary' : '/#/home'}>{word ? 'В словарь' : 'На главную'}</a>
  </section></Container>
}
