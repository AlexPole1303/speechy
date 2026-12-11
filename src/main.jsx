let mounted
let activeEntry
let viewportReady = false

async function showEntry() {
  const entry = document.documentElement.dataset.entry
  if (activeEntry === entry) return
  activeEntry = entry
  mounted?.unmount()
  mounted = null
  if (!['app','telegram-return','telegram-auth'].includes(entry)) return

  try {
    const component = entry === 'telegram-auth' ? import('./TelegramMiniAuth.jsx').then(module=>module.default)
      : entry === 'telegram-return' ? import('./TelegramLogin.jsx').then(module => module.TelegramReturn)
      : import('./App.jsx').then(module => module.default)
    const [{createElement}, {createRoot}, {handleIphoneViewport}, Screen] = await Promise.all([
      import('react'), import('react-dom/client'), import('./iphone-viewport.js'), component,
      import('./locale.js'), import('./base.css'), import('./iphone.css'),
    ])
    if (activeEntry !== entry || mounted) return
    if (!viewportReady) { handleIphoneViewport(); viewportReady = true }
    mounted = createRoot(document.getElementById('root'))
    mounted.render(createElement(Screen))
  } catch {
    if (activeEntry !== entry) return
    const node = document.createElement('main')
    node.className = 'sp-boot-screen'
    const retry = document.createElement('button')
    retry.type = 'button'
    retry.textContent = document.documentElement.lang === 'en' ? 'Try loading Speechy again' : 'Загрузить Speechy ещё раз'
    retry.addEventListener('click', () => location.reload())
    node.append(retry)
    document.getElementById('root').replaceChildren(node)
  }
}

if ('serviceWorker' in navigator) {
  const register = () => navigator.serviceWorker.register('/sw.js').catch(() => {})
  if (document.readyState === 'complete') register()
  else window.addEventListener('load', register, {once:true})
}
window.addEventListener('speechy-entry-change', showEntry)
void showEntry()
