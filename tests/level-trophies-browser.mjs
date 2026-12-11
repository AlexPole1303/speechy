// Run with a local DATABASE_URL, a production client build and the normal speech provider or browser voice.
// node --env-file-if-exists=.env.local tests/level-trophies-browser.mjs [dist] [test-results]
import {installedContext} from './installed-phone.mjs';
import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {mkdir,writeFile} from 'node:fs/promises';
import {chromium,devices,webkit} from 'playwright';
import {gradeAnswer} from '../server/grading.js';
import {earnedLevels,serveTrophies,snapshot,trophyAccount,trophyLevels} from './level-trophies.fixture.js';

assert(['localhost','127.0.0.1','[::1]'].includes(new URL(process.env.DATABASE_URL).hostname),'Use an isolated loopback database');
const dir=resolve(process.argv[3]||'test-results/level-trophies');
await mkdir(dir,{recursive:true});
const app=await serveTrophies(process.argv[2]||'dist');
const opened=[],requests=[],errors=[],displayed=[];
let account,desktop,mobile;
function isAction(response,action){
  const req=response.request();
  return req.method()==='POST'&&new URL(req.url()).pathname==='/api/speechy'&&req.postDataJSON().action===action;
}
async function responseFor(page,action,click){
  const [response]=await Promise.all([page.waitForResponse(response=>isAction(response,action)),click()]);
  assert(response.ok(),action+' '+response.status());
  return response.json();
}
async function openBrowser(browser,options,session){
  const context=await installedContext(browser,{...options,locale:'ru-RU',serviceWorkers:'block'});opened.push(context);
  const [name,value]=session.cookie.split('=');
  await context.addCookies([{name,value,url:app.origin,sameSite:'Lax',httpOnly:true}]);
  const page=await context.newPage();page.setDefaultTimeout(20_000);
  page.on('pageerror',e=>errors.push(e.message));
  page.on('response',r=>{for(const action of ['practice.answer','practice.finish','speech','reward.seen'])if(isAction(r,action))requests.push({action,status:r.status()});});
  return page;
}
const collection=async page=>{
  await page.goto(app.origin+'/#/rewards/level');
  await page.getByRole('heading',{name:'Кубки за английский',exact:true}).waitFor();
  assert.equal(await page.locator('.rw-badge').count(),6);
};
const cup=(page,level)=>page.locator('.rw-badge').filter({has:page.getByText('Кубок '+level,{exact:true})});
async function openExam(page,level){
  await cup(page,level).click();
  const dialog=page.getByRole('dialog');
  await dialog.getByText('Тест '+level+' · 10 заданий. Для кубка нужно 8 верных ответов.',{exact:true}).waitFor();
  const {attempt}=await responseFor(page,'practice.start',()=>dialog.getByRole('button',{name:'Пройти тест',exact:true}).click());
  await page.waitForURL('**/#/practice/level-test?level='+level);return attempt;
}
function orderedWords(item){
  function visit(rest,words){
    if(!words.length)return rest===''?[]:null;
    for(const [index,word] of words.entries()){
      if(rest!==word&&!rest.startsWith(word+' '))continue;
      const next=visit(rest.slice(word.length).trimStart(),words.filter((_,i)=>i!==index));
      if(next)return [word,...next];
    }
    return null;
  }
  const words=visit(item.answer,item.options);
  assert(words,'The ordered answer can be reconstructed from its own pieces');return words;
}
async function completeItem(page,item,correct,index){
  const form=page.locator('form.ex-card');
  await form.getByText(item.prompt,{exact:true}).waitFor();
  if(item.type==='listening'){
    const listen=form.getByRole('button',{name:'Прослушать запись',exact:true});
    await listen.click();await form.getByRole('button',{name:'Прослушать ещё раз',exact:true}).waitFor({timeout:110_000});
  }
  if(item.type==='match'){
    const pairs=item.pairs.map(row=>[...row]);
    if(!correct)[pairs[0][1],pairs[1][1]]=[pairs[1][1],pairs[0][1]];
    assert.equal(gradeAnswer(item,JSON.stringify(pairs.map(r=>r[1]))),correct);
    for(const [left,right] of pairs){
      await form.locator('[data-pr-column="left"] [data-pr-drop]').filter({has:page.getByText(left,{exact:true})}).click();
      await form.locator('[data-pr-column="right"] [data-pr-drop]').filter({has:page.getByText(right,{exact:true})}).click();
    }
  }else if(item.type==='order'){
    const words=orderedWords(item);
    if(!correct){const other=words.findIndex(w=>w!==words[0]);[words[0],words[other]]=[words[other],words[0]];}
    assert.equal(gradeAnswer(item,words.join(' ')),correct);
    for(const word of words)await form.locator('.pr-word-pool button:enabled').and(form.getByRole('button',{name:word+', добавить во фразу',exact:true})).first().click();
  }else if(item.options?.length){
    const option=item.options.find(word=>gradeAnswer(item,word)===correct);assert(option);
    await form.getByRole('button',{name:option,exact:true}).click();
  }else{
    await form.getByRole('textbox').fill(correct?item.answer:'No such phrase.');
  }
  const reply=await responseFor(page,'practice.answer',()=>form.getByRole('button',{name:'Проверить',exact:true}).click());
  assert.equal(reply.attempt.position,index+1);assert.equal(reply.correct,null);
  displayed.push(item.type);
}
try{
  account=await trophyAccount(app.origin);
  desktop=await chromium.launch(process.env.PLAYWRIGHT_CHROME?{executablePath:process.env.PLAYWRIGHT_CHROME}:{channel:'chrome'});
  mobile=await webkit.launch();
  const desk=await openBrowser(desktop,{viewport:{width:1170,height:850}},account.client);
  await collection(desk);
  assert.equal(await desk.locator('.rw-badge.rw-earned').count(),0);
  for(const level of trophyLevels){
    const image=cup(desk,level).locator('img');await image.scrollIntoViewIfNeeded();
    await image.evaluate(img=>img.decode());assert(await image.evaluate(img=>img.naturalWidth>0));
  }
  const first=await openExam(desk,'A1');
  const {items}=await snapshot(first.id,account.user.id);
  for(let i=0;i<4;i++)await completeItem(desk,items[i],true,i);
  await desk.reload();
  await desk.getByRole('heading',{name:items[4].prompt,exact:true}).waitFor();
  const fresh=await account.login();
  const phone=await openBrowser(mobile,{...devices['iPhone 13'],viewport:{width:390,height:844},reducedMotion:'reduce'},fresh);
  await collection(phone);assert.equal(await phone.locator('.rw-badge.rw-earned').count(),0);
  const restored=await openExam(phone,'A1');
  assert.equal(restored.id,first.id);assert.equal(restored.position,4);
  for(let i=4;i<10;i++)await completeItem(phone,items[i],i<8,i);
  await phone.getByRole('heading',{name:'Кубок A1 ваш!'}).waitFor();
  await phone.getByText('8 из 10 · Тест пройден',{exact:true}).waitFor();
  await phone.locator('.pr-level-result img').evaluate(img=>img.decode());
  await phone.screenshot({path:resolve(dir,'passed-iphone.png'),scale:'css'});
  const data=await snapshot(first.id,account.user.id);assert(data.finished);assert.equal(data.score,8);
  assert.equal(requests.filter(r=>r.action==='practice.finish').length,1);
  const seen=phone.waitForResponse(response=>isAction(response,'reward.seen'));
  await phone.getByRole('button',{name:'Посмотреть награду'}).click();await seen;
  await phone.getByRole('heading',{name:'Кубок A1',exact:true}).waitFor();
  await phone.screenshot({path:resolve(dir,'award-iphone.png'),scale:'css'});
  await phone.reload();await phone.getByRole('heading',{name:'Кубок A1',exact:true}).waitFor();
  await phone.getByRole('button',{name:'Продолжить',exact:true}).click();
  await cup(phone,'A1').waitFor();
  assert.equal(await phone.locator('.rw-badge.rw-earned').count(),1);
  assert((await cup(phone,'A1').getAttribute('class')).includes('rw-earned'));
  assert(!(await cup(phone,'C2').getAttribute('class')).includes('rw-earned'));
  await collection(desk);
  const second=await openExam(desk,'A2'),secondData=await snapshot(second.id,account.user.id);
  // Persist the first nine through the normal API; the tenth and retry go through the visible UI.
  for(let index=0;index<9;index++){
    await account.client.call('practice.answer',{id:second.id,index,answer:index<6?secondData.items[index].answer:'No such phrase.'});
  }
  await desk.reload();await completeItem(desk,secondData.items[9],true,9);
  await desk.getByRole('heading',{name:'До кубка ещё немного',exact:true}).waitFor();
  await desk.getByText('7 из 10 · Для кубка нужно 8 верных ответов.',{exact:true}).waitFor();
  await desk.screenshot({path:resolve(dir,'retry-desktop.png'),scale:'css'});
  const {attempt:retry}=await responseFor(desk,'practice.start',()=>desk.getByRole('button',{name:'Попробовать ещё раз',exact:true}).click());
  assert.notEqual(retry.id,second.id);assert.equal(retry.position,0);assert.equal(retry.level,'A2');
  const state=await fresh.call('state');
  assert.deepEqual(earnedLevels(state),['level-A1']);
  assert(state.rewards.badges.find(b=>b.id==='level-A1').seen);
  assert.equal(requests.filter(r=>r.action==='practice.finish').length,2);
  assert(requests.every(r=>r.status===200));assert.deepEqual(errors,[]);
  const report={desktop:'Chromium',mobile:'WebKit iPhone profile',resumedAt:restored.position,
    successfulScore:data.score,failedScore:7,displayedItems:displayed.length,formats:[...new Set(displayed)],earned:earnedLevels(state),
    audioResponses:requests.filter(r=>r.action==='speech').length,
    automaticSubmissions:requests.filter(r=>r.action==='practice.finish').length,restoredAward:true,retryPosition:retry.position};
  await writeFile(resolve(dir,'result.json'),JSON.stringify(report,null,2));console.log(report);
}finally{
  await Promise.all(opened.map(c=>c.close()));await Promise.all([desktop?.close(),mobile?.close()]);await account?.remove();await app.close();
}
