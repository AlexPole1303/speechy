import {installedContext} from './installed-phone.mjs';
import assert from 'node:assert/strict';
import {randomBytes,randomUUID} from 'node:crypto';
import {mkdir,writeFile} from 'node:fs/promises';
import {webkit,devices} from 'playwright';
import {transaction,digest} from '../server/db.js';
import {words} from '../server/curriculum-words.js';

const origin=new URL(process.argv[2]).origin, out=process.argv[3]||'test-results/phone-navigation';
const id=randomUUID(), username='phone_'+id, token=randomBytes(32).toString('base64url');
const errors=[],checks=[];
let browser;
await mkdir(out,{recursive:true});
try {
  await transaction(async sql=>{
    await sql`insert into accounts(id,username,name,role,level,password_hash,recovery_hash) values(${id},${username},'Ирина','student','B1','fixture','fixture')`;
    await sql`insert into sessions(token_hash,user_id,expires_at) values(${digest(token)},${id},now()+interval '30 minutes')`;
  });
  browser=await webkit.launch();
  const context=await installedContext(browser,{...devices['iPhone 13'],viewport:{width:393,height:852},colorScheme:'dark',locale:'ru-RU',timezoneId:'Europe/Moscow'});
  await context.addCookies([{name:'speechy_session',value:token,url:origin,httpOnly:true,sameSite:'Lax'}]);
  const page=await context.newPage();
  page.setDefaultTimeout(25000);
  page.on('pageerror',e=>errors.push(e.message));
  await page.goto(origin);
  await page.locator('.sp-home').waitFor();
  await page.addStyleTag({content:':root {--sp-inset-top:59px!important;}'});
  async function route(hash,selector){
    await page.evaluate(h=>location.hash=h,hash);
    await page.locator(selector).first().waitFor();
    await page.waitForFunction(()=>!document.querySelector('[data-route-phase]'));
    await page.evaluate(()=>document.fonts.ready);
  }
  async function snap(name){await page.screenshot({path:out+'/'+name+'.png',animations:'disabled'});}
  const backs='.sp-header-back,.sp-back,.sp-word-back,.hb-back,.cc-back,.rw-back,.pref-back,.ex-nav>button,.pr-back,.lc-setup-nav [aria-label="Назад"]';
  async function singleBack(name){
    const visible=await page.locator(backs).evaluateAll(list=>list.filter(el=>el.getClientRects().length&&getComputedStyle(el).visibility!=='hidden').map(el=>el.getAttribute('aria-label')||el.textContent));
    assert.equal(visible.length,1,name+' '+JSON.stringify(visible));
    checks.push({page:name,back:visible[0]});
  }
  const word=words.find(v=>v.term==='allocate')||words[0];
  await route('#/word/'+word.id,'.sp-word-head');
  await singleBack('word');
  const top=await page.evaluate(()=>{
    const style=e=>getComputedStyle(e);
    const head=document.querySelector('.sp-word-head'),button=document.querySelector('.sp-word-back');
    return {html:style(document.documentElement).backgroundColor,body:style(document.body).backgroundColor,hero:style(head).backgroundColor,theme:document.querySelector('meta[name=theme-color]').content,mode:document.querySelector('meta[name=apple-mobile-web-app-status-bar-style]').content,top:head.getBoundingClientRect().top,backTop:button.getBoundingClientRect().top,topHit:document.elementFromPoint(10,2).closest('.sp-word-head')===head};
  });
  assert.equal(top.mode,'black-translucent');assert.equal(top.html,top.hero);assert.equal(top.body,top.hero);assert.equal(top.top,0);assert(top.backTop>=59);assert(top.topHit);
  assert.equal(await page.locator('.sp-audio-credit').count(),0);
  await snap('word');
  await route('#/profile','.sp-profile-avatar');await singleBack('profile');
  await route('#/handbook','.hb-page');await singleBack('topics');
  assert.equal(await page.locator('.hb-page a[href^="http"]').count(),0);
  assert(!/учебник|пособи|OpenAI/i.test(await page.locator('main').innerText()));
  await page.locator('.hb-chapters a').first().click();await page.locator('.hb-reader').waitFor();await singleBack('topic detail');
  await route('#/classroom?section=tasks','.cc-skill-links');await singleBack('class formats');
  await page.locator('.cc-skill-links button').first().click();await page.locator('.cc-view .cc-back').waitFor();await singleBack('class tasks');
  await route('#/settings','.pref-heading');await singleBack('settings');
  await route('#/training','.sl-page');await singleBack('training');await snap('training');
  await page.getByRole('combobox',{name:'Тема',exact:true}).selectOption('travel');
  await page.getByRole('button',{name:'15',exact:true}).click();
  await page.getByRole('button',{name:'Начать тренировку'}).click();await page.locator('.ex-progress [role=progressbar]').waitFor();
  assert.equal(await page.locator('.ex-progress [role=progressbar]').getAttribute('aria-valuemax'),'15');await singleBack('practice');
  await route('#/practice/conversation','.lc-topic-grid');await singleBack('conversation topics');await snap('conversation-topics');
  await page.getByRole('button',{name:'Свободный разговор',exact:true}).click();
  await page.getByRole('heading',{name:'Что хотите потренировать?'}).waitFor();await singleBack('conversation goal');
  await page.getByRole('button',{name:/^Лексика/}).click();
  await page.getByRole('heading',{name:'Выберите сложность'}).waitFor();await singleBack('conversation level');
  await page.getByRole('button',{name:/^B1/}).click();assert(await page.getByRole('button',{name:'Начать звонок'}).isEnabled());
  await snap('conversation');
  await page.getByRole('button',{name:'Назад',exact:true}).click();await page.getByRole('heading',{name:'Что хотите потренировать?'}).waitFor();
  await page.getByRole('button',{name:'Назад',exact:true}).click();await page.getByRole('heading',{name:'Выберите тему разговора'}).waitFor();
  assert.equal(await page.getByRole('button',{name:'Свободный разговор',exact:true}).getAttribute('aria-pressed'),'true');
  assert.deepEqual(errors,[]);
  await writeFile(out+'/verified.json',JSON.stringify({injectedSafeArea:59,top,checks,callSetupSteps:3,consoleErrors:errors},null,2));
  console.log('PASS',checks.length,'mobile back paths, safe area, 15-item themed practice and round trip through call setup');
} finally {await browser?.close();await transaction(sql=>sql`delete from accounts where id=${id} and username=${username}`);}
