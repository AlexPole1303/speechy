// Run from the repository root with: node --env-file=.env.local tests/telegram-browser.mjs
// Local UI and real server/database, isolated bot credentials and in-memory bot delivery.
import assert from 'node:assert/strict';
import {createHmac,randomBytes,randomInt,randomUUID} from 'node:crypto';
import {mkdir, readFile, writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {createServer} from 'vite';
import {devices,webkit} from 'playwright';
import {installedPhone} from './installed-phone.mjs';
import {digest,transaction} from '../server/db.js';
import {telegramWebhook,validateTelegramInitData} from '../server/telegram.js';

const output='test-results/telegram-pages';
const port=Number(process.env.SPEECHY_TELEGRAM_TEST_PORT||4293),origin='http://127.0.0.1:'+port;
const token='000000:qa-browser-offline-'+randomUUID();
const originIP='qa-tg-ui-'+randomUUID();
Object.assign(process.env,{APP_ORIGIN:origin,TELEGRAM_BOT_TOKEN:token,TELEGRAM_BOT_USERNAME:'SpeechyOfflineTestBot',TELEGRAM_WEBHOOK_SECRET:'offline-'+randomUUID()});
const accounts=[],tgIds=[],challenges=new Set(),assertions=[];
let srv,browser,stage='setup';const report={origin,scenarios:[],browserErrors:[],cleanup:null};
let officialSdk;
const sdkUrl='https://telegram.org/js/telegram-web-app.js?65';
async function telegramSdk(){
  if(!officialSdk){
    if(process.env.SPEECHY_QA_TELEGRAM_SDK)officialSdk=await readFile(process.env.SPEECHY_QA_TELEGRAM_SDK,'utf8');
    else {const response=await fetch(sdkUrl,{signal:AbortSignal.timeout(18000)});assert(response.ok);officialSdk=await response.text();}
    report.sdk={url:sdkUrl,sha256:digest(officialSdk),bytes:Buffer.byteLength(officialSdk)};
  }
  return officialSdk;
}
const started=Date.now();
const cleanLog=m=>String(m).replace(/(?:https?:\/\/[^\s]+|[\w-]{24}\.[\w-]{43}|[\w-]{43,}|tgWebAppData=[^\s]+)/g,'[redacted]').slice(0,350);
const ok=name=>{report.scenarios.push(name);console.log('PASS',name);};
function id(){const n=7_950_000_000_000+randomInt(800_000_000);tgIds.push(n);return n;}
async function profile(role,tg){
  const rec={id:randomUUID(),username:'tgpages_'+randomBytes(8).toString('hex'),token:randomBytes(32).toString('base64url')};
  await transaction(async sql=>{
    await sql`insert into accounts(id,username,name,role,level,password_hash,recovery_hash) values(${rec.id},${rec.username},'Speechy QA',${role},'A2','fixture','fixture')`;
    await sql`insert into sessions(token_hash,user_id,expires_at) values(${digest(rec.token)},${rec.id},now()+interval '30 minutes')`;
    if(tg)await sql`insert into telegram_accounts(telegram_id,user_id) values(${String(tg)},${rec.id})`;
  });accounts.push(rec);return rec;
}
function signed(tg,startParam,secondsAgo=0){
  const params=new URLSearchParams({user:JSON.stringify({id:tg,first_name:'Speechy QA'}),query_id:randomUUID(),auth_date:String(Math.floor(Date.now()/1000)-secondsAgo)});
  if(startParam)params.set('start_param',startParam);
  const mac=createHmac('sha256','WebAppData').update(token).digest();
  params.set('hash',createHmac('sha256',mac).update([...params].sort(([a],[b])=>a.localeCompare(b)).map(([k,v])=>k+'='+v).join('\n')).digest('hex'));
  const raw=params.toString();if(!secondsAgo)assertions.push(validateTelegramInitData(raw,token).assertion);return raw;
}
async function confirmation(challenge,tg){
  let captured;
  const original=globalThis.fetch;
  globalThis.fetch=async (address,options)=>{
    const url=new URL(address);if(url.hostname!=='api.telegram.org')return original(address,options);
    assert.equal(url.pathname.split('/').at(-1),'sendMessage');
    const body=JSON.parse(options.body);assert.equal(String(body.chat_id),String(tg));
    captured=body.reply_markup.inline_keyboard[0][0].url;
    return new Response(JSON.stringify({ok:true}),{status:200});
  };
  try{
    const res={statusCode:0,setHeader(){},end(){}};
    await telegramWebhook({method:'POST',headers:{'x-telegram-bot-api-secret-token':process.env.TELEGRAM_WEBHOOK_SECRET},body:{message:{from:{id:tg,first_name:'Speechy QA'},chat:{id:tg,type:'private'},text:'/start login_'+challenge}}},res);
    assert.equal(res.statusCode,200);assert(captured && new URL(captured).origin===origin);return captured;
  }finally{globalThis.fetch=original;}
}
const pageActions=new WeakMap();
async function context({account,mini=false,english=false,dark=false,phone=false,installed=phone&&!mini}={}){
  const ctx=await browser.newContext({...phone?devices['iPhone 13']:{viewport:{width:1070,height:830}},locale:'ru-RU',serviceWorkers:'block'});
  await installedPhone(ctx,installed);
  pageActions.set(ctx,[]);
  if(account)await ctx.addCookies([{name:'speechy_session',value:account.token,url:origin,httpOnly:true,sameSite:'Lax'}]);
  await ctx.route('https://t.me/**',r=>r.fulfill({status:200,body:'Offline Telegram test'}));
  await ctx.route('https://telegram.org/js/**',async r=>r.fulfill({status:200,contentType:'text/javascript',body:await telegramSdk()}));
  await ctx.setExtraHTTPHeaders({'x-vercel-forwarded-for':originIP});
  await ctx.addInitScript(({mini,english,dark})=>{
    if(mini){window.qaTelegramMethods=[];window.TelegramWebviewProxy={postEvent(name,params){
      window.qaTelegramMethods.push(name);
      if(name==='web_app_open_link')window.qaOpenedAddress=JSON.parse(params).url;
    }};}
    if(english)localStorage.setItem('speechy-ui-language','en');
    if(dark)localStorage.setItem('speechy-theme-v2','dark');
  },{mini,english,dark});
  ctx.on('page',p=>{
    p.on('request',req=>{if(req.method()==='POST'&&new URL(req.url()).pathname==='/api/speechy')pageActions.get(ctx).push(req.postDataJSON().action);});
    p.on('pageerror',e=>report.browserErrors.push(cleanLog(e.name+' '+e.message)));
    p.on('response',async r=>{try{if(r.request().method()==='POST' && new URL(r.url()).pathname==='/api/speechy' && r.request().postDataJSON().action==='telegram.begin'){const b=await r.json();if(b.challenge)challenges.add(b.challenge);}}catch{}});
  });return ctx;
}
const scene=(p,s)=>p.locator('.tg-flow-scene[data-step="'+s+'"]');
async function wait(p,s){await scene(p,s).waitFor({timeout:15000});assert.equal(await p.locator('.tg-flow-scene').count(),1);}
async function state(ctx){const response=await ctx.request.post(origin+'/api/speechy',{data:{action:'state'}});assert.equal(response.status(),200);return response.json();}
async function open(p,{link=false,english=false}={}){
  await p.locator('a.tg-launcher').click();await wait(p,'open');
  assert.equal(await p.locator('.sp-auth-formbox').count(),0);
  const btn=p.locator('a.tg-primary');await btn.waitFor();const href=await btn.getAttribute('href');
  const url=new URL(href),challenge=url.searchParams.get('start').slice(6);assert.equal(url.origin,'https://t.me');assert.equal(challenge.length,24);challenges.add(challenge);
  assert.equal(new URL(p.url()).hash,'#/'+(link?'telegram-link':'telegram')+'/open');
  const popupPromise=p.waitForEvent('popup',{timeout:7500});await btn.click();const popup=await popupPromise;await popup.close();await p.bringToFront();await wait(p,'wait');return challenge;
}
async function snap(page,name){await page.screenshot({path:join(output,name+'.png'),animations:'disabled',mask:[page.locator('.tg-qr'),page.locator('#tg-proof-link'),page.locator('.tg-manual input')]});}
async function clear(){
  return transaction(async sql=>{
    for(const c of challenges)await sql`delete from telegram_logins where challenge=${c}`;
    for(const h of assertions)await sql`delete from telegram_webapp_assertions where assertion_hash=${h}`;
    for(const a of accounts)await sql`delete from accounts where id=${a.id} and username=${a.username}`;
    for(const who of tgIds)await sql`delete from accounts where id in (select user_id from telegram_accounts where telegram_id=${String(who)})`;
    const keys=[];for(let window=Math.floor(started/1800000);window<=Math.floor(Date.now()/1800000);window++)for(const type of ['begin','mini'])keys.push(digest('telegram:'+type+':'+originIP+'|1800|'+window));
    await sql`delete from rate_buckets where bucket=any(${keys}::text[])`;
    const [remaining]=await sql`select (select count(*) from accounts where id=any(${accounts.map(a=>a.id)}::uuid[]))::int as profiles,
      (select count(*) from telegram_accounts where telegram_id=any(${tgIds.map(String)}::bigint[]))::int as telegram_accounts,
      (select count(*) from telegram_logins where challenge=any(${[...challenges]}::text[]))::int as requests,
      (select count(*) from telegram_webapp_assertions where assertion_hash=any(${assertions}::text[]))::int as assertions`;
    assert(Object.values(remaining).every(n=>n===0));return {...remaining};
  });
}
try{
  await mkdir(output,{recursive:true});assert(process.env.DATABASE_URL,'DATABASE_URL is needed for isolated test profiles.');
  srv=await createServer({logLevel:'error',server:{port,host:'127.0.0.1',strictPort:true}});await srv.listen();
  browser=await webkit.launch();report.webkit=browser.version();
  const studentTg=id(),teacherTg=id(),student=await profile('student',studentTg),teacher=await profile('teacher');
  const first=await context({phone:true}),p=await first.newPage();
  stage='student deep link and step navigation';
  await p.goto(origin+'/#/dictionary');const challenge=await open(p);
  assert.equal(await p.locator('html').getAttribute('data-entry'),'app');
  await p.reload();await wait(p,'wait');assert.equal(new URL(await p.locator('a.tg-secondary').getAttribute('href')).searchParams.get('start'),'login_'+challenge);
  await snap(p,'01-wait');await p.getByRole('button',{name:'У меня уже есть ссылка'}).click();await wait(p,'method');
  await p.getByRole('button',{name:/Вставить ссылку/}).click();await wait(p,'paste');await p.locator('#tg-proof-link').fill('https://example.test/');
  await p.getByRole('button',{name:'Подтвердить вход',exact:true}).click();await p.getByRole('alert').waitFor();
  await p.goBack();await wait(p,'method');await p.getByRole('button',{name:/Показать QR-код/}).click();await wait(p,'qr');
  await p.getByRole('button',{name:'Назад',exact:true}).click();await wait(p,'method');await p.getByRole('button',{name:/Вставить ссылку/}).click();await wait(p,'paste');
  ok('Переходы по страницам, отдельная форма ссылки, проверка ввода, браузерный и экранный «Назад», ожидание после reload');
  stage='student login by confirmation link';
  const grant=await confirmation(challenge,studentTg),foreign=await context({phone:true,installed:false}),fp=await foreign.newPage();
  await fp.goto(grant);await wait(fp,'return-method');assert(!new URL(fp.url()).hash.includes('.'));
  assert.equal(await fp.locator('html').getAttribute('data-entry'),'telegram-return');
  await fp.getByRole('button',{name:/Скопировать ссылку/}).click();await wait(fp,'return-copy');await fp.reload();await wait(fp,'return-copy');
  await fp.getByRole('button',{name:'Скопировать подтверждение'}).click();
  await p.bringToFront();await p.locator('#tg-proof-link').fill(grant);await p.getByRole('button',{name:'Подтвердить вход',exact:true}).click();
  await p.waitForURL(u=>u.hash==='#/dictionary',{timeout:15000});const st=await state(first);assert.equal(st.user.id,student.id);assert.equal(st.user.role,'student');assert.equal((await state(foreign)).user,null);
  assert(pageActions.get(foreign).every(action=>action==='telegram.return'));
  await p.reload();await p.locator('.sp-search').waitFor();
  ok('Возврат ученика на исходный /dictionary после вставки настоящей ссылки, отсутствие авторизации на втором устройстве');
  await first.close();await foreign.close();
  stage='teacher linking with QR';
  const owner=await context({account:teacher}),op=await owner.newPage();await op.goto(origin+'/#/account');const ownChallenge=await open(op,{link:true});
  const ownGrant=await confirmation(ownChallenge,teacherTg),phone=await context({phone:true,installed:false}),scan=await phone.newPage();await scan.goto(ownGrant);await wait(scan,'return-method');
  await op.bringToFront();await wait(op,'method');await op.getByRole('button',{name:/Показать QR-код/}).click();await wait(op,'qr');await op.locator('.tg-qr').waitFor();
  await op.reload();await op.locator('.tg-qr').waitFor();const data=await op.locator('.tg-qr').getAttribute('src');assert(data.startsWith('data:image/'));await snap(op,'02-qr-redacted');
  await scan.bringToFront();await scan.getByRole('button',{name:/Сканировать QR-код/}).click();await wait(scan,'return-scan');
  await scan.locator('input[type=file]').setInputFiles({name:'speechy-qa.gif',mimeType:'image/gif',buffer:Buffer.from(data.split(',')[1],'base64')});await wait(scan,'return-done');
  await op.bringToFront();await op.waitForURL(u=>u.hash==='#/account',{timeout:15000});const stTeacher=await state(owner);assert.equal(stTeacher.user.role,'teacher');assert.equal(stTeacher.user.id,teacher.id);assert.equal(stTeacher.telegramLinked,true);assert.equal((await state(phone)).user,null);
  assert(pageActions.get(phone).every(action=>action==='telegram.return'));
  ok('Привязка действующего преподавателя сканированием изображения QR-кода на другом устройстве; роли и сессии изолированы');await owner.close();await phone.close();
  stage='native signed Telegram mini-app';
  const mini=await context({mini:true}),mp=await mini.newPage(),launch=signed(teacherTg);
  const launched=mp.waitForResponse(r=>r.request().method()==='POST' && new URL(r.url()).pathname==='/api/speechy' && r.request().postDataJSON().action==='telegram.webapp');
  await mp.goto(origin+'/?telegram=1#'+new URLSearchParams({tgWebAppData:launch}));assert.equal((await launched).status(),200);
  await mp.waitForURL(u=>u.hash==='#/home',{timeout:15000});
  await mp.waitForFunction(()=>typeof window.Telegram?.WebApp?.openLink==='function'&&typeof window.Telegram.WebApp.ready==='function');
  await mp.reload();assert.equal((await state(mini)).user.id,teacher.id);
  const fresh=await context({mini:true}),replayed=await fresh.request.post(origin+'/api/speechy',{data:{action:'telegram.webapp',initData:launch,intent:'login'}});assert.equal(replayed.status(),409);
  ok('Подписанный запуск Mini App открыл действующий профиль; его сессия пережила reload, повтор в чистой сессии отклонён');await mini.close();await fresh.close();
  stage='signed native phone and independent installed/browser windows';
  const native=await context({mini:true,phone:true,installed:false}),gate=await native.newPage();
  const payload=new URLSearchParams({tgWebAppData:signed(studentTg,'dictionary'),tgWebAppVersion:'8.0',tgWebAppPlatform:'ios'});
  const phoneAuth=gate.waitForResponse(r=>r.request().method()==='POST'&&new URL(r.url()).pathname==='/api/speechy'&&r.request().postDataJSON().action==='telegram.webapp');
  await gate.goto(origin+'/?telegram=1&section=call#'+payload);assert.equal((await phoneAuth).status(),200);
  await gate.locator('html[data-entry="app"][data-telegram-app] .sp-search').waitFor();
  assert.equal(pageActions.get(native)[0],'telegram.webapp');
  assert.equal((await state(native)).user.id,student.id);
  assert.equal(new URL(gate.url()).hash,'#/dictionary');assert(!new URL(gate.url()).searchParams.has('section'));
  assert.equal(await gate.evaluate(()=>window.qaTelegramMethods.filter(name=>name==='web_app_request_fullscreen').length),1);
  await gate.evaluate(()=>location.hash='/classroom');await gate.locator('.cc').waitFor();await gate.reload();await gate.locator('.cc').waitFor();
  assert.equal(new URL(gate.url()).hash,'#/classroom');assert.equal(await gate.evaluate(()=>window.qaTelegramMethods.filter(name=>name==='web_app_request_fullscreen').length),0);
  const olderLaunch=signed(studentTg,'home',900);
  const own=await native.request.post(origin+'/api/speechy',{data:{action:'telegram.webapp',initData:olderLaunch,resume:true,intent:'login'}});
  assert.equal(own.status(),200);assert.equal((await own.json()).existing,true);assert.equal(own.headers()['set-cookie'],undefined);
  const mismatched=await native.request.post(origin+'/api/speechy',{data:{action:'telegram.webapp',initData:signed(teacherTg,'home',900),resume:true}});assert.equal(mismatched.status(),409);
  const ordinary=await context({phone:true,installed:false}),phoneTab=await ordinary.newPage();
  await phoneTab.goto(origin+'/?telegram=1#'+payload);await phoneTab.locator('html[data-entry="install"] #sp-install-guide').waitFor();
  assert.deepEqual(pageActions.get(ordinary),[]);assert.equal((await state(ordinary)).user,null);
  assert.equal((await ordinary.request.post(origin+'/api/speechy',{data:{action:'telegram.webapp',initData:olderLaunch,resume:true}})).status(),403);
  const plainBridge=await context({mini:true,phone:true,installed:false}),plain=await plainBridge.newPage();
  await plain.goto(origin+'/school');await plain.locator('html[data-entry="install"] #sp-install-guide').waitFor();assert.deepEqual(pageActions.get(plainBridge),[]);
  await plain.goto(origin+'/?telegram=1&section=dictionary');await plain.locator('html[data-entry="install"] #sp-install-guide').waitFor();
  assert.deepEqual(pageActions.get(plainBridge),[]);assert.equal(await plain.locator('.tg-flow').count(),0);
  const invalid=await context({mini:true,phone:true,installed:false}),denied=await invalid.newPage();
  const invalidLaunch=new URLSearchParams(olderLaunch);invalidLaunch.set('hash','0'.repeat(64));
  await denied.goto(origin+'/?telegram=1#'+new URLSearchParams({tgWebAppData:invalidLaunch.toString(),tgWebAppVersion:'8.0',tgWebAppPlatform:'ios'}));
  await denied.getByRole('alert').waitFor();await denied.getByRole('button',{name:'Повторить'}).click();await denied.getByRole('alert').waitFor();
  assert.deepEqual(pageActions.get(invalid),['telegram.webapp','telegram.webapp']);assert.equal(await denied.locator('.sp-app').count(),0);
  await invalid.close();
  ok('Подлинный Mini App открыл словарь после подписанной проверки, сохранил раздел после reload и запросил fullscreen один раз. Вкладка без моста и обычная ссылка внутри Telegram открыли только установку.');
  await native.close();await ordinary.close();await plainBridge.close();
  stage='same browser return retains invite';
  const same=await context(),start=await same.newPage();await start.goto(origin+'/?join=QATEST#/practice/listening');const direct=await open(start),directGrant=await confirmation(direct,studentTg);
  const sibling=await same.newPage();await sibling.goto(directGrant);
  await sibling.waitForURL(u=>u.hash.startsWith('#/classroom') && u.hash.includes('QATEST'),{timeout:15000});assert.equal((await state(same)).user.id,student.id);
  ok('Подтверждение в другом окне исходного браузера сохраняет приглашение класса');await same.close();
  stage='expired and cancelled request';
  const exp=await context({dark:true,english:true,phone:true}),ep=await exp.newPage();await ep.goto(origin+'/#/login');const old=await open(ep,{english:true});
  assert.equal(await ep.locator('html').getAttribute('data-theme'),'dark');await snap(ep,'03-dark-en');
  await transaction(sql=>sql`update telegram_logins set expires_at=now()-interval '1 second' where challenge=${old}`);
  await wait(ep,'expired');await ep.reload();await wait(ep,'expired');assert.equal(await scene(ep,'expired').getByRole('heading').innerText(),'This request has expired');
  await ep.locator('.tg-primary').click();await wait(ep,'open');const again=await ep.locator('a.tg-primary').getAttribute('href');const next=new URL(again).searchParams.get('start').slice(6);assert.notEqual(next,old);challenges.add(next);
  await ep.locator('.tg-close').click();await ep.waitForURL(u=>u.hash==='#/login');assert.equal((await transaction(sql=>sql`select 1 from telegram_logins where challenge=${next}`)).length,0);
  ok('Истечение, reload, новый запрос и отмена на сервере; английский язык и тёмная тема');await exp.close();
  assert.deepEqual(report.browserErrors,[]);report.pass=true;
}catch(e){report.pass=false;report.failure={stage,message:cleanLog(e.message)};console.error('FAIL',stage,report.failure.message);process.exitCode=1;}
finally{
  await browser?.close();await srv?.close();
  if(process.env.DATABASE_URL)try{report.cleanup=await clear();}catch(e){report.pass=false;report.cleanup={error:e.name};process.exitCode=1;}
  report.wallSeconds=Math.round((Date.now()-started)/1000);await writeFile(join(output,'report.json'),JSON.stringify(report,null,2)+'\n');
}
