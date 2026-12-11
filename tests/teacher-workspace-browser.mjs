// Local browser QA. All API storage and generation responses belong to this isolated fixture.
import {installedContext} from './installed-phone.mjs';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {mkdir,writeFile} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {chromium,webkit,devices} from 'playwright';
const base=new URL(process.argv[2]||'http://127.0.0.1:4217').origin,out=resolve(process.argv[3]||'test-results/teacher-workspace');await mkdir(out,{recursive:true});
const date='2026-12-10',group={id:randomUUID(),name:'English A2',count:2,code:'QATEST'},students=[{id:randomUUID(),username:'learner1',name:'Аня',level:'A1'},{id:randomUUID(),username:'learner2',name:'Лев',level:'B1'}];
const item=(i=0)=>({id:'item-'+i,type:'choice',prompt:'Which train stops here?',options:['Local','Express'],answer:'Local',explanation:'The local train stops here.'});
const makeItems=n=>Array.from({length:Number(n)},(_,i)=>item(i));
function fixture(theme){
  const calls=[],drafts=new Map(),assignments=[],subgroups=[];
  const published={id:randomUUID(),title:'Weekend timetable',topic:'Rail travel',skill:'reading',level:'A2',items:makeItems(1),variants:{},blocks:[],source:'',version:2,updatedAt:date};drafts.set(published.id,published);
  assignments.push({id:randomUUID(),classId:group.id,lessonId:published.id,title:published.title});
  function respond(d){calls.push(d);
    if(d.action==='state')return {user:{id:'qa-teacher',role:'teacher',username:'teacher',name:'Мира',level:'B1',age:30,goal:1,sound:false},preferences:{theme,language:'ru'},stats:{today:date,streak:0,total:0,days:[],completedToday:0,xp:0,skillRatings:{}},word:{id:'train',term:'train',meaning:'поезд'},dictionary:[],classes:[group],assignments,favorites:[],recentLessons:[],recentSubmissions:[]};
    if(d.action==='class.get')return {class:group,students,assignments};if(d.action==='class.members')return {students};if(d.action==='class.subgroups')return {subgroups};
    if(d.action==='class.subgroup.save'){const s={id:d.subgroupId||randomUUID(),name:d.name,studentIds:d.studentIds,version:(d.version||0)+1};const idx=subgroups.findIndex(x=>x.id===s.id);if(idx>=0)subgroups[idx]=s;else subgroups.push(s);return{subgroup:s};}
    if(d.action==='class.subgroup.delete'){subgroups.splice(subgroups.findIndex(x=>x.id===d.subgroupId),1);return{ok:true};}
    if(d.action==='lesson.get')return{lesson:drafts.get(d.id)};
    if(d.action==='lesson.save'){
      const id=d.id||d.clientDraftId;if(!d.id&&drafts.has(id))return{lesson:drafts.get(id)};
      const lesson={title:'',items:[],blocks:[],variants:{},source:'',...d,id,version:(drafts.get(id)?.version||0)+1,updatedAt:date};drafts.set(id,lesson);return{lesson};
    }
    if(d.action==='lesson.list')return{lessons:[...drafts.values()].filter(x=>!!x.archivedAt===!!d.archived).map(x=>({...x,itemCount:x.items.length,generationMode:x.generationSettings?.sourceMode,types:x.items.map(i=>i.type),classIds:assignments.filter(a=>a.lessonId===x.id).map(a=>a.classId),published:assignments.filter(a=>a.lessonId===x.id).length}))};
    if(d.action==='lesson.archive'){drafts.get(d.id).archivedAt=d.archived?date:null;return{ok:true};}
    if(d.action==='lesson.delete'){assert.ok(!assignments.some(x=>x.lessonId===d.id));drafts.delete(d.id);return{ok:true};}
    if(d.action==='ai.generate'&&d.workflow==='teacher-lesson')return{title:d.topic||'Reading a timetable',source:d.source||'The local train stops at Bath.',blocks:[],items:makeItems(d.count),variants:{support:{level:'A1',title:'Supported',items:makeItems(1)},challenge:{level:'B2',title:'Challenge',items:makeItems(2)}}};
    const plan={kind:'reading',level:d.level||'B1',readability:{band:'medium',passages:1},formats:['choice']};
    if(d.workflow==='photo-plan')return{plan};
    if(d.workflow==='photo-lesson'){const prev=drafts.get(d.draftId);const lesson={...prev,items:makeItems(d.count),version:prev.version+1,variants:{support:{level:'A1',items:makeItems(1)},challenge:{level:'B2',items:makeItems(1)}}};drafts.set(lesson.id,lesson);return{lesson,plan,review:{validated:lesson.items.length}};}
    if(d.action==='assignment.publish'){const a={id:randomUUID(),classId:d.targets[0].classId,lessonId:d.lessonId,title:drafts.get(d.lessonId).title};assignments.push(a);return{assignments:[a]};}
    if(d.action==='class.recent')return{recentLessons:[published],recentSubmissions:[{id:'sample',classId:group.id,assignmentId:assignments[0].id,studentId:students[0].id,studentName:'Аня',title:published.title,score:75}]};
    return{ok:true};
  }
  return{calls,drafts,assignments,subgroups,respond,published};
}
const reports=[];
for(const [name,engine,settings,theme] of [['desktop',chromium,{viewport:{width:1280,height:840}},'light'],['phone',webkit,{...devices['iPhone 15'],viewport:{width:393,height:852}},'dark']]){
  const b=await engine.launch(engine===chromium?{channel:'chrome'}:{});let p;
  try{
    const c=await installedContext(b,{...settings,locale:'ru-RU',serviceWorkers:'block'});p=await c.newPage();p.setDefaultTimeout(7500);p.on('dialog',d=>d.accept());const errors=[];p.on('pageerror',e=>errors.push(String(e)));const f=fixture(theme);let failFirst=false;const viewports=[];
    await p.route('**/api/speechy',async r=>{const d=r.request().postDataJSON();if(failFirst&&d.action==='lesson.save'){failFirst=false;await r.fulfill({status:503,json:{error:'Временная ошибка сохранения'}});return;}await r.fulfill({json:f.respond(d)});});
    const open=async hash=>{await p.goto(base+'/#/'+hash);};const button=(text,section=p)=>section.getByRole('button',{name:text,exact:true});
    const waitHash=async text=>{await p.waitForURL(u=>u.hash.includes(text));};
    async function cleanCopy(url,checks){
      const fresh=await installedContext(b,{...settings,locale:'ru-RU',serviceWorkers:'block'});
      try{const copy=await fresh.newPage();await copy.route('**/api/speechy',r=>r.fulfill({json:f.respond(r.request().postDataJSON())}));await copy.goto(url);await copy.locator('.tc-options').waitFor();for(const [field,value] of Object.entries(checks)){const node=copy.locator('[name='+field+']');if(field==='studentId')await node.locator('option[value="'+value+'"]').waitFor({state:'attached'});assert.equal(await node.inputValue(),value,'saved '+field);}}finally{await fresh.close();}
    }
    async function stable(){await p.waitForFunction(()=>!document.querySelector('[data-route-phase]'));await p.evaluate(()=>document.fonts.ready);}
    async function shot(id){await stable();const width=await p.evaluate(()=>({viewport:innerWidth,content:document.documentElement.scrollWidth}));assert.ok(width.content<=width.viewport,id+' overflows');viewports.push({screen:id,...width});await p.screenshot({path:join(out,name+'-'+id+'.png'),animations:'disabled'});}
    await open('editor');await p.locator('.tc-method-list').waitFor();assert.equal(await p.locator('.tc-method-list a').count(),4);await shot('methods');
    const methodContrast=await p.locator('.tc-method-list a').first().evaluate(node=>{
      const rgb=value=>value.match(/[\d.]+/g).slice(0,3).map(Number), lum=values=>values.reduce((sum,v,i)=>{const a=v/255;return sum+[.2126,.7152,.0722][i]*(a<=.04045?a/12.92:((a+.055)/1.055)**2.4);},0),bg=lum(rgb(getComputedStyle(node).backgroundColor));
      return ['h3','p'].map(selector=>{const fg=lum(rgb(getComputedStyle(node.querySelector(selector)).color));return +((Math.max(fg,bg)+.05)/(Math.min(fg,bg)+.05)).toFixed(2);});
    });assert.ok(methodContrast.every(r=>r>=4.5),'method card contrast '+methodContrast);
    await p.locator('.tc-method-list a').filter({hasText:'С нуля с ИИ'}).click();await p.locator('.tc-options').waitFor();await waitHash('mode=scratch');
    await p.locator('[name=topic]').fill('Buying rail tickets');await p.locator('[name=level]').selectOption('A2');await p.locator('[name=difficulty]').selectOption('harder');await p.locator('[name=count]').fill('3');await p.locator('[name=vocabulary]').fill('platform, ticket, platform');
    await p.locator('[name=personal]').check();await p.locator('[name=studentId]').selectOption(students[0].id);await shot('settings');await button('Сохранить параметры').click();await p.getByText('Параметры сохранены в библиотеке.').waitFor();await cleanCopy(p.url(),{topic:'Buying rail tickets',level:'A2',difficulty:'harder',count:'3',vocabulary:'platform, ticket',studentId:students[0].id});
    await p.locator('.cc-back').click();await p.locator('.tc-method-list').waitFor();await p.goBack();await p.locator('.tc-options').waitFor();assert.equal(await p.locator('[name=topic]').inputValue(),'Buying rail tickets');
    await p.reload();await p.locator('.tc-options').waitFor();assert.equal(await p.locator('[name=count]').inputValue(),'3');
    failFirst=true;await button('Подготовить черновик').click();await p.locator('[role=alert]').getByText('Временная ошибка сохранения').waitFor();await button('Подготовить черновик').click();await p.locator('.cc-editor-layout').waitFor();await waitHash('step=exercises');
    const gen=f.calls.filter(x=>x.workflow==='teacher-lesson');assert.equal(gen.length,1);assert.deepEqual([gen[0].topic,gen[0].count,gen[0].level,gen[0].difficulty,gen[0].studentId,gen[0].classId,gen[0].vocabulary],['Buying rail tickets',3,'A2','harder',students[0].id,group.id,['platform','ticket']]);
    const generated=new URLSearchParams(new URL(p.url()).hash.split('?')[1]).get('id');assert.deepEqual(Object.keys(f.drafts.get(generated).variants),['support','challenge']);
    await p.locator('.cc-back').click();await p.locator('.tc-options').waitFor();assert.equal(await p.locator('[name=topic]').inputValue(),'Buying rail tickets');await button('Продолжить редактирование').click();await p.locator('.cc-editor-layout').waitFor();assert.equal(f.calls.filter(x=>x.workflow==='teacher-lesson').length,1);
    const title=p.locator('.cc-title-entry input');await title.fill('Going by train');await button('Материал',p.locator('.cc-steps')).click();await waitHash('step=material');assert.equal(f.drafts.get(generated).title,'Going by train');await button('Предпросмотр').click();await p.getByRole('dialog').waitFor();await waitHash('step=preview');await p.goBack();await p.getByRole('dialog').waitFor({state:'hidden'});
    await button('Назначение',p.locator('.cc-steps')).click();await waitHash('step=publish');await p.reload();await p.locator('.cc-group-check').waitFor();assert.equal(await p.locator('.cc-group-check input').isChecked(),true);
    await p.locator('input[type=number]:visible').fill('2');await button('Назначить',p.locator('.cc-submit-panel')).click();await p.locator('.cc-published').waitFor();await waitHash('step=done');assert.equal(f.calls.filter(x=>x.action==='assignment.publish').length,1);await p.reload();await p.locator('.cc-published').waitFor();
    await open('editor?mode=text&step=design');await p.locator('[name=source]').fill('The local train stops in Bath before it arrives at London.');await p.locator('[name=count]').fill('2');await button('Подготовить черновик').click();await p.locator('.cc-editor-layout').waitFor();assert.equal(f.calls.filter(x=>x.workflow==='teacher-lesson').at(-1).sourceMode,'text');
    await open('classroom?id='+group.id+'&section=subgroups');await button('Новая подгруппа').click();let dialog=p.getByRole('dialog');await dialog.getByLabel('Название подгруппы').fill('Утренняя группа');await dialog.getByRole('checkbox').first().check();await button('Сохранить',dialog).click();await p.locator('.tc-subgroup-row').waitFor();await shot('subgroups');
    await open('editor?mode=photo&classId='+group.id);await button('Вставить текст').click();await waitHash('step=review');await p.locator('.cq-transcript').fill('The school train leaves at nine and returns at noon.');await p.locator('[name=count]').fill('2');await p.locator('[name=topic]').fill('School trains');await p.locator('[name=vocabulary]').fill('noon');await p.locator('.cq-plan').waitFor();await button('Сохранить черновик').click();await waitHash('id=');await cleanCopy(p.url(),{topic:'School trains',count:'2',vocabulary:'noon'});await p.reload();await p.locator('.cq-transcript').waitFor();assert.equal(await p.locator('[name=count]').inputValue(),'2');await button('Собрать урок').click();await p.locator('.cq-items').waitFor();await waitHash('step=ready');assert.equal(await p.locator('.cq-items button').count(),2);assert.equal(f.calls.filter(x=>x.workflow==='photo-lesson').at(-1).count,2);
    await p.locator('.cq-items button').last().click();await p.getByRole('dialog').waitFor();await waitHash('step=preview');await p.goBack();await p.getByRole('dialog').waitFor({state:'hidden'});await button('Назначить классу').click();await p.locator('.cc-group-check').waitFor();await button('Подгруппе').click();await p.locator('[name=subgroupId]').selectOption(f.subgroups[0].id);await button('Назначить',p.locator('.cc-submit-panel')).click();await p.locator('.cc-published').waitFor();assert.equal(f.calls.filter(x=>x.action==='assignment.publish').at(-1).targets[0].subgroupId,f.subgroups[0].id);
    await open('editor?mode=manual&step=material');await title.fill('Before autosave');await p.reload();await title.waitFor();assert.equal(await title.inputValue(),'Before autosave');await button('К упражнениям').click();await waitHash('step=exercises');const savedId=new URLSearchParams(new URL(p.url()).hash.split('?')[1]).get('id');const saved=f.drafts.get(savedId);assert.equal(saved.title,'Before autosave');
    await open('library');await p.locator('.cc-library-grid').waitFor();await button('Фильтры библиотеки').click();await p.locator('[name=type]').selectOption('choice');await p.locator('[name=classId]').selectOption(group.id);await p.locator('[name=topic]').selectOption('Rail travel');await p.locator('[name=from]').fill(date);await p.locator('[name=to]').fill(date);assert.equal(await p.locator('.cc-lesson-card').count(),1);await shot('library');
    await p.locator('.cc-lesson-card summary').click();assert.equal(await button('Удалить черновик').count(),0);await p.locator('.cc-lesson-card summary').click();await button('Сбросить фильтры').click();await p.locator('.cc-library-search input').fill('Before autosave');await p.locator('.cc-lesson-card summary').click();await button('Удалить черновик').click();await button('Отмена',p.getByRole('dialog')).click();assert.ok(f.drafts.has(savedId));await button('Удалить черновик').click();await button('Удалить черновик',p.getByRole('dialog')).click();await p.getByRole('dialog').waitFor({state:'hidden'});assert.ok(!f.drafts.has(savedId));
    await open('home');await p.locator('.tr-recent li button').first().waitFor();await p.locator('.tr-recent li button').filter({hasText:'Аня'}).click();await waitHash('assignment=');assert.ok(new URL(p.url()).hash.includes(students[0].id));
    const metrics=await p.evaluate(()=>({width:innerWidth,scrollWidth:document.documentElement.scrollWidth,theme:document.documentElement.dataset.theme}));assert.equal(metrics.width,metrics.scrollWidth);assert.equal(metrics.theme,theme);assert.deepEqual(errors,[]);
    reports.push({name,engine:engine.name(),theme,generatedRequests:gen.length+1,photoRequests:f.calls.filter(x=>x.workflow==='photo-lesson').length,assignments:f.calls.filter(x=>x.action==='assignment.publish').length,preservedVariants:Object.keys(f.drafts.get(generated).variants),subgroups:f.subgroups.length,crossDeviceDrafts:['scratch','photo'],methodContrast,viewports,...metrics});
  }catch(e){if(p){console.error(name,p.url(),(await p.locator('body').innerText()).slice(0,1100));await p.screenshot({path:join(out,name+'-error.png')});}throw e;}finally{await b.close();}
}
await writeFile(join(out,'measurements.json'),JSON.stringify(reports,null,2));console.log(JSON.stringify(reports,null,2));
