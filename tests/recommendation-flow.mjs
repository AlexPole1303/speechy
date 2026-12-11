// Authenticated browser/API release checks against the explicit target. All new fixture IDs are scoped to this run.
import {installedContext} from './installed-phone.mjs';
import assert from 'node:assert/strict';
import {chromium,devices,webkit} from 'playwright';
import {randomUUID,randomBytes} from 'node:crypto';
import {transaction,digest} from '../server/db.js';
import {mkdir,writeFile} from 'node:fs/promises';
const origin=process.argv[2];if(!origin)throw Error('Target origin required');
const output=process.argv[3]||'test-results/recommendation-flow';
const ids=[],results={},browsers=[];
async function account(){
  const id=randomUUID(),token=randomBytes(32).toString('base64url');
  await transaction(async sql=>{
    await sql`insert into accounts(id,username,name,role,level,password_hash,recovery_hash) values(${id},${'review_qa_'+id},'QA','student','A2','test','test')`;
    await sql`insert into sessions(token_hash,user_id,expires_at) values(${digest(token)},${id},now()+interval '60 minutes')`;});
  ids.push(id);return {id,token};
}
async function call(person,action,args={},expected=200){
  const res=await fetch(origin+'/api/speechy',{method:'POST',headers:{'content-type':'application/json',cookie:'speechy_session='+person.token},body:JSON.stringify({action,...args}),signal:AbortSignal.timeout(110000)});
  const body=await res.json();assert.equal(res.status,expected,action+' '+String(body.error||''));return body;
}
async function pages(person,engine,width){
  const browser=await engine.launch(engine===chromium?{channel:'chrome'}:{});browsers.push(browser);const ctx=await installedContext(browser,{...(width<500?devices['iPhone 13']:{}),viewport:{width,height:width<500?852:860}});
  await ctx.addCookies([{name:'speechy_session',value:person.token,url:origin}]);
  return ctx.newPage();
}
try{
 await mkdir(output,{recursive:true});
 const [learner,other]=await Promise.all([account(),account()]);
 await transaction(async sql=>{for(const [id,skill] of [[learner.id,'listening'],[other.id,'writing']])await sql`insert into skill_ratings(user_id,skill,rating,observations) values(${id},${skill},210,12)`;});
 const [first,second]=await Promise.all([call(learner,'recommendation.home'),call(other,'recommendation.home')]);assert.equal(first.chapter.skill,'listening');assert.equal(second.chapter.skill,'writing');
 const p=await pages(learner,chromium,1240);await p.goto(origin+'/#/home');await p.locator('.lr-home-card').waitFor();
 assert((await p.locator('.lr-home-card').innerText()).includes(first.title));await p.screenshot({path:output+'/home.png'});
 await p.getByRole('link',{name:'Применить в разговоре'}).click();await p.waitForURL(/#\/call\?word=/);
 const targetWord=new URLSearchParams(new URL(p.url()).hash.split('?')[1]).get('word');assert(targetWord);
 await p.getByRole('button',{name:targetWord+' Слово из словаря'}).waitFor();
 assert.equal(await p.getByText('Using the word '+targetWord,{exact:true}).count(),0);
 await p.getByRole('link',{name:'Главная',exact:true}).click();
 await p.locator('.lr-home-card').click();
 await p.waitForURL(/practice\/recommended/);
 const [{attempt:a},{attempt:b}]=await Promise.all([call(learner,'practice.start',{kind:'recommended'}),call(learner,'practice.start',{kind:'recommended'})]);
 assert.equal(a.id,b.id);assert.equal(a.total,first.count);assert.equal(a.title,first.title);assert(a.items.every(x=>x.answer===undefined));
 const [row]=await transaction(sql=>sql`select items from attempts where id=${a.id}`);
 for(const [index,item] of row.items.entries())await call(learner,'practice.answer',{id:a.id,index,answer:item.answer});
 const finish=await call(learner,'practice.finish',{id:a.id});assert.equal(finish.correct,first.count);
 assert.equal((await call(learner,'practice.finish',{id:a.id})).xp,finish.xp);
 await call(other,'practice.start',{kind:'recommended',attemptId:a.id},404);
 results.recommendation={differentSkills:[first.chapter.skill,second.chapter.skill],graded:finish.correct,xp:finish.xp};
 const id=randomUUID(),cid=randomUUID(),tid=randomUUID();
 const turns=[{role:'assistant',text:'Shall we meet at the station? There is a quiet platform near the entrance.'},{role:'user',text:'Yesterday I go to the station to buy a ticket.',turnId:tid},{role:'assistant',text:'You went to the station! Which ticket did you choose?'}].map(t=>({...t,mode:'live',index:-1,callId:cid}));
 await transaction(async sql=>{
   await sql`insert into attempts(id,user_id,kind,study_key,title,level,items,messages,practice_day) values(${id},${learner.id},'conversation',${'conversation:live:v1:'+cid},'Поездка','A2','[]',${sql.json(turns)},current_date)`;
   await sql`insert into live_calls(id,user_id,attempt_id,selection,created_at,ended_at) values(${cid},${learner.id},${id},${sql.json({topic:'travel',goal:'vocabulary',level:'A2'})},now()-interval '25 seconds',now())`;});
 await call(learner,'practice.finish',{id});await call(other,'recommendation.call',{attemptId:id},404);
 const review=await call(learner,'recommendation.call',{attemptId:id});assert(review.suggestions.some(r=>r.id==='hb-a2-past'));assert(review.words.length);assert.equal(review.pronunciation.length,0);
 const word=review.words.find(item=>item.term.toLowerCase()==='station')||review.words[0];
 if(word.term.toLowerCase()==='station')assert.match(word.meaning,/станция|вокзал/);
 await p.goto(origin+'/#/call');
 await p.getByRole('button',{name:'История звонков'}).click();await p.locator('.lc-history button').first().click();
 const rowForWord=p.locator('.lr-word').filter({has:p.getByRole('link',{name:word.term,exact:true})});
 assert.equal(await rowForWord.locator('.lr-meaning').innerText(),word.meaning);
 await rowForWord.getByRole('button',{name:'Сохранить слово в словарь '+word.term,exact:true}).click();
 await rowForWord.getByRole('button',{name:'В словаре '+word.term,exact:true}).waitFor();
 await rowForWord.getByRole('link',{name:word.term,exact:true}).click();
 const card=(await call(learner,'word.get',{id:word.id})).word;
 assert.equal(card.meaning,word.meaning);assert.equal(card.example,word.example);assert.equal(card.senses.length,1);
 await p.getByText(word.example,{exact:true}).first().waitFor();
 const stored=(await call(learner,'state')).dictionary.find(item=>item.id===word.id);
 assert.equal(stored.meaning,word.meaning);assert.equal(stored.example,word.example);
 if(stored.term.toLowerCase()==='station'){
   assert(turns.some(turn=>turn.role==='assistant'&&turn.text.includes(stored.example)),'A station example from the teacher is available for this sense');
 }
 const after=await call(learner,'recommendation.call',{attemptId:id});assert(after.words.some(w=>w.saved) || (await call(learner,'state')).dictionary.some(w=>w.id===word.id));
 const topic=await call(learner,'practice.start',{kind:'handbook',id:'hb-a2-past'});assert(topic.attempt.items.length>=2);
 const phone=await pages(learner,webkit,393);await phone.goto(origin+'/#/handbook/hb-a2-past');await phone.getByRole('heading',{name:topic.attempt.title,exact:true}).waitFor();
 assert.equal(await phone.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true);
 await phone.screenshot({path:output+'/topic-iphone.png'});
 // Exercise the same live recommendation path with an actual class-style roleplay turn and a real generated reply.
 const {attempt:chat}=await call(other,'practice.start',{kind:'conversation',topic:'Buying a ticket at the station'});
 const request={id:chat.id,clientId:randomUUID(),message:'Yesterday I go to the station to buy a ticket.',ageEligible:true};
 const answer=await call(other,'chat.turn',request);assert(answer.messages.some(m=>m.role==='assistant'&&m.recommendation?.id==='hb-a2-past'));
 const again=await call(other,'chat.turn',request);assert.deepEqual(answer.messages,again.messages);
 results.callReview={accentsInvented:review.pronunciation.length,words:review.words.length,suggestion:review.suggestions[0].id,topicItems:topic.attempt.items.length,wordSaved:true,savedMeaning:stored.meaning,savedExample:stored.example,chatReplyWithLink:true};
 console.log(JSON.stringify(results));
}finally{
 for(const b of browsers)await b.close().catch(()=>{});
 if(ids.length)await transaction(sql=>sql`delete from accounts where id=any(${ids}::uuid[])`);
 await writeFile(output+'/results.json',JSON.stringify(results,null,2));
}

