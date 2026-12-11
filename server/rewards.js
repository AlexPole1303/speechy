import { streakForDays } from './db.js';
import { testLevels, levelPassScore, levelTestSize } from './level-test.js';

const paths={
  streak:[[3,5],[7,15],[14,30],[30,60],[60,90],[100,150],[180,250],[365,500]],
  practice:[[1,5],[10,15],[25,30],[50,60],[100,100]],
  conversation:[[1,5],[5,15],[20,45]],
  class:[[1,5],[5,15],[20,45]],
  exercises:[[10,10],[50,20],[100,35],[250,60],[500,100],[1000,150]]
};
const titles={
  streak:['Искра','Неделя в ритме','Две недели вместе','Месяц в игре','Долгий огонь','Сотня дней','Полгода на связи','Целый год'],
  practice:['Первый шаг','В своём ритме','Крепкая привычка','Полсотни уроков','Большой маршрут'],
  conversation:['Лёд тронулся','На одной волне','Душа разговора'],
  class:['Первая сдача','В команде','Опора класса'],
  exercises:['Точно в цель','Меткий глаз','Сотня попаданий','Знаток','Мастер точности','Тысяча попаданий'],
};
export const rewardDefinitions=Object.freeze([
  ...Object.entries(paths).flatMap(([path,milestones])=>milestones.map(([target,xp],index)=>({id:path+'-'+target,path,target,xp,title:titles[path][index]}))),
  ...testLevels.map((level,index)=>({id:'level-'+level,path:'level',level,target:levelPassScore,testSize:levelTestSize,xp:20+index*10,title:'Кубок '+level})),
].map(Object.freeze));
const byId=new Map(rewardDefinitions.map(b=>[b.id,b]));
const DAY=86400000;
function validDay(value){
  if(typeof value!=='string' || !/^\d{4}-\d{2}-\d{2}$/.test(value))return false;
  const ms=Date.parse(value+'T00:00:00Z');return Number.isFinite(ms) && new Date(ms).toISOString().slice(0,10)===value;
}
export function streakCalendar(dates,day) {
  if(!validDay(day))throw new Error('Для серии нужна календарная дата аккаунта.');
  const days=[...new Set((dates || []).filter(d=>validDay(d) && d<=day))].sort();
  const active=new Set(days);
  let prev=null,run=0,best=0;
  for(const date of days){
    const stamp=Date.parse(date+'T00:00:00Z');
    run=prev!==null && stamp-prev===DAY ? run+1 : 1;
    best=Math.max(best,run);prev=stamp;
  }
  const timestamp=Date.parse(day+'T00:00:00Z');
  const start=timestamp-((new Date(timestamp).getUTCDay()+6)%7)*DAY;
  const week=Array.from({length:7},(_,i)=>{
    const date=new Date(start+i*DAY).toISOString().slice(0,10);
    return {date,active:active.has(date),today:date===day,future:date>day};
  });
  const current=streakForDays(days,day);
  const target=paths.streak.find(([size])=>size>=current)?.[0] || paths.streak.at(-1)[0];
  return {currentStreak:current,bestStreak:best,week,goal:{target,progress:Math.min(current,target)}};
}
function badgeState(definition,metric,stored) {
  return {...definition,xp:stored?.xp ?? definition.xp,progress:stored?definition.target:Math.min(metric,definition.target),
    earned:!!stored,earnedAt:stored?.earnedAt ?? null,seen:!!stored?.seenAt,credited:stored?.credited ?? false};
}
async function progressAndAwards(sql,user,day,stats) {
  const calendar=streakCalendar(stats?.days || [],day);
  const [counts]=await sql`SELECT
    count(*) FILTER (WHERE kind NOT IN ('assignment','conversation'))::int AS practice,
    COALESCE(sum(CASE WHEN kind='conversation' THEN 1 ELSE
      (SELECT count(*) FROM jsonb_array_elements(items) WITH ORDINALITY AS q(item,n)
       WHERE item->>'type'='conversation' AND (answers->((n-1)::int)->>'correct')='true') END),0)::int AS conversation,
    COALESCE(sum(score) FILTER (WHERE jsonb_array_length(items)>0 AND kind<>'conversation'),0)::int AS exercises,
    count(DISTINCT assignment_id) FILTER (WHERE kind='assignment')::int AS class
    FROM attempts WHERE user_id=${user.id} AND finished`;
  const metrics={...counts,streak:calendar.bestStreak};
  const getRows=()=>sql`SELECT badge_id AS id,bonus_xp AS xp,credited,earned_at AS "earnedAt",seen_at AS "seenAt"
    FROM account_badges WHERE user_id=${user.id}`;
  let rows=await getRows();
  const held=new Set(rows.map(r=>r.id));
  const newlyEligible=rewardDefinitions.filter(b=>b.path!=='level' && !held.has(b.id) && metrics[b.path]>=b.target);
  if(newlyEligible.length){
    await sql`INSERT INTO account_badges(user_id,badge_id,bonus_xp)
      SELECT ${user.id},b.id,b.xp FROM jsonb_to_recordset(${sql.json(newlyEligible.map(({id,xp})=>({id,xp})))}::jsonb) AS b(id text,xp int)
      ON CONFLICT (user_id,badge_id) DO NOTHING`;
    rows=await getRows();
  }
  const stored=new Map(rows.map(row=>[row.id,row]));
  const badges=rewardDefinitions.map(def=>badgeState(def,metrics[def.path]||0,stored.get(def.id)));
  return {...calendar,badges,metrics,earnedCount:badges.filter(b=>b.earned).length,
    totalCount:badges.length,bonusXp:rows.reduce((sum,row)=>sum+(row.credited?row.xp:0),0),
    unseen:badges.filter(b=>b.earned && !b.seen).map(b=>b.id)};
}
export async function rewardState(sql,user,day,stats) {
  return progressAndAwards(sql,user,day,stats);
}
export async function awardAfterFinish(sql,user,day,stats,attempt) {
  if(attempt?.kind==='level-test' && attempt.finished && attempt.user_id===user.id &&
      attempt.study_key==='level-test:'+attempt.level && testLevels.includes(attempt.level) &&
      attempt.items.length===levelTestSize && attempt.position===levelTestSize && attempt.score>=levelPassScore) {
    const trophy=byId.get('level-'+attempt.level);
    await sql`insert into account_badges(user_id,badge_id,bonus_xp) values(${user.id},${trophy.id},${trophy.xp})
      on conflict (user_id,badge_id) do nothing`;
  }
  const state=await progressAndAwards(sql,user,day,stats);
  const claimed=await sql`UPDATE account_badges SET credited=true WHERE user_id=${user.id} AND NOT credited
    RETURNING badge_id AS id,bonus_xp AS xp,seen_at AS "seenAt"`;
  const ids=new Set(claimed.filter(row=>!row.seenAt).map(row=>row.id));
  return {newBadges:state.badges.filter(b=>ids.has(b.id)).map(b=>({...b,credited:true})),bonusXp:claimed.reduce((sum,row)=>sum+row.xp,0)};
}
export async function markRewardSeen(sql,user,id) {
  if(!byId.has(id))throw Object.assign(new Error('Награда не найдена.'),{status:404});
  const [row]=await sql`UPDATE account_badges SET seen_at=COALESCE(seen_at,now())
    WHERE user_id=${user.id} AND badge_id=${id} RETURNING badge_id AS id`;
  if(!row)throw Object.assign(new Error('Это достижение ещё не открыто.'),{status:404});
  return {ok:true,id:row.id};
}
