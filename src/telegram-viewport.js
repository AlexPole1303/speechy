import './telegram-viewport.css'

// Bound only after the backend has accepted this Telegram launch.
let bound = false
export function startTelegramViewport() {
  if (bound) return
  const app = window.Telegram?.WebApp
  if (!app) { window.addEventListener('speechy-telegram-ready', startTelegramViewport, {once:true}); return }
  bound = true
  const root=document.documentElement, meta=document.querySelector('meta[name=theme-color]')
  const version=number=>Boolean(app.isVersionAtLeast?.(number))
  const sides=['top','right','bottom','left']
  let receivedContent=false,frame=0,lastTint='',portraitRequested=false
  const safe=fn=>{try {fn()} catch { /* Older clients may expose a method they cannot execute. */ }}
  function lockPortraitPhone() {
    if (portraitRequested || app.isOrientationLocked || root.dataset.device!=='phone' ||
        root.hasAttribute('data-phone-landscape') || !version('8.0') || typeof app.lockOrientation!=='function') return
    // Telegram locks the orientation currently in use. A horizontal phone must
    // remain free to turn upright, including when its keyboard shrinks the viewport.
    const type=screen.orientation?.type
    const upright=type?type.startsWith('portrait'):typeof window.orientation==='number'?
      Math.abs(window.orientation)%180===0:screen.height>screen.width
    if(upright){portraitRequested=true;safe(()=>app.lockOrientation())}
  }
  function geometry() {
    for (const side of sides) {
      const read=value=>Number.isFinite(value)?Math.max(0,value):0
      const system=read(app.safeAreaInset?.[side])
      let content=read(app.contentSafeAreaInset?.[side])
      // Some mobile clients deliver the control-row metrics just after fullscreenChanged.
      if (side==='top' && !content && !receivedContent && app.isFullscreen && root.dataset.device==='phone') content=40
      root.style.setProperty('--sp-tg-safe-'+side,system+'px')
      root.style.setProperty('--sp-tg-content-'+side,content+'px')
    }
    if (Number.isFinite(app.viewportStableHeight) && app.viewportStableHeight>0) root.style.setProperty('--sp-tg-height',app.viewportStableHeight+'px')
    lockPortraitPhone()
  }
  function tint() {
    const raw=meta?.content||'', short=/^#([a-f\d])([a-f\d])([a-f\d])$/i.exec(raw)
    const color=(short?'#'+short.slice(1).map(s=>s+s).join(''):raw).toLowerCase()
    if (color===lastTint||!/^#[\da-f]{6}$/.test(color)) return
    lastTint=color
    if(version('6.1')){
      safe(()=>app.setHeaderColor(version('6.9')?color:'bg_color'))
      safe(()=>app.setBackgroundColor(color))
    }
  }
  function refresh() {
    geometry();tint()
    if(!frame)frame=requestAnimationFrame(()=>{frame=0;geometry();tint()})
  }
  app.onEvent?.('contentSafeAreaChanged',()=>{receivedContent=true;refresh()})
  for(const event of ['safeAreaChanged','fullscreenChanged','fullscreenFailed','viewportChanged','themeChanged']) app.onEvent?.(event,refresh)
  window.addEventListener('pageshow',refresh)
  window.addEventListener('resize',refresh,{passive:true})
  window.addEventListener('orientationchange',refresh)
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)refresh()})
  if(meta)new MutationObserver(tint).observe(meta,{attributes:true,attributeFilter:['content']})
  safe(()=>app.ready());safe(()=>app.expand())
  // Keep the user's choice if they leave fullscreen, including when restoring this webview.
  const launch=new URLSearchParams(app.initData||'').get('hash')?.slice(0,20)
  let attempted=false
  try {attempted=Boolean(launch&&sessionStorage.getItem('speechy.telegram.fullscreen.v1')===launch)} catch {}
  if (!attempted && !app.isFullscreen && version('8.0') && typeof app.requestFullscreen==='function') {
    if (launch)try {sessionStorage.setItem('speechy.telegram.fullscreen.v1',launch)} catch {}
    safe(()=>app.requestFullscreen())
  }
  refresh()
}
