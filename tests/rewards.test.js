import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { rewardDefinitions, streakCalendar, rewardState, awardAfterFinish, markRewardSeen } from '../server/rewards.js';

test('Streak rewards cover each requested milestone and have stable unique ids',()=>{
  assert.deepEqual(rewardDefinitions.filter(b=>b.path==='streak').map(b=>b.target),[3,7,14,30,60,100,180,365]);
  assert.equal(new Set(rewardDefinitions.map(b=>b.id)).size,rewardDefinitions.length);
  assert.deepEqual([...new Set(rewardDefinitions.map(b=>b.path))],['streak','practice','conversation','class','exercises','level']);
  assert.ok(rewardDefinitions.every(b=>Number.isInteger(b.xp)&&b.xp>0));
});
test('Streak calendar uses calendar dates over month, leap and week boundaries',()=>{
  const data=streakCalendar(['2024-02-28','2024-02-29','2024-03-01','2024-03-01','not a day','2024-02-30','2024-03-10'],'2024-03-02');
  assert.equal(data.currentStreak,3);assert.equal(data.bestStreak,3);
  assert.deepEqual(data.goal,{target:3,progress:3});
  assert.equal(data.week[0].date,'2024-02-26');assert.equal(data.week[6].date,'2024-03-03');
  assert.equal(data.week.filter(day=>day.active).length,3);assert.equal(data.week.filter(day=>day.today).length,1);
  assert.equal(streakCalendar(['2024-02-28','2024-02-29','2024-03-01'],'2024-03-04').bestStreak,3);
  assert.equal(streakCalendar(['2024-02-28','2024-02-29','2024-03-01'],'2024-03-04').currentStreak,0);
  assert.deepEqual(streakCalendar([],'2026-01-01').goal,{target:3,progress:0});
  assert.throws(()=>streakCalendar([],'2026-02-30'));
});
test('Existing progress, duplicate finishes, permanent awards, private receipts and virtual zero state in PostgreSQL',
  {skip:!process.env.DATABASE_URL}, async()=>{
  const {default:postgres}=await import('postgres');
  const db=postgres(process.env.DATABASE_URL,{ssl:'require',prepare:false,max:1,onnotice(){}});
  try {await db.begin(async sql=>{
    await sql`set local search_path=pg_temp,pg_catalog`;
    await sql.unsafe('DROP TABLE IF EXISTS pg_temp.account_badges, pg_temp.attempts, pg_temp.accounts');
    await sql.unsafe(`CREATE TEMP TABLE accounts(id uuid primary key) ON COMMIT DROP;
      CREATE TEMP TABLE attempts(user_id uuid,kind text,assignment_id uuid,items jsonb,answers jsonb DEFAULT '[]',score int DEFAULT 0,finished boolean) ON COMMIT DROP;`);
    await sql.unsafe((await readFile(new URL('../server/rewards-schema.sql',import.meta.url),'utf8')).replace('CREATE TABLE','CREATE TEMP TABLE').replace(/\);\s*$/, ') ON COMMIT DROP;'));
    const user={id:randomUUID()},other={id:randomUUID()},task=randomUUID();
    await sql`insert into accounts(id)values(${user.id}),(${other.id})`;
    const empty=await rewardState(sql,user,'2026-12-07',{days:[]});
    assert.equal(empty.earnedCount,0);assert.equal(empty.bonusXp,0);assert.ok(empty.badges.every(b=>!b.earned && !b.seen));
    for(const kind of ['daily','conversation','assignment','assignment']){
      await sql`insert into attempts(user_id,kind,assignment_id,items,answers,score,finished)values(
        ${user.id},${kind},${kind==='assignment'?task:null},${sql.json(kind==='assignment'?[{type:'conversation'}]:[])},
        ${sql.json(kind==='assignment'?[{correct:true}]:[])},1,true)`;
    }
    const stats={days:['2026-12-01','2026-12-02','2026-12-03']},day='2026-12-07';
    const old=await rewardState(sql,user,day,stats);
    assert.equal(old.currentStreak,0);assert.equal(old.bestStreak,3);assert.equal(old.metrics.class,1);assert.equal(old.metrics.conversation,3);
    assert.equal(old.earnedCount,4);assert.equal(old.bonusXp,0);
    const first=await awardAfterFinish(sql,user,day,stats);
    assert.deepEqual(new Set(first.newBadges.map(b=>b.id)),new Set(['streak-3','practice-1','conversation-1','class-1']));
    assert.equal(first.bonusXp,20);
    const retry=await awardAfterFinish(sql,user,day,stats);
    assert.deepEqual(retry,{newBadges:[],bonusXp:0});
    await assert.rejects(markRewardSeen(sql,other,'streak-3'),{status:404});
    await assert.rejects(markRewardSeen(sql,user,'streak-7'),{status:404});
    await markRewardSeen(sql,user,'streak-3');await markRewardSeen(sql,user,'streak-3');
    const later=await rewardState(sql,user,'2026-12-16',{days:[]});
    assert.equal(later.earnedCount,4);assert.equal(later.bonusXp,20);assert.equal(later.unseen.includes('streak-3'),false);
    assert.equal(later.badges.find(b=>b.id==='streak-3').progress,3);
    await sql`insert into attempts(user_id,kind,assignment_id,items,answers,score,finished) values
      (${user.id},'assignment',${task},'[{"type":"conversation"}]','[{"skipped":true}]',0,true),
      (${user.id},'daily',null,${sql.json(Array(8).fill({type:'choice'}))},${sql.json(Array(8).fill({correct:true}))},8,true)`;
    const extras=await rewardState(sql,user,'2026-12-16',{days:[]});
    assert.equal(extras.metrics.conversation,3);
    assert.equal(extras.badges.find(b=>b.id==='exercises-10').earned,true);
  });}finally{await db.end();}
});
