import {transaction,uuid,clean,fail,dayInZone,consumeLimit} from './db.js';
import {callVocabularyPool,conversationWordCards,vocabularyChoices} from './conversation-vocabulary.js';
import {refreshCallExamples} from './saved-vocabulary.js';
import {reviewCallLanguage,transcribe} from './ai.js';
import {hearRecording} from './voice-listener.js';
import {readUpload} from './media.js';
import {monoPcm16k} from './pcm.js';
import {stableWordStress} from './pronunciation-coach.js';
import {confirmedSuggestion,observedSuggestion,recommendationPreview,topicCard} from './learning-recommendations.js';

const key = s=>String(s||'').toLowerCase().replace(/’/g,"'").trim();
const tokens = s=>key(s).match(/[a-z]+(?:'[a-z]+)?/g)||[];
const contains=(line,term)=>(' '+tokens(line).join(' ')+' ').includes(' '+tokens(term).join(' ')+' ');
function publicTurns(row){return (row.messages||[]).filter(m=>m.mode==='live' && m.callId===row.id && ['user','assistant'].includes(m.role) && typeof m.text==='string');}

export function evidenceTopics(turns,model=[]) {
  const spoken=turns.filter(t=>t.role==='user').map(t=>t.text);
  const items=[...spoken.map(observedSuggestion),...model.map(r=>confirmedSuggestion(r,spoken))].filter(Boolean);
  return [...new Map(items.map(item=>[item.id,item])).values()].slice(0,2);
}
export function acousticTip(info,spoken,recognized) {
  if(info?.source!=='audio_model'||info.status!=='heard'||info.feature!=='word_stress'||!contains(spoken,info.quote)||!contains(recognized,info.quote))return null;
  const word=key(info.word),stress=stableWordStress(word);
  if(!stress || info.heardSyllable===stress.syllable || !Number.isInteger(info.heardSyllable) || info.heardSyllable<1 || info.heardSyllable>stress.count)return null;
  return {word,quote:info.quote,heard:info.heardSyllable,expected:stress.syllable,ipa:stress.ipa,feature:'stress'};
}
async function inspectTurn(user,data){
  if(!uuid(data.callId)||!uuid(data.attemptId)||!uuid(data.turnId))fail(400,'Не удалось определить реплику звонка.');
  const spoken=clean(data.transcript,1000);
  if(tokens(spoken).length<1)fail(400,'В реплике нет слов.');
  const file=readUpload(data.audio,'audio');
  if(!file.mime.includes('wav')||file.body.length>360000)fail(400,'Для разбора нужен короткий фрагмент разговора.');
  const samples=monoPcm16k(file.body);
  if(!samples||samples.length>162000||samples.length<2000)fail(400,'Не удалось прочитать фрагмент разговора.');
  const reserve=await transaction(async sql=>{
    const [row]=await sql`select c.listening_notes,c.ended_at,coalesce(c.selection->>'level',a.level) as level,p.accent from live_calls c join attempts a on a.id=c.attempt_id left join preferences p on p.user_id=c.user_id where c.user_id=${user.id} and c.id=${data.callId} and c.attempt_id=${data.attemptId} for update of c`;
    if(!row)fail(404,'Звонок не найден.');
    const notes=row.listening_notes||{},prev=notes[data.turnId];
    if(prev && (prev.state!=='pending'||Date.now()-prev.at<30000))return {existing:true};
    if(row.ended_at&&Date.now()-new Date(row.ended_at).getTime()>180000)fail(409,'Разбор этого звонка завершён.');
    if(!prev && Object.keys(notes).length>=2)return {existing:true};
    notes[data.turnId]={state:'pending',at:Date.now()};
    await sql`update live_calls set listening_notes=${sql.json(notes)} where id=${data.callId}`;
    return row;
  });
  if(reserve.existing)return {ok:true};
  let note={state:'unavailable'};
  try{
    await consumeLimit('call-listening:'+user.id,75,86400);
    const result=await hearRecording(data.audio,{level:reserve.level,accent:reserve.accent,upload:file,samples,recognize:transcribe,maxCharacters:700,purpose:'review'});
    const issue=acousticTip(result.audioInsight,spoken,result.transcript);
    note={state:result.audioInsight?.status==='heard'?'heard':'uncertain',...(issue?{issue}:{})};
  }finally{
    await transaction(sql=>sql`update live_calls set listening_notes=jsonb_set(listening_notes,array[${data.turnId}::text],${sql.json(note)},true) where user_id=${user.id} and id=${data.callId}`);
  }
  return {ok:true};
}
async function callRow(sql,user,id){
  const [row]=await sql`select c.id,c.listening_notes,c.learning_review,c.ended_at,c.selection,a.messages,a.finished,a.xp,a.level from live_calls c join attempts a on a.id=c.attempt_id and a.user_id=c.user_id where c.user_id=${user.id} and a.id=${id} and c.ended_at is not null order by c.ended_at desc limit 1`;
  if(!row)fail(404,'Итоги звонка не найдены.');
  return row;
}
async function callReview(user,data){
  if(!uuid(data.attemptId))fail(404,'Звонок не найден.');
  const row=await transaction(sql=>callRow(sql,user,data.attemptId));
  const turns=publicTurns(row),spoken=turns.filter(t=>t.role==='user');
  const confirmed=Object.entries(row.listening_notes||{}).filter(([id,n])=>n.issue && spoken.some(t=>t.turnId===id && contains(t.text,n.issue.quote))).map(([,n])=>n.issue);
  let review=row.learning_review;
  const expired=review?.pending&&Date.now()-review.pending>14000;
  if(review?.v===2&&!review.pending&&review.exampleVersion!==1)review=await transaction(sql=>refreshCallExamples(sql,user,row));
  if(spoken.length&&(review?.v!==2||expired)){
    const level=row.selection?.level||row.level;
    const pool=await transaction(sql=>callVocabularyPool(sql,turns,level,(review?.words||[]).map(w=>key(w.term))));
    const previous=review?.v===1;
    const observed=spoken.map(t=>observedSuggestion(t.text)).filter(Boolean);
    const suggestions=previous?review.suggestions||[]:evidenceTopics(turns);
    const base=conversationWordCards(pool,[],[...suggestions,...observed]);
    const reservedAt=Date.now();
    const draft={v:2,exampleVersion:1,suggestions,words:base};
    const owner=await transaction(async sql=>{
      const [saved]=await sql`update live_calls set learning_review=${sql.json(previous?draft:{...draft,pending:reservedAt})}
        where id=${row.id} and (learning_review is null or learning_review->>'v'='1'
        or (learning_review ? 'pending' and (learning_review->>'pending')::bigint < ${Date.now()-14000})) returning id`;
      return Boolean(saved);
    });
    if(!owner){
      const [latest]=await transaction(sql=>sql`select learning_review from live_calls where id=${row.id} and user_id=${user.id}`);
      review=latest?.learning_review?.v===2?latest.learning_review:draft;
    }else if(previous){
      // Upgrade existing reports from the original quotes without another provider request.
      review=draft;
    }else{
      let model={};
      try{await consumeLimit('call-review:'+user.id,65,86400);model=await reviewCallLanguage(turns,level,vocabularyChoices(pool),pool.lines);}
      catch{/* The grounded local choices are available without a provider. */}
      const suggestions=evidenceTopics(turns,Array.isArray(model.lessons)?model.lessons:[]);
      const words=conversationWordCards(pool,model.terms,[...suggestions,...observed]);
      const visible=new Set(words.map(w=>w.id));
      review={v:2,exampleVersion:1,suggestions,words,
        earlierWords:base.filter(w=>!visible.has(w.id))};
      await transaction(sql=>sql`update live_calls set learning_review=${sql.json(review)} where id=${row.id} and user_id=${user.id}
        and learning_review->>'pending'=${String(reservedAt)}`);
    }
  }
  const cards=review?.v===2&&Array.isArray(review.words)?review.words:[];
  const saved=cards.length?await transaction(sql=>sql`select word_id from saved_words where user_id=${user.id} and word_id=any(${cards.map(w=>w.id)}::text[])`):[];
  const known=new Set(saved.map(r=>r.word_id)),wordsForUser=cards.map(w=>({...w,saved:known.has(w.id)}));
  const suggestions=(review?.suggestions||[]).filter(r=>topicCard(r.id));
  const next=confirmed.length ? topicCard('hb-a1-word-beat') : null;
  if(next && !suggestions.some(r=>r.id===next.id))suggestions.push(next);
  return {xp:row.xp||0,words:[...wordsForUser.filter(w=>!w.saved),...wordsForUser.filter(w=>w.saved)].slice(0,4),
    suggestions,pronunciation:confirmed,analyzed:Object.values(row.listening_notes||{}).filter(n=>n.state==='heard').length};
}
export function reviewAction(action,data,user) {
  if(action==='recommendation.home')return transaction(sql=>recommendationPreview(sql,user,dayInZone(user.timezone)));
  if(action==='recommendation.call')return callReview(user,data);
  if(action==='recommendation.listen')return inspectTurn(user,data);
  fail(404,'Действие не найдено.');
}
