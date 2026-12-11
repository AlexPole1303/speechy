import { useLayoutEffect } from 'react'

// Safari can own the pixels outside the viewport. Its single-color tint follows the
// edge of the page and the native dialog scrim, which the page cannot paint there.
export function useStatusSurface(page) {
  useLayoutEffect(() => {
    const root = document.documentElement
    const meta = document.querySelector('meta[name=theme-color]')
    const mobile = matchMedia('(max-width: 700px)')
    const contrast = matchMedia('(prefers-contrast: more)')
    let frame = 0, animateUntil = 0, paint
    const dialogs = new Set(document.querySelectorAll('dialog[open]'))

    function surface() {
      if (page !== 'practice') return page
      return document.querySelector('.pr-stage:not(.pr-skill-stage)') ? 'exercise' : 'plain'
    }
    function sync() {
      if (root.dataset.entry === 'install') return
      const current = surface()
      if (root.dataset.surface !== current) root.dataset.surface = current
      let color = getComputedStyle(root).getPropertyValue('--sp-status-color').trim()
      const masked = dialogs.size && root.dataset.device === 'phone' && !root.hasAttribute('data-phone-landscape')
      if (masked && color) {
        paint ||= document.createElement('canvas').getContext('2d', {willReadFrequently:true})
        if (paint) {
          paint.globalAlpha = 1
          paint.fillStyle = color
          paint.fillRect(0,0,1,1)
          for (const dialog of dialogs) {
            const backdrop = getComputedStyle(dialog, '::backdrop')
            paint.globalAlpha = Number(backdrop.opacity)
            paint.fillStyle = backdrop.backgroundColor
            paint.fillRect(0,0,1,1)
          }
          color = '#' + [...paint.getImageData(0,0,1,1).data].slice(0,3).map(v=>v.toString(16).padStart(2,'0')).join('')
          if (root.style.getPropertyValue('--sp-modal-tint') !== color) root.style.setProperty('--sp-modal-tint',color)
          root.toggleAttribute('data-modal-tint',true)
        }
      } else if (root.hasAttribute('data-modal-tint')) {
        root.removeAttribute('data-modal-tint')
        root.style.removeProperty('--sp-modal-tint')
      }
      if (color && meta && meta.content !== color) meta.content = color
    }
    function tick() {
      frame = 0
      sync()
      if (dialogs.size && performance.now() < animateUntil) frame = requestAnimationFrame(tick)
    }
    function refresh() {
      sync()
      if (!frame) frame = requestAnimationFrame(tick)
    }
    function stylesheetLoaded(event) {
      if (event.target instanceof HTMLLinkElement && event.target.relList.contains('stylesheet')) refresh()
    }
    const theme = new MutationObserver(refresh)
    theme.observe(root, {attributes:true, attributeFilter:['data-theme','data-device','data-phone-landscape']})
    const modals = new MutationObserver(records => {
      let changed = false
      for (const record of records) {
        const dialog = record.target
        if (record.attributeName !== 'open' || !(dialog instanceof HTMLDialogElement)) continue
        changed = true
        dialogs.delete(dialog)
        if (dialog.open && dialog.isConnected) dialogs.add(dialog)
      }
      for (const dialog of dialogs) {
        if (!dialog.isConnected) { dialogs.delete(dialog); changed = true }
      }
      if (!changed) return
      // Only sample frames of an opening scrim. No timer runs on settled pages.
      animateUntil = performance.now() + (matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 175)
      refresh()
    })
    modals.observe(document.body, {subtree:true, childList:true, attributes:true, attributeFilter:['open']})
    const sections = page === 'practice' ? new MutationObserver(() => {
      if (root.dataset.surface !== surface()) refresh()
    }) : null
    if (sections) sections.observe(document.getElementById('root'), {childList:true, subtree:true, attributes:true, attributeFilter:['class']})
    document.addEventListener('load', stylesheetLoaded, true)
    window.addEventListener('pageshow', refresh)
    window.addEventListener('speechy-status-sync', refresh)
    mobile.addEventListener('change', refresh)
    contrast.addEventListener('change', refresh)
    refresh()
    return () => {
      cancelAnimationFrame(frame)
      sections?.disconnect()
      theme.disconnect()
      modals.disconnect()
      document.removeEventListener('load', stylesheetLoaded, true)
      window.removeEventListener('pageshow', refresh)
      window.removeEventListener('speechy-status-sync', refresh)
      mobile.removeEventListener('change', refresh)
      contrast.removeEventListener('change', refresh)
    }
  }, [page])
}
