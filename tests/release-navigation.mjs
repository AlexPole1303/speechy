import {installedContext} from './installed-phone.mjs';
import {webkit,devices} from 'playwright'
import assert from 'node:assert/strict'
import {mkdir} from 'node:fs/promises'
const site=process.env.SPEECHY_TEST_ORIGIN||'http://127.0.0.1:4287'
const folder='test-results/release-navigation'
const browser=await webkit.launch()
try {
  await mkdir(folder,{recursive:true})
  const ctx=await installedContext(browser,{...devices['iPhone 13'],serviceWorkers:'block'})
  const page=await ctx.newPage(),errors=[]
  page.on('pageerror',err=>errors.push(err.message))
  let release
  const pause=new Promise(r=>{release=r})
  await page.route('**/api/speechy',async route=>{if(route.request().postDataJSON().action==='state')await pause;await route.continue()})
  await page.goto(site+'/#/login',{waitUntil:'domcontentloaded'})
  const wheel=page.locator('.sp-boot-screen .sp-wheel')
  await wheel.waitFor()
  const at=await wheel.evaluate(el=>{const box=el.getBoundingClientRect();return [Math.abs(box.left+box.width/2-innerWidth/2),Math.abs(box.top+box.height/2-innerHeight/2),getComputedStyle(el).animationName]})
  assert(at[0]<2&&at[1]<2);assert.equal(at[2],'sp-wheel-turn')
  await page.screenshot({path:folder+'/loading.png'})
  release()
  await page.waitForSelector('.sp-auth')
  await page.goto(site+'/#/practice/not-a-real-kind')
  await page.getByRole('heading',{name:'Страница не найдена'}).waitFor()
  const path=await page.goto(site+'/missing-speechy-page-qa')
  assert.equal(path.status(),404)
  await page.getByRole('heading',{name:'Страница не найдена'}).waitFor()
  assert(await page.locator('.sp-not-found img').evaluate(img=>img.complete&&img.naturalWidth>600))
  await page.screenshot({path:folder+'/404.png'})
  await page.getByRole('link',{name:'На главную'}).click()
  await page.waitForSelector('.sp-auth')
  assert.equal(errors.length,0)
  console.log({site,status:path.status(),wheelOffsetPixels:at.slice(0,2),wheelAnimation:at[2],hashAndPath:true,home:true})
}finally{await browser.close()}
