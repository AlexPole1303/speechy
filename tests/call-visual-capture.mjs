import {mkdir,readFile,writeFile} from 'node:fs/promises'
import {createServer} from 'node:http'
import {extname,join,resolve,sep} from 'node:path'
import {httpHandler} from '../server/http.js'

export async function serveCallBuild(directory){
  const root=resolve(directory),mimes={'.html':'text/html; charset=utf-8','.js':'text/javascript','.css':'text/css','.json':'application/json','.webp':'image/webp','.woff2':'font/woff2','.svg':'image/svg+xml','.png':'image/png'}
  const server=createServer(async(req,res)=>{
    const path=new URL(req.url,'http://localhost').pathname
    if(['/api/media','/api/speechy'].includes(path))return httpHandler(req,res,path==='/api/media')
    try{const file=resolve(root,'.'+(path==='/'?'/index.html':decodeURIComponent(path)));if(!file.startsWith(root+sep))throw Error()
      const bytes=await readFile(file);res.writeHead(200,{'Content-Type':mimes[extname(file)]||'application/octet-stream'});res.end(bytes)
    }catch{res.writeHead(404);res.end()}
  })
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve))
  return {origin:'http://127.0.0.1:'+server.address().port,close:()=>new Promise(resolve=>server.close(resolve))}
}

const callText='h1,h2,.lc-option-label strong,.lc-option-label small,.lc-levels strong,.lc-levels span,.lc-levels small,.lc-score p,.lc-score strong,.lc-recap dt,.lc-recap dd,.lc-chosen,.lc-scene p,.lc-end,.lc-text,.lc-step-count'
function auditScreen(selectors){
  const root=document.querySelector(selectors.root)
  if(!root)throw Error('Missing capture surface')
  const candidates=[...root.querySelectorAll(selectors.text)].filter(e=>e.getClientRects().length&&(e.textContent.trim()||e.value||e.placeholder))
  const ctx=document.createElement('canvas').getContext('2d',{willReadFrequently:true})
  const rgba=value=>{ctx.clearRect(0,0,1,1);ctx.fillStyle=value;ctx.fillRect(0,0,1,1);return [...ctx.getImageData(0,0,1,1).data]}
  const over=(base,pixel)=>pixel.slice(0,3).map((value,i)=>value*pixel[3]/255+base[i]*(1-pixel[3]/255))
  function background(node){const chain=[];for(let e=node;e;e=e.parentElement)chain.unshift(rgba(getComputedStyle(e).backgroundColor));return chain.reduce(over,[255,255,255])}
  function luminance(rgb){const linear=rgb.map(n=>n/255).map(n=>n<=.04045?n/12.92:((n+.055)/1.055)**2.4);return linear[0]*.2126+linear[1]*.7152+linear[2]*.0722}
  const ratios=candidates.map(e=>{const bg=background(e),fore=luminance(over(bg,rgba(getComputedStyle(e).color))),back=luminance(bg);return (Math.max(fore,back)+.05)/(Math.min(fore,back)+.05)})
  const options=selectors.options?[...root.querySelectorAll(selectors.options)]:[]
  return {overflow:document.documentElement.scrollWidth>window.innerWidth,lowestTextContrast:Math.min(...ratios),
    optionBorders:options.filter(e=>parseFloat(getComputedStyle(e).borderTopWidth)>0).length,
    minimumOptionHeight:options.length?Math.min(...options.map(e=>e.getBoundingClientRect().height)):null}
}

export async function captureCallDesign(page,folder,screen){
  const original=page.viewportSize(),initialTheme=await page.locator('html').getAttribute('data-theme'),checks=[]
  await mkdir(folder,{recursive:true})
  if(screen==='recap')await page.locator('.lr-insights').waitFor({timeout:60000})
  const sizes=[['mobile',{width:390,height:844}],['desktop',{width:1280,height:880}]]
  for(const [layout,size] of sizes){
    await page.setViewportSize(size)
    for(const theme of ['light','dark']){
      await page.mouse.move(1,1);await page.evaluate(t=>{document.documentElement.dataset.theme=t;window.scrollTo(0,0)},theme)
      await page.evaluate(()=>document.fonts.ready)
      await page.waitForTimeout(170)
      await page.screenshot({path:join(folder,screen+'-'+layout+'-'+theme+'.png'),scale:'css'})
      const measured=await page.evaluate(auditScreen,{root:'.lc-setup,.lc-view',text:callText,options:'.lc-option,.lc-levels button'})
      if(layout==='desktop'&&screen==='goal'){
        await page.locator('.lc-goals .lc-option').first().hover()
        await page.waitForTimeout(210)
        const hovered=await page.evaluate(auditScreen,{root:'.lc-goals .lc-option',text:'strong,small'})
        measured.hoverTextContrast=hovered.lowestTextContrast
        await page.mouse.move(1,1)
      }
      checks.push({layout,theme,...measured})
    }
  }
  await page.setViewportSize(original)
  await page.evaluate(t=>{if(t)document.documentElement.dataset.theme=t;else delete document.documentElement.dataset.theme},initialTheme)
  if(['topic','goal','level'].includes(screen)){
    const row=page.locator(screen==='level'?'.lc-levels button':'.lc-option').first()
    await row.focus();await page.keyboard.press('Tab')
    checks.push({keyboard:await page.evaluate(()=>{const e=document.activeElement,style=getComputedStyle(e);return {visible:e.matches(':focus-visible'),outline:style.outlineWidth,role:e.tagName}})})
  }
  await writeFile(join(folder,screen+'-metrics.json'),JSON.stringify(checks,null,2))
}

export async function captureListeningDesign(page,folder,screen,selector){
  const original=page.viewportSize(),initialTheme=await page.locator('html').getAttribute('data-theme')
  await mkdir(folder,{recursive:true})
  const checks=[]
  for(const [layout,size] of [['mobile',{width:390,height:844}],['desktop',{width:1280,height:880}]]){
    await page.setViewportSize(size)
    for(const theme of ['light','dark']){
      await page.evaluate(t=>{document.documentElement.dataset.theme=t},theme)
      const target=page.locator(selector).first()
      await target.evaluate(e=>e.scrollIntoView({block:'center',behavior:'instant'}))
      await page.waitForTimeout(170);await page.screenshot({path:join(folder,screen+'-'+layout+'-'+theme+'.png'),scale:'css'})
      const audit=await page.evaluate(auditScreen,screen==='crop'?
        {root:'div.cc-stack:has(> input[type=file][accept="audio/*"])',text:'label,input[type=number],select,textarea,.cc-help,button.cc-secondary',options:'input[type=number],select,button.cc-secondary'}:
        {root:'.sk-player',text:'.sk-time,.sk-listen-cue,.sk-rate',options:'button'})
      checks.push({layout,theme,...audit,width:(await target.boundingBox()).width})
    }
  }
  await page.setViewportSize(original)
  await page.evaluate(t=>{if(t)document.documentElement.dataset.theme=t;else delete document.documentElement.dataset.theme},initialTheme)
  await writeFile(join(folder,screen+'-metrics.json'),JSON.stringify(checks,null,2))
}
