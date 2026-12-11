import {installedContext} from './installed-phone.mjs';
import assert from 'node:assert/strict';
import {randomBytes,randomUUID} from 'node:crypto';
import {mkdir,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {chromium,devices,webkit} from 'playwright';
import {transaction,digest} from '../server/db.js';

const origin=new URL(process.argv[2]).origin;
const output=process.argv[3] || 'test-results/dashboard-report';
const ids=[],browsers=[],result={themes:[],banners:[]};
async function person(name,role) {
  const id=randomUUID(),token=randomBytes(32).toString('base64url');
  await transaction(async sql=>{
    await sql`insert into accounts(id,name,username,role,level,password_hash,recovery_hash) values
      (${id},${name},${'dashboard_qa_'+id},${role},'A2','test','test')`;
    await sql`insert into sessions(token_hash,user_id,expires_at) values(${digest(token)},${id},now()+interval '30 minutes')`;
  });
  ids.push(id);return {id,name,token};
}
async function api(who,action,data={}) {
  const res=await fetch(origin+'/api/speechy',{method:'POST',headers:{'content-type':'application/json',cookie:'speechy_session='+who.token},
    body:JSON.stringify({action,...data}),signal:AbortSignal.timeout(60000)});
  const value=await res.json();assert.equal(res.status,200,action+' '+(value.error||''));return value;
}
async function pageFor(browser,who,width,height,mobile=false) {
  const ctx=await installedContext(browser,{...(mobile?devices['iPhone 13']:{}),viewport:{width,height},isMobile:mobile,hasTouch:mobile,deviceScaleFactor:1});
  await ctx.addCookies([{name:'speechy_session',value:who.token,url:origin}]);
  return ctx.newPage();
}
async function setTheme(page,theme) {
  await page.evaluate(theme=>dispatchEvent(new CustomEvent('speechy-preferences',{detail:{theme}})),theme);
  await page.waitForFunction(theme=>document.documentElement.dataset.theme===theme,theme);
}
async function readStrip(page) {
  return page.locator('.lr-home-card').evaluate(el=>{
    const strip=el.closest('.lr-home').previousElementSibling, a=strip.getBoundingClientRect(),b=el.getBoundingClientRect();
    const style=getComputedStyle(el),other=getComputedStyle(strip);
    return {previous:strip.getAttribute('href'),gap:b.y-a.bottom,sameWidth:Math.abs(a.width-b.width)<1&&Math.abs(a.x-b.x)<1,
      sameSurface:style.backgroundColor===other.backgroundColor&&style.backgroundColor!=='rgba(0, 0, 0, 0)',border:style.borderTopWidth,
      measuredWidth:b.width,height:b.height};
  });
}
try {
  await mkdir(output,{recursive:true});
  const [teacher,anna,ilya,sofya]=await Promise.all([person('Марина','teacher'),person('Анна','student'),person('Илья','student'),person('Софья','student')]);
  const {class:group}=await api(teacher,'class.create',{name:'Вечерний английский'});
  await Promise.all([anna,ilya,sofya].map(s=>api(s,'class.join',{code:group.code})));
  const {lesson}=await api(teacher,'lesson.save',{title:'At the café',level:'A2',items:[
    {id:'tea',type:'gap',prompt:'She ___ tea every morning.',answer:'drinks'},
    {id:'cup',type:'choice',prompt:'Would you like a cup of tea?',options:['Yes, please.','By train.'],answer:'Yes, please.'}
  ]});
  const assign=(extra={})=>api(teacher,'assignment.publish',{lessonId:lesson.id,version:lesson.version,targets:[{classId:group.id}],maxAttempts:2,publishToken:randomUUID(),...extra});
  const task=(await assign()).assignments[0].id;
  await assign({availableFrom:new Date(Date.now()+86400000).toISOString(),targets:[{classId:group.id,scope:'students',studentIds:[anna.id]}]});
  const {attempt}=await api(anna,'practice.start',{kind:'assignment',id:task});
  for(const [index,answer] of ['drink','Yes, please.'].entries())await api(anna,'practice.answer',{id:attempt.id,index,answer});
  await api(anna,'practice.finish',{id:attempt.id});await api(ilya,'practice.start',{kind:'assignment',id:task});
  const {totals}=await api(teacher,'report.class',{classId:group.id});
  assert.deepEqual([totals.completed,totals.pending,totals.upcoming,totals.average],[1,2,1,50]);result.totals=totals;
  const desktop=await chromium.launch({channel:'chrome'});browsers.push(desktop);
  const mobile=await webkit.launch();browsers.push(mobile);
  for(const [browser,width,height,isMobile] of [[desktop,1646,996,false],[mobile,393,852,true]]) {
    const pupil=await pageFor(browser,sofya,width,height,isMobile);
    await pupil.goto(origin+'/#/home');
    const card=pupil.locator('.lr-home-card');await card.waitFor();
    for(const theme of ['light','dark']) {
      await setTheme(pupil,theme);const layout=await readStrip(pupil);
      assert.equal(layout.previous,'#/training');assert(layout.sameWidth&&layout.sameSurface);assert.equal(layout.border,'0px');
      assert(layout.gap>=6&&layout.gap<=12);assert(layout.height>=44);
      if(isMobile){const b=await card.boundingBox(),s=await pupil.locator('.sp-streak-shortcut').boundingBox();assert(b.y+b.height<=s.y-4);}
      await pupil.screenshot({path:join(output,'home-'+width+'-'+theme+'.png')});
      result.themes.push({width,theme,...layout});
    }
    await card.click();await pupil.waitForURL(/practice\/recommended/);await pupil.locator('.ex-progress').waitFor();
    await pupil.goBack();await card.getByText('Продолжить урок').waitFor();await pupil.context().close();
    const page=await pageFor(browser,teacher,width,height,isMobile);
    await page.goto(origin+'/#/classroom');const title=page.locator('.cc-hub-hero h1 span');
    for(const w of (isMobile?[320,393,700]:[831,1024,1440,1646])) {
      await page.setViewportSize({width:w,height});await title.waitFor();
      const bounds=await title.evaluate(el=>{const r=document.createRange();r.selectNodeContents(el);const b=r.getBoundingClientRect(),hero=el.closest('.cc-hub-hero').getBoundingClientRect(),
        owl=el.closest('.cc-hub-hero').querySelector('img').getBoundingClientRect();return {lines:r.getClientRects().length,left:b.x-owl.right,right:hero.right-b.right,text:el.textContent};});
      assert.equal(bounds.text,'преподавателя');assert.equal(bounds.lines,1);assert(bounds.left>=2&&bounds.right>=4);result.banners.push({width:w,...bounds});
    }
    await page.setViewportSize({width,height});
    await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
    await page.waitForFunction(()=>!document.querySelector('[data-route-phase]'));
    assert.equal(await page.locator('.sp-header').count(),1);
    await page.screenshot({path:join(output,'class-'+width+'.png')});
    await page.getByRole('button',{name:'Статистика',exact:true}).click();
    const cards=page.locator('.cc-metric');await cards.first().waitFor();
    assert.match(await cards.first().innerText(),/1 из 3/);assert.match(await cards.nth(1).innerText(),/50%/);
    assert.equal(await page.locator('.cr-menu a').count(),3);
    assert.equal(await page.locator('.cc-list-row, .cr-filters, .cc-tabs').count(),0);
    for(const theme of ['light','dark']) {
      await setTheme(page,theme);
      assert(await cards.first().evaluate(el=>getComputedStyle(el).backgroundColor===getComputedStyle(document.querySelector('.cr-insight')).backgroundColor));
      assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
      await page.waitForFunction(()=>!document.querySelector('[data-route-phase],.sp-load-trace'));
      await page.screenshot({path:join(output,'report-'+width+'-'+theme+'.png')});
    }
    const overview=page.url();
    await page.getByRole('link',{name:/Что повторить/}).click();
    await page.getByRole('heading',{name:'Что повторить',exact:true}).waitFor();
    assert.match(await page.locator('.cr-results').innerText(),/She ___ tea every morning/);
    assert.equal(await cards.count(),0);
    await page.getByRole('link',{name:'Все упражнения'}).click();await page.getByRole('heading',{name:'Ответы по упражнениям'}).waitFor();
    await page.getByRole('button',{name:'Назад',exact:true}).click();await page.getByRole('heading',{name:'Что повторить'}).waitFor();
    await page.goBack();await cards.first().waitFor();
    await page.getByRole('link',{name:/Ученики/}).click();await page.getByRole('heading',{name:'Ученики',exact:true}).waitFor();
    await page.getByRole('link',{name:'Ещё не сдали',exact:true}).click();
    const pending=page.locator('.cr-results .cc-list-row');await pending.first().waitFor();
    await page.waitForFunction(()=>document.querySelectorAll('.cr-results .cc-list-row').length===2);
    await pending.filter({hasText:'Илья'}).click();await page.getByRole('heading',{name:'Работы класса'}).waitFor();
    await page.waitForFunction(()=>document.querySelectorAll('.cr-results .cc-list-row').length===1);
    assert.match(page.url(),/student=/);
    const pupilFilter=page.getByRole('combobox',{name:'Ученик',exact:true});
    await page.locator('.cr-filters summary').click();assert((await pupilFilter.boundingBox()).height>=44);
    await pupilFilter.selectOption(anna.id);await page.getByText('У всех выбранных учеников работы сданы.').waitFor();
    await page.reload();await page.getByText('У всех выбранных учеников работы сданы.').waitFor();
    await page.goto(overview);await page.getByRole('link',{name:/Средний балл/}).click();
    await page.getByRole('heading',{name:'Распределение результатов'}).waitFor();assert.equal(await page.getByRole('progressbar').count(),5);
    await page.goBack();await page.getByRole('link',{name:/История попыток/}).click();
    await page.getByText('Попытки и время',{exact:true}).click();await page.getByText('Завершённых попыток',{exact:true}).waitFor();
    await page.locator('.cr-filters summary').click();
    await page.getByRole('combobox',{name:'Работа',exact:true}).selectOption(task);
    await page.locator('.cc-record').first().waitFor();
    await page.getByRole('combobox',{name:'Ученик',exact:true}).selectOption(anna.id);
    await page.getByRole('heading',{name:'Динамика ученика'}).waitFor();
    await page.context().close();
  }
  result.passed=true;
} finally {
  await Promise.allSettled(browsers.map(b=>b.close()));
  if(ids.length)await transaction(sql=>sql`delete from accounts where id=any(${ids}::uuid[])`);
  await writeFile(join(output,'results.json'),JSON.stringify(result,null,2));
}
console.log(JSON.stringify({passed:result.passed,themes:result.themes.length,banners:result.banners.length}));

