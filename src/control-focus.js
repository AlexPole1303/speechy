import './control-focus.css'

// Text fields match :focus-visible after a mouse or touch press as well as after Tab.
// Track the navigation input without moving focus or intercepting native control behaviour.
const root = document.documentElement
const pointerEvent = 'PointerEvent' in window ? 'pointerdown' : 'mousedown'
function pointer(event) {
  if (event.isTrusted) root.dataset.inputMethod = 'pointer'
}
function keyboard(event) {
  // Option-Tab is Safari's native shortcut for traversing every interactive control.
  if (!event.isTrusted || event.metaKey || event.ctrlKey || (event.altKey && event.key !== 'Tab')) return
  const text = event.target instanceof Element && event.target.closest('input:not([type=range],[type=checkbox],[type=radio]),textarea,[contenteditable=true]')
  if (event.key === 'Tab' || event.key === 'Escape' || (!text && ['ArrowDown','ArrowUp','ArrowLeft','ArrowRight','Home','End',' ','Enter'].includes(event.key))) root.dataset.inputMethod = 'keyboard'
}
function reset() { delete root.dataset.inputMethod }
window.addEventListener(pointerEvent, pointer, {capture:true, passive:true})
window.addEventListener('keydown', keyboard, true)
window.addEventListener('blur', reset)
if (!('PointerEvent' in window)) window.addEventListener('touchstart', pointer, {capture:true, passive:true})
if (import.meta.hot) import.meta.hot.dispose(() => {
  window.removeEventListener(pointerEvent, pointer, true)
  window.removeEventListener('touchstart', pointer, true)
  window.removeEventListener('keydown', keyboard, true)
  window.removeEventListener('blur', reset)
  reset()
})
