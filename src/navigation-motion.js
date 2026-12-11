import { flushSync } from 'react-dom'
import {canAnimate, changedLoadRoute, stopLoadMotion} from './navigation-motion-load'
import './navigation-motion.css'

// Only the departing view is captured. The incoming controls stay in the
// live DOM, so the first tap, keystroke or drag can land during the overlap.
export function createNavigationMotion(onLoading = () => {}) {
  let releasePreparation
  let generation = 0
  let playing = null
  let surface = null
  let entryPending = false
  let native = null
  const scene = () => document.querySelector('.sp-main, .sp-auth-side, .sp-wizard-main, .tg-flow-scene, .sp-not-found-scene')

  function clear() {
    if (surface) delete surface.dataset.routePhase
    playing?.cancel()
    playing = surface = null
  }
  function cancel() {
    generation++
    releasePreparation?.()
    onLoading(false)
    entryPending = false
    native?.skipTransition()
    native = null
    clear()
    changedLoadRoute()
  }
  function prepareScene(prepare) {
    if (!prepare) return
    // Keep the usable previous page while a chunk arrives. A stalled request gets its own destination and Back control.
    return new Promise(resolve => {
      const notice = setTimeout(() => onLoading(true), 220)
      const deadline = setTimeout(ready, 900)
      function ready() {
        clearTimeout(notice)
        clearTimeout(deadline)
        if (releasePreparation === ready) { releasePreparation = null; onLoading(false) }
        resolve()
      }
      releasePreparation = ready
      Promise.resolve().then(prepare).then(ready, ready)
    })
  }
  function animation(node, phase, frames, duration) {
    surface = node
    node.dataset.routePhase = phase
    playing = node.animate(frames, { duration, easing: 'cubic-bezier(.25,.68,.24,1)', fill: 'both' })
    return playing.finished.catch(() => {})
  }
  function enterScene(node) {
    const fixed = node.querySelector('.sp-streak-shortcut, dialog[open], .cc-modal, .pr-drag-ghost')
    const start = fixed ? {opacity:.55} : {opacity:.55,transform:'translateX(var(--sp-next-x))'}
    return animation(node, 'entering', [start, {opacity:1,transform:'none'}], 275)
  }
  return {
    cancel,
    respectMotionPreference() {
      if (canAnimate()) return
      native?.skipTransition()
      clear()
      stopLoadMotion()
    },
    async change(commit, prepare, backwards = false) {
      cancel()
      const current = generation
      await prepareScene(prepare)
      if (generation !== current) return
      const node = scene()
      if (!node?.animate || !canAnimate()) { commit(); return }
      document.documentElement.dataset.navDirection = backwards ? 'back' : 'forward'
      if (typeof document.startViewTransition === 'function') {
        surface = node
        node.dataset.routePhase = 'leaving'
        let entering
        native = document.startViewTransition(() => {
          if (current !== generation) return
          delete node.dataset.routePhase
          flushSync(commit)
          const next = scene()
          if (next && canAnimate()) entering = enterScene(next)
        })
        native.ready.catch(() => {})
        Promise.allSettled([native.finished, native.updateCallbackDone.then(() => entering)]).then(() => {
          if (current !== generation) return
          native = null
          clear()
        })
        return
      }
      // Older browsers enter on the next React commit, without waiting for an exit animation to finish.
      surface = node
      node.dataset.routePhase = 'leaving'
      entryPending = true
      commit()
    },
    enter() {
      if (!entryPending) return
      entryPending = false
      clear()
      const node = scene()
      if (!node?.animate || !canAnimate()) return
      const current = generation
      enterScene(node).then(() => {
        if (current === generation) clear()
      })
    },
  }
}
