// node tests/copy-policy-browser.mjs <built app origin> [report path]. Only test-owned text enters the clipboard.
import {installedContext} from './installed-phone.mjs';
import assert from 'node:assert/strict';
import {dirname,resolve} from 'node:path';
import {mkdir,writeFile} from 'node:fs/promises';
import {chromium,devices,webkit} from 'playwright';
const origin=new URL(process.argv[2]||'http://127.0.0.1:4217').origin;
const output=resolve(process.argv[3]||'test-results/copy-policy/result.json');
const group={id:'56b2cba8-f560-40e6-aa43-ab6980540be0',name:'English group',count:2};
const lessonId='929fc6fa-8370-476f-b6bf-337a98cd2109',assignmentId='468ce396-aa77-441e-ab28-e3dabb911bd4';
const word={id:'station',term:'station',ipa:'/ˈsteɪʃən/',meaning:'станция',example:'We met at the station.',translation:'Мы встретились на станции.'};
const prompt='Where does the local train stop?',context='The local train stops at River Road.';
const options=['River Road','North Market'],own='I met my friend on Tuesday.';
const lesson={id:lessonId,title:'Train routes',level:'A2',items:[{id:'one',type:'choice',prompt,context,options,answer:options[0],explanation:'Read the first sentence.'}],source:context,blocks:[],variants:{},version:1};
const assignment={id:assignmentId,classId:group.id,lessonId,title:lesson.title,level:'A2',maxAttempts:3,itemCount:1};
const marker='Speechy clipboard test '+Math.random().toString(36).slice(2);
const keyboard=process.platform==='darwin'?'Meta':'Control';
const reports=[];
function mock(role){
  const attempts={};
  return data=>{
    if(data.action==='state')return {user:{id:'qa-'+role,name:'QA',username:'qa',role,level:'A2',goal:1,sound:false,timezone:'UTC'},
      stats:{today:'2026-12-10',streak:0,total:0,days:[],completedToday:0,xp:0},preferences:{theme:'light',language:'ru'},dictionary:[word],wordCount:1,word,classes:[group],assignments:[assignment],favorites:[]};
    if(data.action==='lesson.get')return {lesson};
    if(data.action==='class.get')return {class:group,students:[],assignments:[assignment]};
    if(data.action==='class.materials')return {materials:[{id:'one',title:'Reading club',body:'The library opens on Tuesday.',createdAt:'2026-12-10'}]};
    if(data.action==='class.messages')return {messages:[{id:'one',authorId:'other',authorName:'Marie',role:'teacher',text:'Bring a pencil to class.',createdAt:'2026-12-10'}]};
    if(data.action==='report.self')return {results:[{id:'own',title:'My practice',assignmentId,finishedAt:'2026-12-10',score:100,reveal:true,answers:[{context,prompt,answer:own,correct:true,explanation:context}]}]};
    if(data.action==='word.get')return {word};
    if(data.action==='practice.start'){
      const id='qa-'+data.kind,type=data.kind==='writing'?'gap':'choice';
      return {attempt:attempts[id]??={id,kind:data.kind,title:lesson.title,level:'A2',items:[{id:'one',type,prompt,context,...(type==='choice'?{options}:{})}],
        total:1,position:0,finished:false,score:0,showAnswers:true,feedbackMode:'explanations',answers:[]}};
    }
    if(data.action==='practice.answer'){
      const attempt=attempts[data.id];Object.assign(attempt,{position:1,answers:[{index:0,correct:true,answer:data.answer}],score:1});
      return {attempt,correct:true,explanation:'Read the first sentence.'};
    }
    if(data.action==='recommendation.home')return {lesson:null};
    if(data.action==='class.list')return {classes:[group]};
    return {};
  };
}
async function run(browser,device,label,role,cdpControl=false){
  const ctx=await installedContext(browser,{...device,serviceWorkers:'block',reducedMotion:'reduce',locale:'ru-RU'});
  const p=await ctx.newPage();p.setDefaultTimeout(7500);
  const api=mock(role),errors=[],checks=[];let guest=false;
  await p.route('**/api/speechy',r=>r.fulfill({json:guest&&r.request().postDataJSON().action==='state'?{user:null}:api(r.request().postDataJSON())}));
  p.on('pageerror',err=>errors.push(err.message));
  const open=async hash=>{await p.goto(origin+'/#/'+hash);await p.locator('[data-account-role="'+role+'"]').waitFor();};
  const cd=cdpControl?await ctx.newCDPSession(p):null;
  async function keyCopy(control=false){
    if(!control||!cd)return p.keyboard.press(keyboard+'+c');
    // Chromium's native editing command bound to Ctrl+C on Windows/Linux, on a macOS test host.
    await cd.send('Input.dispatchKeyEvent',{type:'rawKeyDown',key:'c',code:'KeyC',modifiers:2,windowsVirtualKeyCode:67,commands:['Copy']});
    await cd.send('Input.dispatchKeyEvent',{type:'keyUp',key:'c',code:'KeyC',modifiers:2,windowsVirtualKeyCode:67});
  }
  async function clipboardField(value,job){
    await p.evaluate(value=>{
      const sink=document.createElement('textarea');sink.id='qa-clipboard-sink';sink.value=value;
      // Modal dialogs have their own focus scope.
      (document.querySelector('dialog[open]')||document.body).append(sink);
      sink.style.cssText='position:fixed;left:2px;top:2px;width:3px;height:3px;opacity:.01;';sink.focus();sink.select();
    },value);
    try{return await job(p.locator('#qa-clipboard-sink'));}
    finally{await p.evaluate(()=>document.querySelector('#qa-clipboard-sink')?.remove());}
  }
  async function seed(value=marker){await clipboardField(value,()=>keyCopy());}
  async function pasteValue(){
    return clipboardField('',async field=>{await p.keyboard.press(keyboard+'+v');return field.inputValue();});
  }
  async function select(locator){
    await locator.first().waitFor();
    await locator.first().evaluate(el=>{
      document.activeElement?.blur();const range=document.createRange();range.selectNodeContents(el);
      const selection=getSelection();selection.removeAllRanges();selection.addRange(range);
    });
  }
  async function assertCopy(locator,allowed,expected,control=false){
    await seed();await select(locator);
    await keyCopy(control);
    const value=await pasteValue();
    if(allowed)assert.equal(value,expected);
    else assert(value===marker||value==='','Prohibited text reached the clipboard');
    return value;
  }
  async function assertFillAndCopy(field,expected){
    await field.focus();await p.keyboard.press(keyboard+'+a');await keyCopy();assert.equal(await pasteValue(),expected);
  }
  try{
    await open('practice/writing');
    const question=p.locator('.pr-prompt'),button=p.getByRole('button',{name:'Проверить',exact:true});
    await assertCopy(question,role==='teacher',prompt);
    assert.equal(await question.evaluate(n=>getComputedStyle(n).userSelect||getComputedStyle(n).webkitUserSelect),role==='teacher'?'text':'none');
    await assertCopy(button,false);
    if(cdpControl)await assertCopy(question,role==='teacher',prompt,true);
    const field=p.locator('textarea#skill-written-answer');
    if(device.hasTouch){
      await field.tap();assert(await field.evaluate(e=>document.activeElement===e));
      checks.push('native touch focus on own answer');
    }else{
      await question.scrollIntoViewIfNeeded();
      const coords=await question.evaluate(el=>{
        const text=el.firstChild,r=document.createRange();r.setStart(text,0);r.setEnd(text,5);
        const box=r.getBoundingClientRect();getSelection().removeAllRanges();return {x:box.x+1,to:box.right-1,y:box.y+box.height/2};
      });
      await p.mouse.move(coords.x,coords.y);await p.mouse.down();await p.mouse.move(coords.to,coords.y,{steps:10});await p.mouse.up();
      const native=await p.evaluate(()=>getSelection().toString());
      if(role==='student')assert.equal(native,'');else assert(native.includes('her'),native);
      checks.push('real mouse drag selection on the question');
    }
    await field.fill(own);await assertFillAndCopy(field,own);
    await field.focus();await p.keyboard.press(keyboard+'+a');await p.keyboard.press(keyboard+'+x');assert.equal(await field.inputValue(),'');
    await p.keyboard.press(keyboard+'+v');assert.equal(await field.inputValue(),own);
    await button.click();await p.getByText('Верно!',{exact:true}).waitFor();
    assert(await field.evaluate(e=>e.readOnly&&!e.disabled));await assertFillAndCopy(field,own);
    checks.push('own input, native cut/paste, saved read-only response');
    for(const kind of ['recommended','assignment','level-test']){
      await open('practice/'+kind+(kind==='assignment'?'?id='+assignmentId:kind==='level-test'?'?level=A2':''));
      await assertCopy(p.locator('.pr-context'),role==='teacher',context);
      await assertCopy(p.locator('.pr-option span').first(),role==='teacher',options[0]);
      await assertCopy(p.locator('.pr-footer button').last(),false);
    }
    checks.push('practice, recommendation, class assignment and level test');
    await open('word/station');
    await assertCopy(p.locator('.sp-example p'),true,word.example);
    await assertCopy(p.getByRole('heading',{name:'Пример использования',exact:true}),false);
    await seed();await p.evaluate(()=>{document.activeElement?.blur();getSelection().removeAllRanges();});
    await p.keyboard.press(keyboard+'+a');await keyCopy();
    const entire=await pasteValue();
    for(const value of [word.term,word.meaning,word.example,word.translation])assert(entire.includes(value),value);
    for(const forbidden of ['Пример использования','Перевод примера','Убрать из словаря','Применить в разговоре','Главная','speechy'])assert(!entire.includes(forbidden),forbidden);
    await seed();
    await p.evaluate(()=>{
      const start=document.querySelector('.sp-usage h2').firstChild,end=document.querySelector('.sp-example p').firstChild;
      const r=document.createRange();r.setStart(start,2);r.setEnd(end,6);getSelection().removeAllRanges();getSelection().addRange(r);
    });
    await keyCopy();assert.equal(await pasteValue(),word.example.slice(0,6));
    checks.push('dictionary, native Select All, partially mixed range');
    await open('handbook/hb-a1-now');
    await assertCopy(p.locator('.hb-prose p').first(),true,await p.locator('.hb-prose p').first().innerText());
    const self=p.locator('.hb-self>p');await assertCopy(self,role==='teacher',await self.innerText());
    checks.push('reading material and embedded self-check');
    await open('classroom?id='+group.id+'&section=materials');await assertCopy(p.locator('.cc-resource p'),true,'The library opens on Tuesday.');
    await open('classroom?id='+group.id+'&section=chat');await assertCopy(p.locator('.cc-message p'),true,'Bring a pencil to class.');
    checks.push('class material and correspondence');
    if(role==='teacher'){
      await open('editor?id='+lessonId+'&step=preview');
      const dialog=p.getByRole('dialog',{name:'Предпросмотр для ученика'});
      await assertCopy(dialog.locator('.cc-preview-exercise h3'),true,prompt);
      await assertCopy(dialog.locator('.cc-context'),true,context);
      await dialog.getByRole('button',{name:'Посмотреть правильный ответ'}).click();
      await assertCopy(dialog.locator('.cc-preview-answer>strong'),true,options[0]);
      await assertCopy(dialog.getByRole('button',{name:'Скрыть проверку'}),false);
      checks.push('teacher preview, prompt, context, key and controls');
    }else{
      await open('reports/'+group.id);
      if(await p.locator('.cc-record').count()===0)await p.locator('.cc-record').first().waitFor();
      await p.locator('.cc-record>summary').click();
      await assertCopy(p.locator('[data-copy="own"]'),true,own);
      await assertCopy(p.getByText(prompt,{exact:true}),false);
      checks.push('own report response separate from assignment text');
    }
    guest=true;await p.goto(origin+'/?clipboard-guest=1#/login');
    const login=p.locator('input[autocomplete="username"]');
    await login.fill('classmate');await assertFillAndCopy(login,'classmate');
    await assertCopy(p.locator('form button[type="submit"]').first(),false);
    await p.goto(origin+'/404.html');
    await assertCopy(p.locator('.sp-not-found h1 [lang="ru"]'),false);
    assert.deepEqual(errors,[]);checks.push('guest login, standalone 404');
    return {label,role,checks};
  }finally{await cd?.detach();await ctx.close();}
}
const chrome=await chromium.launch(process.env.PLAYWRIGHT_CHROME?{executablePath:process.env.PLAYWRIGHT_CHROME}:{channel:'chrome'});
const safari=await webkit.launch();
try{
  const devicesToCheck=[['Chromium desktop',chrome,{viewport:{width:1170,height:850}},true],['WebKit desktop',safari,{viewport:{width:1170,height:850}},false],
    ['Chromium touch',chrome,{...devices['Pixel 7'],viewport:{width:390,height:844}},false],['WebKit iPhone',safari,{...devices['iPhone 13'],viewport:{width:390,height:844}},false]];
  for(const [label,b,device,control] of devicesToCheck)for(const role of ['student','teacher']){
    if(process.env.COPY_QA_DEVICE&&process.env.COPY_QA_DEVICE!==label)continue;
    if(process.env.COPY_QA_ROLE&&process.env.COPY_QA_ROLE!==role)continue;
    reports.push(await run(b,device,label,role,control));console.log(label,role,'passed');await mkdir(dirname(output),{recursive:true});await writeFile(output,JSON.stringify(reports,null,2));
  }
}finally{await Promise.all([chrome.close(),safari.close()]);}
