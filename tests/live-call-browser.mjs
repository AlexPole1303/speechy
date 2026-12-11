import {installedContext} from './installed-phone.mjs';
import assert from 'node:assert/strict'
import {randomUUID,randomBytes} from 'node:crypto'
import {resolve} from 'node:path'
import {mkdir,readFile,writeFile} from 'node:fs/promises'
import {chromium,devices,webkit} from 'playwright'
import {transaction,digest} from '../server/db.js'
import {captureCallDesign,serveCallBuild} from './call-visual-capture.mjs'
import {telegramCallFixture} from './telegram-call-fixture.mjs'
const built=process.env.SPEECHY_CALL_DIST?await serveCallBuild(process.env.SPEECHY_CALL_DIST):null
const origin=built?.origin||process.env.SPEECHY_TEST_ORIGIN||'http://127.0.0.1:4287'
const design=process.env.SPEECHY_CALL_DESIGN==='1'
const sample=process.env.SPEECHY_CALL_WAV
if(!sample||!process.env.DATABASE_URL)throw Error('Set SPEECHY_CALL_WAV and DATABASE_URL to run the real-audio call check.')
const id=randomUUID(),token=randomBytes(32).toString('base64url'),username='calltest_'+randomBytes(8).toString('hex')
const folder=process.env.SPEECHY_CALL_REPORT||'test-results/live-call-wizard'
const apple=process.env.SPEECHY_CALL_WEBKIT==='1'
const telegram=process.env.SPEECHY_CALL_TELEGRAM==='1'?await telegramCallFixture(origin):null
if(telegram&&!built)throw Error('Use SPEECHY_CALL_DIST for the local signed Telegram call check.')
const browser=apple?await webkit.launch():await chromium.launch({executablePath:process.env.PLAYWRIGHT_CHROME||undefined,args:['--use-fake-ui-for-media-stream','--use-fake-device-for-media-stream','--use-file-for-fake-audio-capture='+resolve(sample)]})
let auditPage
try {
  await transaction(async sql=>{
    await sql`insert into accounts(id,username,name,role,age,level,password_hash,recovery_hash) values(${id},${username},'Voice test','student',24,'A2','test-only','disabled')`
    if(telegram)await sql`insert into telegram_accounts(telegram_id,user_id) values(${telegram.telegramId},${id})`
    else await sql`insert into sessions(token_hash,user_id,expires_at) values(${digest(token)},${id},now()+interval '20 minutes')`
  })
  const options={...(apple||!design?devices['iPhone 13']:{viewport:{width:1280,height:880},deviceScaleFactor:1}),...(!apple?{permissions:['microphone']}:{}),serviceWorkers:'block'}
  const ctx=telegram?await browser.newContext(options):await installedContext(browser,options)
  if(telegram)await telegram.prepare(ctx)
  else await ctx.addCookies([{name:'speechy_session',value:token,url:origin}])
  await ctx.addInitScript(audio64=>{
    window.callAudit={types:[],rx:[],channels:[],peers:[],streams:[],voiceRing:false,tones:[],fixtureEvents:[]}
    const tone=OscillatorNode.prototype.start
    OscillatorNode.prototype.start=function(...args){window.callAudit.tones.push(Math.round(this.frequency.value));return tone.apply(this,args)}
    new MutationObserver(changes=>{
      if(changes.some(change=>change.target.matches?.('.lc-orbit.lc-voice')))window.callAudit.voiceRing=true
    }).observe(document,{subtree:true,attributes:true,attributeFilter:['class']})
    const make=RTCPeerConnection.prototype.createDataChannel
    RTCPeerConnection.prototype.createDataChannel=function(...args){
      const ch=make.apply(this,args);window.callAudit.channels.push(ch);window.callAudit.peers.push(this)
      ch.addEventListener('message',e=>{let v;try{v=JSON.parse(e.data)}catch{return}window.callAudit.types.push(v.type);if(v.type.endsWith('transcript.delta'))window.callAudit.rx.push([v.type,v.delta,Date.now(),v.start_ms,v.end_ms])})
      return ch
    }
    const md=Object.getPrototypeOf(navigator.mediaDevices),get=md.getUserMedia
    md.getUserMedia=async function(...args){if(window.callDenyOnce){window.callDenyOnce=false;throw new DOMException('Denied by fixture','NotAllowedError')}let s
      if(audio64){window.callAudit.fixtureEvents.push('request');const context=new AudioContext();window.callAudit.fixtureContext=context;await context.resume();window.callAudit.fixtureEvents.push('resumed');const data=Uint8Array.from(atob(audio64),ch=>ch.charCodeAt(0))
        const audio=await context.decodeAudioData(data.buffer),source=context.createBufferSource(),output=context.createMediaStreamDestination()
        source.buffer=audio;source.connect(output);source.start();s=output.stream
        window.callAudit.fixtureEvents.push('stream');window.callFixtureAudio={context,source,output}
      }else s=await get.apply(this,args)
      window.callAudit.streams.push(s);return s}
  },apple?(await readFile(sample)).toString('base64'):null)
  const p=await ctx.newPage(),errors=[];auditPage=p
  let delayedDialCancelled=false
  p.on('pageerror',e=>errors.push(e.message))
  p.on('response',async r=>{if(r.url().includes('/api/speechy')&&r.request().method()==='POST'&&r.status()>=400)console.log(r.request().postDataJSON().action,r.status(),(await r.json()).error)})
  const submitted=[],listeningChecks=[]
  p.on('request',req=>{if(req.method()!=='POST'||!req.url().endsWith('/api/speechy'))return;const body=req.postDataJSON()
    if(body.action==='live.start')submitted.push(body.selection)
    if(body.action==='recommendation.listen')listeningChecks.push({turnId:body.turnId,chars:body.transcript?.length,waveBytes:Math.floor((body.audio?.split(',')[1]?.length||0)*.75)})
  })
  p.on('response',res=>{const req=res.request();if(req.method()!=='POST'||!req.url().endsWith('/api/speechy'))return;const body=req.postDataJSON()
    if(body.action==='recommendation.listen'){const item=listeningChecks.find(x=>x.turnId===body.turnId);if(item)item.status=res.status()}
  })
  await mkdir(folder,{recursive:true})
  if(telegram)await telegram.verify(p)
  const visit=hash=>telegram?p.evaluate(hash=>{location.hash=hash},hash):p.goto(origin+'/'+hash)
  await visit('#/practice/conversation?word=receipt')
  await p.getByRole('heading',{name:'Выберите тему разговора'}).waitFor()
  await p.getByRole('button',{name:/receipt/}).click()
  await p.getByRole('heading',{name:'Что хотите потренировать?'}).waitFor()
  assert.equal(submitted.length,0);assert.equal(await p.evaluate(()=>window.callAudit.streams.length),0)
  await visit('#/training')
  await p.getByRole('button',{name:'Разговор',exact:true}).click()
  await p.getByRole('heading',{name:'Выберите тему разговора'}).waitFor()
  await p.screenshot({path:folder+'/topic.png'});if(design)await captureCallDesign(p,folder,'topic')
  await p.getByRole('button',{name:'Путешествия',exact:true}).click()
  if(design)await captureCallDesign(p,folder,'goal')
  await p.getByRole('button',{name:/Произношение/}).click()
  await p.getByRole('heading',{name:'Выберите сложность'}).waitFor()
  await p.goBack();await p.getByRole('heading',{name:'Что хотите потренировать?'}).waitFor()
  await p.getByRole('button',{name:/Произношение/}).click()
  await p.getByRole('button',{name:/^B1/}).click()
  await p.reload();assert.equal(await p.getByRole('button',{name:/^B1/}).getAttribute('aria-pressed'),'true')
  await p.screenshot({path:folder+'/level.png'});if(design)await captureCallDesign(p,folder,'level')
  assert.equal(submitted.length,0)
  let dialButton=p.getByRole('button',{name:'Начать звонок'})
  await p.evaluate(()=>{window.callDenyOnce=true})
  await dialButton.click();await p.getByRole('alert').filter({hasText:'Разрешите микрофон'}).waitFor()
  assert.equal(submitted.length,0)
  if(process.env.SPEECHY_TEST_FAST_HANGUP==='1') {
    let release
    const resumeNetwork=new Promise(resolve=>{release=resolve})
    const holdFirstDial=async route=>{
      const request=route.request()
      if(request.method()==='POST' && request.postDataJSON().action==='live.start') {
        await resumeNetwork
        await route.abort().catch(()=>{})
      } else await route.continue()
    }
    await p.route('**/api/speechy',holdFirstDial)
    try {
      const requestReady=p.waitForRequest(r=>r.method()==='POST' && r.postDataJSON()?.action==='live.start',{timeout:15000})
      await dialButton.click()
      const delayed=(await requestReady).postDataJSON()
      const end=p.waitForResponse(r=>r.request().method()==='POST' && r.request().postDataJSON().action==='live.end')
      await p.getByRole('button',{name:'Завершить',exact:true}).click()
      const cancelled=await end
      assert.equal(cancelled.request().postDataJSON().cancelPending,true)
      assert.equal((await cancelled.json()).practised,false)
      const late=await ctx.request.post(origin+'/api/speechy',{data:delayed})
      assert.equal(late.status(),409)
      assert.match((await late.json()).error,/уже завершён/)
      delayedDialCancelled=true
    } finally {release();await p.unroute('**/api/speechy',holdFirstDial)}
    dialButton=p.getByRole('button',{name:'Начать звонок'})
  }
  const t=Date.now()
  await dialButton.click()
  await p.getByRole('heading',{name:'Вы на связи'}).waitFor({timeout:38000})
  const setupMs=Date.now()-t
  const telegramGeometry=telegram?await telegram.geometry(p):null
  if(telegramGeometry){assert(telegramGeometry.hangupReachable);assert(telegramGeometry.hangupTop>=telegramGeometry.protectedTop);assert.equal(telegramGeometry.fullscreenRequestedOnReload,0)}
  await p.waitForFunction(()=>{
    const input=window.callAudit.rx.filter(x=>x[0]==='session.input_transcript.delta')
    const output=window.callAudit.rx.filter(x=>x[0]==='session.output_transcript.delta')
    if(input.map(x=>x[1]).join('').trim().length<9)return false
    const reply=output.filter(x=>x[2]>=input.at(-1)[2])
    const sentence=reply.map(x=>x[1]).join('').trim()
    return sentence.length>=10 && /[.!?]["”']?$/.test(sentence) && Date.now()-reply.at(-1)[2]>700 && window.callAudit.voiceRing
  },null,{timeout:50000})
  await p.getByRole('button',{name:'Выключить микрофон'}).click()
  const mute=await p.evaluate(()=>window.callAudit.streams.at(-1).getAudioTracks()[0].enabled)
  assert.equal(mute,false)
  const transport=await p.evaluate(async()=>{
    const s=await window.callAudit.peers.at(-1).getStats()
    return [...s.values()].filter(x=>x.type==='inbound-rtp'&&x.kind==='audio').map(x=>({packets:x.packetsReceived,bytes:x.bytesReceived}))
  })
  await mkdir(folder,{recursive:true})
  await p.screenshot({path:folder+'/connected.png'});if(design)await captureCallDesign(p,folder,'connected')
  const ending=p.waitForResponse(r=>r.request().method()==='POST'&&r.request().postDataJSON().action==='live.end')
  await p.getByRole('button',{name:'Завершить',exact:true}).click()
  const summary=await (await ending).json();await p.getByRole('heading',{name:'Итоги разговора'}).waitFor();await p.screenshot({path:folder+'/recap.png'});if(design)await captureCallDesign(p,folder,'recap')
  await p.waitForFunction(()=>window.callAudit.streams.every(s=>s.getTracks().every(t=>t.readyState==='ended')))
  let saved
  for(let i=0;i<20;i++){[saved]=await transaction(sql=>sql`select ended_at is not null as closed,finished,jsonb_array_length(messages) as turns,selection,a.xp from live_calls c join attempts a on a.id=c.attempt_id where c.user_id=${id} and a.finished limit 1`);if(saved?.finished)break;await new Promise(r=>setTimeout(r,350))}
  const messages=await p.evaluate(()=>({types:[...new Set(window.callAudit.types)],lastInputToNextOutputMs:(()=>{const last=window.callAudit.rx.filter(x=>x[0]==='session.input_transcript.delta').at(-1);const next=window.callAudit.rx.find(x=>x[0]==='session.output_transcript.delta' && x[2]>=last[2]);return next?next[2]-last[2]:null})(),heard:window.callAudit.rx.filter(x=>x[0]==='session.input_transcript.delta').map(x=>x[1]).join(''),spoken:window.callAudit.rx.filter(x=>x[0]==='session.output_transcript.delta').map(x=>x[1]).join('')}))
  assert.equal(errors.length,0);assert(transport.some(x=>x.packets>0));assert(saved.closed&&saved.finished&&saved.turns>=2)
  assert.deepEqual(summary.selection,{topic:'travel',goal:'pronunciation',level:'B1'});assert.equal(saved.xp,summary.xp);assert(summary.xp>0)
  assert(summary.learnerTurns.length&&summary.learnerTurns.every(t=>t.turnId&&t.role==='user'))
  const history=await (await ctx.request.post(origin+'/api/speechy',{data:{action:'live.history'}})).json();assert.equal(history.calls.length,1);assert.deepEqual(history.calls[0].selection,summary.selection)
  const own=await (await ctx.request.post(origin+'/api/speechy',{data:{action:'live.summary',attemptId:summary.attemptId}})).json();assert.equal(own.xp,summary.xp)
  const analysis=await ctx.request.post(origin+'/api/speechy',{data:{action:'recommendation.call',attemptId:summary.attemptId}})
  assert(analysis.ok())
  const {words:recapWords}=await analysis.json()
  for(const word of recapWords){
    if(word.term.toLowerCase()==='order' && /\bto order\b.*\b(?:cup|tea|coffee)\b/i.test(word.example)){
      assert.match(word.meaning,/заказ(?:ать|ывать)|сделать заказ/i)
    }
  }
  for(let i=0;i<80&&listeningChecks.some(item=>!item.status);i++)await new Promise(r=>setTimeout(r,300))
  assert(listeningChecks.length>=1&&listeningChecks.length<=2);assert(listeningChecks.every(e=>e.waveBytes<=320050&&e.status===200))
  const [notes]=await transaction(sql=>sql`select c.listening_notes from live_calls c where c.id=${summary.callId} and c.user_id=${id}`)
  const evidence=Object.values(notes.listening_notes||{}).map(v=>({state:v.state,confirmedIssue:Boolean(v.issue)}))
  if(design){
    const transcript=p.locator('.lc-transcript')
    await transcript.locator('summary').click();assert((await transcript.locator('li').count())>=2)
    await transcript.locator('summary').click()
    await p.getByRole('button',{name:'Ещё один разговор'}).click();await p.getByRole('button',{name:'История звонков'}).click()
    await p.locator('.lc-history button').first().click();await p.getByRole('heading',{name:'Итоги разговора'}).waitFor()
    if(process.env.SPEECHY_CALL_COMPARE_DIST){
      const earlier=await serveCallBuild(process.env.SPEECHY_CALL_COMPARE_DIST)
      try{
        await ctx.addCookies([{name:'speechy_session',value:token,url:earlier.origin}])
        const tab=await ctx.newPage();await tab.goto(earlier.origin+'/#/call')
        await tab.getByRole('button',{name:'История звонков'}).click();await tab.locator('.lc-history button').first().click()
        await captureCallDesign(tab,process.env.SPEECHY_CALL_COMPARE_REPORT||'test-results/call-design/before','recap');await tab.close()
      }finally{await earlier.close()}
    }
  }
  const tones=await p.evaluate(()=>window.callAudit.tones);assert(tones.includes(425)&&tones.includes(720)&&tones.includes(310))
  const result={origin,browser:apple?'WebKit':'Chromium',setupMs,transport,voiceRing:true,tones:[...new Set(tones)],delayedDialCancelled,microphoneStopped:true,legacyWordWasSetup:true,deniedMicRecovered:true,historyCount:history.calls.length,listeningChecks,evidence,learnerTurns:summary.learnerTurns.map(t=>t.text),recapWords:recapWords.map(({term,meaning})=>({term,meaning})),saved,...messages}
  if(telegramGeometry)result.telegram=telegramGeometry
  console.log(result);await writeFile(folder+'/report.json',JSON.stringify(result,null,2))
} catch(error){
  if(auditPage)try{await mkdir(folder,{recursive:true});await auditPage.screenshot({path:folder+'/failure.png'});const diagnostic=await auditPage.evaluate(()=>({headings:[...document.querySelectorAll('h1,h2')].map(n=>n.textContent),alerts:[...document.querySelectorAll('[role=alert]')].map(n=>n.textContent),fixture:window.callAudit?.fixtureEvents,fixtureContext:window.callAudit?.fixtureContext?.state,tones:window.callAudit?.tones,streams:window.callAudit?.streams.map(s=>s.getTracks().map(t=>[t.kind,t.readyState])),peer:window.callAudit?.peers.map(p=>[p.connectionState,p.iceConnectionState,p.signalingState]),channels:window.callAudit?.channels.map(c=>c.readyState),types:[...new Set(window.callAudit?.types||[])]}));console.log('Call check',diagnostic);await writeFile(folder+'/failure.json',JSON.stringify(diagnostic,null,2))}catch{}
  throw error
} finally {await browser.close();if(built)await built.close();await transaction(async sql=>{await sql`delete from accounts where id=${id}`;if(telegram)await telegram.clear(sql);const keys=['voice-call','call-listening','call-review'].map(bucket=>digest(bucket+':'+id+'|86400|'+Math.floor(Date.now()/86400000)));await sql`delete from rate_buckets where bucket=any(${keys}::text[])`})}
