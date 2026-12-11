import test from 'node:test';
import assert from 'node:assert/strict';
import {transaction} from '../server/db.js';
import {gradeAnswer} from '../server/grading.js';
import {makeLevelTest} from '../server/level-test.js';
import {rewardDefinitions} from '../server/rewards.js';
import {earnedLevels,serveTrophies,snapshot,trophyAccount,trophyLevels} from './level-trophies.fixture.js';

const study=(level,extra={})=>({kind:'level-test',level,...extra});
const wrong='No such answer in this exercise.';

test('Each CEFR trophy has ten distinct gradable items across five skills and a threshold of eight',()=>{
  const badges=rewardDefinitions.filter(b=>b.path==='level');
  assert.deepEqual(badges.map(b=>b.id),trophyLevels.map(l=>'level-'+l));
  assert(badges.every(b=>b.target===8&&b.testSize===10));
  for(const level of trophyLevels){
    const served=new Set();
    for(let i=0;i<24;i++){
      const {items}=makeLevelTest(level);
      assert.equal(items.length,10,level);assert.equal(new Set(items.map(v=>v.id)).size,10,level);
      const skills=Object.groupBy(items,v=>v.skill);
      assert.deepEqual(Object.keys(skills).sort(),['grammar','listening','reading','vocab','writing']);
      assert(Object.values(skills).every(rows=>rows.length===2));
      for(const item of items){
        assert(gradeAnswer(item,item.answer),item.id);assert(!gradeAnswer(item,wrong),item.id);
        served.add(item.id);
      }
    }
    assert(served.size>10,'Retakes provide different questions at '+level);
  }
  assert.equal(makeLevelTest('X9'),null);
});

test('Level trophies persist on real accounts and are credited only on a completed passing test',
  {skip:!process.env.DATABASE_URL,timeout:15*60*1000},async t=>{
  const app=await serveTrophies();
  const accounts=[];
  async function create(){const account=await trophyAccount(app.origin);accounts.push(account);return account;}
  try{
    const learner=await create(),other=await create(),client=learner.client;
    const start=async(level,extra={})=>(await client.call('practice.start',study(level,extra))).attempt;
    const finish=(attempt,session=client)=>session.call('practice.finish',{id:attempt.id});
    async function record(attempt,correct,from=0,to=10){
      const {items}=await snapshot(attempt.id,learner.user.id);
      for(let index=from;index<to;index++){
        const result=await client.call('practice.answer',{id:attempt.id,index,answer:index<correct?items[index].answer:wrong});
        assert.equal(result.attempt.position,index+1);assert.equal(result.correct,null);
        assert.equal(result.attempt.score,null);
        assert(!Object.hasOwn(result,'expected')&&!Object.hasOwn(result,'explanation'));
        assert(result.attempt.answers.every(a=>a.correct===null&&!Object.hasOwn(a,'expected')));
      }
    }
    let partial,pass;
    await t.test('A profile change opens no cup; starting, restoring four answers and accessing another account are isolated',async()=>{
      await client.call('profile',{level:'C2'});
      const state=await client.call('state');
      assert.equal(state.user.level,'C2');assert.deepEqual(earnedLevels(state),[]);
      await assert.rejects(start('C3'),{status:400});await assert.rejects(start(undefined),{status:400});
      const parallel=await Promise.all([start('A1'),start('A1')]);partial=parallel[0];
      assert.equal(parallel[1].id,partial.id);assert.equal(partial.level,'A1');assert.equal(partial.passScore,8);
      assert.equal(partial.total,10);assert.equal(partial.feedbackMode,'score');
      assert(partial.items.every(item=>!Object.hasOwn(item,'answer')&&!Object.hasOwn(item,'alternatives')&&!Object.hasOwn(item,'pairs')));
      await record(partial,7,0,4);
      await assert.rejects(finish(partial),{status:400});
      const second=await learner.login();
      const {attempt:restored}=await second.call('practice.start',study('A1'));
      assert.equal(restored.id,partial.id);assert.equal(restored.position,4);assert.equal(restored.answers.length,4);
      await assert.rejects(start('A2',{attemptId:partial.id}),{status:404});
      await assert.rejects(other.client.call('practice.start',study('A1',{attemptId:partial.id})),{status:404});
      await assert.rejects(finish(partial,other.client),{status:404});
      assert.deepEqual(earnedLevels(await second.call('state')),[]);
    });
    await t.test('Seven out of ten stops below the boundary even when the client supplies a different score',async()=>{
      await record(partial,7,4);
      const result=await client.call('practice.finish',{id:partial.id,score:10,level:'C2'});
      assert.equal(result.correct,7);assert.equal(result.total,10);assert(result.attempt.finished);
      assert(!result.newBadges.some(b=>b.path==='level'));assert.deepEqual(earnedLevels(await client.call('state')),[]);
    });
    await t.test('Exactly eight earns only A1; racing finishes credit its immutable receipt and XP once',async()=>{
      pass=await start('A1');assert.notEqual(pass.id,partial.id);await record(pass,8);
      assert.deepEqual(earnedLevels(await client.call('state')),[]);
      const second=await learner.login();
      const results=await Promise.all([finish(pass),finish(pass,second),finish(pass)]);
      const awards=results.flatMap(r=>r.newBadges).filter(b=>b.path==='level');
      assert.deepEqual(awards.map(b=>b.id),['level-A1']);
      assert(results.every(r=>r.correct===8&&r.total===10&&r.attempt.finished));
      assert.equal(new Set(results.map(r=>r.xp)).size,1);
      assert.equal(results.filter(r=>r.bonusXp>0).length,1);
      assert.equal(results.reduce((n,r)=>n+r.bonusXp,0),results.flatMap(r=>r.newBadges).reduce((n,b)=>n+b.xp,0));
      const [row]=await transaction(sql=>sql`select count(*)::int as n,bool_and(credited) as credited,sum(bonus_xp)::int as xp from account_badges where user_id=${learner.user.id} and badge_id='level-A1'`);
      assert.deepEqual({...row},{n:1,credited:true,xp:awards[0].xp});
      const state=await second.call('state');assert.deepEqual(earnedLevels(state),['level-A1']);assert.equal(state.user.level,'C2');
      assert.deepEqual(earnedLevels(await other.client.call('state')),[]);
      await assert.rejects(other.client.call('reward.seen',{id:'level-A1'}),{status:404});
      await second.call('reward.seen',{id:'level-A1'});await second.call('reward.seen',{id:'level-A1'});
      const later=await learner.login();
      const badge=(await later.call('state')).rewards.badges.find(b=>b.id==='level-A1');
      assert(badge.seen&&badge.earnedAt&&badge.credited);assert.equal(badge.earnedAt,awards[0].earnedAt);
      const saved=(await later.call('practice.start',study('A1',{attemptId:pass.id}))).attempt;
      assert(saved.finished);assert.equal(saved.score,8);assert.equal(saved.xp,results[0].xp);
      const again=await finish(pass,later);
      assert.deepEqual(again.newBadges,[]);assert.equal(again.bonusXp,0);
    });
    await t.test('A new passing A1 attempt gives no second cup; the other five levels earn their own cups',async()=>{
      const retake=await start('A1');assert.notEqual(retake.id,pass.id);await record(retake,10);
      const repeat=await finish(retake);assert.equal(repeat.correct,10);
      assert(!repeat.newBadges.some(b=>b.path==='level'));
      const runs=await Promise.allSettled(trophyLevels.slice(1).map(async level=>{
        const attempt=await start(level);assert.equal(attempt.level,level);
        assert.equal(attempt.passScore,8);assert.equal(attempt.items.length,10);
        await record(attempt,8);
        const result=await finish(attempt);
        const trophies=result.newBadges.filter(b=>b.path==='level');
        assert.deepEqual(trophies.map(b=>b.id),['level-'+level]);assert.equal(result.attempt.score,8);
      }));
      for(const run of runs)if(run.status==='rejected')throw run.reason;
      await client.call('profile',{level:'A2'});
      const state=await client.call('state');assert.equal(state.user.level,'A2');
      assert.deepEqual(earnedLevels(state),trophyLevels.map(l=>'level-'+l));
      const [count]=await transaction(sql=>sql`select count(*)::int as n,sum(bonus_xp)::int as xp from account_badges where user_id=${learner.user.id} and badge_id like 'level-%'`);
      assert.equal(count.n,6);assert.equal(count.xp,state.rewards.badges.filter(b=>b.path==='level').reduce((n,b)=>n+b.xp,0));
    });
    await t.test('Account recovery restores the same six dated receipts and never credits the XP again',async()=>{
      const before=await client.call('state');
      const receipts=state=>state.rewards.badges.filter(b=>b.path==='level').map(({id,earnedAt,seen,credited,xp})=>({id,earnedAt,seen,credited,xp}));
      const recovered=await learner.recover();
      const state=await recovered.call('state');assert.equal(state.user.id,learner.user.id);
      assert.deepEqual(receipts(state),receipts(before));assert.equal(state.rewards.bonusXp,before.rewards.bonusXp);
      assert.equal((await client.call('state')).user,null);
      const replay=await finish(pass,recovered);
      assert.deepEqual(replay.newBadges,[]);assert.equal(replay.bonusXp,0);
    });
  }finally{await Promise.all(accounts.map(a=>a.remove()));await app.close();}
});
