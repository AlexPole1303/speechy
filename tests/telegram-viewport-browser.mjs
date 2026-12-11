// The SDK and rendered app run unmodified. Substitute just the native host's
// events, CSS safe-area env values and a local account. No bot or users receive traffic.
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {mkdir,readFile,writeFile} from 'node:fs/promises'
import {resolve} from 'node:path'
import {chromium,devices,webkit} from 'playwright'

const site=new URL(process.argv[2]).origin
const out=resolve(process.argv[3]||'test-results/telegram-viewport')
const sdkUrl='https://telegram.org/js/telegram-web-app.js?65'
const sdk=process.env.SPEECHY_QA_TELEGRAM_SDK?await readFile(process.env.SPEECHY_QA_TELEGRAM_SDK,'utf8'):
  await fetch(sdkUrl,{signal:AbortSignal.timeout(20000)}).then(r=>{assert(r.ok);return r.text()})
const report={site,sdk:{url:sdkUrl,sha256:createHash('sha256').update(sdk).digest('hex')},
  method:'Official Telegram JS with modeled native events, CSS env lengths and school API. Pixel bounds and hit testing from actual WebKit/Chromium renderers.',cases:[],issues:[]}
const sampleWord={id:'sample',term:'train',meaning:'поезд',senses:[]}
const item={id:'story',type:'choice',prompt:'Which word matches the story?',options:['train','rain'],context:'We went there by train.'}
const attempt={id:'viewport-practice',kind:'reading',level:'A2',title:'Чтение',items:[item],position:0,answers:[],score:0,showAnswers:true,finished:false,total:1}
const rewards={badges:[],currentStreak:0,bestStreak:0,goal:{target:3,progress:0},week:[]}
const profiles=[
  {id:'iphone-light',engine:webkit,device:'phone',descriptor:'iPhone 13',platform:'ios',width:393,height:852,theme:'light',env:59,system:59,controls:44,full:true,initial:'dictionary',route:'#/dictionary',walk:true},
  {id:'pixel-dark',engine:chromium,device:'phone',descriptor:'Pixel 7',platform:'android',width:412,height:850,theme:'dark',env:25,system:32,controls:46,full:true,initial:'daily',route:'#/practice/daily',walk:true,rotate:true},
  {id:'ipad-narrow',engine:webkit,device:'tablet',descriptor:'iPad Mini',platform:'ios',width:650,height:890,theme:'dark',env:24,system:24,controls:49,full:true,initial:'classroom',route:'#/classroom'},
  {id:'desktop-narrow',engine:chromium,device:'desktop',platform:'tdesktop',width:650,height:810,theme:'light',env:0,system:8,controls:43,full:true,initial:'call',route:'#/call'},
  {id:'old-telegram',engine:webkit,device:'phone',descriptor:'iPhone 13',platform:'ios',width:390,height:844,theme:'dark',env:43,system:0,controls:0,full:false,initial:'streak',route:'#/streak'},
  {id:'new-account',engine:chromium,device:'phone',descriptor:'Pixel 7',platform:'android',width:412,height:850,theme:'light',env:24,system:24,controls:41,full:true,initial:'home',route:'#/home',onboard:true}
]
const problem=(c,message)=>{report.issues.push({scenario:c.id,message});console.log('FAIL',c.id,message)}
const sleep=ms=>new Promise(r=>setTimeout(r,ms))
async function run(browser,c){
  const res={id:c.id,engine:c.engine.name(),version:browser.version(),device:c.device,viewport:[c.width,c.height],theme:c.theme,physicalCSS:c.env,physicalSDK:c.system,telegramControls:c.controls,checks:[]}
  report.cases.push(res)
  const ctx=await browser.newContext({...devices[c.descriptor],viewport:{width:c.width,height:c.height},serviceWorkers:'block',reducedMotion:'reduce',colorScheme:c.theme,locale:'ru-RU'})
  await ctx.addInitScript(theme=>{
    localStorage.setItem('speechy-theme-v2',theme)
    window.qaViewportMethods=[]
    // Keep the call's real connecting view open without requesting a physical microphone.
    // Playwright's WebKit can ship without a WebRTC backend. It never advances
    // beyond the pending permission in this layout test, so no peer is constructed.
    if(!('RTCPeerConnection' in window))window.RTCPeerConnection=class UnusedPeer {}
    const pendingPermission=()=>{window.qaPermissionPending=true;return new Promise(()=>{})}
    if(navigator.mediaDevices)Object.defineProperty(Object.getPrototypeOf(navigator.mediaDevices),'getUserMedia',{configurable:true,value:pendingPermission})
    else Object.defineProperty(navigator,'mediaDevices',{value:{getUserMedia:pendingPermission}})
    window.TelegramWebviewProxy={postEvent(type,raw){
      const o=raw?JSON.parse(raw):{}
      window.qaViewportMethods.push({type,...(o.color?{color:o.color}:{}),...(o.color_key?{colorKey:o.color_key}:{})})
    }}
  },c.theme)
  // Rewrite only the physical env; all layout comes from the requested build's CSS.
  await ctx.route(/\.css(?:\?|$)/,async r=>{
    const source=await r.fetch()
    await r.fulfill({response:source,body:(await source.text()).replace(/env\(\s*safe-area-inset-top\s*(?:,[^)]*)?\)/gi,c.env+'px')})
  })
  await ctx.route('https://telegram.org/js/**',r=>r.fulfill({contentType:'text/javascript',body:sdk}))
  const actions=[];let release
  const verify=new Promise(r=>{release=r})
  await ctx.route('**/api/speechy',async r=>{
    const {action}=r.request().postDataJSON();actions.push(action)
    const account={user:{id:'qa-viewport',name:'Аня',username:'sample',role:c.onboard?null:'student',level:'A2'},
      stats:{days:[]},preferences:{language:'ru',theme:c.theme},classes:[],assignments:[],dictionary:[sampleWord],word:sampleWord,rewards}
    const data=action==='telegram.webapp'?{approved:true}:action==='state'?account:action==='practice.start'?{attempt}:
      action==='word.get'?{word:sampleWord}:action==='live.history'?{calls:[]}:{}
    if(action==='telegram.webapp')await verify
    await r.fulfill({json:data})
  })
  const p=await ctx.newPage(),errors=[]
  const cdp=c.rotate?await ctx.newCDPSession(p):null
  async function turn(horizontal){
    const width=horizontal?c.height:c.width,height=horizontal?c.width:c.height
    await p.setViewportSize({width,height})
    await cdp.send('Emulation.setDeviceMetricsOverride',{width,height,screenWidth:width,screenHeight:height,mobile:true,deviceScaleFactor:2,
      screenOrientation:{type:horizontal?'landscapePrimary':'portraitPrimary',angle:horizontal?90:0}})
  }
  p.on('pageerror',err=>errors.push(err.message))
  p.setDefaultTimeout(7500)
  async function currentBounds(selector,label){
    const loc=p.locator(selector).filter({visible:true}).first()
    await loc.waitFor()
    await p.evaluate(()=>document.fonts.ready)
    await p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))))
    const row=await loc.evaluate(el=>{
      const root=document.documentElement,probe=document.createElement('span')
      probe.style.cssText='position:fixed;top:0;left:0;width:0;height:var(--sp-inset-top);pointer-events:none'
      document.body.append(probe);const inset=probe.getBoundingClientRect().height;probe.remove()
      const box=el.getBoundingClientRect(),center=document.elementFromPoint(box.x+box.width/2,box.y+box.height/2)
      const methods=window.qaViewportMethods
      let tint=document.querySelector('meta[name=theme-color]').content.toLowerCase()
      if(/^#\w{3}$/.test(tint))tint='#'+[...tint.slice(1)].map(s=>s+s).join('')
      return {device:root.dataset.device,inset,y:box.top,bottom:box.bottom,hittable:el===center||el.contains(center),tint,
        header:methods.filter(m=>m.type==='web_app_set_header_color').at(-1)?.color?.toLowerCase(),
        background:methods.filter(m=>m.type==='web_app_set_background_color').at(-1)?.color?.toLowerCase()}
    })
    res.checks.push({label,...row});return row
  }
  async function check(selector,label,wanted){
    const row=await currentBounds(selector,label)
    if(Math.abs(row.inset-wanted)>.75)problem(c,label+': total inset '+row.inset+', expected '+wanted)
    if(row.y<row.inset-.75)problem(c,label+': top '+row.y+' overlaps the protected top '+row.inset)
    if(!row.hittable)problem(c,label+': control center is obstructed')
    if(row.device!==c.device)problem(c,'detected device '+row.device)
    if(row.header!==row.tint||row.background!==row.tint)problem(c,label+': Telegram header/background '+row.header+'/'+row.background+' != '+row.tint)
    return row
  }
  async function change(hash,ready){
    await p.evaluate(hash=>{location.hash=hash},hash);await p.locator(ready).filter({visible:true}).first().waitFor()
    await sleep(95)
  }
  const header='.sp-header-inner a'
  const metrics=async(s,content,full)=>p.evaluate(({s,content,full})=>{
    const send=(n,b)=>window.Telegram.WebView.receiveEvent(n,b)
    send('fullscreen_changed',{is_fullscreen:full})
    send('safe_area_changed',{top:s,right:0,bottom:13,left:0})
    send('content_safe_area_changed',{top:content,right:0,bottom:2,left:0})
    send('viewport_changed',{height:innerHeight,is_expanded:true,is_state_stable:true})
  },{s,content,full})
  try{
    // Geometry stubs never reach the real auth endpoint. Signed auth/role/replay and
    // independent-device login are exercised by tests/telegram-browser.mjs.
    const init=new URLSearchParams({auth_date:'1',hash:'a'.repeat(64),user:JSON.stringify({id:1})}).toString()
    const launch=new URLSearchParams({tgWebAppData:init,tgWebAppVersion:c.full?'8.0':'7.10',tgWebAppPlatform:c.platform})
    if(c.rotate)await turn(true)
    await p.goto(site+'/?telegram=1&section='+c.initial+'#'+launch,{waitUntil:'domcontentloaded'})
    // On a horizontal phone the portrait dialog temporarily makes other controls inert.
    await p.locator('.sp-wheel[aria-label="Проверяем подтверждение…"]').waitFor()
    await p.waitForFunction(()=>window.Telegram?.WebApp?.initData)
    assert.deepEqual(actions,['telegram.webapp']);assert.equal(await p.locator('.sp-app,.sp-wizard').count(),0)
    release();await p.locator('html[data-entry="app"][data-telegram-app]').waitFor()
    await p.locator('.sp-app,.sp-wizard').first().waitFor()
    assert.equal(new URL(p.url()).hash,c.route);assert(!new URL(p.url()).searchParams.has('section'))
    res.build=await p.locator('script[type=module][src]').getAttribute('src')
    const requests=()=>p.evaluate(()=>window.qaViewportMethods.filter(e=>e.type==='web_app_request_fullscreen').length)
    assert.equal(await requests(),c.full?1:0)
    assert(await p.evaluate(()=>window.qaViewportMethods.some(m=>m.type==='web_app_ready')&&window.qaViewportMethods.some(m=>m.type==='web_app_expand')))
    if(c.full)await metrics(c.system,c.controls,true)
    if(c.rotate){
      await p.locator('#sp-phone-portrait[open]').waitFor()
      assert.equal(await p.evaluate(()=>window.qaViewportMethods.filter(e=>e.type==='web_app_toggle_orientation_lock').length),0)
      await turn(false);await p.locator('#sp-phone-portrait[open]').waitFor({state:'hidden'})
      await p.waitForFunction(()=>window.qaViewportMethods.some(e=>e.type==='web_app_toggle_orientation_lock'))
      res.orientation='Horizontal launch remained unlocked; after physical orientation changed to portrait the native portrait lock was requested.'
    }
    assert.equal(await p.evaluate(()=>window.qaViewportMethods.filter(e=>e.type==='web_app_toggle_orientation_lock').length),c.full&&c.device==='phone'?1:0)
    const inset=Math.max(c.env,c.system)+c.controls
    if(c.onboard)await check('.sp-wizard-header button','onboarding',inset)
    else if(c.walk){
      await change('/dictionary','.sp-search');await check(header,'dictionary navigation',inset)
      await change('/practice/reading','.ex-nav button');await check('.ex-nav button','exercise back',inset)
      await p.screenshot({path:out+'/'+c.id+'-exercise.png',scale:'css'})
      await change('/word/sample','.sp-word-head h1');await check('.sp-word-back','word back',inset)
      await change('/streak','.rw-streak');await check('.rw-top button','streak navigation',inset)
      await change('/call','.lc-setup-nav button');await check('.lc-setup-nav button','call navigation',inset)
      await p.locator('.lc-step-topic .lc-option').first().click();await p.locator('.lc-goals button').first().click();await p.locator('.lc-dial').click()
      await check('.lc-nav button','call in progress, hang-up navigation',inset)
      await change('/classroom?section=tasks&skill=conversation','.cc-empty')
      await p.getByRole('button',{name:'Вступить в группу'}).click()
      const dialog=p.getByRole('dialog',{name:'Вступить в группу'});await dialog.waitFor()
      await sleep(160)
      await check('dialog[open] input','native join dialog',inset)
      const bounds=await dialog.boundingBox();assert(bounds.y>=inset-1);res.dialogTop=bounds.y
      await p.screenshot({path:out+'/'+c.id+'-modal.png',scale:'css'})
      await p.keyboard.press('Escape');await dialog.waitFor({state:'hidden'})
      await change('/dictionary','.sp-search')
    }else if(c.id==='old-telegram'){
      await check('.rw-top button','SDK 7.x expanded page',inset)
    }else{
      await change('/dictionary','.sp-search');await check('.sp-desktop-nav a','shared navigation, width 650',inset)
      await p.screenshot({path:out+'/'+c.id+'-navigation.png',scale:'css'})
    }
    if(c.full){
      await metrics(0,0,false)
      await p.evaluate(()=>{window.dispatchEvent(new Event('pageshow'));window.dispatchEvent(new Event('resize'));document.dispatchEvent(new Event('visibilitychange'))})
      await sleep(110)
      await check(c.onboard?'.sp-wizard-header button':header,'user left fullscreen',c.env)
      assert.equal(await requests(),1)
      await p.evaluate(()=>window.Telegram.WebView.receiveEvent('fullscreen_failed',{error:'UNSUPPORTED'}))
      await sleep(35);assert.equal(await requests(),1)
    }
    assert.deepEqual(errors,[]);res.fullscreenRequests=await requests();res.apiActions=actions
    console.log(c.id+': '+res.checks.length+' geometry checks')
  }catch(e){
    res.diagnostic=await p.evaluate(()=>({page:location.hash,heading:document.querySelector('main h1')?.textContent,
      alert:document.querySelector('[role=alert]')?.textContent,permissionPending:!!window.qaPermissionPending,availablePeer:typeof window.RTCPeerConnection}))
    res.browserErrors=errors
    problem(c,e.message.slice(0,420)+' '+JSON.stringify(res.diagnostic))
  }finally{release();await ctx.close()}
}
await mkdir(out,{recursive:true})
for(const engine of [webkit,chromium]){
  const browser=await engine.launch(engine===chromium&&process.env.PLAYWRIGHT_CHROME?{executablePath:process.env.PLAYWRIGHT_CHROME}:{})
  try{for(const scenario of profiles.filter(c=>c.engine===engine&&(!process.env.SPEECHY_QA_VIEWPORT_CASE||c.id===process.env.SPEECHY_QA_VIEWPORT_CASE)))await run(browser,scenario)}
  finally{await browser.close();await writeFile(out+'/report.json',JSON.stringify(report,null,2)+'\n')}
}
assert.deepEqual(report.issues,[])
