// Standalone Safari may keep the offset it used to bring a text field above the keyboard.
export function handleIphoneViewport() {
  const ios = /iP(hone|ad|od)/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1)
  const viewport = window.visualViewport
  if (!ios || !viewport) return

  const textFields = 'textarea,[contenteditable=true],input:not([type=checkbox],[type=radio],[type=range],[type=file],[type=button],[type=submit],[type=color])'
  const isField = element => element instanceof HTMLElement && element.matches(textFields)
  const standalone = () => navigator.standalone === true || matchMedia('(display-mode: standalone)').matches
  // Search filters update the hash query with replaceState as the learner types.
  const screenKey = () => location.pathname + location.search + location.hash.split('?')[0]
  let session = null
  let beforeFocus = null
  let closeTimer = 0

  function capture() {
    return { scroll: window.scrollY, baseHeight: viewport.height, route: screenKey(), open: false, moved: false }
  }

  function release() {
    clearTimeout(closeTimer)
    session = null
    beforeFocus = null
    document.documentElement.removeAttribute('data-keyboard')
    document.documentElement.style.removeProperty('--speechy-visible-height')
  }

  function restore() {
    if (!session?.open || session.route !== screenKey() || viewport.scale !== 1) return release()
    if (viewport.height < session.baseHeight - 55) return
    const closed = session
    release()
    if (closed.moved || !standalone()) return
    requestAnimationFrame(() => {
      if (screenKey() !== closed.route || session) return
      const limit = Math.max(0, document.documentElement.scrollHeight - window.innerHeight)
      const top = Math.min(closed.scroll, limit)
      if (Math.abs(window.scrollY - top) > 2) window.scrollTo(0, top)
    })
  }

  function measure() {
    if (!session || viewport.scale !== 1) return
    if (viewport.height < session.baseHeight - 90) {
      session.open = true
      clearTimeout(closeTimer)
      document.documentElement.dataset.keyboard = 'open'
      document.documentElement.style.setProperty('--speechy-visible-height', Math.round(viewport.height) + 'px')
    } else if (session.open) {
      clearTimeout(closeTimer)
      closeTimer = setTimeout(restore, 110)
    }
  }

  document.addEventListener('pointerdown', event => {
    if (session) return
    beforeFocus = isField(event.target) ? capture() : null
    // Tapping an already-focused field can reopen the keyboard without a focusin event.
    if (beforeFocus && event.target === document.activeElement) {
      session = beforeFocus
      beforeFocus = null
    }
  }, { capture: true, passive: true })
  document.addEventListener('focusin', event => {
    if (!isField(event.target)) return
    session ||= beforeFocus || capture()
    beforeFocus = null
    measure()
  })
  document.addEventListener('focusout', () => {
    setTimeout(() => {
      if (isField(document.activeElement)) return
      if (!session?.open) release()
      else if (viewport.height >= session.baseHeight - 55) restore()
    }, 90)
  })
  const keepScroll = () => { if (session?.open) session.moved = true }
  document.addEventListener('touchmove', keepScroll, { passive: true })
  document.addEventListener('wheel', keepScroll, { passive: true })
  viewport.addEventListener('resize', measure, { passive: true })
  window.addEventListener('hashchange', release)
  window.addEventListener('orientationchange', release)
}
