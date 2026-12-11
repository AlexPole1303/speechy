// From the project root: node --env-file=.env.local tests/photo-lesson-browser.mjs
// Exercises the real vision and lesson providers. Uses only synthetic account records.
// SPEECHY_TEST_ORIGIN selects an existing deployment. SPEECHY_PHOTO_REPORT can name an output directory or JSON report.
// SPEECHY_PHOTO_TRANSCRIPT_REPORT replays the exact confirmed text of an earlier photographed page after a fresh OCR.
import {installedContext} from './installed-phone.mjs';
import assert from 'node:assert/strict';
import {channel} from 'node:diagnostics_channel';
import {randomBytes,randomUUID,createHash} from 'node:crypto';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {dirname,join,resolve} from 'node:path';
import {devices,webkit} from 'playwright';
import {digest,transaction} from '../server/db.js';

const port=Number(process.env.SPEECHY_PHOTO_TEST_PORT||4294), remote=process.env.SPEECHY_TEST_ORIGIN;
const origin=remote?new URL(remote).origin:'http://127.0.0.1:'+port;
const suppliedReport=process.env.SPEECHY_PHOTO_REPORT;
const reportFile=suppliedReport?.endsWith('.json')?resolve(suppliedReport):resolve(suppliedReport||(remote?'test-results/photo-lesson-production':'test-results/photo-lesson'),'report.json');
const output=dirname(reportFile);
const transcriptReport=process.env.SPEECHY_PHOTO_TRANSCRIPT_REPORT;
const photoUrl='https://images.unsplash.com/photo-1434082294577-2be7ec8b2233?fit=max&w=1600&q=85';
const sourceUrl='https://commons.wikimedia.org/wiki/File:Cafe_menu_(Unsplash).jpg';
const reading='Every Wednesday, Maya rides her bicycle to the village library. Last Wednesday her front tyre was flat. She walked there with her brother instead. They arrived at ten and returned two books before lunch. Next week Maya plans to take the bus if it rains.';
const schoolList='• Pencil case • Ruler • Glue stick • Highlighter • Index card • Ring binder • Scientific calculator • Mechanical pencil • Eraser • Pair of scissors';
const report={origin,photo:{source:sourceUrl,photographer:'Peter Miranda',license:'CC0 (Commons file record)',context:'Real photograph of the cafe chalkboard, 2015',file:'cafe-menu.jpg'},runs:{},cleanup:null,errors:[]};
channel('speechy.photo-lesson.review').subscribe(event=>{report.qualityLog??=[];report.qualityLog.push(event);console.log('quality',event.kind,event.pass,event.issues.length);});
let server,browser,teacher,student;const profiles=[];const started=Date.now();
const check=(condition,msg)=>assert(condition,msg);
const screenshot=(p,name)=>p.screenshot({path:join(output,name+'.png'),animations:'disabled'});
async function profile(role,level='A2'){const a={id:randomUUID(),username:'quickqa_'+randomBytes(8).toString('hex'),token:randomBytes(32).toString('base64url')};
  await transaction(async sql=>{await sql`insert into accounts(id,username,name,role,level,password_hash,recovery_hash) values(${a.id},${a.username},'Speechy QA',${role},${level},'fixture','fixture')`;await sql`insert into sessions(token_hash,user_id,expires_at) values(${digest(a.token)},${a.id},now()+interval '40 minutes')`;});profiles.push(a);return a;}
async function api(ctx,action,args={},status=200){const res=await ctx.request.post(origin+'/api/speechy',{data:{...args,action},timeout:120000});const body=await res.json();assert.equal(res.status(),status,action+' '+String(body.error||''));return body;}
async function ctx(a,phone=false){const c=await installedContext(browser,{...phone?devices['iPhone 13']:{viewport:{width:1160,height:840}},locale:'ru-RU',serviceWorkers:'block'});await c.addCookies([{name:'speechy_session',value:a.token,url:origin,httpOnly:true,secure:origin.startsWith('https:'),sameSite:'Lax'}]);return c;}
function forAction(p,action,workflow){return p.waitForResponse(r=>{
  const req=r.request();if(req.method()!=='POST'||!req.url().endsWith('/api/speechy'))return false;
  const d=req.postDataJSON();return d.action===action&&(!workflow||d.workflow===workflow);
},{timeout:125000});}
async function completeAssigned(ctx,assignmentId,lesson,expectedAdaptation){
  const {attempt}=await api(ctx,'practice.start',{kind:'assignment',id:assignmentId});
  assert.equal(attempt.adaptation,expectedAdaptation);
  const authored=attempt.adaptation==='main'?lesson:lesson.variants[attempt.adaptation];
  assert.equal(attempt.level,authored.level);assert.equal(attempt.items.length,authored.items.length);
  assert.deepEqual(attempt.items.map(i=>i.id),authored.items.map(i=>i.id));
  assert(attempt.items.every(i=>!Object.hasOwn(i,'answer')&&!Object.hasOwn(i,'sourceQuote')));
  for(const [index,item] of authored.items.entries()){
    const result=await api(ctx,'practice.answer',{id:attempt.id,index,answer:item.answer});assert.equal(result.correct,true);
  }
  const ended=await api(ctx,'practice.finish',{id:attempt.id});assert(ended.attempt.finished);assert.equal(ended.correct,authored.items.length);
  return {adaptation:attempt.adaptation,level:attempt.level,correct:ended.correct};
}
async function runSource(kind,c,students,group){
  const p=await c.newPage();
  const trace=[];report.traces??={};report.traces[kind]=trace;
  let previewingCheckedLesson=false,extraPreviewPlans=0;
  p.on('request',r=>{
    if(previewingCheckedLesson && r.method()==='POST' && r.url().endsWith('/api/speechy') && r.postDataJSON().workflow==='photo-plan')extraPreviewPlans++;
  });
  p.on('response',r=>{const req=r.request();if(req.method()!=='POST'||!req.url().endsWith('/api/speechy'))return;const b=req.postDataJSON();if(['ai.extract','ai.generate','lesson.save','lesson.get','assignment.publish'].includes(b.action)){trace.push([b.workflow||b.action,r.status()]);console.log(kind,b.workflow||b.action,r.status());}});
  p.on('requestfailed',request=>{
    if(request.method()!=='POST'||!request.url().endsWith('/api/speechy'))return;
    const body=request.postDataJSON();
    trace.push([body.workflow||body.action,'network',request.failure()?.errorText,Math.round((Date.now()-started)/1000)]);
  });
  p.on('pageerror',e=>{
    report.errors.push(e.name+' '+e.message.slice(0,200));
    if(e.stack)trace.push(['browser error',e.stack.split('\n').slice(0,4)]);
  });
  try{
  if(kind==='photo'){
    await p.goto(origin+'/#/home');await p.getByRole('link',{name:'Задание по фото'}).click();await p.locator('.cq-source').waitFor();
    const camera=p.locator('input[capture=environment]');assert.equal(await camera.getAttribute('accept'),'image/*');
    const chooser=p.waitForEvent('filechooser');await p.getByRole('button',{name:'Сфотографировать страницу'}).click();await (await chooser).setFiles(join(output,'cafe-menu.jpg'));
    await p.getByRole('button',{name:'Распознать текст'}).waitFor();const ocr=forAction(p,'ai.extract');await p.getByRole('button',{name:'Распознать текст'}).click();
    const response=await ocr;const blocks=(await response.json()).blocks;check(response.ok()&&blocks?.length,'Photo OCR did not identify legible material.');
    await p.locator('.cq-transcript').waitFor();const actual=await p.locator('.cq-transcript').inputValue();assert.match(actual,/coffee/i);assert.match(actual,/cake|bread|croissant|chocolate/i);
    await p.locator('.cq-paper summary').click();await p.locator('.cq-paper img').waitFor();check(await p.locator('.cq-paper img').evaluate(img=>img.naturalWidth>200),'Missing reference photo');
    let corrected=actual.replace(/h[ao]me?[- ]style bread/ig,'Home-style bread');
    if(!/venison/i.test(corrected))corrected='Venison pies\n'+corrected;
    if(transcriptReport){
      corrected=JSON.parse(await readFile(transcriptReport,'utf8')).photo?.teacherConfirmed;
      assert.equal(typeof corrected,'string');assert(corrected.trim().length>18);
      report.photo.replayedConfirmedTranscript=true;
    }
    await p.locator('.cq-transcript').fill(corrected);await p.locator('.cq-paper summary').click();
    Object.assign(report.photo,{ocrBlocks:blocks.length,recognized:actual,teacherConfirmed:corrected,uncertain:blocks.some(b=>b.uncertain)});
  }else{
    await p.goto(origin+'/#/classroom/'+group.id);await p.getByRole('button',{name:'Задание по фото'}).click();await p.getByRole('button',{name:'Вставить текст'}).click();
    await p.locator('.cq-transcript').fill(kind==='text'?reading:schoolList);await p.locator('.cq-level select').selectOption(kind==='text'?'B1':'A2');
    check(new URL(p.url()).hash.includes('classId='),'Class shortcut lost its destination.');
  }
  await p.locator('.cq-plan').waitFor({timeout:20000});
  if(kind==='photo') await screenshot(p,'01-photo-reviewed');
  // Save, exit the process via a full reload, and resume the same durable draft.
  const saving=forAction(p,'lesson.save');await p.getByRole('button',{name:'Сохранить черновик'}).click();let saved=(await (await saving).json()).lesson;assert(saved?.id);
  await p.waitForURL(u=>u.hash.includes('id='+saved.id));
  if(kind==='list'){
    const custom={title:'Пользуемся линейкой',level:'A1',items:[{id:randomUUID(),type:'gap',sourceQuote:'Ruler',prompt:'Впишите английское слово для «линейка».',context:'To draw a straight line, use a ___.',answer:'ruler',explanation:'Ruler — линейка.'}]};
    saved=(await api(c,'lesson.save',{...saved,variants:{support:custom}})).lesson;
  }
  await p.reload();await p.locator('.cq-transcript').waitFor();assert.equal(await p.locator('.cq-transcript').inputValue(),saved.source);
  if(kind==='photo'){await p.locator('.cq-paper summary').click();await p.locator('.cq-paper img').waitFor();await p.locator('.cq-paper summary').click();assert.equal(saved.source,report.photo.teacherConfirmed);}
  const generated=forAction(p,'ai.generate','photo-lesson');await p.getByRole('button',{name:'Собрать урок'}).click();const response=await generated;const out=await response.json();check(response.ok(),'Generator: '+response.status()+' '+String(out.error||''));
  assert.equal(out.lesson.id,saved.id);assert.equal(out.review.validated,6);assert.equal(out.review.semanticChecks,6);assert.deepEqual(out.lesson.items.map(it=>it.type),out.plan.formats);assert.equal(out.review.quotes.length,6);
  const norm=s=>s.normalize('NFKC').replace(/[‘’]/g,"'").replace(/[“”]/g,'"').toLowerCase().replace(/\s+/g,' ');assert(out.review.quotes.every(q=>norm(saved.source).includes(norm(q))));
  previewingCheckedLesson=true;
  await p.locator('.cq-items button').first().waitFor();assert.equal(await p.locator('.cq-items button').count(),6);
  await p.locator('.cq-items button').nth(3).click();const dialog=p.getByRole('dialog',{name:'Предпросмотр для ученика'});await dialog.waitFor();assert.equal(await dialog.locator('.cc-preview-heading .cc-pill').innerText(),'4 / 6');await dialog.getByRole('button',{name:'Закрыть'}).click();
  // Cover one full plan debounce while preview is still in the same document. A cold reload may fetch a fresh plan.
  await p.waitForTimeout(500);
  assert.equal(extraPreviewPlans,0,'Opening the preview should reuse the checked plan.');
  previewingCheckedLesson=false;
  await p.reload();await p.locator('.cq-items button').first().waitFor();const repeated=await api(c,'ai.generate',{workflow:'photo-lesson',draftId:saved.id,version:saved.version});assert.equal(repeated.reused,true);assert.equal(repeated.lesson.version,out.lesson.version);
  report.runs[kind]={title:out.lesson.title,cefr:out.lesson.level,kind:out.plan.kind,sourceTerms:out.plan.sourceTerms,formats:out.plan.formats,readability:out.plan.readability,validated:out.review.validated,repairPasses:out.review.repairPasses,semanticChecks:out.review.semanticChecks,automaticFixes:out.review.automaticFixes,templateNumbers:out.review.templateNumbers,modelRepairs:out.review.modelRepairs,quotes:out.review.quotes,repeatReused:true,previewItem:4};
  if(out.review.glossary)report.runs[kind].glossary=out.review.glossary;
  assert(out.lesson.variants?.support?.items?.length&&out.lesson.variants?.challenge?.items?.length);
  if(kind==='list'){assert.equal(out.plan.kind,'vocabulary');assert(out.review.glossary.dictionary>0);assert(out.lesson.items.every(it=>!(/кафе|блюдо/iu.test(it.prompt))));
    assert.deepEqual(out.lesson.variants.support,saved.variants.support);report.runs.list.preservedTeacherVariant=true;}
  if(kind==='photo'){
    const savedRoute=p.url();await screenshot(p,'02-photo-lesson');await p.getByRole('button',{name:'Редактировать упражнения'}).click();await p.getByRole('heading',{name:'Редактор урока'}).waitFor();
    await p.goto(origin+'/#/editor?mode=photo');await p.locator('.cq-source').waitFor();assert.equal(await p.locator('.cq-transcript').count(),0);
    await p.goto(savedRoute);await p.locator('.cq-items button').first().waitFor();
    if(transcriptReport)assert.equal(out.plan.kind,'vocabulary');
  }
  {
    await p.getByRole('button',{name:'Назначить классу'}).click();const selected=p.locator('.cc-group-check input');await selected.first().waitFor();
    if(kind!=='photo')assert.equal(await selected.first().isChecked(),true);else await selected.first().check();
    const publication=forAction(p,'assignment.publish');await p.getByRole('button',{name:'Назначить',exact:true}).click();const [assignment]=(await (await publication).json()).assignments;
    const paths=kind==='photo'?['main','support','challenge']:kind==='text'?['support']:['challenge'];
    const outcomes=await Promise.all(paths.map(adaptation=>completeAssigned(students[adaptation],assignment.id,out.lesson,adaptation)));
    report.runs[kind].attempts=outcomes;report.runs[kind].studentCompleted=outcomes[0].correct;
  }
  }catch(e){const errors=await p.locator('[role=alert]:visible').allTextContents();await screenshot(p,'error-'+kind);throw new Error(e.message+' '+errors.join(' '));}finally{await p.close();}
}
try{
  await mkdir(output,{recursive:true});assert(process.env.DATABASE_URL&&(remote||process.env.OPENAI_API_KEY),'Configure the fixture database and, for local mode, the AI provider.');
  let bytes;try{bytes=await readFile(join(output,'cafe-menu.jpg'));}catch{
    try{bytes=await readFile('test-results/photo-lesson/cafe-menu.jpg');}catch{const response=await fetch(photoUrl);assert(response.ok);bytes=Buffer.from(await response.arrayBuffer());}
    await writeFile(join(output,'cafe-menu.jpg'),bytes);
  }
  report.photo.sha256=createHash('sha256').update(bytes).digest('hex');
  if(!remote){const {createServer}=await import('vite');server=await createServer({logLevel:'error',server:{port,host:'127.0.0.1',strictPort:true,hmr:false,watch:null}});await server.listen();}
  browser=await webkit.launch();report.webkit=browser.version();
  teacher=await profile('teacher');student=await profile('student');const desktop=await ctx(teacher),mobile=await ctx(teacher,true),learner=await ctx(student,true);
  const low=await profile('student','A1'),high=await profile('student','A2');
  const students={main:learner,support:await ctx(low,true),challenge:await ctx(high,true)};
  // The challenge student has the same CEFR as the menu and a stronger observed vocabulary rating.
  await transaction(sql=>sql`insert into skill_ratings(user_id,skill,rating,observations) values(${high.id},'vocab',730,12)`);
  assert.equal((await api(desktop,'state')).user?.id,teacher.id,'The selected deployment must use the fixture database.');
  assert.equal((await api(learner,'state')).user?.id,student.id);
  const {class:group}=await api(desktop,'class.create',{name:'Photo lesson QA'});for(const studentCtx of Object.values(students))await api(studentCtx,'class.join',{code:group.code});
  await api(learner,'ai.generate',{workflow:'photo-plan',source:reading,level:'A2'},403);
  const library=await desktop.newPage();await library.goto(origin+'/#/library');await library.getByRole('button',{name:'Задание по фото'}).waitFor();await library.getByRole('button',{name:'Создать урок'}).click();await library.getByRole('heading',{name:'Новый урок'}).waitFor();await library.close();
  const kinds=['photo','text','list'];
  const results=await Promise.allSettled(kinds.map(kind=>runSource(kind,kind==='photo'?mobile:desktop,students,group)));
  for(const [i,result] of results.entries()){if(result.status==='rejected')report.errors.push(kinds[i]+': '+String(result.reason.message).slice(0,350));}
  assert.equal(report.errors.length,0,report.errors.join('\n'));report.pass=true;
}catch(e){report.pass=false;console.error(String(e.message).slice(0,600));process.exitCode=1;}
finally{
  await browser?.close();await server?.close();
  if(profiles.length){report.cleanup=await transaction(async sql=>{
    for(const a of profiles)await sql`delete from accounts where id=${a.id} and username=${a.username}`;
    const ids=profiles.map(a=>a.id),buckets=[];for(const a of profiles)for(let d=Math.floor(started/86400000);d<=Math.floor(Date.now()/86400000);d++)for(const type of ['ocr','generate'])buckets.push(digest(type+':'+a.id+'|86400|'+d));
    await sql`delete from rate_buckets where bucket=any(${buckets}::text[])`;
    const [left]=await sql`select (select count(*) from accounts where id=any(${ids}::uuid[]))::int as profiles,(select count(*) from lesson_drafts where owner_id=any(${ids}::uuid[]))::int as drafts,(select count(*) from attempts where user_id=any(${ids}::uuid[]))::int as attempts`;assert(Object.values(left).every(n=>n===0));return {...left};});}
  report.seconds=Math.round((Date.now()-started)/1000);await writeFile(reportFile,JSON.stringify(report,null,2)+'\n');console.log('Photo lesson verification',report.pass?'passed':'failed',report.seconds+'s');
}
