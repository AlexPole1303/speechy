// The real browser supplies input modalities. All Speechy responses here are local fixtures.
import {installedContext} from './installed-phone.mjs';
import assert from 'node:assert/strict'
import {mkdir,writeFile} from 'node:fs/promises'
import {resolve} from 'node:path'
import {chromium,webkit,devices} from 'playwright'
const site=new URL(process.argv[2]).origin, out=resolve(process.argv[3]||'test-results/control-focus')
await mkdir(out,{recursive:true})
const lesson={id:'focus-lesson',title:'At the station',level:'A2',itemCount:1,version:1,updatedAt:'2026-12-10',items:[{id:'one',type:'choice',prompt:'Which platform?',options:['A','B'],answer:'A',explanation:'Platform A.'}],blocks:[],variants:{}}
const word={id:'focus-word',term:'train',meaning:'поезд',senses:[]}
const report={origin:site,fixture:'In-memory responses, no login or account changes',runs:[]}
async function run(browser,device,theme) {
  const mobile=device==='phone',ctx=await installedContext(browser,{...mobile?{...devices['iPhone 13'],viewport:{width:393,height:852}}:{viewport:{width:1280,height:840}},colorScheme:theme,serviceWorkers:'block',locale:'ru-RU'})
  await ctx.addInitScript(theme=>localStorage.setItem('speechy-theme-v2',theme),theme)
  let signed=true, loginCalls=0
  await ctx.route('**/api/speechy',r=>{
    const d=r.request().postDataJSON();if(d.action==='login')loginCalls++
    const state=signed?{user:{id:'tester',role:'teacher',username:'teacher',name:'Аня',level:'A2'},stats:{days:[]},word,dictionary:[word],classes:[],assignments:[],preferences:{language:'ru',theme}}:{user:null}
    return r.fulfill({json:d.action==='state'?state:d.action==='lesson.get'?{lesson}:d.action==='lesson.list'?{lessons:[lesson]}:d.action==='word.search'?{words:[word],more:false}:{ok:true}})
  })
  const p=await ctx.newPage();p.setDefaultTimeout(7500)
  const errors=[];p.on('pageerror',e=>errors.push(e.message))
  const pointer=loc=>mobile?loc.tap():loc.click()
  const route=hash=>p.evaluate(hash=>{location.hash=hash},hash)
  const css=loc=>loc.evaluate(el=>{
    const c=getComputedStyle(el);return {outline:c.outlineStyle,width:parseFloat(c.outlineWidth),color:c.outlineColor,shadow:c.boxShadow,tap:c.webkitTapHighlightColor,focused:document.activeElement===el,visible:el.matches(':focus-visible')}
  })
  const ring=s=>s.outline!=='none'&&s.width>0
  async function tabTo(loc){
    await loc.focus()
    await p.keyboard.press('Shift+Tab')
    await p.keyboard.press('Tab')
    if(!await loc.evaluate(el=>document.activeElement===el)){
      // macOS / WebKit can reserve Tab for text controls unless Full Keyboard Access is enabled.
      await loc.focus();await p.keyboard.press('Alt+Shift+Tab');await p.keyboard.press('Alt+Tab')
    }
    assert(await loc.evaluate(el=>document.activeElement===el),'Tab should reach '+loc)
  }
  async function search(selector,name){
    const group=p.locator(selector),input=group.locator('input')
    await pointer(input)
    await p.keyboard.type('tr')
    const value=await input.inputValue();assert.equal(value,'tr')
    assert((await css(input)).focused);assert(!ring(await css(input))&&!ring(await css(group)),name+' pointer ring')
    await input.fill('')
    await tabTo(input)
    const inner=await css(input),outer=await css(group)
    assert(!ring(inner)&&ring(outer),name+' keyboard '+JSON.stringify({inner,outer}))
    return {entry:value,inner:outline(inner),outer:outline(outer)}
  }
  const outline=x=>({style:x.outline,width:x.width,color:x.color})
  async function captureSearch(name){
    const b=await p.locator('.cc-library-search').boundingBox()
    await p.screenshot({path:out+'/'+name+'-library-'+theme+'.png',clip:{x:b.x-7,y:b.y-7,width:b.width+14,height:b.height+14},scale:'css'})
  }
  try{
    await p.goto(site+'/#/library');await p.locator('.cc-lesson-card').waitFor();await p.evaluate(()=>document.fonts.ready)
    const build=await p.locator('script[type=module][src]').getAttribute('src')
    const windowMode=await p.evaluate(()=>({device:document.documentElement.dataset.device,entry:document.documentElement.dataset.entry,standalone:matchMedia('(display-mode:standalone)').matches}))
    assert.deepEqual(windowMode,{device:mobile?'phone':'desktop',entry:'app',standalone:mobile})
    const scans={library:await search('.cc-library-search .cc-search','library')}
    if(!mobile)await captureSearch('keyboard')
    await pointer(p.locator('.cc-library-search input'));if(!mobile)await captureSearch('pointer')
    const nativeSelect=p.locator('.cc-library-search select');await nativeSelect.selectOption('draft');assert.equal(await nativeSelect.inputValue(),'draft')
    const eye=p.getByRole('button',{name:'Предпросмотр '+lesson.title}),close=p.getByRole('dialog').getByRole('button',{name:'Закрыть'})
    await pointer(eye);await close.waitFor();assert(!ring(await css(close)),'dialog pointer autofocusing')
    await tabTo(close);assert(ring(await css(close)));await pointer(close);await p.getByRole('dialog').waitFor({state:'hidden'})
    assert(!ring(await css(eye)),'pointer returned focus');assert.equal((await css(eye)).tap,'rgba(0, 0, 0, 0)')
    await route('/dictionary');await p.locator('.sp-search').waitFor();scans.dictionary=await search('.sp-search','dictionary')
    await route('/handbook');await p.locator('.hb-search').waitFor();scans.handbook=await search('.hb-search','handbook')
    await p.locator('.hb-search input').fill('tr')
    const clear=p.locator('.hb-search button');await p.keyboard.press(mobile?'Alt+Tab':'Tab')
    assert((await css(clear)).focused&&ring(await css(clear))&&!ring(await css(p.locator('.hb-search'))),'one ring for the clear button')
    await pointer(clear);assert.equal(await p.locator('.hb-search input').inputValue(),'')
    const field=p.locator('.hb-search input')
    await p.emulateMedia({contrast:'more'});await tabTo(field)
    if(await p.evaluate(()=>matchMedia('(prefers-contrast:more)').matches)){
      const outside=await css(p.locator('.hb-search'));assert(ring(outside)&&outside.width===3&&!ring(await css(field)));scans.highContrast=outline(outside)
    }
    await p.emulateMedia({contrast:'no-preference'})
    if(!mobile){await p.emulateMedia({forcedColors:'active'})
      await tabTo(field);assert(await p.evaluate(()=>matchMedia('(forced-colors:active)').matches))
      const outside=await css(p.locator('.hb-search'));assert(ring(outside)&&!ring(await css(field)));scans.systemContrast=outline(outside);await p.emulateMedia({forcedColors:'none'})
    }
    signed=false;await p.goto(site+'/?focus-guest=1#/login');const user=p.locator('input[name=username]'),pass=p.locator('input[name=password]')
    await pointer(user);await p.keyboard.type('name');assert.equal(await user.inputValue(),'name')
    await p.waitForTimeout(170);assert(!ring(await css(user))&&(await css(user)).shadow==='none')
    await tabTo(user);assert(ring(await css(user)));await p.keyboard.press('Tab');assert((await css(pass)).focused)
    await user.fill('');await pointer(p.locator('button[type=submit]'))
    assert(await user.evaluate(el=>!el.validity.valid&&el.validity.valueMissing&&el.matches(':invalid')))
    assert.equal(loginCalls,0);assert.deepEqual(errors,[])
    return {device,theme,engine:browser.version(),build,windowMode,scans,nativeSelect:true,dialogFocusReturned:true,nativeValidationPreventedSubmit:true,errors}
  }finally{await ctx.close()}
}
for(const [device,engine] of [['desktop',chromium],['phone',webkit]]){
 const b=await engine.launch(engine===chromium&&process.env.PLAYWRIGHT_CHROME?{executablePath:process.env.PLAYWRIGHT_CHROME}:{})
 try{for(const t of ['light','dark']){const result=await run(b,device,t);report.runs.push(result);await writeFile(out+'/report.json',JSON.stringify(report,null,2)+'\n');console.log(device,t,'PASS')}}finally{await b.close()}
}
