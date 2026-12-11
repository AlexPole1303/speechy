import assert from 'node:assert/strict'
import {mkdir, mkdtemp, rm, writeFile} from 'node:fs/promises'
import {join,resolve} from 'node:path'
import {tmpdir} from 'node:os'
import {chromium,devices,webkit} from 'playwright'
import {installedPhone} from './installed-phone.mjs'

const origin=new URL(process.argv[2]||'http://127.0.0.1:4217').origin
const output=resolve(process.argv[3]||'test-results/install-gate')
await mkdir(output,{recursive:true})
const phoneSize={width:393,height:852}
const ios={...devices['iPhone 13'],screen:phoneSize,viewport:phoneSize}
const android={...devices['Pixel 7'],screen:phoneSize,viewport:phoneSize}
const report={origin,scenarios:[],browsers:{}}
const attempts=(list,action)=>list.filter(value=>value===action).length

async function fixture(browser,device,{mode='browser',theme='light',motion='no-preference',service=false}={}) {
  const ctx=await browser.newContext({...device,locale:'ru-RU',colorScheme:theme==='dark'?'dark':'light',reducedMotion:motion,serviceWorkers:service?'allow':'block'})
  if(mode==='installed') await installedPhone(ctx)
  await ctx.addInitScript(({theme,mode})=>{
    localStorage.setItem('speechy-theme-v2',theme)
    const trace=window.installTest={copy:[],share:[],nativePrompts:[],mountedSchool:false,promptCalls:[],firstContent:null}
    if(mode==='fullscreen') {
      const match=window.matchMedia.bind(window)
      window.matchMedia=query=>query==='(display-mode: fullscreen)'?match('all'):match(query)
    }
    Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:async text=>{
      if(trace.copyFails) throw new DOMException('Denied','NotAllowedError')
      trace.copy.push(text)
    }}})
    Object.defineProperty(navigator,'canShare',{configurable:true,value:()=>true})
    Object.defineProperty(navigator,'share',{configurable:true,value:async data=>{trace.share.push(data)}})
    window.addEventListener('beforeinstallprompt',event=>trace.nativePrompts.push({trusted:event.isTrusted}))
    function inspect() {
      if(!document.body)return
      if(document.querySelector('#root .sp-auth,#root .sp-app,#root .pr-stage')) trace.mountedSchool=true
      if(!trace.firstContent&&document.querySelector('#sp-install-guide')) trace.firstContent={
        entry:document.documentElement.dataset.entry,
        visible:document.getElementById('sp-install-guide').getClientRects().length>0,
        rootVisible:!!document.getElementById('root')?.getClientRects().length,
      }
    }
    new MutationObserver(inspect).observe(document,{subtree:true,childList:true})
    window.installEvent=outcome=>{
      const event=new Event('beforeinstallprompt',{cancelable:true})
      event.userChoice=Promise.resolve({outcome})
      event.prompt=async()=>{trace.promptCalls.push(navigator.userActivation?.isActive??true)}
      window.dispatchEvent(event)
      return event.defaultPrevented
    }
  },{theme,mode})
  const calls=[],scripts=[],errors=[]
  await ctx.route('**/api/speechy', async r=>{
    const action=r.request().postDataJSON().action
    calls.push(action)
    const json=action==='state'?{user:null}:action==='telegram.return'?{approved:true}:{ok:true}
    await r.fulfill({json})
  })
  const page=await ctx.newPage()
  page.on('pageerror',error=>errors.push(error.message))
  page.on('request',req=>{if(req.resourceType()==='script')scripts.push(new URL(req.url()).pathname)})
  page.setDefaultTimeout(7500)
  return {ctx,page,calls,scripts,errors}
}
async function status(page) {
  return page.evaluate(()=>({
    device:document.documentElement.dataset.device,entry:document.documentElement.dataset.entry,
    tint:document.querySelector('meta[name=theme-color]').content,
    horizontalOverflow:document.documentElement.scrollWidth-document.documentElement.clientWidth,
    verticalOverflow:document.documentElement.scrollHeight-document.documentElement.clientHeight,
    remainingActions:[...document.querySelectorAll('#sp-install-guide :is(button,a)')].filter(n=>n.getClientRects().length).map(n=>n.textContent),
  }))
}
async function expectGuide(page) {
  await page.locator('#si-body[data-install-step]').waitFor()
  assert.equal(await page.locator('#sp-install-guide').getAttribute('lang'),'ru')
  const s=await status(page)
  assert.equal(s.device,'phone')
  assert.equal(s.entry,'install')
  assert.equal(s.horizontalOverflow,0)
  assert(s.verticalOverflow<=1)
  assert.equal(await page.locator('#sp-install-guide .si-owl:visible').count(),1)
  assert.equal(await page.locator('#si-body svg:visible').count(),1)
  assert.equal(await page.locator('#sp-install-guide :is(ol,ul,details,.si-brand,.si-invite)').count(),0)
  assert(s.remainingActions.length<=1)
  assert(!s.remainingActions.some(label=>/продолжить в браузере|войти в браузере|перейти к урокам/i.test(label)))
  return s
}
function noSchool(run) {
  assert.deepEqual(run.calls,[])
  const chunks=run.scripts.filter(path=>/\/(?:App(?:[-.])|Classroom(?:[-.])|Practice(?:[-.])|client-[\w-]+\.js|TelegramLogin[.-])/i.test(path))
  assert.deepEqual(chunks,[])
  assert.deepEqual(run.errors,[])
}
async function screenshot(page,name) {
  await page.locator('.si-owl').evaluate(image=>image.decode())
  await page.screenshot({path:join(output,name+'.png'),scale:'css'})
}

async function safari(browser) {
  const run=await fixture(browser,ios),{page,ctx}=run
  let release
  const pause=new Promise(done=>{release=done})
  // Force the application boot bundle to remain unavailable through the first visible frame.
  await ctx.route(/\/(?:assets\/index-[^/]+\.js|src\/main\.jsx)(?:\?|$)/,async r=>{await pause;await r.continue()})
  try {
    await page.goto(origin+'/school?join=ABC123#/handbook',{waitUntil:'commit'})
    const s=await expectGuide(page)
    assert.equal(s.tint,'#b99aef')
    assert.deepEqual(await page.evaluate(()=>installTest.firstContent),{entry:'install',visible:true,rootVisible:false})
    assert.equal(await page.locator('#si-body h1').innerText(),'Нажмите «Поделиться»')
    assert.equal(await page.locator('.si-detail').innerText(),'На экран «Домой» → Добавить')
    assert.equal(s.remainingActions.length,0)
    // WebKit can paint the surrounding copy before the external SVG sprite arrives.
    // Verify the visible glyph as well as the reference used to request it.
    await page.waitForFunction(()=>document.querySelector('#si-body use')?.getBBox().width>0)
    const symbols=await page.locator('#si-body use').evaluateAll(nodes=>nodes.map(n=>[n.getAttribute('href'),n.getBBox().width]))
    assert.equal(symbols.length,1)
    assert(symbols.every(([path,width])=>path==='/install-icons.svg#share'&&width>0))
    assert.equal(await page.locator('#sp-install-guide').innerText().then(text=>text.includes('ABC123')),false)
    const keep=await page.evaluate(()=>({url:window.SpeechyInstallDestination.shareHref(),manifest:document.querySelector('[data-speechy-manifest]').href}))
    assert.equal(new URL(keep.url).searchParams.get('join'),'ABC123')
    assert(new URL(keep.manifest).pathname.endsWith('/api/install-manifest'))
    release()
    await page.waitForLoadState('load')
    await screenshot(page,'iphone-safari-invite')
    assert.equal(await page.evaluate(()=>installTest.mountedSchool),false)
    await page.evaluate(()=>{location.hash='#/practice/writing'})
    await expectGuide(page)
    noSchool(run)
    report.scenarios.push({name:'iPhone Safari, delayed application chunk, invitation, direct lesson',...s,symbols,apis:run.calls,schoolChunks:0})
  } finally {release();await ctx.close()}
}
async function androidPrompt(browser) {
  const run=await fixture(browser,android,{theme:'dark',motion:'reduce'}),{page,ctx}=run
  try {
    await page.goto(origin+'/#/profile')
    const s=await expectGuide(page)
    assert.equal(s.tint,'#40314e')
    const action=page.getByRole('button',{name:'Установить Speechy'})
    assert.equal(await action.isVisible(),false)
    await screenshot(page,'android-menu-dark')
    assert.equal(await page.evaluate(()=>installEvent('dismissed')),true)
    await action.waitFor()
    await screenshot(page,'android-install-available')
    await action.tap()
    assert.equal(await action.isVisible(),false)
    assert.equal(await page.locator('#si-body').getAttribute('data-install-step'),'menu')
    assert.equal(await page.locator('#si-body h1').innerText(),'Откройте меню браузера')
    await page.evaluate(()=>installEvent('accepted'))
    assert.equal(await action.evaluate(n=>getComputedStyle(n).transitionDuration),'0s')
    await action.tap()
    await page.evaluate(()=>window.dispatchEvent(new Event('appinstalled')))
    assert((await page.locator('#si-body h1').innerText()).includes('главного экрана'))
    assert.deepEqual(await page.evaluate(()=>installTest.promptCalls),[true,true])
    assert.equal(await page.evaluate(()=>document.documentElement.dataset.entry),'install')
    noSchool(run)
    report.scenarios.push({name:'Android browser, deferred native prompt interface, dismiss/accept/appinstalled',...s,promptSource:'test events; actual tap and user activation',uses:2,apis:run.calls})
  } finally {await ctx.close()}
}
async function embedded(browser,platform) {
  const base=platform==='ios'?ios:android
  const agent=platform==='ios'?'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Telegram':
    'Mozilla/5.0 (Linux; Android 15; Pixel; wv) AppleWebKit/537.36 Version/4.0 Chrome/134.0.0.0 Mobile Safari/537.36'
  const run=await fixture(browser,{...base,userAgent:agent,screen:{width:320,height:680},viewport:{width:320,height:680}}),{page,ctx}=run
  try {
    await page.goto(origin+'/?telegram=1#tgWebAppData=test-not-a-credential')
    const s=await expectGuide(page)
    assert((await page.locator('#si-body h1').innerText()).includes(platform==='ios'?'Safari':'Chrome'))
    if(platform==='ios') await screenshot(page,'embedded-iphone')
    await page.getByRole('button',{name:'Скопировать ссылку'}).tap()
    assert.deepEqual(await page.evaluate(()=>[installTest.copy,installTest.share]),[[origin+'/school'],[]])
    await page.goto(origin+'/school?join=ABC123')
    await expectGuide(page)
    await page.evaluate(()=>installTest.copyFails=true)
    await page.getByRole('button',{name:'Скопировать ссылку'}).tap()
    const field=page.getByRole('textbox',{name:'Адрес Speechy для копирования'})
    assert.equal(await field.inputValue(),origin+'/school?join=ABC123')
    assert.equal(await field.evaluate(n=>n===document.activeElement&&n.selectionStart===0&&n.selectionEnd===n.value.length),true)
    assert((await field.evaluate(n=>parseFloat(getComputedStyle(n).fontSize)))>=16)
    if(platform==='ios') {
      await page.goto(origin+'/404.html')
      await expectGuide(page)
      assert.equal(await page.locator('.sp-not-found').isVisible(),false)
    }
    assert.equal(run.scripts.some(path=>path.includes('telegram-web-app')),false)
    noSchool(run)
    report.scenarios.push({name:platform+' embedded phone, 320px, safe external link and native-field copy fallback',...s,apis:run.calls})
  } finally {await ctx.close()}
}
async function otherIos(browser) {
  const run=await fixture(browser,{...ios,userAgent:ios.userAgent.replace(/Version\/[^ ]+/,'CriOS/135.0.0.0')}),{page,ctx}=run
  try {
    await page.goto(origin+'/')
    await expectGuide(page)
    assert.equal(await page.locator('#si-body h1').innerText(),'Нажмите «Поделиться»')
    assert.equal(await page.locator('#si-body :is(a,button)').count(),0)
    assert.equal(await page.evaluate(()=>installTest.share.length),0)
    noSchool(run)
    report.scenarios.push({name:'iOS third-party browser toolbar Share instructions',apis:run.calls})
  } finally {await ctx.close()}
}
async function earlyPrompt(browser) {
  const run=await fixture(browser,android,{theme:'system'}),{ctx,page}=run
  let release
  const paused=new Promise(done=>{release=done})
  await ctx.route('**/install-guide.js',async route=>{await paused;await route.continue()})
  try {
    await page.goto(origin+'/',{waitUntil:'commit'})
    await page.waitForFunction(()=>window.SpeechyInstallPrompt && document.getElementById('si-body'))
    assert.equal(await page.locator('#si-body h1').innerText(),'Добавьте Speechy на главный экран')
    assert.equal(await page.evaluate(()=>installEvent('dismissed')),true)
    release()
    await page.waitForLoadState('load')
    await expectGuide(page)
    await page.getByRole('button',{name:'Установить Speechy'}).waitFor()
    await page.emulateMedia({colorScheme:'dark'})
    await page.waitForFunction(()=>document.querySelector('meta[name=theme-color]').content==='#40314e')
    // A real DOM fullscreen in an ordinary tab must keep the install guide in place.
    await page.locator('.si-owl').evaluate(node=>node.addEventListener('click',()=>document.documentElement.requestFullscreen(),{once:true}))
    await page.locator('.si-owl').tap()
    await page.waitForFunction(()=>Boolean(document.fullscreenElement))
    assert.equal((await status(page)).entry,'install')
    await page.evaluate(()=>document.exitFullscreen())
    await page.emulateMedia({colorScheme:'light'})
    await page.waitForFunction(()=>document.querySelector('meta[name=theme-color]').content==='#b99aef')
    noSchool(run)
    report.scenarios.push({name:'early deferred prompt, system theme changes and actual ordinary-tab DOM fullscreen',apis:run.calls})
  } finally {release();await ctx.close()}
}
async function installedEntry(browser,engine,mode) {
  const run=await fixture(browser,engine==='chrome'?android:ios,{mode}),{page,ctx}=run
  try {
    await page.goto(origin+'/#/login')
    await page.locator('.sp-auth').waitFor()
    assert.equal(await page.locator('#sp-install-guide').isVisible(),false)
    const s=await status(page)
    assert.equal(s.entry,'app')
    assert.equal(attempts(run.calls,'state'),1)
    assert.deepEqual(run.errors,[])
    report.scenarios.push({name:engine+' '+mode+' opens school',device:s.device,entry:s.entry,apis:run.calls})
  } finally {await ctx.close()}
}
async function telegram(browser) {
  const run=await fixture(browser,ios),{page,ctx}=run
  try {
    const challenge='a'.repeat(24),receipt='b'.repeat(43)
    await page.goto(origin+'/?telegram_return=1#'+challenge+'.'+receipt)
    await expectGuide(page)
    assert.deepEqual(run.calls,['telegram.return'])
    assert.equal(run.scripts.some(path=>/\/App[-.]/.test(path)),false)
    assert.equal(await page.evaluate(()=>new URL(location.href).searchParams.has('telegram_return')),false)
    assert.deepEqual(run.errors,[])
    report.scenarios.push({name:'isolated test Telegram receipt, confirmed callback returns to installer',apis:run.calls})
  } finally {await ctx.close()}
}
async function deviceChanges(browser) {
  const desktop=await fixture(browser,{viewport:{width:1024,height:810}})
  try {
    await desktop.page.goto(origin+'/#/login');await desktop.page.locator('.sp-auth').waitFor()
    await desktop.page.setViewportSize({width:390,height:700})
    assert.equal((await status(desktop.page)).device,'desktop')
    assert.equal((await status(desktop.page)).entry,'app')
  } finally {await desktop.ctx.close()}
  const fold=await fixture(browser,android)
  try {
    await fold.page.goto(origin+'/#/login')
    await expectGuide(fold.page)
    assert.deepEqual(fold.calls,[])
    await fold.page.setViewportSize({width:744,height:912})
    await fold.page.locator('.sp-auth').waitFor()
    assert.equal((await status(fold.page)).device,'tablet')
    assert.equal((await status(fold.page)).entry,'app')
    await fold.page.setViewportSize(phoneSize)
    await expectGuide(fold.page)
    assert.equal(await fold.page.locator('#root .sp-auth').count(),0)
    assert.deepEqual(fold.calls,['state'])
    assert.deepEqual(fold.errors,[])
    report.scenarios.push({name:'desktop resize and Android unfold/refold',desktop:'desktop at 390',fold:'phone -> tablet at 744 -> phone',apisOnTablet:fold.calls})
  } finally {await fold.ctx.close()}
}
async function realChrome() {
  // Incognito profiles disable installation even for a valid manifest. Use an empty disposable Chrome profile.
  const dir=await mkdtemp(join(tmpdir(),'speechy-pwa-test-'))
  const ctx=await chromium.launchPersistentContext(dir,{channel:'chrome',headless:true,...android})
  try {
    const calls=[]
    await ctx.route('**/api/speechy',r=>{calls.push(r.request().postDataJSON().action);return r.fulfill({json:{user:null}})})
    await ctx.addInitScript(()=>{
      window.realPrompts=[]
      window.realPromptCalls=[]
      window.addEventListener('beforeinstallprompt',event=>{
        realPrompts.push(event.isTrusted)
        const prompt=event.prompt.bind(event)
        event.prompt=(...args)=>{
          realPromptCalls.push({trustedEvent:event.isTrusted,userActivation:navigator.userActivation.isActive})
          return prompt(...args)
        }
      })
    })
    const page=ctx.pages()[0]||await ctx.newPage()
    await page.goto(origin+'/')
    await expectGuide(page)
    await page.evaluate(()=>navigator.serviceWorker.ready)
    const cdp=await ctx.newCDPSession(page)
    const manifest=await cdp.send('Page.getAppManifest')
    const info=await cdp.send('Page.getInstallabilityErrors')
    const parsed=JSON.parse(manifest.data)
    assert.equal(new URL(manifest.url).pathname,'/manifest-phone.webmanifest')
    assert.equal(parsed.id,'/')
    assert.equal(parsed.orientation,'portrait')
    assert.deepEqual(info.installabilityErrors,[])
    await page.locator('.si-owl').tap()
    await page.waitForFunction(()=>window.realPrompts.includes(true),null,{timeout:35000})
    await page.getByRole('button',{name:'Установить Speechy'}).waitFor()
    await screenshot(page,'android-native-prompt')
    await page.getByRole('button',{name:'Установить Speechy'}).tap()
    await page.waitForFunction(()=>window.realPromptCalls.length===1)
    const callsToPrompt=await page.evaluate(()=>window.realPromptCalls)
    assert.deepEqual(callsToPrompt,[{trustedEvent:true,userActivation:true}])
    const registrations=await page.evaluate(async ()=>(await navigator.serviceWorker.getRegistrations()).map(reg=>({scope:reg.scope,active:reg.active?.state})))
    assert.equal(registrations[0]?.active,'activated')
    assert.deepEqual(calls,[])
    report.scenarios.push({name:'Chromium native installability inspection',manifest:new URL(manifest.url).pathname,errors:info.installabilityErrors,
      serviceWorkers:registrations,trustedPromptObserved:true,callsToPrompt})
  } finally {await ctx.close();await rm(dir,{recursive:true,force:true})}
}

const chrome=await chromium.launch({channel:'chrome'}), safariEngine=await webkit.launch()
try {
  report.browsers={Chrome:chrome.version(),WebKit:safariEngine.version()}
  for(const [name,fn] of [
    ['Safari instructions',()=>safari(safariEngine)],['Android browser',()=>androidPrompt(chrome)],
    ['iOS Telegram web view',()=>embedded(safariEngine,'ios')],['Android embedded view',()=>embedded(chrome,'android')],
    ['iOS other browser',()=>otherIos(safariEngine)],['early prompt and DOM fullscreen',()=>earlyPrompt(chrome)],['Chrome standalone',()=>installedEntry(chrome,'chrome','installed')],
    ['WebKit standalone',()=>installedEntry(safariEngine,'webkit','installed')],['Fullscreen installed mode',()=>installedEntry(chrome,'chrome','fullscreen')],
    ['Telegram callback',()=>telegram(safariEngine)],['device changes',()=>deviceChanges(chrome)],['native Chrome',realChrome],
  ]) {await fn();console.log(name+' passed')}
} finally {
  await writeFile(join(output,'measurements.json'),JSON.stringify(report,null,2))
  await Promise.all([chrome.close(),safariEngine.close()])
}
