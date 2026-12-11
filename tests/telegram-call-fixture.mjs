// Real local HMAC verification and session, official SDK, simulated native host.
// The realtime service is exercised by live-call-browser.mjs. No Bot API messages.
import assert from 'node:assert/strict'
import {createHmac,randomInt,randomUUID} from 'node:crypto'
import {readFile} from 'node:fs/promises'
import {validateTelegramInitData} from '../server/telegram.js'
import {digest} from '../server/db.js'

export async function telegramCallFixture(origin) {
  assert.equal(new URL(origin).hostname,'127.0.0.1')
  const botToken='000000:qa-call-'+randomUUID(),clientIp='qa-mini-call-'+randomUUID(),started=Date.now()
  const telegramId=String(7_750_000_000_000+randomInt(900_000_000))
  Object.assign(process.env,{APP_ORIGIN:origin,TELEGRAM_BOT_TOKEN:botToken,TELEGRAM_BOT_USERNAME:'SpeechyOfflineTestBot'})
  const assertion=new URLSearchParams({auth_date:String(Math.floor(Date.now()/1000)),query_id:randomUUID(),
    user:JSON.stringify({id:Number(telegramId),first_name:'Speechy QA'}),start_param:'call'})
  const secret=createHmac('sha256','WebAppData').update(botToken).digest()
  assertion.set('hash',createHmac('sha256',secret).update([...assertion].sort(([a],[b])=>a.localeCompare(b)).map(([k,v])=>k+'='+v).join('\n')).digest('hex'))
  const raw=assertion.toString(),fingerprint=validateTelegramInitData(raw,botToken).assertion
  const sdk=process.env.SPEECHY_QA_TELEGRAM_SDK?await readFile(process.env.SPEECHY_QA_TELEGRAM_SDK,'utf8'):
    await fetch('https://telegram.org/js/telegram-web-app.js?65').then(r=>{assert(r.ok);return r.text()})
  return {
    telegramId,
    async prepare(ctx){
      await ctx.setExtraHTTPHeaders({'x-vercel-forwarded-for':clientIp})
      await ctx.route('https://telegram.org/js/**',r=>r.fulfill({contentType:'text/javascript',body:sdk}))
      await ctx.addInitScript(()=>{window.qaTelegram=[];window.TelegramWebviewProxy={postEvent(type){window.qaTelegram.push(type)}}})
    },
    async verify(page){
      const assertionResult=page.waitForResponse(r=>r.request().method()==='POST'&&new URL(r.url()).pathname==='/api/speechy'&&r.request().postDataJSON().action==='telegram.webapp')
      const fragment=new URLSearchParams({tgWebAppData:raw,tgWebAppVersion:'8.0',tgWebAppPlatform:'ios'})
      await page.goto(origin+'/?telegram=1#'+fragment,{waitUntil:'domcontentloaded'})
      assert.equal((await assertionResult).status(),200)
      await page.locator('html[data-entry="app"][data-telegram-app] .lc-step-topic').waitFor()
      assert.equal(await page.evaluate(()=>window.qaTelegram.filter(m=>m==='web_app_request_fullscreen').length),1)
    },
    async geometry(page){
      return await page.evaluate(()=>{
        const send=(n,b)=>window.Telegram.WebView.receiveEvent(n,b)
        send('fullscreen_changed',{is_fullscreen:true});send('safe_area_changed',{top:59,bottom:29,left:0,right:0})
        send('content_safe_area_changed',{top:44,bottom:0,left:0,right:0})
        const n=document.querySelector('.lc-nav button'),rect=n?.getBoundingClientRect()
        const center=rect&&document.elementFromPoint(rect.x+rect.width/2,rect.y+rect.height/2)
        return {applied:document.documentElement.hasAttribute('data-telegram-app'),protectedTop:103,
          hangupTop:rect?.y,hangupReachable:n?.contains(center),fullscreenRequestedOnReload:window.qaTelegram.filter(m=>m==='web_app_request_fullscreen').length}
      })
    },
    async clear(sql){
      await sql`delete from telegram_webapp_assertions where assertion_hash=${fingerprint}`
      const windows=[...new Set([started,Date.now()].map(t=>Math.floor(t/1800000)))]
      const ownLimits=windows.map(w=>digest('telegram:mini:'+clientIp+'|1800|'+w))
      await sql`delete from rate_buckets where bucket=any(${ownLimits}::text[])`
      const [remaining]=await sql`select (select count(*) from telegram_accounts where telegram_id=${telegramId})::int +
        (select count(*) from telegram_webapp_assertions where assertion_hash=${fingerprint})::int as rows`
      assert.equal(remaining.rows,0)
    },
  }
}
