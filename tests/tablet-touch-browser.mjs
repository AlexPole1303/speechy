// node tests/tablet-touch-browser.mjs [local build origin] [output dir]
import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {chromium,devices,webkit} from 'playwright';
import {installedPhone} from './installed-phone.mjs';
const origin=new URL(process.argv[2]||'http://127.0.0.1:4217').origin,out=resolve(process.argv[3]||'test-results/tablet-touch');
await mkdir(out,{recursive:true});
const group={id:'a11c1111-6623-4120-9011-000000000221',name:'Saturday English',count:3,code:'TRAVEL'};
const lesson={id:'a11c1111-6623-4120-9011-000000000222',title:'At the station',topic:'Travel',level:'A2',version:1,items:[{id:'one',type:'order',prompt:'Составьте фразу.',options:['a','ticket','please'],answer:'a ticket please',explanation:'A ticket, please.'}],blocks:[],variants:{},source:'A ticket, please.'};
const records=[lesson,{...lesson,id:'a11c1111-6623-4120-9011-000000000223',title:'At the post office'}].map(l=>({...l,itemCount:1,status:'draft',published:0,types:['order'],updatedAt:'2026-12-10'}));
const android='Mozilla/5.0 (Linux; Android 13; SM-X700) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/145.0.0.0 Safari/537.36';
const fold='Mozilla/5.0 (Linux; Android 14; SM-F946B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/145.0.0.0 Mobile Safari/537.36';
const word={id:'train',term:'train',ipa:'/treɪn/',meaning:'поезд'};
const results=[];
function responses(role){
  const attempts={},state={user:{id:'qa-'+role,name:'Александра',username:'classmate',role,level:'A2',goal:1,sound:false,timezone:'UTC'},
    stats:{today:'2026-12-10',streak:1,total:1,days:[],completedToday:0,xp:5},preferences:{theme:'light',language:'ru'},dictionary:[word],word,
    classes:[group],assignments:[],favorites:[],recentLessons:[],recentSubmissions:[]};
  return data=>{
    if(data.action==='state')return role==='guest'?{user:null}:state;
    if(data.action==='class.get')return {class:group,students:[],assignments:[]};
    if(data.action==='class.list')return {classes:[group]};
    if(data.action==='class.materials')return {materials:[{id:'m',title:'Train vocabulary',body:'The ticket office is open.',createdAt:'2026-12-10'}]};
    if(data.action==='lesson.get')return {lesson};
    if(data.action==='lesson.list')return {lessons:records};
    if(data.action==='lesson.save')return {lesson:{...lesson,...data.lesson,id:lesson.id,version:2}};
    if(data.action==='word.get')return {word};
    if(data.action==='practice.start'){
      const id='qa-'+data.kind,type='order';
      return {attempt:attempts[id]??={id,kind:data.kind,title:lesson.title,level:'A2',items:[{id:'one',type,prompt:lesson.items[0].prompt,options:['please','a','ticket']}],
        total:1,position:0,finished:false,score:0,showAnswers:true,answers:[]}};
    }
    if(data.action==='practice.answer'){
      const a=attempts[data.id],correct=data.answer===lesson.items[0].answer;
      Object.assign(a,{position:1,score:correct?1:0,answers:[{index:0,answer:data.answer,correct}]});return {attempt:a,correct,expected:lesson.items[0].answer};
    }
    return {};
  };
}
async function measure(page,scope='#root'){
  return page.evaluate(scope=>{
    const nodes=[...document.querySelector(scope).querySelectorAll('button,a[href],summary,select,[role=button],input[type=range]')];
    const visible=n=>{const s=getComputedStyle(n),r=n.getBoundingClientRect();return r.width&&r.height&&s.visibility==='visible'&&s.pointerEvents!=='none'&&(!n.closest('details:not([open])')||n.closest('summary'))&&!n.closest('[inert]')&&Number(s.opacity)>0;};
    const controls=nodes.filter(visible);
    const small=controls.flatMap(n=>{const r=n.getBoundingClientRect();return r.width+.1<44||r.height+.1<44?[{name:(n.getAttribute('aria-label')||n.textContent).trim().slice(0,42),cls:n.className,w:Math.round(r.width),h:Math.round(r.height)}]:[];});
    const nav=document.querySelector('.sp-desktop-nav'),navBox=nav?.getBoundingClientRect();
    const areas=q=>{const n=document.querySelector(q);return n?getComputedStyle(n).gridTemplateColumns.split(' ').filter(x=>x&&x!=='none').length:null;};
    return {width:innerWidth,screen:[screen.width,screen.height],device:document.documentElement.dataset.device,
      documentWidth:document.documentElement.scrollWidth,navWidth:Math.round(navBox?.width||0),navLinks:nav?[...nav.querySelectorAll('a')].filter(visible).length:0,
      homeColumns:areas('.sp-dashboard-grid'),classColumns:areas('.cc-reference-view'),catalogueColumns:areas('.cc-library-grid'),controls:controls.length,small};
  },scope);
}
function verify(result,tablet=true){
  assert(result.documentWidth<=result.width+1,JSON.stringify(result));
  if(tablet){assert.equal(result.device,'tablet');assert.equal(result.navLinks,5,JSON.stringify(result));assert.deepEqual(result.small,[],JSON.stringify(result));}
}
async function context(browser,kind,width,height,role){
  const options=kind==='ipad'?{...devices['iPad Mini'],screen:{width,height},viewport:{width,height}}:
    kind==='android'||kind==='fold'?{...devices['Pixel 7'],userAgent:kind==='fold'?fold:android,screen:{width,height},viewport:{width,height}}:
    kind==='phone'?{...devices['iPhone 13'],screen:{width,height},viewport:{width,height}}:{viewport:{width,height}};
  const ctx=await browser.newContext({...options,locale:'ru-RU',serviceWorkers:'block',reducedMotion:'reduce'});
  if(kind==='phone')await installedPhone(ctx);
  const api=responses(role);await ctx.route('**/api/speechy',r=>r.fulfill({json:api(r.request().postDataJSON())}));
  const page=await ctx.newPage();page.setDefaultTimeout(7500);
  return {ctx,page};
}
async function teacher(browser,kind,width,height,photo=false){
  const {ctx,page}=await context(browser,kind,width,height,'teacher'),views={};
  try{
    await page.goto(origin+'/#/home');await page.locator('.sp-dashboard-grid').waitFor();
    views.home=await measure(page);verify(views.home);assert.equal(views.home.homeColumns,width>=580?2:1);
    assert(await page.locator('.sp-home-title').isVisible());
    if(photo)await page.screenshot({path:resolve(out,kind+'-'+width+'-home.png'),scale:'css'});
    await page.locator('.sp-hero').tap();await page.locator('.cc-reference-view').waitFor();
    views.classroom=await measure(page);verify(views.classroom);assert.equal(views.classroom.classColumns,width>=580?2:1);
    assert(await page.locator('.cc-hub-aside').isVisible());
    await page.getByRole('button',{name:'Выбрать группу',exact:true}).tap();await page.getByRole('dialog').waitFor();
    views.picker=await measure(page,'dialog[open]');verify(views.picker);
    await page.getByRole('button',{name:'Закрыть',exact:true}).tap();
    await page.locator('.sp-desktop-nav').getByRole('link',{name:'Библиотека',exact:true}).tap();
    const row=page.locator('.cc-lesson-card').first();await row.waitFor();views.library=await measure(page);verify(views.library);
    assert(views.library.catalogueColumns>=Math.min(2,width>=580?2:1));
    if(photo)await page.screenshot({path:resolve(out,kind+'-'+width+'-library.png'),scale:'css'});
    await row.locator('summary').tap();await row.locator('details[open] button').first().waitFor();
    views.menu=await measure(page,'.cc-lesson-card:has(details[open])');verify(views.menu);
    await row.locator('summary').tap();
    await row.getByRole('button',{name:'Предпросмотр '+lesson.title,exact:true}).tap();await page.getByRole('dialog').waitFor();
    const preview=page.getByRole('dialog');
    await preview.locator('.cc-chips button').first().tap();assert.equal(await preview.locator('.cc-answer-bank button').count(),1);
    views.preview=await measure(page,'dialog[open]');verify(views.preview);
    await preview.getByRole('button',{name:'Закрыть'}).tap();
    await row.getByRole('button',{name:'Открыть',exact:true}).tap();await page.locator('.cc-editor-layout').waitFor();
    const title=page.locator('.cc-title-entry input');await title.tap();await title.fill('Practice with tickets');assert.equal(await title.inputValue(),'Practice with tickets');
    views.editor=await measure(page,'.cc-editor-layout');verify(views.editor);assert(await page.locator('.cc-editor-aside').isVisible());
    return {kind,width,role:'teacher',views};
  }finally{await ctx.close();}
}
async function learner(browser,kind,width,height){
  const {ctx,page}=await context(browser,kind,width,height,'student'),views={};
  try{
    await page.goto(origin+'/#/home');await page.locator('.sp-dashboard-grid').waitFor();
    views.home=await measure(page);verify(views.home);
    await page.getByRole('link',{name:'Начать задание дня',exact:true}).first().tap();
    const pool=page.locator('.pr-word-pool');await pool.waitFor();views.exercise=await measure(page);
    verify(views.exercise);assert(await page.locator('.sp-desktop-nav').isVisible());
    const words=['a','ticket','please'];
    if(kind==='android'||kind==='fold'){
      const zone=page.locator('.pr-sequence'),first=pool.getByRole('button',{name:words.shift()+', добавить во фразу',exact:true});
      await page.locator('[data-pr-tiles]').evaluate(n=>n.scrollIntoView({block:'center',behavior:'instant'}));
      const a=await first.boundingBox(),b=await zone.boundingBox(),from={x:a.x+a.width/2,y:a.y+a.height/2},to={x:b.x+b.width/2,y:b.y+b.height/2};
      const finger=await ctx.newCDPSession(page);
      await finger.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{...from,id:1}]});
      await page.locator('[data-pr-lifted]').waitFor();
      for(let i=1;i<=5;i++)await finger.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:from.x+(to.x-from.x)*i/5,y:from.y+(to.y-from.y)*i/5,id:1}]});
      await zone.locator('[data-pr-slot]').waitFor();
      await finger.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
      await zone.getByRole('button',{name:'a, убрать из фразы',exact:true}).waitFor();await finger.detach();
      views.exercise.fingerDrag=true;
    }
    for(const word of words)await pool.getByRole('button',{name:word+', добавить во фразу',exact:true}).tap();
    await page.getByRole('button',{name:'Проверить',exact:true}).tap();await page.getByText('Верно!',{exact:true}).waitFor();
    await page.locator('.sp-desktop-nav').getByRole('link',{name:'Тренировки',exact:true}).tap();
    await page.locator('.sl-page').waitFor();await page.locator('.sl-formats button').nth(1).tap();assert.equal(await page.locator('.sl-formats button').nth(1).getAttribute('aria-pressed'),'true');
    views.training=await measure(page);verify(views.training);
    return {kind,width,role:'student',views};
  }finally{await ctx.close();}
}
async function desktop(browser){
  const {ctx,page}=await context(browser,'desktop',1180,855,'teacher');const views=[];
  try{
    await page.goto(origin+'/#/home');await page.locator('.sp-dashboard-grid').waitFor();
    for(const width of [1180,820,640,390,1180]){
      await page.setViewportSize({width,height:855});
      const v=await measure(page);verify(v,false);assert.equal(v.device,'desktop');assert.equal(v.navLinks,5,JSON.stringify(v));
      assert.equal(v.homeColumns,width>=580?2:1);assert(await page.locator('.sp-home-title').isVisible());views.push(v);
    }
    return {kind:'desktop resize',role:'teacher',views};
  }finally{await ctx.close();}
}
async function phone(browser){
  const {ctx,page}=await context(browser,'phone',390,844,'student');
  try{
    await page.goto(origin+'/#/home');await page.locator('.sp-dashboard-grid').waitFor();
    const view=await measure(page);assert.equal(view.device,'phone');assert.equal(view.navLinks,0);assert(!(await page.locator('.sp-home-title').isVisible()));
    assert.equal(await page.locator('.sp-streak-shortcut').evaluate(n=>getComputedStyle(n).position),'fixed');
    await page.locator('.sp-hero').tap();await page.locator('.pr-word-pool').waitFor();assert(!await page.locator('.sp-header').isVisible());
    return {kind:'installed iPhone profile',role:'student',views:[view]};
  }finally{await ctx.close();}
}
async function entry(browser,kind,width,height){
  const {ctx,page}=await context(browser,kind,width,height,'guest');
  try{
    await page.goto(origin+'/#/login');
    const form=page.locator('.sp-auth-form'),user=form.locator('input[name=username]');
    await user.tap();await user.fill('tablet-user');assert.equal(await user.inputValue(),'tablet-user');
    await form.getByRole('button',{name:'Показать пароль'}).tap();assert.equal(await form.locator('input[name=password]').getAttribute('type'),'text');
    const v=await measure(page,'.sp-auth');verify(v,false);assert.equal(v.device,'tablet');assert.deepEqual(v.small,[],JSON.stringify(v));
    await page.locator('.sp-auth-switch a').tap();await page.getByRole('button',{name:'Регистрация',exact:true}).waitFor();
    return {kind,width,role:'guest',views:{login:v}};
  }finally{await ctx.close();}
}
const chrome=await chromium.launch(process.env.PLAYWRIGHT_CHROME?{executablePath:process.env.PLAYWRIGHT_CHROME}:{channel:'chrome'}),safari=await webkit.launch();
try{
  const matrix=[['android',600,960],['ipad',640,900],['fold',744,880],['ipad',768,1024],['android',820,1180],['ipad',1024,768],['android',1180,820],['ipad',460,850]];
  for(const [kind,w,h] of matrix){
    if(process.env.TABLET_QA_WIDTH&&Number(process.env.TABLET_QA_WIDTH)!==w)continue;
    const b=kind==='ipad'?safari:chrome;
    results.push(await teacher(b,kind,w,h,[600,768,1024].includes(w)),await learner(b,kind,w,h));console.log(kind,w,h,'passed');
  }
  if(!process.env.TABLET_QA_WIDTH)results.push(await desktop(chrome),await phone(safari),await entry(chrome,'android',600,960),await entry(safari,'ipad',744,1024));
  await writeFile(resolve(out,'results.json'),JSON.stringify(results,null,2));
}finally{await Promise.all([chrome.close(),safari.close()]);}
