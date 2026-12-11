// Build with Vite, serve the build and pass its origin. All API traffic is fulfilled in memory.
// SPEECHY_MOTION_ENGINE=webkit|chromium|fallback limits the browser matrix.
import {installedContext} from './installed-phone.mjs';
import assert from 'node:assert/strict'
import {mkdir, writeFile} from 'node:fs/promises'
import {dirname, resolve} from 'node:path'
import {chromium, devices, webkit} from 'playwright'

const origin = new URL(process.argv[2]).origin
const output = resolve(process.argv[3] || 'test-results/loading-motion.json')
const selected = process.env.SPEECHY_MOTION_ENGINE
const words = Array.from({length:72}, (_,i) => ({id:'motion-w'+i, term:'station '+i, meaning:'станция '+i, senses:[]}))
const lessons = Array.from({length:36}, (_,i) => ({id:'motion-d'+i,title:'Урок '+i,itemCount:1,level:'A2',updatedAt:'2026-12-10'}))
function deferred() {
  let resolve
  const promise = new Promise(done => { resolve = done })
  return {promise,resolve}
}
function fixture(role) {
  const calls = [], holds = new Map(), pending = new Set(), failures = new Set()
  return {
    calls,failNext:key=>failures.add(key),hold(key) {
      const entered=deferred(), response=deferred()
      const gate={get entered(){return new Promise((done,fail)=>{
        const timer=setTimeout(()=>fail(new Error('Browser did not request '+key)),8500)
        entered.promise.then(()=>{clearTimeout(timer);done()})
      })},enter:entered.resolve,release:response.resolve,response:response.promise}
      holds.set(key,gate); pending.add(gate)
      return gate
    },
    async wait(key) {
      const hold=holds.get(key)
      if(!hold) return
      holds.delete(key);hold.enter();await hold.response;pending.delete(hold)
    },
    release(){ for(const gate of pending)gate.release() },
    async api(input) {
      calls.push(input.action);await this.wait(input.action)
      if(failures.delete(input.action))return {status:503,error:'Соединение прервалось.'}
      switch(input.action) {
        case 'state':return {user:{id:'motion-user',role,name:'Аня',username:'motion',level:'A2',sound:false},stats:{streak:1,total:1,xp:5,days:[],completedToday:0},word:words[0],dictionary:[],favorites:[],assignments:[],classes:[],preferences:{language:'ru',theme:'light'}}
        case 'recommendation.home':return {reason:'target',title:'At the station',level:'A2',count:4}
        case 'word.search':return {words,more:false}
        case 'word.get':return {word:words.find(word=>word.id===input.id)}
        case 'lesson.list':return {lessons}
        case 'lesson.get':return {lesson:{...lessons.find(lesson=>lesson.id===input.id),version:1,source:'',blocks:[],variants:{},items:[{id:'one',type:'choice',prompt:'Which platform?',options:['A','B'],answer:'A',explanation:'Platform A.'}]}}
        case 'class.recent':return {recentLessons:[],recentSubmissions:[]}
        default:return {ok:true}
      }
    }
  }
}

function instrument(fallback) {
  if(fallback)Object.defineProperty(Document.prototype,'startViewTransition',{configurable:true,value:undefined})
  const log = window.motionChecks={ready:[],taps:[],waitFrames:[],routes:[],latencies:[],carriedFrames:0,blankHandoffFrames:0}
  let probe
  window.motionRelease=selector=>{probe={stage:window.checkStage,selector,at:performance.now()}}
  const animate = Element.prototype.animate
  Element.prototype.animate=function(frames,options) {
    if(options?.id==='speechy-content-ready')log.ready.push({stage:window.checkStage,node:this.className||this.tagName,at:performance.now(),
      first:frames[0].opacity,duration:options.duration,nested:!!this.parentElement?.closest('[data-route-phase],[data-load-phase]'),transform:frames.some(f=>'transform' in f)})
    return animate.call(this,frames,options)
  }
  document.addEventListener('pointerdown',event=>{
    if(event.isTrusted)log.taps.push({stage:window.checkStage,kind:event.pointerType,whileRevealing:!!event.target.closest('[data-load-phase]')})
  },true)
  const seen = new WeakSet()
  requestAnimationFrame(function tick() {
    if(probe&&document.querySelector(probe.selector)?.getClientRects().length){
      log.latencies.push({stage:probe.stage,releaseToFrameMs:Math.round(performance.now()-probe.at)});probe=null
    }
    if(window.checkStage==='consecutive loaders'){
      const current=document.querySelector('.sp-main > .sp-loader-slot')
      if(current){
        if(current.hasAttribute('data-load-carried'))log.carriedFrames++
        if(Number(getComputedStyle(current).opacity)<.08)log.blankHandoffFrames++
      }
    }
    for(const node of document.querySelectorAll('[data-load-wait][data-load-visible]')) {
      if(!seen.has(node)&&Number(getComputedStyle(node).opacity)>.08){seen.add(node);log.waitFrames.push({stage:window.checkStage,scope:node.dataset.loadWait,node:node.className||node.tagName})}
    }
    const route=document.querySelector('[data-route-phase]')
    if(route&&log.routes.at(-1)?.phase!==route.dataset.routePhase)log.routes.push({stage:window.checkStage,phase:route.dataset.routePhase})
    requestAnimationFrame(tick)
  })
}

async function setup(browser, role, reduced, fallback) {
  const context=await installedContext(browser,{...devices['iPhone 13'],viewport:{width:393,height:852},serviceWorkers:'block',reducedMotion:reduced?'reduce':'no-preference',locale:'ru-RU'})
  const f=fixture(role), errors=[]
  await context.addInitScript(instrument,fallback)
  await context.route('**/api/speechy',async route=>{
    const data=await f.api(route.request().postDataJSON())
    try{await route.fulfill({status:data.status||200,json:data})}catch(error){if(!/closed|cancel|handled/i.test(error.message))throw error}
  })
  await context.route(/\/assets\/(Preferences|Handbook|Classroom)-[^/]+\.js(?:\?|$)/,async route=>{
    const name=new URL(route.request().url()).pathname.split('/').pop().split('-')[0]
    await f.wait('chunk:'+name)
    await route.continue().catch(()=>{})
  })
  const p=await context.newPage()
  p.setDefaultTimeout(7500)
  p.on('pageerror',err=>errors.push(err.message))
  const stage=name=>p.evaluate(v=>{window.checkStage=v},name)
  const stable=()=>p.waitForFunction(()=>!document.querySelector('[data-route-phase],[data-load-phase],.sp-load-trace'))
  const route=hash=>p.evaluate(hash=>{location.hash=hash},hash)
  const painted=scope=>p.waitForFunction(scope=>[...document.querySelectorAll(scope)].some(node=>Number(getComputedStyle(node).opacity)>.98),scope)
  async function tap(locator) {
    await locator.evaluate(el=>el.scrollIntoView({block:'center',behavior:'instant'}))
    const {x,y,position}=await locator.evaluate(async el=>{
      await new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done)))
      const r=el.getBoundingClientRect(),x=r.left+r.width/2,y=r.top+r.height/2
      if(!el.contains(document.elementFromPoint(x,y)))throw Error('Control is covered at its centre')
      return {x,y,position:scrollY}
    })
    await p.touchscreen.tap(x,y)
    return position
  }
  async function cleanup(){f.release();await context.close()}
  return {p,f,errors,stage,stable,route,painted,tap,cleanup}
}

async function student(browser,reduced,fallback) {
  const {p,f,errors,stage,stable,route,painted,tap,cleanup}=await setup(browser,'student',reduced,fallback)
  try {
    const boot=f.hold('state'),tip=f.hold('recommendation.home')
    await p.goto(origin+'/?loading-check=student#/home',{waitUntil:'domcontentloaded'})
    await boot.entered;await stage('boot');await painted('.sp-boot-screen[data-load-visible]');await p.waitForTimeout(100)
    await p.evaluate(()=>window.motionRelease('.sp-home'));boot.release();await p.locator('.sp-home').waitFor();await tip.entered;await stable()
    await stage('home recommendation');await painted('.lr-skeleton[data-load-visible]');await p.waitForTimeout(90)
    await p.evaluate(()=>window.motionRelease('.lr-home-card'));tip.release();await p.locator('.lr-home-card').waitFor();await stable()
    const search=f.hold('word.search')
    await stage('dictionary');await route('/dictionary');await search.entered
    await p.locator('.sp-search input').focus()
    await painted('.sp-loading-text[data-load-visible]');await stable();await p.waitForTimeout(90)
    const scrollBefore=await p.evaluate(()=>scrollY)
    await p.evaluate(()=>window.motionRelease('.sp-word-list'));search.release();await p.locator('.sp-word-list').waitFor()
    const focusKept=await p.locator('.sp-search input').evaluate(n=>n===document.activeElement)
    assert(focusKept);assert.equal(await p.evaluate(()=>scrollY),scrollBefore)
    const getWord=f.hold('word.get')
    const savedScroll=await tap(p.locator('.sp-word-row a').nth(18))
    await getWord.entered;await painted('.sp-loader-slot[data-load-visible]');await stable();await p.waitForTimeout(90)
    await stage('word detail');getWord.release();await p.locator('.sp-word-head').waitFor();await stable()
    const searchCount=f.calls.filter(c=>c==='word.search').length
    await stage('cached back');await p.goBack();await p.locator('.sp-word-list').waitFor();await stable()
    const restored=await p.evaluate(()=>({y:scrollY,stored:history.state?.speechyScroll}))
    assert(restored.y>200);assert(Math.abs(restored.y-restored.stored)<3&&Math.abs(restored.y-savedScroll)<3,JSON.stringify(restored))
    assert.equal(f.calls.filter(c=>c==='word.search').length,searchCount)
    const abandoned=f.hold('chunk:Preferences')
    await stage('cancelled navigation');await route('/settings');await abandoned.entered
    await p.locator('.sp-route-wait[data-pending]').waitFor();assert(await p.locator('.sp-word-list').isVisible())
    await route('/profile');await p.locator('.sp-settings-form').waitFor();abandoned.release();await stable()
    await stage('warm module');await route('/settings');await p.locator('.pref-list').waitFor();await stable()
    const guide=f.hold('chunk:Handbook')
    await stage('cold module');await route('/handbook');await guide.entered;await p.locator('.sp-route-wait[data-pending]').waitFor()
    assert(await p.locator('.pref-list').isVisible())
    await painted('.sp-loader-slot[data-load-visible]');await stable();await p.waitForTimeout(100)
    guide.release();await p.locator('.hb-page').waitFor();await stable()
    await stage('fast response');await route('/word/motion-w1');await p.locator('.sp-word-head').waitFor();await stable()
    await stage('error response')
    const failure=f.hold('word.get');f.failNext('word.get');await route('/word/motion-w2');await failure.entered
    await painted('.sp-loader-slot[data-load-visible]');await stable();await p.waitForTimeout(90);failure.release()
    await p.getByRole('heading',{name:'Не удалось открыть слово'}).waitFor();await stable()
    await stage('retry');const retry=f.hold('word.get');await tap(p.getByRole('button',{name:'Попробовать ещё раз'}))
    await retry.entered;await painted('.sp-loader-slot[data-load-visible]');await p.waitForTimeout(100)
    await p.evaluate(()=>window.motionRelease('.sp-word-page'));retry.release();await p.locator('.sp-word-page').waitFor()
    if(!reduced){await p.emulateMedia({reducedMotion:'reduce'});await p.waitForFunction(()=>!document.querySelector('[data-load-phase],.sp-load-trace'))}
    await stable()
    const log=await p.evaluate(()=>window.motionChecks)
    assert.deepEqual(errors,[])
    assert(!log.waitFrames.some(entry=>['cached back','warm module','fast response'].includes(entry.stage)),JSON.stringify(log.waitFrames))
    assert(!log.ready.some(entry=>entry.nested||entry.transform))
    if(reduced){assert.deepEqual(log.ready,[]);assert.deepEqual(log.routes,[])}
    else {
      for(const entry of [['boot','sp-app'],['home recommendation','lr-home-card'],['dictionary','sp-word-list'],['word detail','sp-word-page'],['cold module','hb-page'],['error response','sp-content-page'],['retry','sp-word-page']]){
        assert(log.ready.some(e=>e.stage===entry[0]&&e.node.includes(entry[1])),JSON.stringify({missing:entry,ready:log.ready}))
      }
      assert(log.taps.some(t=>t.stage==='dictionary'&&t.kind==='touch'&&t.whileRevealing),'First tap should reach the arriving list')
    }
    return {build:await p.locator('script[type=module][src]').first().getAttribute('src'),focusKept,restored,savedScroll,searchCount,errors,...log}
  }finally{await cleanup()}
}

async function teacher(browser,reduced,fallback) {
  const {p,f,errors,stage,stable,painted,tap,cleanup}=await setup(browser,'teacher',reduced,fallback)
  try {
    const boot=f.hold('state'),chunk=f.hold('chunk:Classroom'),data=f.hold('lesson.list')
    await p.goto(origin+'/?loading-check=teacher#/library',{waitUntil:'domcontentloaded'})
    await Promise.all([boot.entered,chunk.entered]);await stage('consecutive loaders');await painted('.sp-boot-screen[data-load-visible]')
    await p.waitForTimeout(90);boot.release();await painted('.sp-loader-slot[data-load-visible]');await p.waitForTimeout(90)
    chunk.release();await data.entered;await stable();await painted('.cc-loading[data-load-visible]');await p.waitForTimeout(90)
    await stage('teacher list');data.release();await p.locator('.cc-library-grid').waitFor();await stable()
    async function editor(){await tap(p.locator('.cc-lesson-card').nth(11).getByRole('button',{name:'Открыть',exact:true}));await p.locator('.cc-editor-layout').waitFor();await stable()}
    await editor()
    const coldBack=f.hold('lesson.list')
    await stage('uncached back');await p.goBack();await coldBack.entered;await painted('.cc-loading[data-load-visible]');await stable()
    const target=await p.evaluate(()=>history.state.speechyScroll)
    assert(target>500);await p.waitForTimeout(90);coldBack.release()
    await p.waitForFunction(y=>Math.abs(scrollY-y)<3,target)
    await stable();const restored=await p.evaluate(()=>scrollY)
    await editor()
    const interrupted=f.hold('lesson.list')
    await stage('user interrupts restoration');await p.goBack();await interrupted.entered;await painted('.cc-loading[data-load-visible]');await stable()
    await tap(p.getByRole('textbox',{name:'Поиск по теме или названию'}))
    interrupted.release();await p.locator('.cc-library-grid').waitFor();await stable()
    const userPosition=await p.evaluate(()=>scrollY);assert(Math.abs(userPosition-target)>50)
    const log=await p.evaluate(()=>window.motionChecks);assert.deepEqual(errors,[])
    assert(log.carriedFrames>0);assert.equal(log.blankHandoffFrames,0)
    assert(!log.ready.some(e=>e.nested||e.transform))
    if(reduced)assert.deepEqual(log.ready,[])
    else assert(log.ready.some(e=>e.stage==='teacher list'&&e.node.includes('cc-library-grid')),JSON.stringify(log.ready))
    return {target,restored,userPosition,errors,...log}
  }finally{await cleanup()}
}

const result={origin,fixture:'Deferred local responses and chunk requests in the browser. No real accounts or API writes.',runs:{}}
for(const [name,engine,fallback] of [['webkit',webkit,false],['chromium',chromium,false],['fallback',webkit,true]]) {
  if(selected&&name!==selected)continue
  const browser=await engine.launch(engine===chromium&&process.env.PLAYWRIGHT_CHROME?{executablePath:process.env.PLAYWRIGHT_CHROME}:{})
  try{
    for(const reduced of fallback?[false]:[false,true]){
      const key=name+(reduced?'Reduced':'')
      result.runs[key]={version:browser.version(),viewport:{width:393,height:852},student:await student(browser,reduced,fallback),teacher:await teacher(browser,reduced,fallback)}
      await mkdir(dirname(output),{recursive:true});await writeFile(output,JSON.stringify(result,null,2)+'\n');console.log(key,'PASS',result.runs[key].student.build)
    }
  }finally{await browser.close()}
}
