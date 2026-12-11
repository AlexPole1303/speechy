import {installedContext} from './installed-phone.mjs';
import assert from 'node:assert/strict'
import {randomUUID,randomBytes} from 'node:crypto'
import {mkdir,mkdtemp,readFile,writeFile,rm} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {resolve,extname,sep,join} from 'node:path'
import {createServer} from 'node:http'
import {httpHandler} from '../server/http.js'
import {webkit,devices} from 'playwright'
import {transaction,digest} from '../server/db.js'
import {captureListeningDesign} from './call-visual-capture.mjs'
const design=process.env.SPEECHY_LISTENING_DESIGN==='1'
// Standalone CI: node --env-file=.env.local tests/listening-playback-browser.mjs.
const mime={'.html':'text/html; charset=utf-8','.js':'text/javascript','.css':'text/css','.json':'application/json','.webp':'image/webp','.woff2':'font/woff2','.svg':'image/svg+xml','.png':'image/png'}
let server,isolatedDist,origin=process.env.SPEECHY_TEST_ORIGIN
if(!origin){
  const dist=process.env.SPEECHY_TEST_DIST?resolve(process.env.SPEECHY_TEST_DIST):await mkdtemp(join(tmpdir(),'speechy-listening-ui-'))
  if(!process.env.SPEECHY_TEST_DIST){
    isolatedDist=dist
    const {build}=await import('vite')
    await build({logLevel:'error',build:{outDir:dist,emptyOutDir:false}})
  }
  server=createServer(async(req,res)=>{
    const path=new URL(req.url,'http://localhost').pathname
    if(path==='/api/speechy'||path==='/api/media')return httpHandler(req,res,path==='/api/media')
    try{const file=resolve(dist,'.'+(path==='/'?'/index.html':decodeURIComponent(path)));if(!file.startsWith(dist+sep))throw Error()
      const bytes=await readFile(file);res.writeHead(200,{'Content-Type':mime[extname(file)]||'application/octet-stream'});res.end(bytes)
    }catch{res.writeHead(404);res.end()}
  })
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));origin='http://127.0.0.1:'+server.address().port
}
const out=process.env.SPEECHY_LISTENING_REPORT||'test-results/listening-playback'
const fixture=resolve('deliverables/English-A2.wav'),prefix='listenqa_',profiles=[], report={origin,errors:[],studentResponses:[]}
const browser=await webkit.launch();let teacherPage,studentPage
async function person(role,phone=false){
  const id=randomUUID(),username=prefix+randomBytes(8).toString('hex'),cookie=randomBytes(32).toString('base64url')
  await transaction(async sql=>{await sql`insert into accounts(id,username,name,role,level,password_hash,recovery_hash) values(${id},${username},'Audio QA',${role},'A2','fixture','fixture')`;await sql`insert into sessions(token_hash,user_id,expires_at) values(${digest(cookie)},${id},now()+interval '20 minutes')`})
  profiles.push({id,username});const context=await installedContext(browser,{...phone?devices['iPhone 13']:{viewport:{width:1100,height:840}},locale:'ru-RU',serviceWorkers:'block'})
  await context.addCookies([{name:'speechy_session',value:cookie,url:origin}]);return {id,context}
}
async function api(ctx,action,payload={},wanted=200){const r=await ctx.request.post(origin+'/api/speechy',{data:{...payload,action},timeout:120_000}),result=await r.json();assert.equal(r.status(),wanted,action+' '+String(result.error||''));return result}
function waitAction(p,a,mode){return p.waitForResponse(r=>r.request().method()==='POST'&&r.request().url().endsWith('/api/speechy')&&r.request().postDataJSON().action===a&&(!mode||r.request().postDataJSON().mode===mode),{timeout:100_000})}
const nap=ms=>new Promise(r=>setTimeout(r,ms))
try{
 await mkdir(out,{recursive:true})
 const teacher=await person('teacher'),student=await person('student',true),outsider=await person('student')
 const t=teacher.context,s=student.context
 const {class:group}=await api(t,'class.create',{name:'Listening practice QA'});await api(s,'class.join',{code:group.code})
 const make=(prompt,text,answer,options)=>({id:randomUUID(),type:'listening',prompt,audioText:text,answer,options,hint:'Дослушайте запись.',explanation:'В записи звучит нужное слово.'})
 const first=make('Где предлагается встретиться?','At the station.','At the station',['At the station','At home','At school'])
 const second=make('Какой день назван?','We will meet at the station on Saturday.','Saturday',['Monday','Saturday','Friday'])
 const {lesson}=await api(t,'lesson.save',{title:'Слушаем сообщение',level:'A2',items:[first,second]})
 const p=teacherPage=await t.newPage();p.on('pageerror',e=>report.errors.push(e.message));p.on('requestfailed',q=>{const u=new URL(q.url());if(u.pathname.startsWith('/assets/'))(report.failedAssets??=[]).push(u.pathname)})
 await p.goto(origin+'/#/editor?id='+lesson.id+'&step=exercises')
 const card=p.locator('#cc-item-'+first.id);await card.waitFor()
 if(!await card.locator('input[type=file]').count())await card.locator('.cc-item-label').click()
 const up=waitAction(p,'media.upload'),chooser=p.waitForEvent('filechooser')
 await card.getByRole('button',{name:'Загрузить аудиофайл'}).focus();await p.keyboard.press('Enter');await (await chooser).setFiles(fixture)
 const orig=(await (await up).json()).url
 await card.getByLabel('Начало фрагмента, с').fill('0.4');await card.getByLabel('Конец фрагмента, с').fill('2.4')
 await card.getByLabel('Прослушивания',{exact:true}).selectOption('limited');await card.getByLabel('Число прослушиваний').fill('2')
 await card.getByLabel('Внутренняя расшифровка').fill('Private teacher note for the whole recording.')
 const save=waitAction(p,'lesson.save');await p.getByRole('button',{name:'Сохранить',exact:true}).click();const saved=(await (await save).json()).lesson
 const item=saved.items[0];assert.equal(item.listening.start,.4);assert.equal(item.listening.end,2.4);assert(item.listening.clipUrl&&item.listening.clipUrl!==orig);assert.equal(item.listening.limit,2)
 const raw=await t.request.get(origin+orig),clip=await t.request.get(origin+item.listening.clipUrl);assert(raw.ok()&&clip.ok())
 const clipBytes=await clip.body(),sourceBytes=await raw.body();assert.equal(clipBytes.length,44+32000*2);assert(sourceBytes.length>clipBytes.length)
 const originalSamples=sourceBytes.length,expectedFirst=clipBytes.subarray(44,100)
 report.crop={sourceBytes:originalSamples,seconds:2,clipBytes:clipBytes.length}
 await p.screenshot({path:out+'/teacher.png'});if(design)await captureListeningDesign(p,out,'crop','.cc-audio-range')
 await p.goto(origin+'/#/editor?id='+lesson.id+'&step=publish&classId='+group.id);const target=p.locator('.cc-group-check input');await target.first().waitFor();await target.first().check()
 const publishing=waitAction(p,'assignment.publish');await p.getByRole('button',{name:'Назначить',exact:true}).click();const [assignment]=(await (await publishing).json()).assignments
 const launch=await api(s,'practice.start',{kind:'assignment',id:assignment.id});const attempt=launch.attempt
 assert.equal(attempt.items.length,2)
 for(const i of attempt.items){assert(i.listening.managed);for(const field of ['audioText','audioUrl','answer','sourceQuote','transcript','clipUrl'])assert(!Object.hasOwn(i,field));assert(!JSON.stringify(i).includes('Private teacher note'))}
 assert.equal((await s.request.get(origin+orig)).status(),404);assert.equal((await s.request.get(origin+item.listening.clipUrl)).status(),404)
 const mode=(mode,args={},expected=200,index=0)=>api(s,'practice.playback',{id:attempt.id,index,mode,...args},expected)
 const status=()=>mode('status')
 assert.deepEqual((await status()).used,0)
 const req=randomUUID(),concurrent=await Promise.all([mode('open',{requestId:req}),mode('open',{requestId:req})])
 assert.equal(concurrent[0].active.id,concurrent[1].active.id);assert.equal(concurrent[0].used,0)
 const ticket=concurrent[0].active
 assert.equal((await outsider.context.request.get(origin+ticket.url)).status(),404)
 assert.equal((await s.request.head(origin+ticket.url)).status(),200);assert.equal((await s.request.get(origin+ticket.url,{headers:{Range:'bytes=9999999-'}})).status(),416);assert.equal((await status()).used,0)
 const chunk=await Promise.all([0,1].map(()=>s.request.get(origin+ticket.url,{headers:{Range:'bytes=44-99'}})))
 assert(chunk.every(r=>r.status()===206));assert((await chunk[0].body()).equals(expectedFirst));assert.equal((await status()).used,1)
 report.concurrency={sameTicket:true,headAndInvalidRangeSpent:0,twoRangesSpent:1,outsiderStatus:404,originalStudentStatus:404}
 const l=studentPage=await s.newPage();l.on('pageerror',e=>report.errors.push(e.message))
 l.on('response',r=>{if(r.request().method()==='POST'&&r.url().endsWith('/api/speechy')){const {action,mode,index}=r.request().postDataJSON();report.studentResponses.push([action,mode??null,index??null,r.status()])}})
 await l.goto(origin+'/#/practice/assignment/'+assignment.id)
 await l.getByRole('button',{name:'Продолжить запись'}).click();await l.getByRole('button',{name:'Пауза'}).waitFor()
 await nap(700);await l.getByRole('button',{name:'Пауза'}).click();await l.getByRole('button',{name:'Продолжить запись'}).waitFor()
 let paused;for(let i=0;i<16;i++){paused=await status();if(paused.active.positionMs>300)break;await nap(120)}
 assert(paused.active.positionMs>=300);assert.equal(paused.used,1)
 await l.reload();await l.getByRole('button',{name:'Продолжить запись'}).click();await l.getByRole('button',{name:'Прослушать ещё раз'}).waitFor({timeout:25_000})
 let finished=await status();assert.equal(finished.used,1);assert(finished.heard);assert.equal(finished.active,null)
 await l.getByRole('button',{name:'Прослушать ещё раз'}).click();await l.waitForFunction(()=>document.querySelector('.sk-play')?.disabled&&document.querySelector('.sk-listen-cue')?.innerText.includes('0'),null,{timeout:22_000})
 for(let i=0;i<20;i++){finished=await status();if(!finished.active&&finished.used===2)break;await nap(200)};assert.equal(finished.used,2);assert.equal(finished.active,null);await mode('open',{requestId:randomUUID()},409)
 assert.equal((await s.request.get(origin+ticket.url)).status(),410)
 await l.screenshot({path:out+'/student.png'});if(design)await captureListeningDesign(l,out,'player','.sk-player')
 report.classRecording={pauseMs:paused.active.positionMs,usedAfterReload:1,usedAtLimit:2,closedPermissionStatus:410}
 await l.getByRole('button',{name:item.answer,exact:true}).click()
 await l.getByRole('button',{name:'Проверить',exact:true}).click();await l.getByRole('button',{name:'Далее',exact:true}).click()
 await l.getByRole('heading',{name:second.prompt}).waitFor();await l.locator('.sk-play:not([disabled])').waitFor();const ttsResponse=waitAction(l,'practice.playback','open'),ttsBytes=l.waitForResponse(r=>r.request().method()==='GET'&&new URL(r.url()).pathname==='/api/media'&&[200,206].includes(r.status()))
 await l.getByRole('button',{name:'Прослушать запись'}).click();const tts=(await (await ttsResponse).json());assert.equal(tts.limit,null);assert(tts.active?.url)
 await l.getByRole('button',{name:'Прослушать ещё раз'}).waitFor({timeout:50_000})
 const mediaResponse=await ttsBytes,audioType=await mediaResponse.headerValue('content-type');assert(audioType.startsWith('audio/'))
 await l.screenshot({path:out+'/unlimited.png'})
 const ttsState=await mode('status',{},200,1);assert(ttsState.heard);assert.equal(ttsState.remaining,null);assert.equal(ttsState.used,1)
 await l.getByRole('button',{name:second.answer,exact:true}).click();await l.getByRole('button',{name:'Проверить',exact:true}).click()
 const scoring=waitAction(l,'practice.finish');await l.getByRole('button',{name:'Результат',exact:true}).click();const result=await (await scoring).json();assert(result.attempt.finished);assert.equal(result.correct,2)
 await l.getByRole('heading',{name:'Задание сдано!',exact:true}).waitFor();await l.screenshot({path:out+'/result.png'})
 report.tts={heard:true,unlimited:true,used:1,audioType};report.studentScore=result.correct;assert.deepEqual(report.errors,[]);report.pass=true
 for(const name of ['teacher','student'])await rm(out+'/failure-'+name+'.png',{force:true})
}catch(e){report.pass=false;report.failure=e.message;for(const [p,n] of [[teacherPage,'teacher'],[studentPage,'student']])if(p)try{await p.screenshot({path:out+'/failure-'+n+'.png'});report[n+'Alerts']=await p.locator('[role=alert]').allTextContents()}catch{};process.exitCode=1;console.error(String(e.message).slice(0,350))}
finally{
 await browser.close();if(server)await new Promise(r=>server.close(r));if(isolatedDist)await rm(isolatedDist,{recursive:true,force:true});if(profiles.length)report.cleanup=await transaction(async sql=>{for(const p of profiles)await sql`delete from accounts where id=${p.id} and username=${p.username}`
 const buckets=profiles.flatMap(p=>[...['media','speech'].map(k=>digest(k+':'+p.id+'|86400|'+Math.floor(Date.now()/86400000))),digest('join:'+p.id+'|3600|'+Math.floor(Date.now()/3600000))]);await sql`delete from rate_buckets where bucket=any(${buckets}::text[])`
 const [left]=await sql`select count(*)::int as profiles from accounts where id=any(${profiles.map(p=>p.id)}::uuid[])`;return left})
 await writeFile(out+'/report.json',JSON.stringify(report,null,2));console.log(JSON.stringify(report))
}
