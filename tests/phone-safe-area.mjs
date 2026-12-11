// WebKit paints the shipped CSS, raster backgrounds and native dialog. Playwright has
// no iPhone system chrome, so supply just the CSS env length and read the actual pixels.
import assert from 'node:assert/strict'
import {mkdir, writeFile} from 'node:fs/promises'
import {resolve} from 'node:path'
import {webkit, devices} from 'playwright'
import {installedPhone} from './installed-phone.mjs'

const origin = new URL(process.argv[2]).origin
const out = resolve(process.argv[3] || 'test-results/phone-safe-area')
const baseline = process.argv.includes('--baseline')
const xs = [3,31,77,122,173,221,267,311,356,389]
const ys = [0,1,7,23,41,57,58,59,60,61,73]
const report = {origin, simulatedTopInsets:[59,0], units:'CSS pixels', xs, ys, cases:[], issues:[]}
const diff = (a,b) => Math.max(...a.map((v,i)=>Math.abs(v-b[i])))
const variation = colors => Math.max(...colors.flatMap(a=>colors.map(b=>diff(a,b))))
const word = {id:'sample', term:'train', meaning:'поезд', senses:[]}
const badge = {id:'test-badge',path:'streak',target:3,progress:3,earned:true,seen:true,xp:15}
const rewards = {badges:[badge],currentStreak:3,bestStreak:3,goal:{target:7,progress:3},week:[]}
const item = {id:'story',type:'multi',prompt:'Which two claims fit the account?',context:'The gallery invited neighbours to lend ordinary objects. The visitors listened to their stories.',options:['Two neighbours came.','Visitors listened to stories.','The gallery collected ordinary objects.']}
const attempt = {id:'edge-attempt',kind:'reading',level:'A2',title:'Чтение',position:0,answers:[],score:0,showAnswers:true,finished:false,total:1,items:[item]}
const frozen = ms => new Promise(resolve=>setTimeout(resolve,ms))

async function sample(page, label, save) {
  const png = await page.screenshot({clip:{x:0,y:0,width:393,height:80},scale:'css'})
  if (save) await writeFile(out+'/'+save+'.png',png)
  const data = await page.evaluate(async({data,xs,ys})=>{
    const root=document.documentElement, img=new Image()
    img.src='data:image/png;base64,'+data
    await img.decode()
    const canvas=document.createElement('canvas')
    canvas.width=img.width;canvas.height=img.height
    const paint=canvas.getContext('2d',{willReadFrequently:true})
    paint.drawImage(img,0,0)
    const pixel=paint.getImageData(0,0,img.width,img.height)
    const rows=Object.fromEntries(ys.map(y=>[y,xs.map(x=>[...pixel.data.slice((y*img.width+x)*4,(y*img.width+x)*4+3)])]))
    paint.fillStyle=document.querySelector('meta[name=theme-color]').content
    paint.fillRect(0,0,1,1)
    return {entry:root.dataset.entry,device:root.dataset.device,surface:root.dataset.surface,
      safeInset:getComputedStyle(root).getPropertyValue('--sp-inset-top').trim(),
      tint:[...paint.getImageData(0,0,1,1).data].slice(0,3),tinted:root.hasAttribute('data-modal-tint'),rows}
  },{data:png.toString('base64'),xs,ys})
  const edgeVariation=variation(data.rows[7])
  const seam=Math.max(...data.rows[58].map((c,i)=>diff(c,data.rows[60][i])))
  return {label,...data,edgeVariation,seam}
}

async function run(browser, theme, inset, installed=true) {
  const ctx=await browser.newContext({...devices['iPhone 13'],viewport:{width:393,height:852},colorScheme:theme,serviceWorkers:'block',reducedMotion:'reduce'})
  await installedPhone(ctx,installed)
  await ctx.addInitScript(theme=>localStorage.setItem('speechy-theme-v2',theme),theme)
  const trace=[],caseLog={theme,inset,installed,trace}
  report.cases.push(caseLog)
  const check=(ok,message)=>{if(!ok)report.issues.push({theme,inset,installed,message})}
  await ctx.route(/\.css(?:\?|$)/,async route=>{
    const response=await route.fetch()
    const css=(await response.text()).replace(/env\(\s*safe-area-inset-top\s*(?:,[^)]*)?\)/gi,inset+'px')
    await route.fulfill({response,body:css})
  })
  const calls=[]
  let release
  const stateWait=new Promise(resolve=>{release=resolve})
  await ctx.route('**/api/speechy',async route=>{
    const {action}=route.request().postDataJSON();calls.push(action)
    if(action==='state')await stateWait
    const state={user:{id:'safe-area',name:'Аня',username:'sample',role:'student',level:'A2'},stats:{days:[]},
      classes:[],assignments:[],preferences:{language:'ru',theme},dictionary:[word],word,rewards}
    await route.fulfill({json:action==='state'?state:action==='word.get'?{word}:action==='practice.start'?{attempt}:{}})
  })
  const page=await ctx.newPage(),errors=[]
  page.on('pageerror',err=>errors.push(err.message))
  page.setDefaultTimeout(7500)
  const observe=async(label,save=false)=>{
    const row=await sample(page,label,save?(theme+'-'+(installed?'app':'browser')+'-'+inset+'-'+label):null)
    trace.push(row);return row
  }
  const flat=(row,color)=>Math.max(...[0,7,23,41,57].flatMap(y=>row.rows[y].map(point=>diff(point,color))))
  const visit=async(hash,selector)=>{
    await page.evaluate(hash=>{location.hash=hash},hash);await page.locator(selector).first().waitFor()
    await page.evaluate(()=>document.fonts.ready)
    await frozen(260)
  }
  try {
    await page.goto(origin+'/#/practice/reading',{waitUntil:'domcontentloaded'})
    if(!installed){
      await page.locator('#sp-install-guide').waitFor()
      await frozen(200)
      const row=await observe('install',true)
      check(row.entry==='install'&&row.device==='phone'&&row.surface==='install','The ordinary phone must show its installation screen')
      check(calls.length===0,'The installation screen requested '+calls.join(','))
      check(row.seam<=8,'Visible seam in the installation background')
      caseLog.actions=calls
      return
    }
    await page.locator('.sp-boot-screen').waitFor()
    const cold=await observe('cold')
    check(flat(cold,cold.tint)<=1,'Cold document and OS tint differ')
    release()
    await page.locator('.pr-stage:not(.pr-skill-stage)').waitFor()
    await page.evaluate(async()=>{const image=new Image();image.src='/backgrounds/exercise.webp';await image.decode()})
    await frozen(285)
    const exercise=await observe('exercise',true)
    caseLog.build=await page.locator('script[type=module][src]').getAttribute('src')
    if (!baseline) check(exercise.entry==='app'&&exercise.device==='phone','Installed app missing')
    check(exercise.safeInset===inset+'px','CSS safe-area emulation did not reach the shipped stylesheet')
    if(inset){
      check(exercise.edgeVariation>=(theme==='light'?24:5),'Flat strip covers the exercise artwork above the clock')
      check(exercise.seam<=10,'Exercise has an abrupt safe-area seam')
    }else{
      check(exercise.rows[0].every(c=>diff(c,exercise.tint)<=5),'OS-owned color and the first viewport line do not blend')
      return
    }
    await visit('/streak','.rw-streak')
    const streak=await observe('streak',true)
    check(streak.edgeVariation>=3&&streak.seam<=10,'Streak artwork is flat or interrupted at the clock')
    await visit('/word/sample','.sp-word-head h1')
    const vocabulary=await observe('word')
    check(flat(vocabulary,vocabulary.tint)<=1,'Word header and clock color differ')
    await visit('/handbook','.hb-page')
    const topics=await observe('topics')
    check(flat(topics,topics.tint)<=1,'Topics and clock color differ')
    await visit('/classroom?section=tasks&skill=conversation','.cc-empty')
    const launch=page.getByRole('button',{name:'Вступить в группу'})
    await launch.waitFor()
    const base=await observe('class')
    await launch.tap()
    const dialog=page.getByRole('dialog',{name:'Вступить в группу'})
    await dialog.waitFor()
    await dialog.locator('input').tap()
    check(await dialog.locator('input').evaluate(el=>el===document.activeElement),'Join field lost native focus')
    await frozen(200)
    const dim=await observe('join-dialog',true)
    const backdrop=await dialog.evaluate(el=>getComputedStyle(el,'::backdrop').backgroundColor.match(/[\d.]+/g).map(Number))
    const blend=p=>p.map((v,i)=>Math.round(v*(1-(backdrop[3]??1))+backdrop[i]*(backdrop[3]??1)))
    const expected=blend(base.tint)
    check(dim.tinted&&diff(dim.tint,expected)<=1&&diff(dim.tint,dim.rows[0][0])===0,'System bar ignores the actual native dialog backdrop')
    check([0,7,23,41,57,58,59,60].every(y=>dim.rows[y].every((p,i)=>diff(p,blend(base.rows[y][i]))<=2)),'Double scrim or a seam around the native dialog')
    caseLog.modal={base:base.tint,backdrop,expected,actual:dim.tint}
    await page.keyboard.press('Escape')
    await dialog.waitFor({state:'hidden'})
    const closed=await observe('closed')
    check(!closed.tinted&&diff(base.tint,closed.tint)<=1,'Closing did not restore the system color')
    await launch.tap();await dialog.waitFor()
    await visit('/word/sample','.sp-word-head h1')
    const gone=await observe('route-away')
    check(!gone.tinted&&diff(gone.tint,vocabulary.tint)<=1,'Dialog tint survived navigation')
    caseLog.actions=calls
    check(errors.length===0,errors.join(','))
  }finally{release();await ctx.close()}
}
await mkdir(out,{recursive:true})
const browser=await webkit.launch()
try{
  for(const theme of ['light','dark']){
    await run(browser,theme,59)
    await run(browser,theme,0)
    if(!baseline)await run(browser,theme,59,false)
  }
}finally{
  await browser.close()
  await writeFile(out+'/report.json',JSON.stringify(report,null,2)+'\n')
}
console.log(report.cases.length+' browser contexts, '+report.cases.reduce((a,r)=>a+r.trace.length,0)+' pixel strips, '+report.issues.length+' findings')
if(!baseline)assert.deepEqual(report.issues,[])
