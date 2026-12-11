import {installedContext} from './installed-phone.mjs';
import assert from 'node:assert/strict';
import {chromium,devices,webkit} from 'playwright';
import {randomUUID,randomBytes} from 'node:crypto';
import {mkdir,writeFile} from 'node:fs/promises';
import {transaction,digest} from '../server/db.js';
const origin=process.argv[2];if(!origin)throw Error('Target origin required');
const output=process.argv[3]||'test-results/worksheet-release';const created=[],browsers=[],report={};
async function account(role){
 const id=randomUUID(),token=randomBytes(32).toString('base64url');
 await transaction(async sql=>{await sql`insert into accounts(id,username,name,role,level,password_hash,recovery_hash) values(${id},${'worksheet_qa_'+id},'QA',${role},'A2','test','test')`;await sql`insert into sessions(token_hash,user_id,expires_at) values(${digest(token)},${id},now()+interval '60 minutes')`;});created.push(id);return {id,token};
}
async function request(who,action,data={},expected=200){const r=await fetch(origin+'/api/speechy',{method:'POST',headers:{'content-type':'application/json',cookie:'speechy_session='+who.token},body:JSON.stringify({action,...data}),signal:AbortSignal.timeout(112000)});const b=await r.json();assert.equal(r.status,expected,action+' '+String(b.error||''));return b;}
try{
 await mkdir(output,{recursive:true});
 const [teacher,pupil]=await Promise.all([account('teacher'),account('student')]);
 const bc=await chromium.launch({channel:'chrome'});browsers.push(bc);const ctx=await bc.newContext({viewport:{width:1140,height:840}});await ctx.addCookies([{name:'speechy_session',value:teacher.token,url:origin}]);
 const p=await ctx.newPage();await p.goto(origin+'/#/editor?mode=photo');const input=p.getByLabel('Фото или PDF',{exact:true});await input.waitFor({state:'attached'});
 const image=await p.evaluate(()=>{const c=document.createElement('canvas');c.width=850;c.height=680;const d=c.getContext('2d');d.fillStyle='white';d.fillRect(0,0,850,680);d.fillStyle='#111';d.font='bold 30px Arial';d.fillText('1. Choose the article',65,106);d.font='26px Arial';d.fillText('There is a station in the village.',65,169);d.fillText('Eva waits on the platform every day.',65,220);d.font='bold 30px Arial';d.fillText('2. Complete the sentences',65,385);d.font='26px Arial';d.fillText('Yesterday I went to the station.',65,448);d.fillText('I bought a ticket and caught the train.',65,506);return c.toDataURL('image/png');});
 const bytes=Buffer.from(image.split(',')[1],'base64');
 await input.setInputFiles({name:'ticket-worksheet.png',mimeType:'image/png',buffer:bytes});
 await p.getByRole('button',{name:'Повернуть',exact:true}).waitFor();await p.getByRole('button',{name:'Повернуть',exact:true}).click();await p.getByRole('button',{name:'Распознать текст',exact:true}).waitFor();
 for(let i=0;i<3;i++){await p.getByRole('button',{name:'Повернуть',exact:true}).click();await p.getByRole('button',{name:'Распознать текст',exact:true}).waitFor();}
 const extraction=p.waitForResponse(r=>r.url().includes('/api/speechy') && r.request().postDataJSON()?.action==='ai.extract',{timeout:110000});
 await p.getByRole('button',{name:'Найти упражнения',exact:true}).click();const detected=await extraction,draftId=detected.request().postDataJSON().draftId,outputOcr=await detected.json();assert(draftId);
 assert(outputOcr.sourceId);assert(outputOcr.blocks.length>=2);await p.locator('.worksheet-found').first().waitFor();
 assert(await p.locator('.worksheet-found').count()>=2);await p.screenshot({path:output+'/regions.png'});await p.locator('.worksheet-choice input').first().uncheck();
 await p.getByRole('button',{name:'Взять выбранные'}).click();await p.locator('.cq-transcript').waitFor();
 const src=await p.locator('.cq-transcript').inputValue();assert(!src.includes('There is a station'));assert(src.match(/Yesterday|bought/i));
 const sourceHref=await p.locator('.worksheet-history a').first().getAttribute('href');
 const sourceId=new URL(sourceHref,origin).searchParams.get('sheet');assert(sourceId);
 const fetchSource=(who,path)=>fetch(new URL(path,origin),{headers:{cookie:'speechy_session='+who.token}});
 const direct=await fetchSource(teacher,sourceHref);assert.equal(direct.status,200);assert.equal(direct.headers.get('content-type'),'image/png');assert.deepEqual(Buffer.from(await direct.arrayBuffer()),bytes);
 assert.equal((await fetchSource(pupil,sourceHref)).status,404);
 report.ocr={regions:outputOcr.blocks.length,selected:1,sourceProtected:true,originalMatches:true};
 const pdfMaker=await ctx.newPage();
 await pdfMaker.setContent('<style>@page{size:600px 800px;margin:0}body{margin:0;font:19px Arial;color:#101010}.sheet{height:800px;width:600px;position:relative;break-after:page}.sheet:last-child{break-after:auto}.sheet div{position:absolute;left:45px}h3{margin:0 0 7px}</style><section class="sheet"><div style="top:90px">This is the first page. We study maps.</div></section><section class="sheet"><div style="top:102px"><h3>1. Choose the article</h3>We need a ticket to Oxford.</div><div style="top:330px">This middle section is about a lighthouse.</div><div style="top:448px"><h3>2. Complete the sentence</h3>Meet Alice on the platform at noon.</div></section>');
 const pdfBody=await pdfMaker.pdf({preferCSSPageSize:true,printBackground:true});await pdfMaker.close();
 const scan=await ctx.newPage();await scan.goto(origin+'/#/editor?mode=photo');
 await scan.getByLabel('Фото или PDF',{exact:true}).setInputFiles({name:'two-pages.pdf',mimeType:'application/pdf',buffer:pdfBody});
 await scan.getByRole('button',{name:'Следующая страница'}).click();await scan.getByText('2 / 2',{exact:true}).waitFor();await scan.getByRole('button',{name:'Область',exact:true}).click();
 await scan.getByText('Задать границы в процентах').click();
 for(const [index,y] of [10,52].entries()){
   for(const [label,n] of [['Слева',4],['Сверху',y],['Ширина',90],['Высота',18]])await scan.getByLabel(label,{exact:true}).fill(String(n));
   if(!index)await scan.getByRole('button',{name:'Добавить рамку'}).click();
 }
 await scan.getByRole('button',{name:'Распознать области'}).click();const pdfText=scan.locator('.cq-transcript');await pdfText.waitFor({timeout:110000});
 const excerpts=await pdfText.inputValue();assert.match(excerpts,/Oxford/i);assert.match(excerpts,/Alice/i);assert(!/lighthouse|study maps/i.test(excerpts));assert.equal(await scan.locator('.worksheet-history a').count(),1);
 const pdfHref=await scan.locator('.worksheet-history a').getAttribute('href'),originalPdf=await fetchSource(teacher,pdfHref);
 assert.equal(originalPdf.headers.get('content-type'),'application/pdf');assert.deepEqual(Buffer.from(await originalPdf.arrayBuffer()),pdfBody);assert.equal((await fetchSource(pupil,pdfHref)).status,404);
 report.pdf={page:2,manualRegions:2,originalMatches:true};await scan.close();
 const gaps=await request(teacher,'ai.gaps',{draftId,mode:'verbs',source:'Eva waits on the platform every day. She bought a ticket and caught the train.'});assert(gaps.items.length&&gaps.items.every(it=>it.prompt.includes('___')&&it.answer));
 const {class:group}=await request(teacher,'class.create',{name:'QA workshop'});
 await request(pupil,'class.join',{code:group.code});
 const cards=[{id:'one',type:'gap',prompt:'I like the ___.',answer:'colour',spellingVariants:true,weight:4},{id:'two',type:'gap',prompt:'I am ___ now.',answer:'ready',required:false},{id:'three',type:'gap',prompt:'They ___ tired.',answer:'are',weight:1}];
 const {lesson}=await request(teacher,'lesson.save',{clientDraftId:draftId,title:'Weighted English',level:'A2',items:cards,blocks:[{sourceId,text:src,sourceName:'ticket-worksheet.png'}]});
 const pre=await request(teacher,'lesson.history',{id:lesson.id});for(const action of ['lesson.save','ai.extract','ai.gaps'])assert(pre.events.some(e=>e.operation===action),action);
 const publish=await request(teacher,'assignment.publish',{lessonId:lesson.id,version:lesson.version,targets:[{classId:group.id,scope:'class'}],feedbackMode:'correctness',maxAttempts:2,publishToken:randomUUID()});
 const id=publish.assignments[0].id,{attempt}=await request(pupil,'practice.start',{kind:'assignment',id});
 const ans=await request(pupil,'practice.answer',{id:attempt.id,index:0,answer:'color'});assert.equal(ans.correct,true);assert.equal(ans.expected,undefined);assert.equal(ans.explanation,undefined);
 const skipped=await request(pupil,'practice.answer',{id:attempt.id,index:1,skip:true,answer:''});assert(skipped.skipped);
 await request(pupil,'practice.answer',{id:attempt.id,index:2,answer:'is'});
 const done=await request(pupil,'practice.finish',{id:attempt.id});assert.equal(done.attempt.points.earned,4);assert.equal(done.attempt.points.possible,5);
 const stat=await request(teacher,'report.class',{classId:group.id});assert.equal(stat.totals.average,80);
 report.scoring={earned:4,possible:5,reported:stat.totals.average,skipped:1,answerKeyHidden:true,aiGaps:gaps.items.length};
 // The full-width strip and its navigation are exercised on a phone-sized WebKit viewport.
 const safari=await webkit.launch();browsers.push(safari);const phone=await installedContext(safari,{...devices['iPhone 13'],viewport:{width:393,height:852}});await phone.addCookies([{name:'speechy_session',value:pupil.token,url:origin}]);const page=await phone.newPage();await page.goto(origin+'/#/home');
 const strip=page.getByRole('link',{name:'Все занятия',exact:true});await strip.waitFor();await page.locator('.lr-home-card').waitFor();
 const bounds=await strip.boundingBox();assert(bounds.width>320&&bounds.height>=44&&bounds.height<=55);
 assert.equal(await strip.evaluate(el=>getComputedStyle(el).borderTopWidth),'0px');
 assert.equal(await page.locator('.sp-skills').getByRole('link',{name:'Разбор тем'}).count(),0);
 const streak=await page.locator('.sp-streak-shortcut').boundingBox();
 assert(bounds.y+bounds.height+6<=streak.y,'The fixed streak leaves the whole training link visible on a 393 × 852 phone');
 assert(await strip.evaluate(el=>{const b=el.getBoundingClientRect();return el.contains(document.elementFromPoint(b.x+b.width/2,b.y+b.height/2));}));
 await page.screenshot({path:output+'/all-lessons-iphone.png'});
 await strip.click();await page.waitForURL(/training/);report.phoneStrip=bounds.width;
 const themes=page.getByRole('combobox',{name:'Тема',exact:true});await themes.selectOption('travel');
 await page.getByRole('button',{name:'5',exact:true}).click();
 await page.screenshot({path:output+'/training-iphone.png'});
 await page.getByRole('link',{name:'Разбор тем',exact:true}).click();await page.waitForURL(/handbook/);
 await page.goBack();await page.waitForURL(/training/);
 assert.equal(await themes.inputValue(),'travel');assert.equal(await page.getByRole('button',{name:'5',exact:true}).getAttribute('aria-pressed'),'true');
 await page.reload();await themes.waitFor();assert.equal(await themes.inputValue(),'travel');
 await page.getByRole('button',{name:'Грамматика',exact:true}).click();
 const starting=page.waitForResponse(r=>r.request().method()==='POST'&&r.url().includes('/api/speechy')&&r.request().postDataJSON().action==='practice.start');
 await page.getByRole('button',{name:'Начать тренировку'}).click();const training=await (await starting).json();
 assert.equal(training.attempt.total,5);assert.equal(training.attempt.kind,'grammar');assert.equal(new URLSearchParams(new URL(page.url()).hash.split('?')[1]).get('theme'),'travel');
 report.training={catalog:true,length:5,skill:'grammar',theme:'travel'};
 console.log(JSON.stringify(report));
}finally{for(const b of browsers)await b.close().catch(()=>{});if(created.length)await transaction(sql=>sql`delete from accounts where id=any(${created}::uuid[])`);await writeFile(output+'/results.json',JSON.stringify(report,null,2));}

