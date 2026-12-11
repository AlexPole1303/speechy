import {createHash} from 'node:crypto';
import {handbookChapters,handbookChapter,handbookLevels} from './handbook-content.js';
import {makeHandbookPractice} from './handbook-practice.js';
import {makePractice} from './curriculum.js';

const starter = ['routine','past','conditions','tradeoff','summary','focus'];
const skillMap = {puzzle:'grammar',translation:'vocab',review:'vocab',composition:'writing',order:'grammar',bank:'grammar',gap:'grammar',match:'vocab',choice:'reading',multi:'reading'};
const lessonSkill = key => skillMap[key] || key;
const tick = text => createHash('sha256').update(text).digest().readUInt32BE(0) / 4294967296;
const band = level => Math.max(0,handbookLevels.indexOf(level));
const chapterForItem = id => typeof id==='string'?handbookChapter(id.split('-practice-')[0]):null;
const validQuote = (text,quote) => typeof quote==='string' && quote.trim().length>=4 && quote.length<=190 && text.toLowerCase().includes(quote.trim().toLowerCase());

export function topicCard(id) {
  const ch=handbookChapter(id);
  return ch?{id:ch.id,title:ch.title,level:ch.level,skill:ch.skill,goal:ch.goal}:null;
}
export function confirmedSuggestion(value,utterances) {
  if(!value || !topicCard(value.id) || !utterances.some(s=>validQuote(s,value.quote)))return null;
  const quote=value.quote.trim(), revision=typeof value.revision==='string'?value.revision.trim().slice(0,180):'';
  if(!revision || quote.toLowerCase()===revision.toLowerCase())return null;
  return {...topicCard(value.id),quote,revision};
}
// Each pattern points to an existing lesson and requires an unambiguous English construction.
const cues=[
  ['hb-a2-past',/\b(yesterday (?:i|we|they|he|she) (?:go|buy|see|meet|eat)|(?:i|we|they) (?:go|buy|see|meet|eat) yesterday)\b/i],
  ['hb-a2-past',/\b(?:did(?:n't| not)? (?:you |they |we |he |she |i )?(?:went|bought|saw|met|ate))\b/i],
  ['hb-a1-routine',/\b(?:he|she) (?:do not|don't) (?:want|work|like|know|need|have|eat|go)\b/i],
  ['hb-a1-routine',/\bdoes (?:he|she|your friend) (?:likes|works|wants|plays|goes|lives)\b/i],
  ['hb-b1-conditions',/\bif (?:it|the weather) will rain tomorrow\b/i],
];
const forms = {go:'went', buy:'bought', see:'saw', meet:'met', eat:'ate'};
export function observedSuggestion(text) {
  if(typeof text!=='string' || /[“”"]|how (?:do|would) you (?:say|correct)|is it (?:right|wrong)|what.*mean|(?:he|she|they) said|for example|should i say|is (?:it|that) correct/i.test(text))return null;
  // A quoted exercise or a hypothetical is not the student's own usage.
  for(const [id,re] of cues){
    const quote=text.match(re)?.[0]; if(!quote)continue;
    let revision=quote;
    if(/yesterday/i.test(quote))revision=quote.replace(/\b(go|buy|see|meet|eat)\b/i,w=>forms[w.toLowerCase()]);
    else if(/^did/i.test(quote))revision=quote.replace(/\b(went|bought|saw|met|ate)\b/i,w=>Object.keys(forms).find(k=>forms[k]===w.toLowerCase()));
    else if(/^does/i.test(quote))revision=quote.replace(/(like|work|want|play|goe?|live)s$/i,v=>v.toLowerCase()==='goes'?'go':v.slice(0,-1));
    else if(/^if/i.test(quote))revision=quote.replace(/will rain/i,'rains');
    else revision=quote.replace(/do not|don't/i,"doesn't");
    return confirmedSuggestion({id,quote,revision},[text]);
  }
  return null;
}
function itemSkill(row,item) {return lessonSkill(item?.skill || item?.type || row.kind);}
function eligibleAnswer(a,item) {return item && !a.skipped && typeof a.correct==='boolean' && item.type!=='conversation' && !(item.type==='composition'&&a.method==='form') && !(item.type==='pronunciation'&&(a.method!=='voice'||!a.voice?.available));}

export function selectLesson({user,ratings=[],recent=[],day}) {
  const level=handbookLevels.includes(user.level)?user.level:'A1', base=200*(band(level)+1);
  const completed=recent.filter(r=>r.kind==='recommended'&&r.finished).length;
  const seed=[user.id,level,day,completed,recent.find(r=>r.kind==='recommended'&&r.finished)?.id||''].join('/');
  const skillNeed={}, topicMiss={}, shown={}, latestAnswers=new Map(), history=[];
  const bump=(map,id,n)=>{map[id]=(map[id]||0)+n;};
  for(const [index,row] of recent.entries()){
    const weight=Math.exp(-index/9);
    const answers=row.answers||[], items=row.items||[];
    for(const a of answers){
      const item=items[a.index]; if(!eligibleAnswer(a,item))continue;
      history.unshift({itemId:item.id,correct:a.correct});
      if(latestAnswers.has(item.id))continue;
      latestAnswers.set(item.id,{item,correct:a.correct});
      const skill=itemSkill(row,item),chapter=chapterForItem(item.id);
      if(!a.correct){bump(skillNeed,skill,1.8*weight);if(chapter)bump(topicMiss,chapter.id,6*weight);}
      else {bump(skillNeed,skill,-.38*weight);if(chapter)bump(topicMiss,chapter.id,-.85*weight);}
    }
    const seenId=row.study_key?.startsWith('handbook:')?row.study_key.slice(9):row.kind==='recommended'?row.topic:null;
    if(handbookChapter(seenId))bump(shown,seenId,(row.finished?4.5:1)*weight);
    const hints=[...(row.review?.suggestions||[]),...(row.messages||[]).flatMap(m=>m.role==='assistant'&&m.recommendation?[m.recommendation]:[])];
    for(const id of new Set(hints.map(h=>h.id).filter(handbookChapter)))bump(topicMiss,id,6*weight);
  }
  for(const r of ratings){
    const reliability=Math.min(1,Math.max(0,r.observations||0)/4);
    bump(skillNeed,lessonSkill(r.skill),Math.max(-2.2,Math.min(4.5,(base-r.rating)/65))*reliability);
  }
  const starterId='hb-'+level.toLowerCase()+'-'+starter[band(level)];
  const ranked=handbookChapters.filter(ch=>ch.level===level || topicMiss[ch.id]>1).map(ch=>{
    const distance=Math.abs(band(ch.level)-band(level));
    const need=(topicMiss[ch.id]||0)+Math.max(-2,Math.min(8,skillNeed[ch.skill]||0));
    const score=need-2.5*distance-(shown[ch.id]||0)+tick(seed+ch.id)*.55+(ch.id===starterId && !recent.length ? .8 : 0);
    return {ch,score};
  }).sort((a,b)=>b.score-a.score);
  const ch=ranked[0].ch;
  const evidence=topicMiss[ch.id]>1?'error':(skillNeed[ch.skill]||0)>1?'skill':recent.some(row=>row.answers?.length)?'next':'start';
  const recentIds=recent.flatMap(row=>(row.items||[]).map(x=>x.id));
  const result=[], used=new Set();
  const add=it=>{if(it?.id && !used.has(it.id) && it.type!=='conversation' && result.length<5){used.add(it.id);result.push(it);}};
  const sortItems=(items,salt)=>[...items].sort((a,b)=>{
    const rank=i=>(latestAnswers.get(i.id)?.correct===false?2:0)-(recentIds.includes(i.id)?1:0)+tick(seed+salt+i.id);
    return rank(b)-rank(a);
  });
  const primary=makeHandbookPractice(ch.id)?.items||[];
  sortItems(primary,'focus').slice(0,3).forEach(add);
  for(const record of latestAnswers.values()){
    const it=record.item;
    // Replay public bank material only. Private teacher questions must remain in their assignment.
    if(!record.correct&&chapterForItem(it.id)?.id===ch.id)add(primary.find(x=>x.id===it.id));
  }
  const ratingsMap=Object.fromEntries(ratings.map(r=>[r.skill,r.rating]));
  const kind=ch.skill==='conversation'?'listening':ch.skill;
  const practice=makePractice(kind,ch.level,{date:day,step:Math.floor(tick(seed)*100000),length:5,recentIds,history,skillRatings:ratingsMap});
  sortItems(practice.items,'transfer').forEach(add);
  if(result.length<5)sortItems(makePractice('daily',ch.level,{date:day,step:completed+14,recentIds,history}).items,'spacing').forEach(add);
  return {chapter:topicCard(ch.id),reason:evidence,items:result,title:ch.title,level:ch.level};
}
function preview(lesson) {return {chapter:lesson.chapter,reason:lesson.reason,count:lesson.items.length,title:lesson.title,level:lesson.level};}
export async function activeRecommendation(sql,user) {
  const [active]=await sql`select id,title,level,topic,jsonb_array_length(items) as count from attempts where user_id=${user.id} and kind='recommended' and not finished order by created_at desc limit 1`;
  return active&&topicCard(active.topic)?{...active,chapter:topicCard(active.topic),reason:'resume',attemptId:active.id}:null;
}
export async function buildRecommendation(sql,user,day){
  const ratings=await sql`select skill,rating,observations from skill_ratings where user_id=${user.id}`;
  const recent=await sql`select a.id,a.kind,a.study_key,a.topic,a.finished,a.answers,a.items,
    coalesce((select jsonb_agg(jsonb_build_object('role','assistant','recommendation',msg->'recommendation')) from jsonb_array_elements(a.messages) msg where msg ? 'recommendation'),'[]'::jsonb) as messages,
    (select lc.learning_review from live_calls lc where lc.attempt_id=a.id and lc.user_id=a.user_id order by lc.created_at desc limit 1) as review
    from attempts a where a.user_id=${user.id} and (a.position>0 or a.finished) order by coalesce(a.finished_at,a.created_at) desc,a.id desc limit 32`;
  return selectLesson({user,ratings,recent,day});
}
export async function recommendationPreview(sql,user,day) {
  return await activeRecommendation(sql,user) || preview(await buildRecommendation(sql,user,day));
}
