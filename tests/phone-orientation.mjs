import assert from 'node:assert/strict'
import {mkdir, readFile, writeFile} from 'node:fs/promises'
import {join, resolve} from 'node:path'
import {chromium, devices, webkit} from 'playwright'

// Production frontend, deterministic in-memory school data. No camera, microphone or account is required.
const origin = new URL(process.argv[2] || 'http://127.0.0.1:4217').origin
const output = resolve(process.argv[3] || 'test-results/phone-orientation')
await mkdir(output, {recursive:true})
const portrait = {width:393, height:852}
const landscape = {width:852, height:393}
const keyboard = {width:393, height:264}
const guide = '#sp-phone-portrait'
const photo = {name:'test-page.png', mimeType:'image/png', buffer:await readFile(new URL('../public/icon-192.png', import.meta.url))}
const result = {origin, engines:{}, runs:[]}
const route = {student:'#/practice/writing', teacher:'#/classroom'}

function school(role, theme, language) {
  const calls = []
  const user = {id:'orientation-test', username:'test', name:'Аня', role, level:'A2', goal:1, sound:false}
  const item = {id:'write', type:'composition', prompt:'Tell a friend what you are going to do.', writingGoal:{minWords:3, maxSentences:1}}
  let attempt = {id:'orientation-writing', kind:'writing', title:'Тренировка', level:'A2', position:0, answers:[], score:0, showAnswers:true, finished:false, total:1, items:[item]}
  return {calls, respond(body) {
    calls.push(body)
    if (body.action === 'state') return {user, stats:{today:'2026-12-10', streak:0, total:0, days:[], completedToday:0, xp:0, skillRatings:{}},
      assignments:[], classes:[], favorites:[], dictionary:[], preferences:{theme,language}}
    if (body.action === 'practice.start') return {attempt}
    if (body.action === 'practice.answer') {
      attempt = {...attempt, answers:[{index:0, itemId:'write', answer:body.answer, correct:true}], position:1, score:1}
      return {attempt, correct:true, expected:body.answer, explanation:'Верно.', method:'form'}
    }
    return {ok:true}
  }}
}

async function setup(browser, profile, options = {}) {
  const {role = 'student', theme = 'light', language = 'ru', lockMode = 'tab', reduced = false, legacy = false} = options
  const context = await browser.newContext({...profile, locale:language, colorScheme:theme, reducedMotion:reduced?'reduce':'no-preference', serviceWorkers:'block'})
  const db = school(role, theme, language)
  await context.route('**/api/speechy', r => r.fulfill({json:db.respond(r.request().postDataJSON())}))
  await context.addInitScript(({theme, language, lockMode, legacy}) => {
    localStorage.setItem('speechy-theme-v2', theme)
    localStorage.setItem('speechy-ui-language', language)
    window.__orient = {locks:[], fullscreen:0, opened:0}
    const log = window.__orient
    const fullscreen = Element.prototype.requestFullscreen
    Element.prototype.requestFullscreen = function(...args) {
      log.fullscreen++
      return fullscreen?.apply(this,args)
    }
    new MutationObserver(records => {
      for (const record of records) {
        if (record.target.id === 'sp-phone-portrait' && record.oldValue === null && record.target.hasAttribute('open')) log.opened++
      }
    }).observe(document, {subtree:true, attributes:true, attributeOldValue:true, attributeFilter:['open']})
    if (lockMode !== 'tab') {
      if (lockMode === 'denied') {
        Object.defineProperty(navigator, 'standalone', {configurable:true, value:true})
      } else {
        const media = window.matchMedia.bind(window)
        window.matchMedia = query => query === '(display-mode: standalone)' ? media('all') : media(query)
      }
    }
    const o = screen.orientation
    const nativeLock = o?.lock?.bind(o)
    if (o && (lockMode !== 'native' || nativeLock)) Object.defineProperty(o, 'lock', {configurable:true, value:async value => {
      log.locks.push(value)
      if (lockMode === 'native') {
        try { const response=await nativeLock(value); log.nativeResult='resolved'; return response }
        catch(error) { log.nativeResult=error.name; throw error }
      }
      if (lockMode === 'denied') throw new DOMException('Unavailable without fullscreen','NotSupportedError')
      if (lockMode === 'gesture' && log.locks.length === 1) throw new DOMException('A gesture is required','NotAllowedError')
    }})
    if (legacy) Object.defineProperty(screen, 'orientation', {configurable:true, value:undefined})
  }, {theme, language, lockMode, legacy})
  const page = await context.newPage()
  const errors = []
  page.on('pageerror', e => errors.push(e.message))
  page.setDefaultTimeout(7500)
  return {context, page, db, errors}
}

async function phoneViewport(context, page, engine) {
  const cdp = engine === 'chrome' ? await context.newCDPSession(page) : null
  return async (size, physical = size) => {
    // Keep Playwright's viewport in step with physical turns, including when it captures a screenshot.
    // A Chrome keyboard resize needs only CDP; changing its screen there would introduce a fake turn.
    if (!cdp || size === physical) await page.setViewportSize(size)
    if (!cdp) return
    const sideways = physical.width > physical.height
    await cdp.send('Emulation.setDeviceMetricsOverride', {
      ...size, deviceScaleFactor:2, mobile:true, screenWidth:physical.width, screenHeight:physical.height,
      screenOrientation:{type:sideways?'landscapePrimary':'portraitPrimary', angle:sideways?90:0},
    })
  }
}
async function twoFrames(page) { await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))) }
async function manifest(page) {
  await page.waitForFunction(() => document.querySelector('[data-speechy-manifest]')?.getAttribute('href'))
  return page.evaluate(async () => {
    const link = document.querySelector('link[rel=manifest]')
    return {file:new URL(link.href).pathname, ...(await (await fetch(link.href)).json())}
  })
}
async function overlay(page, visible, theme = 'light', language = 'ru', reduce = false) {
  const panel = page.locator(guide)
  await panel.waitFor({state:visible?'visible':'hidden'})
  if (!visible) return
  await page.waitForFunction(id => document.elementFromPoint(innerWidth/2,innerHeight/2)?.closest('dialog')?.id === id, guide.slice(1))
  const state = await panel.evaluate(node => {
    const rect=node.getBoundingClientRect()
    return {left:rect.left, top:rect.top, width:rect.width, height:rect.height, viewport:[innerWidth,innerHeight],
      color:getComputedStyle(node).backgroundColor, meta:document.querySelector('meta[name=theme-color]').content,
      label:node.querySelector('h1').innerText.trim(), modal:node.matches(':modal'),
      animation:getComputedStyle(node.firstElementChild).animationName, scale:visualViewport.scale}
  })
  assert.equal(state.modal,true)
  assert.equal(state.label,language==='en'?'Turn your phone upright':'Поверните телефон вертикально')
  assert.equal(state.color,theme==='dark'?'rgb(27, 24, 30)':'rgb(255, 255, 255)')
  assert.equal(state.meta.toLowerCase(),theme==='dark'?'#1b181e':'#fff')
  assert.equal(state.left,0)
  assert.equal(state.top,0)
  assert(state.width >= state.viewport[0]-1 && state.height >= state.viewport[1]-1,JSON.stringify(state))
  assert.equal(state.scale,1)
  assert.equal(state.animation,reduce?'none':'sp-phone-turn-in')
  return state
}
function handset(engine) { return {...devices[engine==='chrome'?'Pixel 7':'iPhone 13'], viewport:portrait, screen:portrait} }

async function student(browser, engine) {
  const theme = engine==='webkit'?'dark':'light', language = engine==='webkit'?'en':'ru', reduced = engine==='webkit'
  const {context,page,db,errors} = await setup(browser, handset(engine), {theme,language,reduced,lockMode:'success'})
  try {
    const resize=await phoneViewport(context,page,engine)
    await resize(portrait)
    await page.goto(origin+'/'+route.student)
    assert.equal((await manifest(page)).orientation,'portrait')
    const field=page.locator('#skill-written-answer')
    const answer='I will meet my friend at the station.'
    await field.fill(answer)
    await field.evaluate(node => { node.focus(); node.setSelectionRange(4,11); window.__writer=node })
    await resize(keyboard,portrait)
    await page.waitForFunction(()=>matchMedia('(orientation: landscape)').matches)
    await twoFrames(page)
    await overlay(page,false)
    const keyboardState = await page.evaluate(()=>({viewport:[innerWidth,innerHeight], screen:[screen.width,screen.height], type:screen.orientation?.type,
      guideOpens:window.__orient.opened, activeField:document.activeElement===window.__writer}))
    assert.equal(keyboardState.guideOpens,0)
    assert.equal(keyboardState.activeField,true)
    await resize(portrait)
    await overlay(page,false)
    await resize(landscape)
    const guideState=await overlay(page,true,theme,language,reduced)
    await page.keyboard.press('Escape')
    await overlay(page,true,theme,language,reduced)
    await page.locator(guide+' img').evaluate(image=>image.decode())
    await page.locator(guide).evaluate(node=>Promise.allSettled(node.getAnimations({subtree:true}).map(animation=>animation.finished)))
    const screenshot=await page.screenshot({path:join(output,engine+'-student-landscape.png'),scale:'css'})
    assert.deepEqual([screenshot.readUInt32BE(16),screenshot.readUInt32BE(20)],[landscape.width,landscape.height])
    await overlay(page,true,theme,language,reduced)
    await resize(portrait)
    await overlay(page,false)
    const retained=await field.evaluate(node=>({sameNode:window.__writer===node, focus:document.activeElement===node, value:node.value,
      selection:[node.selectionStart,node.selectionEnd], route:location.hash}))
    assert.deepEqual(retained,{sameNode:true,focus:true,value:answer,selection:[4,11],route:route.student})
    await page.locator('.pr-footer .pr-primary').tap()
    await page.locator('.pr-feedback').waitFor()
    assert.equal(db.calls.filter(c=>c.action==='practice.start').length,1)
    assert.deepEqual(db.calls.filter(c=>c.action==='practice.answer').map(c=>c.answer),[answer])
    assert.deepEqual(await page.evaluate(()=>[window.__orient.locks.length,window.__orient.fullscreen]),[1,0])
    assert.deepEqual(errors,[])
    result.runs.push({engine,scenario:'installed student writing',keyboardState,guideState,retained,submissions:1})
  } finally { await context.close() }
}

async function teacher(browser, engine) {
  const lockMode=engine==='webkit'?'denied':'gesture', reduced=engine==='chrome'
  const theme=engine==='webkit'?'light':'dark'
  const {context,page,errors} = await setup(browser, handset(engine), {role:'teacher', lockMode, theme, reduced})
  try {
    const resize=await phoneViewport(context,page,engine)
    await resize(portrait)
    await page.goto(origin+'/'+route.teacher)
    await page.locator('.cc-hub-foot button').tap()
    const modal=page.locator('dialog.cc-dialog'), name=modal.locator('input')
    await name.fill('Orientation group')
    await name.evaluate(node=>{node.focus();node.setSelectionRange(1,7);window.__teacherField=node})
    await resize(landscape)
    await overlay(page,true,theme,'ru',reduced)
    assert.equal(await modal.evaluate(node=>node.matches(':modal')),true)
    await page.keyboard.press('Escape')
    assert.equal(await modal.evaluate(node=>node.open),true)
    await resize(portrait)
    await overlay(page,false)
    assert.deepEqual(await name.evaluate(node=>[node===window.__teacherField,node===document.activeElement,node.value,node.selectionStart,node.selectionEnd]),
      [true,true,'Orientation group',1,7])
    await modal.locator('button.cc-secondary').tap()
    await page.locator('.cq-hub-button').tap()
    await resize(landscape)
    await overlay(page,true,theme,'ru',reduced)
    const camera=page.locator('.cc-photo-camera')
    await camera.waitFor({state:'attached'})
    const photoHash=await page.evaluate(()=>location.hash)
    assert(photoHash.includes('mode=photo'))
    await resize(portrait)
    await overlay(page,false)
    const fileEvent=page.waitForEvent('filechooser')
    await camera.tap()
    const chooser=await fileEvent
    assert.equal(await chooser.element().getAttribute('capture'),'environment')
    // The browser runner can drive the file picker but has no operating-system camera.
    // Suspend lifecycle callbacks as in a native camera and resume after the selected file returns.
    await page.evaluate(()=>{
      Object.defineProperty(document,'visibilityState',{configurable:true,value:'hidden'})
      document.dispatchEvent(new Event('visibilitychange'))
    })
    await resize(landscape)
    await overlay(page,false)
    await chooser.setFiles(photo)
    await page.locator('.cc-filebar strong').waitFor({state:'attached'})
    await page.bringToFront()
    await page.evaluate(()=>{delete document.visibilityState;document.dispatchEvent(new Event('visibilitychange'))})
    await overlay(page,true,theme,'ru',reduced)
    await resize(portrait)
    await overlay(page,false)
    await page.locator('.cc-filebar strong').waitFor()
    assert.equal(await page.locator('.cc-filebar strong').innerText(),photo.name)
    assert.equal(await page.evaluate(()=>location.hash),photoHash)
    const requests=await page.evaluate(()=>({locks:window.__orient.locks,fullscreen:window.__orient.fullscreen}))
    assert.deepEqual(requests,{locks:lockMode==='gesture'?['portrait','portrait','portrait']:['portrait','portrait'], fullscreen:0})
    assert.deepEqual(errors,[])
    result.runs.push({engine,scenario:'installed teacher: native modal, route and camera file picker',simulatedLock:lockMode,...requests,
      nameAndSelectionPreserved:true,photoRoute:photoHash,retainedFile:photo.name})
  } finally {await context.close()}
}

async function errorPage(browser, engine) {
  const legacy=engine==='webkit'
  const {context,page,errors}=await setup(browser,handset(engine),{legacy, lockMode:'success',language:'en', reduced:true})
  try {
    const resize=await phoneViewport(context,page,engine)
    await resize(landscape)
    await page.goto(origin+'/404.html')
    const active=await manifest(page)
    assert.equal(active.file,'/manifest-phone.webmanifest')
    if(engine==='chrome') {
      const cdp=await context.newCDPSession(page)
      const inspected=await cdp.send('Page.getAppManifest')
      assert.equal(new URL(inspected.url).pathname,active.file)
      assert.equal(JSON.parse(inspected.data).orientation,'portrait')
    }
    await overlay(page,true,'light','en',true)
    // An async page may open a second native dialog after the orientation notice.
    await page.evaluate(()=>{
      const modal=document.createElement('dialog')
      modal.id='orientation-fixture-modal'
      const input=document.createElement('input')
      input.value='retained'
      modal.append(input)
      document.body.append(modal)
      modal.showModal()
    })
    await overlay(page,true,'light','en',true)
    await resize(portrait)
    await overlay(page,false)
    assert.deepEqual(await page.locator('#orientation-fixture-modal').evaluate(node=>[node.open,node.contains(document.activeElement),node.firstChild.value]),[true,true,'retained'])
    await page.locator('#orientation-fixture-modal').evaluate(node=>node.close())
    assert.equal(await page.locator('.sp-not-found h1').innerText(),'Page not found')
    assert.deepEqual(errors,[])
    result.runs.push({engine,scenario:'direct landscape launch, static 404 and late native dialog',legacy,manifest:active.file})
    return active
  } finally {await context.close()}
}
async function nativeEngine(browser,engine) {
  const {context,page}=await setup(browser,handset(engine),{lockMode:'native'})
  try {
    const resize=await phoneViewport(context,page,engine)
    await resize(landscape)
    await page.goto(origin+'/404.html')
    await page.waitForFunction(()=>window.__orient.nativeResult || typeof screen.orientation?.lock!=='function')
    const sideways=await page.evaluate(()=>screen.orientation?.type?.startsWith('landscape') ?? Math.abs(window.orientation)===90)
    await overlay(page,sideways)
    const capability=await page.evaluate(()=>({supported:typeof screen.orientation?.lock==='function',
      result:window.__orient.nativeResult||'unavailable',requested:window.__orient.locks,fullscreen:window.__orient.fullscreen}))
    assert.equal(capability.fullscreen,0)
    assert.deepEqual(capability.requested,capability.supported?['portrait']:[])
    result.runs.push({engine,scenario:'engine-owned lock in simulated display-mode standalone',...capability})
  } finally {await context.close()}
}
async function unrestricted(browser, engine, name, profile, phoneManifest) {
  const {context,page,errors}=await setup(browser,profile,{lockMode:'success'})
  try {
    await page.goto(origin+'/404.html')
    const active=await manifest(page)
    assert.equal(active.file,'/manifest.webmanifest')
    assert.equal(active.orientation,'any')
    const {file:a,orientation:b,...sharedPhone}=phoneManifest
    const {file:c,orientation:d,...sharedOther}=active
    assert.deepEqual(sharedOther,sharedPhone)
    await overlay(page,false)
    if(name==='desktop') {await page.setViewportSize(keyboard);await twoFrames(page);await overlay(page,false)}
    assert.deepEqual(await page.evaluate(()=>window.__orient),{locks:[],fullscreen:0,opened:0})
    assert.deepEqual(errors,[])
    result.runs.push({engine,scenario:name,manifest:active.file,guideOpens:0,locks:0})
  } finally {await context.close()}
}

for (const [engine,browserType] of [['chrome',chromium],['webkit',webkit]]) {
  const browser=await browserType.launch(engine==='chrome'?{channel:'chrome'}:{})
  try {
    result.engines[engine]=browser.version()
    await student(browser,engine)
    console.log(engine,'student passed')
    await teacher(browser,engine)
    console.log(engine,'teacher passed')
    const phone=await errorPage(browser,engine)
    await nativeEngine(browser,engine)
    if(engine==='webkit') {
      await unrestricted(browser,engine,'iPad',devices['iPad Pro 11 landscape'],phone)
      await unrestricted(browser,engine,'iPad desktop UA',{...devices['iPad Pro 11 landscape'],userAgent:'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15) AppleWebKit/605.1.15 Version/17.0 Safari/605.1.15'},phone)
    } else {
      await unrestricted(browser,engine,'Android tablet',{...devices['Pixel 7'],viewport:{width:1280,height:800}, screen:{width:1280,height:800},
        userAgent:'Mozilla/5.0 (Linux; Android 15; Pixel Tablet) AppleWebKit/537.36 Chrome/130.0.0.0 Safari/537.36'},phone)
      await unrestricted(browser,engine,'desktop',{viewport:{width:1280,height:800}},phone)
    }
    console.log(engine,'static 404 and large devices passed')
  } finally {
    await browser.close()
    await writeFile(join(output,'measurements.json'),JSON.stringify(result,null,2))
  }
}
