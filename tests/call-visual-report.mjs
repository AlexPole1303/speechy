import assert from 'node:assert/strict'
import {readFile,writeFile,access} from 'node:fs/promises'
import {existsSync} from 'node:fs'
import {join,resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {chromium} from 'playwright'

const folder=resolve(process.env.SPEECHY_CALL_DESIGN_REPORT||'test-results/call-design')
const screens=[['topic','Темы'],['goal','Цели'],['level','Сложность'],['connected','Звонок'],['recap','Итоги'],['crop','Фрагмент записи'],['player','Плеер ученика']]
const records={},samples=[]
for(const [id,title] of screens){
  const suffix=['crop','player'].includes(id)?'-listening':''
  const asset={title,before:'before'+suffix,after:'after'+suffix};records[id]=asset
  for(const stamp of [asset.before,asset.after])for(const layout of ['mobile','desktop'])for(const theme of ['light','dark']){
    await access(join(folder,stamp,id+'-'+layout+'-'+theme+'.png'))
  }
  const metrics=JSON.parse(await readFile(join(folder,asset.after,id+'-metrics.json'),'utf8'))
  for(const item of metrics){
    if(item.keyboard){assert(item.keyboard.visible&&parseFloat(item.keyboard.outline)>=2);continue}
    assert.equal(item.overflow,false,id+' '+item.layout+' '+item.theme)
    assert(item.lowestTextContrast>=4.5,id+' contrast '+item.lowestTextContrast)
    if(item.hoverTextContrast!=null)assert(item.hoverTextContrast>=4.5,id+' hover contrast '+item.hoverTextContrast)
    if(item.minimumOptionHeight!=null)assert(item.minimumOptionHeight>=44,id+' target height '+item.minimumOptionHeight)
    samples.push({screen:id,...item})
  }
}
const read=async pathname=>JSON.parse(await readFile(join(folder,pathname),'utf8'))
const reports={chromium:await read('after/report.json'),webkit:await read('after-webkit/report.json'),listening:await read('after-listening/report.json')}
assert(reports.listening.pass)
for(const name of ['webkit','chromium']){
  const call=reports[name]
  assert(call.saved.finished&&call.saved.xp>0&&call.voiceRing&&call.microphoneStopped&&call.deniedMicRecovered&&call.transport[0].packets>0)
}
const summary={screens:screens.length,comparisons:samples.length,metrics:samples,
 minTextContrast:Math.min(...samples.map(s=>Math.min(s.lowestTextContrast,s.hoverTextContrast??Infinity))),
 minTargetHeight:Math.min(...samples.map(s=>s.minimumOptionHeight??Infinity)),roleReports:Object.fromEntries(Object.keys(reports).map(name=>[name,name==='listening'?'after-listening/report.json':name==='webkit'?'after-webkit/report.json':'after/report.json']))}
await writeFile(join(folder,'visual-report.json'),JSON.stringify(summary,null,2))
const html=`<!doctype html><html lang="ru"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Разговор и аудирование — до и после</title>
<style>*{box-sizing:border-box}body{margin:0;padding:24px clamp(14px,4vw,48px) 38px;font:16px/1.45 system-ui,sans-serif;color:#211d25;background:#f8f7f9}main{max-width:1450px;margin:auto}h1{font-size:clamp(23px,3vw,34px);line-height:1.15;letter-spacing:-.04em;margin:0 0 16px}form{display:flex;flex-wrap:wrap;gap:12px;margin:0 0 20px}label{display:grid;gap:2px;color:#504958;font-size:12px}select{font:inherit;font-size:15px;min-height:40px;padding:5px 9px;border:1px solid #d6d1d9;border-radius:9px;color:#211d25;background:#fff}.compare{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:15px}.compare.mobile{max-width:795px}figure{margin:0;min-width:0}figcaption{font-size:15px;margin-bottom:5px;font-weight:600}figure img{display:block;width:100%;height:auto}figure a{display:block}footer{display:flex;flex-wrap:wrap;gap:14px;margin-top:24px;font-size:14px}a{color:#663491}a:focus-visible,select:focus-visible{outline:2px solid #663491;outline-offset:3px}@media(max-width:600px){body{padding:16px 10px}.compare{gap:7px}form{gap:8px}}</style>
<main><h1>Разговор и аудирование</h1><form><label>Экран<select id="stage">${screens.map(([id,label])=>'<option value="'+id+'">'+label+'</option>').join('')}</select></label><label>Размер<select id="layout"><option value="mobile">Телефон · 390 × 844</option><option value="desktop">Компьютер · 1280 × 880</option></select></label><label>Тема<select id="theme"><option value="light">Светлая</option><option value="dark">Тёмная</option></select></label></form>
<div class="compare"><figure><figcaption>До</figcaption><a id="open-before"><img id="image-before" alt="Исходный экран"></a></figure><figure><figcaption>После</figcaption><a id="open-after"><img id="image-after" alt="Обновлённый экран"></a></figure></div>
<footer><a href="visual-report.json">Замеры контраста и размеров</a>${existsSync(join(folder,'keyboard-motion.json'))?'<a href="keyboard-motion.json">Клавиатура и уменьшение движения</a>':''}<a href="after/report.json">Звонок в Chromium</a><a href="after-webkit/report.json">Звонок в WebKit</a><a href="after-listening/report.json">Аудирование в WebKit</a></footer></main>
<script>const screens=${JSON.stringify(records)};const form=document.querySelector('form');function render(){const stage=document.getElementById('stage').value,layout=document.getElementById('layout').value,theme=document.getElementById('theme').value;document.querySelector('.compare').className='compare '+layout;for(const stamp of ['before','after']){const path=screens[stage][stamp]+'/'+stage+'-'+layout+'-'+theme+'.png';document.getElementById('image-'+stamp).src=path;document.getElementById('open-'+stamp).href=path}}form.addEventListener('change',render);render()</script></html>`
await writeFile(join(folder,'index.html'),html)
const executable=process.env.PLAYWRIGHT_CHROME||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
const browser=await chromium.launch(existsSync(executable)?{executablePath:executable}:{})
try{
  const page=await browser.newPage({viewport:{width:1450,height:1040},deviceScaleFactor:1})
  await page.goto(pathToFileURL(join(folder,'index.html')).href)
  for(const layout of ['mobile','desktop']){
    await page.selectOption('#layout',layout);await page.locator('figure img').evaluateAll(imgs=>Promise.all(imgs.map(img=>img.decode())))
    await page.locator('.compare').screenshot({path:join(folder,'comparison-'+layout+'.png')})
  }
}finally{await browser.close()}
console.log(JSON.stringify({screens:summary.screens,comparisons:summary.comparisons,minTextContrast:summary.minTextContrast,minTargetHeight:summary.minTargetHeight}))
