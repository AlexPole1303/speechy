// Playwright creates ordinary windows even with an iPhone or Pixel device descriptor.
// In a dedicated installed-app fixture, expose the platform signals before the first
// document script. Use a separate, unmodified context for Safari, Telegram or a tablet.
export async function installedPhone(context, enabled = true) {
  if (!enabled) return
  await context.addInitScript(() => {
    const nativeMatch = window.matchMedia.bind(window)
    if (nativeMatch('(display-mode: standalone)').matches) return
    // On iOS the nonstandard flag is also present in a browser tab, where it is false.
    if ('standalone' in navigator && /iPhone|iPod/i.test(navigator.userAgent)) {
      Object.defineProperty(navigator, 'standalone', {configurable:true, value:true})
    }
    // Preserve native matching (including compound queries), change events and listener
    // methods for orientation, theme, reduced motion, etc. No app state or DOM is set.
    const display = /\(\s*display-mode\s*:\s*([a-z-]+)\s*\)/gi
    window.matchMedia = query => {
      const source = String(query)
      const resolved = source.replace(display, (_, mode) =>
        mode.toLowerCase() === 'standalone' ? '(min-width: 0px)' : '(max-width: -1px)')
      const list = nativeMatch(resolved)
      if (source !== resolved) Object.defineProperty(list, 'media', {configurable:true, value:source})
      return list
    }
  })
}

export async function installedContext(browser, options) {
  const context = await browser.newContext(options)
  const phone = options.isMobile === true && /iPhone|iPod|Android.*Mobile/i.test(options.userAgent || '')
  await installedPhone(context, phone)
  return context
}
