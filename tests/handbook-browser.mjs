// Run against the local app. The user and score storage are synthetic; the curriculum and grader are the real modules.
import {installedContext} from './installed-phone.mjs';
import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {chromium,webkit,devices} from 'playwright';
import {handbookChapters,handbookChapter,handbookSkills} from '../server/handbook-content.js';
import {makeHandbookPractice} from '../server/handbook-practice.js';
import {gradeAnswer} from '../server/grading.js';

const base=new URL(process.argv[2]||'http://127.0.0.1:4217').origin;
const output=resolve(process.argv[3]||'test-results/handbook-catalog');
await mkdir(output,{recursive:true});
const word={id:'station',term:'station',meaning:'станция'};
function session(theme){
  const calls=[];let attempt,privateItems;
  return {calls,respond(input){calls.push(input);
    if(input.action==='state')return {user:{id:'qa-handbook-reader',username:'reader',name:'Аня',age:22,level:'A1',goal:1,sound:false,role:'student'},preferences:{language:'ru',theme},stats:{today:'2026-12-10',streak:0,total:0,days:[],completedToday:0,xp:0,skillRatings:{}},word,dictionary:[],classes:[],assignments:[],favorites:[]};
    if(input.action==='practice.start'){
      const sample=makeHandbookPractice(input.id);assert.ok(sample&&input.kind==='handbook');privateItems=sample.items;
      attempt={id:'qa-handbook-attempt',title:sample.title,kind:input.kind,level:sample.level,position:0,answers:[],score:0,showAnswers:true,finished:false,total:sample.items.length,items:sample.items.map(({answer,alternatives,explanation,...shown})=>shown)};
      return {attempt};
    }
    if(input.action==='practice.answer'){
      assert.equal(input.id,attempt.id);assert.equal(input.index,attempt.position);const item=privateItems[attempt.position],correct=gradeAnswer(item,input.answer);
      attempt={...attempt,score:attempt.score+Number(correct),position:attempt.position+1,answers:[...attempt.answers,{index:input.index,itemId:item.id,correct,answer:input.answer,expected:item.answer,explanation:item.explanation}]};
      return {attempt,correct,expected:item.answer,explanation:item.explanation};
    }
    if(input.action==='practice.finish'){assert.equal(attempt.position,attempt.total);attempt={...attempt,finished:true};return {attempt,correct:attempt.score,total:attempt.total,streak:1,xp:15};}
    return {ok:true};
  }};
}
const frames=page=>page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
async function settle(page){await page.waitForFunction(()=>!document.documentElement.hasAttribute('data-route-phase')&&!document.querySelector('[data-route-phase]'));await page.evaluate(()=>document.fonts.ready);await frames(page);}
const results=[];
for(const [name,engine,options,theme] of [['desktop',chromium,{viewport:{width:1280,height:840}},'light'],['phone',webkit,{...devices['iPhone 15'],viewport:{width:393,height:852}},'dark']]){
  const b=await engine.launch(engine===chromium?{channel:'chrome'}:{});
  try{
    const c=await installedContext(b,{...options,serviceWorkers:'block',locale:'ru-RU',colorScheme:theme});const data=session(theme),p=await c.newPage();p.setDefaultTimeout(7500);
    const errors=[];p.on('pageerror',e=>errors.push(String(e)));
    await p.route('**/api/speechy',async route=>{const response=data.respond(route.request().postDataJSON());await route.fulfill({json:response});});
    await p.goto(base+'/#/handbook');await p.locator('.hb-row').first().waitFor();await settle(p);
    assert.equal(await p.locator('.hb-row').count(),handbookChapters.length);assert.equal(await p.locator('.hb-group').count(),6);
    await p.screenshot({path:join(output,name+'-catalog.png')});
    const input=p.locator('.hb-search input'), skill=p.locator('.hb-skill-filter select');
    assert.equal(await skill.locator('option').count(),Object.keys(handbookSkills).length+1);
    await p.locator('.hb-levels').getByRole('button',{name:'B2',exact:true}).click();
    await skill.selectOption('grammar');const eligible=handbookChapters.filter(t=>t.level==='B2'&&t.skill==='grammar');
    assert.equal(await p.locator('.hb-row').count(),eligible.length);
    await input.fill('qa-empty-9876');await p.locator('.hb-empty').waitFor();assert.equal(await p.locator('.hb-row').count(),0);
    await p.locator('.hb-reset').click();assert.equal(await p.locator('.hb-row').count(),handbookChapters.length);
    await input.fill('привычк');await p.locator('[data-hb-id="hb-a1-routine"]').waitFor();const nativeHash=await p.evaluate(()=>location.hash);
    await p.reload();await p.locator('[data-hb-id="hb-a1-routine"]').waitFor();assert.equal(await input.inputValue(),'привычк');assert.equal(await p.evaluate(()=>location.hash),nativeHash);
    if(handbookChapters.length>30){for(const query of ['Present Simple','настоящее простое']){await input.fill(query);await p.locator('[data-hb-id="hb-a1-routine"]').waitFor();}}
    await p.locator('.hb-reset').click();await p.locator('.hb-levels').getByRole('button',{name:'C1',exact:true}).click();
    const links=p.locator('.hb-row'),selected=links.nth((await links.count())-1);const id=await selected.getAttribute('data-hb-id');
    await selected.evaluate(e=>e.scrollIntoView({block:'center',behavior:'instant'}));await frames(p);const top=await p.evaluate(()=>scrollY);assert.ok(top>100);
    await selected.click();await p.locator('.hb-reader').waitFor();await settle(p);assert.equal(await p.locator('.hb-reader h1').innerText(),handbookChapter(id).title);
    await p.goBack();await p.locator('.hb-levels [aria-pressed=true]').waitFor();await settle(p);
    assert.equal(await p.locator('.hb-levels [aria-pressed=true]').innerText(),'C1');const back=await p.evaluate(()=>scrollY);assert.ok(Math.abs(top-back)<=3,'native return '+top+' -> '+back);
    await p.locator('[data-hb-id="'+id+'"]').click();await p.locator('.hb-reader').waitFor();await p.locator('.hb-back').click();await p.locator('.hb-intro').waitFor();await settle(p);
    assert.equal(await p.locator('.hb-levels [aria-pressed=true]').innerText(),'C1');const explicit=await p.evaluate(()=>scrollY);assert.ok(Math.abs(explicit-top)<=3,'explicit return '+top+' -> '+explicit);
    await p.goto(base+'/#/handbook?id=hb-a1-routine');await p.locator('.hb-reader').waitFor();await settle(p);assert.equal(await p.locator('.hb-reader h1').innerText(),handbookChapter('hb-a1-routine').title);
    assert.equal(await p.locator('.hb-reader h1').isVisible(),true);await p.screenshot({path:join(output,name+'-reader.png')});
    const chapter=handbookChapter('hb-a1-routine');if(chapter.mistake)await p.locator('#hb-mistake').waitFor();
    await p.locator('.hb-answer-options button').nth(chapter.check.correct).click();await p.locator('.hb-check').click();assert.ok((await p.locator('.hb-response').innerText()).includes(chapter.check.explanation));
    await p.locator('.hb-begin a').click();await p.locator('.pr-stage, .pr-footer').first().waitFor();const sample=makeHandbookPractice(chapter.id);
    for(const [index,item] of sample.items.entries()){
      if(item.type==='choice'){await p.locator('.pr-option').filter({hasText:item.answer}).click();}else {await p.locator('.pr-page textarea:visible, .pr-page input:visible, .pr-stage textarea:visible, .pr-stage input:visible').first().fill(item.answer);}
      await p.locator('.pr-footer .pr-primary').click();await p.locator('.pr-feedback').waitFor();assert.ok((await p.locator('.pr-feedback').getAttribute('class')).includes('pr-fb-good'));
      await p.locator('.pr-footer .pr-primary').click();if(index<sample.items.length-1)await p.locator('.pr-feedback').waitFor({state:'hidden'});
    }
    await p.locator('.pr-result').waitFor();await p.locator('.pr-result-actions .pr-primary').click();await p.locator('.hb-reader').waitFor();assert.equal(await p.locator('.hb-reader h1').innerText(),chapter.title);
    await p.goto(base+'/#/practice/handbook?id=hb-a1-routine');await p.locator('.pr-stage').waitFor();await p.locator('.ex-nav button').click();await p.locator('.hb-reader').waitFor();assert.equal(await p.locator('.hb-reader h1').innerText(),chapter.title);
    await p.goto(base+'/#/handbook/hb-missing-qa');await p.locator('.hb-missing a').click();await p.locator('.hb-intro').waitFor();
    const metrics=await p.evaluate(()=>({width:innerWidth,scrollWidth:document.documentElement.scrollWidth,input:parseFloat(getComputedStyle(document.querySelector('.hb-search input')).fontSize),theme:document.documentElement.dataset.theme}));
    assert.ok(metrics.scrollWidth<=metrics.width);assert.equal(metrics.theme,theme);if(name==='phone')assert.ok(metrics.input>=16);
    assert.deepEqual(errors,[]);results.push({name,engine:engine.name(),theme,topics:handbookChapters.length,skills:Object.keys(handbookSkills).length,scroll:{initial:top,browserBack:back,catalogLink:explicit},graded:data.calls.filter(r=>r.action==='practice.answer').length,...metrics});
  }finally{await b.close();}
}
await writeFile(join(output,'measurements.json'),JSON.stringify(results,null,2));console.log(JSON.stringify(results,null,2));
