// Run against a built Speechy frontend. Teacher data and all API responses are local browser fixtures.
import {installedContext} from './installed-phone.mjs';
import assert from 'node:assert/strict'
import {mkdir,writeFile} from 'node:fs/promises'
import {resolve} from 'node:path'
import {chromium,devices,webkit} from 'playwright'

const site=new URL(process.argv[2]).origin, out=resolve(process.argv[3]||'test-results/library-actions')
await mkdir(out,{recursive:true})
const lessons=['Jungle nature','At the station','Animals in the forest','Weekend plans','The class trip','A second journey','The garden','At the park'].map((title,i)=>({
  id:'lab'+i,title,level:'B2',itemCount:3,published:i===0?1:0,adaptive:true,updatedAt:'2026-12-10',items:[{id:'one',type:'choice',prompt:'Which platform?',options:['A','B'],answer:'A',explanation:'Platform A.'}],blocks:[],variants:{},version:1
}))

async function run(browser, layout, theme) {
  const mobile=layout==='phone', options=mobile?{...devices['iPhone 13'],viewport:{width:393,height:852}}:{viewport:{width:1440,height:900}}
  const ctx=await installedContext(browser,{...options,locale:'ru-RU',colorScheme:theme,serviceWorkers:'block'})
  const p=await ctx.newPage(), requests=[], errors=[]
  p.setDefaultTimeout(7500)
  p.on('pageerror',err=>errors.push(err.message))
  await ctx.addInitScript(theme=>{localStorage.setItem('speechy-theme-v2',theme)},theme)
  await ctx.route('**/api/speechy',r=>{
    const x=r.request().postDataJSON();requests.push([x.action,x.id])
    const user={id:'motion-teacher',username:'motion',name:'Аня',role:'teacher',level:'B2'}
    const json=x.action==='state'?{user,stats:{days:[]},word:{id:'w',term:'station',meaning:'станция'},dictionary:[],classes:[],assignments:[],preferences:{language:'ru',theme}}:
      x.action==='lesson.list'?{lessons}:x.action==='lesson.get'?{lesson:lessons.find(item=>item.id===x.id)}:{ok:true}
    return r.fulfill({json})
  })
  const log={layout,theme}
  const cards=p.locator('.cc-lesson-card'),row=idx=>cards.nth(idx).locator('.cc-library-card-actions')
  const edit=i=>row(i).getByRole('button',{name:'Открыть',exact:true})
  const eye=i=>row(i).getByRole('button',{name:'Предпросмотр '+lessons[i].title,exact:true})
  const more=i=>row(i).locator('summary')
  const menu=i=>row(i).locator('details[open] > div')
  const act=async loc=>{if(mobile)await loc.tap();else await loc.click()}
  const focus=loc=>loc.evaluate(el=>el===document.activeElement)
  const background=loc=>loc.evaluate(el=>getComputedStyle(el).backgroundColor)
  async function hitAt(loc,part) {
    await loc.scrollIntoViewIfNeeded()
    return loc.evaluate((el,part)=>{
      const child=part==='text'?el.querySelector('span'):el.querySelector(part==='path'?'svg path,svg circle,svg g':'svg')
      const box=child.getBoundingClientRect(), centre={x:box.left+box.width/2,y:box.top+box.height/2}
      const at=document.elementFromPoint(centre.x,centre.y)
      return {...centre,wholeControl:at===el}
    },part)
  }
  async function menuInside(i) {
    return menu(i).evaluate(panel=>{
      const r=panel.getBoundingClientRect(), summaries=[...panel.querySelectorAll('button')]
      return {side:panel.parentElement.dataset.side,top:Math.round(r.top),bottom:Math.round(r.bottom),
        fits:r.top>=0&&r.left>=0&&r.bottom<=innerHeight+1&&r.right<=innerWidth+1,
        hits:summaries.every(button=>{const b=button.getBoundingClientRect();return b.height>=44&&button.contains(document.elementFromPoint(b.left+b.width/2,b.top+b.height/2))})}
    })
  }
  try {
    await p.goto(site+'/#/library');await cards.first().waitFor();await p.evaluate(()=>document.fonts.ready)
    await p.waitForTimeout(330);assert.equal(await p.locator('html').getAttribute('data-theme'),theme)
    log.build=await p.locator('script[type=module][src]').getAttribute('src')
    log.window=await p.evaluate(()=>({device:document.documentElement.dataset.device,entry:document.documentElement.dataset.entry,standalone:matchMedia('(display-mode:standalone)').matches}))
    assert.deepEqual(log.window,{device:mobile?'phone':'desktop',entry:'app',standalone:mobile})
    log.controls=await row(0).evaluate(r=>[r.querySelector('button'),r.querySelector('button:nth-child(2)'),r.querySelector('summary')].map(e=>{
      const b=e.getBoundingClientRect(), c=getComputedStyle(e);return {w:b.width,h:b.height,leftPad:c.paddingLeft,rightPad:c.paddingRight}
    }))
    assert(log.controls.every(c=>c.w>=44&&c.h>=44));assert.equal(log.controls[0].leftPad,'12px');assert.equal(log.controls[0].rightPad,'12px')
    if(!mobile){
      const quiet=await background(edit(0));log.hover=[]
      for(const [i,control,part] of [[0,edit(0),'path'],[0,edit(0),'text'],[0,eye(0),'path'],[1,edit(1),'path'],[1,more(1),'svg']]){
        const point=await hitAt(control,part);assert(point.wholeControl)
        await p.mouse.move(point.x,point.y)
        await p.waitForFunction(()=>document.querySelector('.cc-library-card-actions > button:hover,.cc-library-card-actions summary:hover'))
        await p.waitForTimeout(170)
        const fill=await background(control);assert.notEqual(fill,quiet)
        if(i===1)assert.equal(await background(edit(0)),quiet)
        log.hover.push({card:i,part,fill})
      }
      assert.equal(new Set(log.hover.map(point=>point.fill)).size,1)
      const first=await edit(0).boundingBox(),second=await eye(0).boundingBox()
      const gapX=(first.x+first.width+second.x)/2
      await p.mouse.move(gapX,first.y+first.height/2);await p.waitForTimeout(170)
      assert.equal(await background(edit(0)),quiet);assert.equal(await background(eye(0)),quiet)
      assert.equal(await p.locator('.cc-library-card-actions :is(button,summary):hover').count(),0)
      const pencil=await hitAt(edit(0),'path');await p.mouse.move(pencil.x,pencil.y);await p.waitForTimeout(170)
      await cards.first().screenshot({path:out+'/after-hover-'+theme+'.png'})
    }
    await act(more(0));await menu(0).waitFor();log.firstMenu=await menuInside(0);assert(log.firstMenu.fits&&log.firstMenu.hits,JSON.stringify(log.firstMenu))
    await act(more(1));await menu(1).waitFor();assert.equal(await p.locator('.cc-lesson-card details[open]').count(),1)
    await p.keyboard.press('Escape');await menu(1).waitFor({state:'hidden'});assert(await focus(more(1)))
    await more(0).focus();await p.keyboard.press('Enter');await menu(0).waitFor()
    // Safari's default Tab behavior skips ordinary buttons. Option-Tab visits all controls.
    await p.keyboard.press(mobile?'Alt+Tab':'Tab')
    assert(await focus(menu(0).getByRole('button').first()));assert(await p.evaluate(()=>getComputedStyle(document.activeElement).outlineStyle==='solid'))
    await p.keyboard.press('Escape');await menu(0).waitFor({state:'hidden'});assert(await focus(more(0)))
    await act(more(1));await menu(1).waitFor();await act(cards.nth(1).getByRole('heading'));await menu(1).waitFor({state:'hidden'})
    await act(eye(1));await p.getByRole('dialog',{name:'Предпросмотр для ученика'}).waitFor()
    assert(await p.locator('.cc-preview-heading h2').getByText(lessons[1].title,{exact:true}).isVisible())
    await act(p.getByRole('dialog').getByRole('button',{name:'Закрыть'}));await p.getByRole('dialog').waitFor({state:'hidden'})
    const target=mobile?4:6
    await more(target).evaluate(el=>{const box=el.getBoundingClientRect();scrollTo({top:scrollY+box.bottom-innerHeight+18,behavior:'instant'})})
    await act(more(target));await menu(target).waitFor();log.edgeMenu=await menuInside(target)
    assert(log.edgeMenu.fits&&log.edgeMenu.hits,JSON.stringify(log.edgeMenu));assert.equal(log.edgeMenu.side,'above')
    await menu(target).evaluate(panel=>Promise.all(panel.getAnimations().map(animation=>animation.finished.catch(()=>{}))))
    assert.equal(await menu(target).evaluate(el=>getComputedStyle(el).opacity),'1')
    await p.screenshot({path:out+'/menu-'+layout+'-'+theme+'.png',scale:'css'})
    await p.keyboard.press('Escape');await menu(target).waitFor({state:'hidden'})
    await act(edit(0));await p.locator('.cc-editor-layout').waitFor()
    assert(requests.some(([action,id])=>action==='lesson.get'&&id===lessons[0].id))
    assert.deepEqual(errors,[]);return log
  }finally{await ctx.close()}
}
const results={origin:site,fixture:'In-memory teaching account and lessons. No API writes.',runs:[]}
for(const [layout,engine] of [['desktop',chromium],['phone',webkit]]){
  const browser=await engine.launch(engine===chromium&&process.env.PLAYWRIGHT_CHROME?{executablePath:process.env.PLAYWRIGHT_CHROME}:{})
  try{for(const t of ['light','dark']){
    const result=await run(browser,layout,t);results.runs.push({engine:browser.version(),...result});console.log(layout,t,'PASS')
    await writeFile(out+'/report.json',JSON.stringify(results,null,2)+'\n')
  }}finally{await browser.close()}
}
