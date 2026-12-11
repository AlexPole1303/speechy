// Display the next action the phone's browser can actually perform. The course stays unmounted.
(() => {
  const page = document.getElementById('sp-install-guide')
  if (!page) return
  const root = document.documentElement
  const body = page.querySelector('#si-body')
  const live = page.querySelector('#si-live')
  const prompt = window.SpeechyInstallPrompt
  const ua = navigator.userAgent
  const ios = /iPhone|iPad|iPod/i.test(ua) || (/Macintosh/i.test(ua) && navigator.maxTouchPoints > 1)
  const iosWebView = ios && !/Safari\/|CriOS|FxiOS|EdgiOS|OPiOS/i.test(ua)
  const embedded = iosWebView || /Telegram|FBAN|FBAV|Instagram|MicroMessenger|Line\/|GSA\/|TikTok|; wv\)/i.test(ua) ||
    typeof window.TelegramWebviewProxy?.postEvent === 'function'
  const browser = ios ? 'Safari' : 'Chrome'
  let active = ''
  let accepted = false
  let prompting = false

  function element(tag, className, value) {
    const node = document.createElement(tag)
    if (className) node.className = className
    if (value) node.textContent = value
    return node
  }
  function icon(name) {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
    const use = document.createElementNS(svg.namespaceURI, 'use')
    svg.setAttribute('aria-hidden','true')
    svg.setAttribute('focusable','false')
    svg.setAttribute('viewBox','0 0 24 24')
    use.setAttribute('href','/install-icons.svg#'+name)
    svg.append(use)
    return svg
  }
  function instruction(symbol,title,detail) {
    const glyph = element('span','si-glyph')
    glyph.append(icon(symbol))
    const nodes = [glyph,element('h1','',title)]
    if (detail) nodes.push(element('p','si-detail',detail))
    return nodes
  }
  function control(label,click,symbol) {
    const button = element('button','si-action')
    button.type = 'button'
    if (symbol) button.append(icon(symbol))
    button.append(element('span','',label))
    button.addEventListener('click',click)
    return button
  }
  function browserLink(label,address) {
    const link = element('a','si-action',label)
    link.href = address
    link.target = '_blank'
    link.rel = 'noopener noreferrer'
    link.addEventListener('click',event => {
      const app = window.Telegram?.WebApp
      if (typeof app?.openLink === 'function') {
        try { app.openLink(link.href); event.preventDefault() } catch { /* The same-origin link still works. */ }
      }
    })
    return link
  }
  const address = () => window.SpeechyInstallDestination?.shareHref() || new URL('/',location.origin).href
  async function copy(event) {
    const button = event.currentTarget
    const text = address()
    try {
      await navigator.clipboard.writeText(text)
      button.querySelector('span').textContent = 'Ссылка скопирована'
      live.textContent = 'Ссылка скопирована'
    } catch {
      const field = element('input','si-copy-field')
      field.readOnly = true
      field.value = text
      field.setAttribute('aria-label','Адрес Speechy для копирования')
      button.replaceWith(field)
      field.focus({preventScroll:true})
      field.select()
      live.textContent = 'Удерживайте выделенный адрес и выберите «Скопировать».'
    }
  }
  async function install() {
    const event = prompt.pending
    if (!event) return
    prompt.pending = null
    prompting = true
    // Invoke the captured browser method during the actual user gesture.
    let response
    try {
      response = event.prompt()
      render(true)
      await response
      accepted = (await event.userChoice)?.outcome === 'accepted'
    } catch { accepted = false }
    prompting = false
    render(true)
  }
  function render(focus = false) {
    if (root.dataset.entry !== 'install') return
    const mode = prompt.completed || accepted ? 'added' : prompting ? 'prompting' : embedded ? 'external' :
      !ios && prompt.pending ? 'native' : ios ? 'safari' : 'menu'
    if (active === mode) return
    active = mode
    body.dataset.installStep = mode
    let nodes
    if (mode === 'added') {
      nodes = instruction('home','Откройте Speechy с главного экрана')
    } else if (mode === 'prompting') {
      nodes = instruction('install','Подтвердите установку в браузере')
    } else if (mode === 'external') {
      nodes = instruction('external','Откройте ссылку в '+browser)
      const dedicated = typeof window.Telegram?.WebApp?.openLink === 'function'
      nodes.push(dedicated ? browserLink('Открыть в браузере',address()) : control('Скопировать ссылку',copy))
    } else if (mode === 'native') {
      nodes = [control('Установить Speechy',install,'install')]
    } else if (mode === 'safari') {
      nodes = instruction('share','Нажмите «Поделиться»','На экран «Домой» → Добавить')
    } else {
      nodes = instruction('menu','Откройте меню браузера','Установить и создать ярлык → Установить')
    }
    body.replaceChildren(...nodes)
    if (focus === true) {
      body.focus({preventScroll:true})
      live.textContent = body.textContent
    }
  }
  const system = matchMedia('(prefers-color-scheme: dark)')
  function refreshTheme() {
    if (root.dataset.entry !== 'install') return
    try {
      const saved = localStorage.getItem('speechy-theme-v2') || localStorage.getItem('speechy-theme')
      root.dataset.theme = (saved === 'system' ? system.matches : saved === 'dark') ? 'dark' : 'light'
      const meta = document.querySelector('meta[name=theme-color]')
      const color = getComputedStyle(root).getPropertyValue('--sp-status-color').trim()
      if (meta && color) meta.content = color
    } catch { /* Keep the initial palette while local preferences are unavailable. */ }
  }
  body.tabIndex = -1
  if (system.addEventListener) system.addEventListener('change',refreshTheme)
  else system.addListener(refreshTheme)
  window.addEventListener('storage',event => {
    if (event.key === null || event.key === 'speechy-theme-v2' || event.key === 'speechy-theme') refreshTheme()
  })
  window.addEventListener('speechy-entry-change',render)
  window.addEventListener('speechy-install-target-change',()=>{
    if (active === 'external') active = ''
    render()
  })
  window.addEventListener('speechy-install-prompt',render)
  window.addEventListener('speechy-installed',()=>render(true))
  render()
})()
