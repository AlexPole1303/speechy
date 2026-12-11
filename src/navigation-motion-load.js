// A loader observes its own DOM position. No polling or document-wide mutation observer runs on settled pages.
const waitBeforeShowing = 120
const active = new Set()
const waits = new WeakMap()
let navigation = 0
const reduce = () => matchMedia('(prefers-reduced-motion: reduce)').matches
export const canAnimate = () => !document.hidden && !reduce()

function play(node, frames, options, done) {
  const animation = node.animate(frames, options)
  active.add(animation)
  const finish = () => {
    active.delete(animation)
    done?.()
  }
  animation.finished.then(finish, finish)
  return animation
}

export function stopLoadMotion() {
  for (const animation of active) animation.cancel()
}

export function changedLoadRoute() {
  navigation++
  stopLoadMotion()
}

// The departing cue is paint only. It cannot catch taps, enter the accessibility tree or affect document height.
function fadeCue({style,text}) {
  const trace = document.createElement('span')
  trace.className = 'sp-load-trace'
  trace.setAttribute('aria-hidden', 'true')
  trace.inert = true
  Object.assign(trace.style,style)
  if (text) trace.textContent = text
  document.body.append(trace)
  const fade = play(trace, [{opacity:.72}, {opacity:0}], {duration:125, easing:'ease-out'}, () => {
    trace.remove()
    window.removeEventListener('scroll', remove, true)
  })
  const remove = () => fade.cancel()
  window.addEventListener('scroll', remove, {once:true, capture:true, passive:true})
}

function cueShape(el) {
  const box = el.getBoundingClientRect()
  if (!box.width || box.top >= innerHeight || box.bottom <= 0) return null
  const css = getComputedStyle(el)
  return {style:{
    left:(box.left + (box.width - el.offsetWidth) / 2) + 'px', top:(box.top + (box.height - el.offsetHeight) / 2) + 'px',
    width:el.offsetWidth + 'px', height:el.offsetHeight + 'px', backgroundColor:css.backgroundColor,
    borderTop:css.borderTop, borderRight:css.borderRight, borderBottom:css.borderBottom, borderLeft:css.borderLeft,
    borderRadius:css.borderRadius, transform:css.transform
  }}
}

function indicatorArt(marker) {
  const shapes = marker.querySelectorAll('.sp-wheel,.cc-spinner,:scope.lr-skeleton > i')
  if (shapes.length) return [...shapes].map(cueShape).filter(Boolean)
  const text = [...marker.childNodes].find(n => n.nodeType === Node.TEXT_NODE && n.textContent.trim())
  if (!text) return []
  const range = document.createRange()
  range.selectNodeContents(text)
  const box = range.getBoundingClientRect()
  if (!box.width || box.top >= innerHeight || box.bottom <= 0) return []
  const css = getComputedStyle(marker)
  return [{text:text.textContent,style:{left:box.left+'px', top:box.top+'px', width:Math.ceil(box.width)+1+'px',
    font:css.font, lineHeight:box.height<=parseFloat(css.lineHeight)*1.5?'1':css.lineHeight,
    direction:css.direction, textAlign:css.textAlign, color:css.color}}]
}

function pendingReplacement(el) {
  if (el.hasAttribute('data-load-wait')) return el
  const screen = el.querySelector('.sp-main') || el
  const page = screen.querySelector('[data-load-wait="page"]')
  if (page) return page
  let child = screen
  while (child.childElementCount === 1) {
    child = child.firstElementChild
    if (child.hasAttribute('data-load-wait')) return child
  }
}

function reveal(node) {
  if (!node.animate || node.closest('[data-route-phase], [data-load-phase]')) return
  // The handoff owns the initial appearance of this subtree. Subsequent feedback and selection effects remain independent.
  for (const a of node.getAnimations({subtree:true})) {
    if (/^(sp-(?:scene|item|owl|result)-in|lc-arrive)$/.test(a.animationName || '')) a.cancel()
  }
  node.dataset.loadPhase = 'ready'
  play(node, [{opacity:.66}, {opacity:.94, offset:.58}, {opacity:1}], {
    id:'speechy-content-ready', duration:225, easing:'cubic-bezier(.22,.62,.32,1)'
  }, () => { delete node.dataset.loadPhase })
}

export function watchLoading(marker, full) {
  if (!marker?.parentElement) return
  const parent = marker.parentElement
  const siblings = new Set(parent.children)
  const previous = marker.previousElementSibling, next = marker.nextElementSibling
  const generation = navigation
  const clock = {started:full ? 0 : performance.now()}
  waits.set(marker,clock)
  const show = () => { marker.dataset.loadVisible = '' }
  const delay = Math.max(0, waitBeforeShowing - (performance.now() - clock.started))
  let timer
  if (delay) timer = setTimeout(show, delay)
  else show()
  return () => {
    clearTimeout(timer)
    // Data that resolved before an indicator was perceptible should appear at once.
    const painted = marker.hasAttribute('data-load-visible') && performance.now() - clock.started >= waitBeforeShowing + 60
    const artwork = painted && canAnimate() ? indicatorArt(marker) : []
    queueMicrotask(() => {
      if (!parent.isConnected || generation !== navigation) return
      parent.dispatchEvent(new Event('speechy-content-settled', {bubbles:true}))
      if (!painted) return
      const children = [...parent.children]
      const from = previous?.parentElement === parent ? children.indexOf(previous) + 1 : 0
      const to = next?.parentElement === parent ? children.indexOf(next) : children.length
      const content = children.slice(from, to).filter(el => !siblings.has(el) && !el.hidden && el.getClientRects().length)
      if (!content.length) return
      const blocking = content.map(pendingReplacement).find(Boolean)
      if (blocking) {
        const remaining = waits.get(blocking)
        if (remaining) remaining.started = clock.started
        blocking.dataset.loadCarried = ''
        blocking.dataset.loadVisible = ''
        return
      }
      if (!canAnimate()) return
      for (const shape of artwork) fadeCue(shape)
      for (const node of content) reveal(node)
    })
  }
}

export function restoreRouteScroll(top, main) {
  const scroll = () => window.scrollTo({top, left:0, behavior:'instant'})
  scroll()
  if (!main || top <= window.scrollY + 1 || !main.querySelector('[data-load-wait]')) return
  let frame = 0
  const inputs = ['pointerdown', 'touchstart', 'wheel', 'keydown']
  const resize = new ResizeObserver(schedule)
  function end() {
    cancelAnimationFrame(frame)
    resize.disconnect()
    main.removeEventListener('speechy-content-settled', schedule)
    for (const event of inputs) window.removeEventListener(event, end, true)
  }
  function schedule() {
    if (frame) return
    frame = requestAnimationFrame(() => {
      frame = 0
      scroll()
      if (top <= window.scrollY + 1 || !main.querySelector('[data-load-wait]')) end()
    })
  }
  resize.observe(main)
  main.addEventListener('speechy-content-settled', schedule)
  for (const event of inputs) window.addEventListener(event, end, {once:true, capture:true, passive:true})
  return end
}
