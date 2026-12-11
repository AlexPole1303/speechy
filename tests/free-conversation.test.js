import assert from 'node:assert/strict';
import test from 'node:test';
import {randomUUID} from 'node:crypto';
import {transaction} from '../server/db.js';
import {practiceAction, chatTurn} from '../server/practice.js';
import {tutorReply} from '../server/ai.js';

const status = code => e => e.status===code;
async function withStudent(run) {
  const [user] = await transaction(sql => sql`insert into accounts(username,name,password_hash,recovery_hash,role,level) values(${'free_qa_'+randomUUID().replace(/-/g,'')},'Test learner','disabled','test-only','student','A2') returning id,level,role,timezone`);
  try { return await run(user); }
  finally { await transaction(sql=>sql`delete from accounts where id=${user.id}`); }
}
function completed(text) { return new Response(JSON.stringify({status:'completed',output:[{content:[{type:'output_text',text}]}]})); }
async function withProvider(callback,run) {
  const priorFetch=globalThis.fetch, priorKey=process.env.OPENAI_API_KEY;
  process.env.OPENAI_API_KEY='offline-conversation-test';
  globalThis.fetch=async (url,options)=>{ assert.equal(new URL(url).pathname,'/v1/responses'); return callback(JSON.parse(options.body)); };
  try { await run(); } finally { globalThis.fetch=priorFetch;if(priorKey===undefined)delete process.env.OPENAI_API_KEY;else process.env.OPENAI_API_KEY=priorKey; }
}

test('free reply sends a bounded conversational window and keeps interactive role-play separate',async()=>{
  const requests=[];
  await withProvider(body=>{ requests.push(body);return completed(body.text?JSON.stringify({reply:'Here is your ticket.',suggestions:['Thanks.','One ticket.','What time?']}):'That sounds good.'); },async()=>{
    const history=Array.from({length:44},(_,i)=>({role:i%2?'assistant':'user',text:'Turn '+i+' '+ 'a'.repeat(650)}));
    const free=await tutorReply('A1','Free conversation',history,'Can we talk about birds?',{free:true});
    assert.deepEqual(free,{reply:'That sounds good.',suggestions:[]});const req=requests[0];assert.equal(req.store,false);assert.equal(req.text,undefined);assert.equal(req.input.at(-1).content,'Can we talk about birds?');assert.ok(req.input.length<=17);assert.ok(req.input.slice(0,-1).reduce((n,m)=>n+m.content.length,0)<=9000);assert.ok(!req.input.some(m=>m.content.startsWith('Turn 0 ')));assert.equal(req.input[0].role,'user');
    const guided=await tutorReply('B1','Buying a ticket',[],'A ticket, please.');assert.equal(guided.suggestions.length,3);assert.ok(requests[1].text.format.schema.properties.suggestions);
  });
});

test('free chat resumes across levels, can exceed eighteen turns, avoids double billing on completed retries and credits completion once',{skip:!process.env.DATABASE_URL,timeout:85000},async()=>{
  let requests=0, rejectNext=false;
  await withProvider(()=>{requests++;if(rejectNext){rejectNext=false;return new Response('{"error":{"code":"test-temporary"}}',{status:503});}return completed('That sounds good.');},()=>withStudent(async user=>{
    const start=(data={})=>practiceAction('practice.start',{kind:'conversation',free:true,...data},user);
    const {attempt:first}=await start(); assert.equal(first.free,true);assert.equal(first.total,0);assert.equal(first.score,null);assert.deepEqual(first.suggestions,[]);
    const empty=await practiceAction('practice.finish',{id:first.id},user);assert.equal(empty.closedEmpty,true);assert.equal(empty.xp,0);assert.equal(empty.attempt.finished,false);
    const {attempt:resume}=await practiceAction('practice.start',{kind:'conversation',topic:'Free conversation'},{...user,level:'B1'});assert.equal(resume.id,first.id);assert.equal(resume.level,'B1');
    await assert.rejects(practiceAction('practice.start',{kind:'assignment',id:randomUUID(),free:true},user),status(400));
    await assert.rejects(chatTurn({id:first.id,preset:0,ageEligible:true},user),status(400));
    const request={id:first.id,clientId:randomUUID(),ageEligible:true,message:'Can we talk about bread?'};
    rejectNext=true;await assert.rejects(chatTurn(request,user),status(503));const sent=await chatTurn(request,user);assert.equal(sent.messages.length,2);const count=requests;
    assert.deepEqual(await chatTurn(request,user),sent);assert.equal(requests,count);
    await assert.rejects(chatTurn({...request,message:'Changed content.'},user),status(409));
    const finished=await Promise.all([practiceAction('practice.finish',{id:first.id},user),practiceAction('practice.finish',{id:first.id},user)]);
    assert.equal(finished[0].xp,finished[1].xp);assert.equal(finished[0].correct,null);assert.equal(finished[0].total,0);
    const [day]=await transaction(sql=>sql`select sum(completed)::int as n from activity_days where user_id=${user.id}`);assert.equal(day.n,1);
    assert.deepEqual(await chatTurn(request,user),sent);
    const {attempt:next}=await start();assert.notEqual(next.id,first.id);
    const history=Array.from({length:40},(_,i)=>({index:-1,mode:'open',role:i%2?'assistant':'user',text:'Earlier message '+i}));
    await transaction(sql=>sql`update attempts set messages=${sql.json(history)} where id=${next.id}`);
    const long=await chatTurn({id:next.id,clientId:randomUUID(),ageEligible:true,message:'Another topic, please.'},user);assert.equal(long.messages.length,42);
    const {attempt:guided}=await practiceAction('practice.start',{kind:'conversation',topic:'Ordering tea'},user);assert.notEqual(guided.free,true);assert.equal(guided.suggestions.length,3);
    await assert.rejects(practiceAction('practice.finish',{id:guided.id},user),status(400));
  }));
});

test('real provider follows a change from baking to astronomy in the same resumable conversation',{skip:process.env.SPEECHY_REAL_CONVERSATION_TEST!=='1'||!process.env.DATABASE_URL||!process.env.OPENAI_API_KEY,timeout:140000},async()=>{
  await withStudent(async user=>{
    const {attempt}=await practiceAction('practice.start',{kind:'conversation',free:true},user);
    const a=await chatTurn({id:attempt.id,message:'I am baking bread. Why does yeast make the dough rise?',ageEligible:true,clientId:randomUUID()},user);
    assert.match(a.reply,/yeast|gas|rise|bubble|carbon|dough/i);assert.deepEqual(a.suggestions,[]);
    const second={id:attempt.id,message:'Let’s change topics to space. Why does Mars look red?',ageEligible:true,clientId:randomUUID()};
    const b=await chatTurn(second,user);assert.match(b.reply,/iron|dust|rust|oxid|surface/i);assert.ok(!/yeast|dough/i.test(b.reply));assert.equal(b.messages.length,4);
    assert.deepEqual(await chatTurn(second,user),b);
    const correction=await chatTurn({id:attempt.id,message:'Please correct my English in this sentence: Yesterday I go to the space museum.',ageEligible:true,clientId:randomUUID()},user);assert.match(correction.reply,/went/i);
    const opened=await practiceAction('practice.start',{kind:'conversation',topic:'Free conversation'},user);assert.deepEqual(opened.attempt.messages,correction.messages);
    const done=await practiceAction('practice.finish',{id:attempt.id},user);const repeated=await practiceAction('practice.finish',{id:attempt.id},user);assert.equal(done.xp,repeated.xp);assert.equal(done.correct,null);
  });
});
