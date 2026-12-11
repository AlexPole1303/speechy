import {levels} from './curriculum.js';
const skills=['grammar','listening','reading','writing','puzzle','vocab','conversation','pronunciation'];
const skillByType={listening:'listening',composition:'writing',order:'puzzle',match:'vocab',conversation:'conversation',bank:'grammar',gap:'grammar',multi:'reading',choice:'reading'};
const baseline=level=>Math.max(1,levels.indexOf(level)+1)*200;
export async function ratingsFor(sql,user){const rows=await sql`select skill,rating from skill_ratings where user_id=${user.id}`;return {...Object.fromEntries(skills.map(s=>[s,baseline(user.level)])),...Object.fromEntries(rows.map(r=>[r.skill,r.rating]))};}
export async function recordPoints(sql,user,row){
 const ratings=await ratingsFor(sql,user), observations=new Map();
 for(const a of row.answers){const item=row.items[a.index];if(a.skipped||!item||item.type==='conversation'||(item.type==='pronunciation' && (a.method!=='voice'||!a.voice?.available))||(item.type==='composition'&&a.method==='form'))continue;
  const skill=item.type==='pronunciation'?'pronunciation':skills.includes(item.skill)?item.skill:skills.includes(row.kind)?row.kind:skillByType[item.type]||'grammar';
  const difficulty=Number(item.difficulty)||baseline(row.level);const p=1/(1+10**((difficulty-ratings[skill])/400));
  let outcome=a.correct?1:0;
  if(item.type==='pronunciation'&&a.correct){
    const scores=a.voice.scores;
    const values=[scores?.fluency,scores?.accuracy,scores?.prosody].filter(Number.isFinite);
    if(values.length)outcome=.8+.2*values.reduce((sum,v)=>sum+v,0)/(values.length*100);
  }
  ratings[skill]=Math.max(100,Math.min(1400,Math.round(ratings[skill]+32*(outcome-p))));observations.set(skill,(observations.get(skill)||0)+1);
 }
 for(const [skill,n] of observations)await sql`insert into skill_ratings(user_id,skill,rating,observations) values(${user.id},${skill},${ratings[skill]},${n}) on conflict(user_id,skill) do update set rating=excluded.rating,observations=skill_ratings.observations+excluded.observations`;
 return row.kind==='conversation'?8:5+2*row.score;
}
