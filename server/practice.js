import {canonicalKind,exerciseKinds} from './practice-kinds.js';
import { createHash, randomUUID } from 'node:crypto';
import { transaction, fail, clean, uuid, dayInZone, streakForDays, digest, consumeLimit } from './db.js';
import { makePractice, gradeAnswer, words, wordForDay, curriculumItem } from './curriculum.js';
import { curriculumThemes } from './curriculum-themes.js';
import { assignmentForPractice, classroomSummary } from './classroom.js';
import {searchCatalog,lexicalPractice} from './catalog.js';
import {collectionWord,savedVocabulary as savedWords,saveCollectionWord} from './saved-vocabulary.js';
import {ratingsFor,recordPoints} from './points.js';
import {preferencesFor} from './preferences.js';
import {rewardState,awardAfterFinish} from './rewards.js';
import {phrasePractice} from './phrase-practice.js';
import { tutorReply, transcribe, reviewComposition, speech } from './ai.js';
import {playbackAction} from './listening-playback.js';
import { hearRecording } from './voice-listener.js';
import { buildTeachingPlan, teachingEvidence } from './conversation-teaching.js';
import {activeRecommendation,buildRecommendation,confirmedSuggestion,observedSuggestion} from './learning-recommendations.js';
import {feedbackMode} from './assignment-settings.js';
import {itemScores} from './item-scores.js';
import {makeLevelTest,testLevels,levelPassScore} from './level-test.js';


const customKinds=new Set(['mix','listening','reading','writing','grammar','puzzle','vocab','pronunciation','translation']);
const thematicKinds=new Set(['mix','listening','reading','writing','grammar','puzzle']);

function shuffle(list,key) {
  const ordered=list.map((v,i)=>[createHash('sha256').update(`${key}:${i}`).digest('hex'),v]).sort((a,b)=>a[0].localeCompare(b[0])).map(x=>x[1]);
  if(ordered.length>1&&ordered.every((v,i)=>v===list[i]))ordered.push(ordered.shift());
  return ordered;
}
function currentBrief(item,row) {
  if (item?.type !== 'composition' || item.writingGoal || row.assignment_id || row.finished) return item;
  const fresh = curriculumItem(item.id);
  return fresh?.writingGoal ? fresh : item;
}
function visibleItem(item,attempt,assigned) {
  const {id,type,prompt,context,hint,topic,audioText,audioUrl}=item;
  const media=assigned&&type==='listening'?{listening:{managed:true,limit:item.listening?.limit??null}}:{audioText,audioUrl};
  const out={id,type,prompt,context,hint,topic,...media,skill:item.skill,difficulty:item.difficulty,presentation:item.presentation};
  if(item.writingGoal)out.writingGoal=item.writingGoal;
  if(item.required===false)out.required=false;
  if(item.weight>1)out.weight=item.weight;
  if(item.options)out.options=shuffle(item.options,`${attempt}:${id}`);
  if(type==='match'){out.left=item.pairs.map(p=>p[0]);out.right=shuffle(item.pairs.map(p=>p[1]),`${attempt}:${id}`);}
  return out;
}
const freeConversationKey = 'conversation:free:v1';
const isFreeConversation = row => row.kind === 'conversation' && (row.study_key === freeConversationKey || row.study_key?.startsWith('conversation:live:v1:'));
function chatIndex(row,index){return row.kind==='conversation'?-1:Number(index ?? row.position);}
function chatMessages(row,index){return (row.messages||[]).filter(m=>m.index===index && (m.role==='user' || m.role==='assistant')).map(({role,text,audioInsight,recommendation})=>({role,text,...(audioInsight?{audioInsight}:{}),...(recommendation?{recommendation}:{})}));}
const cardTopics=[
  [/кафе|ед[аы]|café|cafe|food|meal|restaurant|lunch/i,'Ordering in a café',['A table for two, please.','Could I see the menu?','I would like some tea, please.']],
  [/поезд|путешеств|travel|trip|hotel|train|ticket/i,'Arranging a journey',['I need a train ticket.','What time does the train leave?','I would like to book a room.']],
  [/уч[её]б|school|lesson|stud(y|ies)/i,'Talking about a school day',['I enjoy learning English.','What are we studying today?','Could you explain the task?']],
  [/дру[зж]|friend/i,'Planning a day with a friend',['Shall we meet on Saturday?','Let’s invite a friend.','What shall we do together?']],
  [/хобби|hobb|sport/i,'Trying a new hobby',['I enjoy drawing.','I would like to try a new sport.','What equipment do we need?']],
  [/кино|фильм|cinema|film|movie/i,'Choosing a film',['I would like to see a comedy.','What is the film about?','What time does it start?']]
];
function cardScenario(row,index){const topic=row.topic||row.items[index]?.topic||'';return cardTopics.find(t=>t[0].test(topic))||[null,'An imaginary everyday English situation',['Hello! I am ready to begin.','Could you give me an example?','Can we try a situation together?']];}
function suggestionsFor(row,index){if(isFreeConversation(row))return [];const latest=row.messages.filter(m=>m.index===index&&m.role==='assistant'&&m.mode==='cards').at(-1);return latest?.suggestions?.length===3?latest.suggestions:cardScenario(row,index)[2];}
function answerDetail(row,a) {
  const item=row.items[a.index],mode=feedbackMode(row.feedback_mode,row.show_answers);
  if(a.skipped)return {skipped:true,correct:null};
  return {correct:mode==='score'?null:a.correct,
    ...(['answers','explanations'].includes(mode)&&item?{expected:item.answer}:{}),
    ...(mode==='explanations'&&item?{explanation:a.explanation||item.explanation||'',method:a.method,voice:a.voice}:{})};
}
function publicAttempt(row) {
  const free=isFreeConversation(row),mode=feedbackMode(row.feedback_mode,row.show_answers),reveal=mode!=='score';
  const index=chatIndex(row,row.position),total=free?0:row.kind==='conversation'?1:row.items.length;
  return {id:row.id,kind:row.kind,...(row.finished?{points:itemScores(row.items,row.answers)}:{}),...(free?{free:true}:{}),
    title:row.title,level:row.level,...(row.kind==='level-test'?{passScore:levelPassScore}:{}),items:row.items.map(i=>visibleItem(currentBrief(i,row),row.id,Boolean(row.assignment_id))),
    answers:row.answers.map(a=>({index:a.index,itemId:a.itemId,answer:a.answer,...answerDetail(row,a)})),position:row.position,finished:row.finished,
    score:free?null:row.finished||reveal?row.score:null,total,showAnswers:reveal,feedbackMode:mode,topic:row.topic,classId:row.class_id,assignmentId:row.assignment_id,
    finishedAt:row.finished_at,xp:row.xp||0,adaptation:row.adaptation||null,messages:chatMessages(row,index),suggestions:suggestionsFor(row,index)};
}
async function owned(sql,user,id,lock=false) {
  if(!uuid(id))fail(404,'Занятие не найдено.');
  const [row]=await sql`select * from attempts where id=${id} and user_id=${user.id} ${lock?sql`for update`:sql``}`;
  if(!row)fail(404,'Занятие не найдено.');return row;
}
function checkDue(due,availableFrom=null) {
  const now=Date.now();
  if(availableFrom && new Date(availableFrom).getTime()>now)fail(409,'Преподаватель назначил начало работы на более позднее время.');
  if(due && new Date(due).getTime()<=now)fail(409,'Срок сдачи закончился. Обратитесь к учителю.');
}
async function stillAssigned(sql,user,row) {
  if(!row.assignment_id)return;
  const [assignment]=await sql`SELECT a.due,a.available_from AS "availableFrom" FROM lesson_assignments a
    JOIN class_members m ON m.class_id=a.class_id AND m.user_id=${user.id}
    WHERE a.id=${row.assignment_id} AND (a.scope='class' OR ${user.id}=ANY(a.target_ids)) FOR SHARE OF a,m`;
  if(!assignment)fail(404,'Назначение недоступно для этого профиля.');
  checkDue(assignment.due,assignment.availableFrom);
}
async function stats(sql,user,day) {
  const records=await sql`select day::text as day,completed from activity_days where user_id=${user.id} order by day`;
  const scores=await sql`select kind,count(*)::int as total,sum(xp)::int as xp,sum(score)::int as correct,sum(case when study_key=${freeConversationKey} or study_key like 'conversation:live:v1:%' then 0 when kind='conversation' then 1 else jsonb_array_length(items) end)::int as possible from attempts where user_id=${user.id} and finished group by kind`;
  const correct=scores.reduce((a,b)=>a+b.correct,0), possible=scores.reduce((a,b)=>a+b.possible,0),days=records.map(r=>r.day);
  return {xp:scores.reduce((a,b)=>a+b.xp,0),skillRatings:await ratingsFor(sql,user),streak:streakForDays(days,day),days,completedToday:records.find(r=>r.day===day)?.completed||0,total:scores.reduce((a,b)=>a+b.total,0),accuracy:possible?Math.round(correct/possible*100):0,skills:Object.fromEntries(scores.map(s=>[s.kind,s.total])),today:day};
}
export async function getState(user){
  if(!user?.role)return {user};
  return transaction(async sql=>{const day=dayInZone(user.timezone),dictionary=await savedWords(sql,user);const [tg]=await sql`select exists(select 1 from telegram_accounts where user_id=${user.id}) as linked`; const [catalog]=await sql`select entries from catalog_sizes where id='forward'`;const current=await stats(sql,user,day);return {user,rewards:await rewardState(sql,user,day,current),catalogTotal:catalog?.entries||0,telegramLinked:tg.linked,...await preferencesFor(sql,user),stats:current,word:wordForDay(user.level,day),dictionary,wordCount:dictionary.length,...await classroomSummary(sql,user)};});
}
export async function handleWord(action,data,user) {
  if(action==='word.search')return transaction(sql=>searchCatalog(sql,data.query,data.offset,user.level));
  return transaction(async sql=>{
    const word=await collectionWord(sql,user,clean(data.id,140),data.attemptId);
    if(!word)fail(404,'Слово не найдено.');
    if(action==='word.get')return {word};
    if(action==='word.save')await saveCollectionWord(sql,user,word);
    else if(action==='word.remove')await sql`delete from saved_words where user_id=${user.id} and word_id=${word.id}`;
    else fail(404,'Действие не найдено.');
    return {ok:true};
  });
}
async function start(sql,user,data) {
  const kind=canonicalKind(data.kind);
  const free=kind==='conversation' && (data.free===true || (!data.word && clean(data.topic,500).toLowerCase()==='free conversation'));
  if(data.free===true && kind!=='conversation')fail(400,'Свободная беседа доступна в разделе разговора.');
  if(!exerciseKinds.has(kind))fail(400,'Выберите раздел практики.');
  if(kind==='level-test'&&!testLevels.includes(data.level))fail(400,'Выберите уровень теста.');
  const length=data.length==null?undefined:Number(data.length);
  if(length!==undefined&&(!customKinds.has(kind)||![5,10,15].includes(length)))fail(400,'Выберите 5, 10 или 15 упражнений.');
  const theme=data.theme?curriculumThemes.find(t=>t.id===data.theme):null;
  if(data.theme&&(!theme||!thematicKinds.has(kind)))fail(400,'Выберите тему для этой тренировки.');
  if(data.attemptId){const row=await owned(sql,user,data.attemptId);if(row.kind!==kind||(free&&!isFreeConversation(row))||(kind==='assignment'&&row.assignment_id!==data.id)||(kind==='handbook'&&row.study_key!=='handbook:'+data.id)||(kind==='level-test'&&row.level!==data.level))fail(404,'Занятие не найдено.');if(row.assignment_id){if(row.finished)await assignmentForPractice(sql,user,row.assignment_id);else await stillAssigned(sql,user,row);}return {attempt:publicAttempt(row)};}
  await sql`select id from accounts where id=${user.id} for update`;
  const day=dayInZone(user.timezone),periodic=kind==='daily'||(kind==='puzzle'&&!length&&!theme);
  let lesson,assignmentId=null,classId=null,topic=null,show=true,level=user.level;
  let key=`${kind}:${level}`;
  if(length||theme)key+=':'+String(length||5)+':'+(theme?.id||'all');
  if(kind==='assignment'){
    if(!uuid(data.id))fail(404,'Задание не найдено.');assignmentId=data.id;lesson=await assignmentForPractice(sql,user,assignmentId);
    key=`assignment:${assignmentId}`;classId=lesson.classId;level=lesson.level;show=lesson.showAnswers;
  } else if(kind==='level-test'){
    level=data.level;key='level-test:'+level;show=false;
  } else if(kind==='recommended'){
    const active=await activeRecommendation(sql,user);
    if(active)return {attempt:publicAttempt(await owned(sql,user,active.attemptId))};
    lesson=await buildRecommendation(sql,user,day);
    key='recommended:'+randomUUID();topic=lesson.chapter.id;level=lesson.level;
  } else if(kind==='handbook'){
    const {makeHandbookPractice}=await import('./handbook-practice.js');
    lesson=makeHandbookPractice(clean(data.id,90));if(!lesson)fail(404,'Эта тема не найдена.');
    key='handbook:'+data.id;level=lesson.level;
  } else if(kind==='conversation'){
    if(free){topic='Free conversation';key=freeConversationKey;show=false;}
    else {topic=clean(data.topic,500)|| (data.word?`Using the word “${clean(data.word,80)}” in everyday English`:'Getting to know one another');key+=`:${digest(topic).slice(0,24)}`;}
  } else if(periodic)key+=`:${day}`;
  const [existing]=await sql`select * from attempts where user_id=${user.id} and study_key=${key} order by created_at desc limit 1`;
  if(existing&&(!existing.finished||periodic)) {
    if(free&&existing.level!==level){const [updated]=await sql`update attempts set level=${level} where id=${existing.id} returning *`;return {attempt:publicAttempt(updated)};}
    if(!existing.finished&&lesson)checkDue(lesson.due);return {attempt:publicAttempt(existing)};}
  if(assignmentId){
    const [count]=await sql`select count(*)::int as n from attempts where assignment_id=${assignmentId} and user_id=${user.id}`;
    if(count.n>=lesson.maxAttempts || (existing && lesson.due && new Date(lesson.due)<=new Date())) return {attempt:publicAttempt(existing)};
    checkDue(lesson.due);
  } else if(kind==='conversation') lesson={title:free?'Свободная беседа':'Разговор с ИИ',items:[]};
  else if(kind==='level-test')lesson=makeLevelTest(level);
  else if(kind!=='handbook' && kind!=='recommended'){
    const records=await sql`select answers, array(select elem->>'id' from jsonb_array_elements(items) elem) as served_ids from attempts where user_id=${user.id} and level=${level} and kind not in ('assignment','conversation') order by created_at desc limit 55`;
    const [n]=await sql`select count(*)::int as n from attempts where user_id=${user.id} and kind=${kind} and level=${level} and finished`;
    const history=records.reverse().flatMap(a=>a.answers),saved=await savedWords(sql,user),ratings=await ratingsFor(sql,user);
    const recentIds=records.flatMap(a=>a.served_ids);
    lesson=makePractice(kind==='mix'?'daily':kind,level,{date:day,history,recentIds,length,theme:theme?.id,savedWords:saved,step:n.n,word:data.word,skillRatings:ratings});
    if(['daily','pronunciation','translation'].includes(kind)) lesson=phrasePractice(kind,level,{day,step:n.n,ratings,history,recentIds,length,base:lesson.items});
    if(kind==='mix')lesson.title='Смешанная тренировка';
    if(theme)lesson.title+=' · '+theme.title;
    if(['vocab','review'].includes(kind)){
      const extra=await lexicalPractice(sql,{user,kind,day,step:n.n,recent:history,recentIds,length,saved,ratings});
      if(extra.length)lesson.items.splice(Math.max(0,lesson.items.length-extra.length),extra.length,...extra);
    }
  }
  if(!Array.isArray(lesson.items)||(!lesson.items.length&&kind!=='conversation'))fail(422,'Для занятия пока не хватает материала. Сначала сохраните слова или пройдите урок.');
  const [row]=await sql`insert into attempts(user_id,assignment_id,kind,study_key,title,level,items,topic,class_id,show_answers,practice_day,adaptation,feedback_mode) values(${user.id},${assignmentId},${kind},${key},${lesson.title},${level},${sql.json(lesson.items)},${topic},${classId},${show},${day},${lesson.adaptation||'main'},${lesson.feedbackMode||null}) returning *`;
  return {attempt:publicAttempt(row)};
}
function feedback(row,index) {return {attempt:publicAttempt(row),...answerDetail(row,row.answers[index])};}
async function answer(sql,user,data,review=null) {
  const row=await owned(sql,user,data.id,true),index=data.index;
  if(!Number.isInteger(index)||index<0||index>=row.items.length)fail(400,'Неверный номер упражнения.');
  if(index<row.position){if(row.answers[index]?.answer===data.answer)return feedback(row,index);fail(409,'Ответ уже сохранён. Обновите занятие.');}
  if(row.finished||row.position!==index)fail(409,'Занятие изменилось в другой вкладке. Откройте его ещё раз.');
  await stillAssigned(sql,user,row);
  const value=typeof data.answer==='string'?data.answer.trim():'',skip=data.skip===true&&row.items[index].required===false&&!value;if((!value&&!skip)||value.length>5000)fail(400,'Заполните ответ.');
  const item=row.items[index];let correct;let voiceMeta={};
  if(skip){correct=false;voiceMeta={skipped:true};}
  else if(item.type==='composition'){if(!review)fail(409,'Откройте письменное задание заново.');correct=review.correct;}
  else if(item.type==='conversation'){
    if(value!=='__conversation__'||chatMessages(row,index).filter(m=>m.role==='user').length<2)fail(400,'Ответьте собеседнику не менее двух раз.');correct=true;
  } else {
    correct=Boolean(gradeAnswer(item,value));
    if(item.type==='pronunciation'){
      voiceMeta={method:'written-repetition'};
      if(data.spokenCheck){
        if(!uuid(data.spokenCheck))fail(400,'Выберите свою последнюю запись.');
        const [check]=await sql`select transcript,assessment from pronunciation_checks where id=${data.spokenCheck} and attempt_id=${row.id} and item_index=${index}`;
        if(!check||check.assessment?.pending||check.transcript!==value)fail(400,'Запишите фразу ещё раз.');
        voiceMeta={method:'voice',voice:check.assessment};
      }
    }
  }
  const values=[...row.answers,{index,itemId:item.id,answer:value,correct,...voiceMeta,...(review?{explanation:review.explanation,method:review.method}:{})}];
  const [updated]=await sql`update attempts set answers=${sql.json(values)},position=position+1,score=score+${correct?1:0} where id=${row.id} returning *`;
  return feedback(updated,index);
}
async function finish(sql,user,data) {
  await sql`select id from accounts where id=${user.id} for update`;
  const row=await owned(sql,user,data.id,true);let final=row;let rewards={newBadges:[],bonusXp:0};
  const day=dayInZone(user.timezone);
  if(!row.finished){
    await stillAssigned(sql,user,row);const chat=row.kind==='conversation',free=isFreeConversation(row);
    if(free){
      if(row.messages.some(m=>m.role==='pending'&&m.until>Date.now()))fail(409,'Дождитесь ответа собеседника.');
      if(!chatMessages(row,-1).some(m=>m.role==='user'))return {attempt:publicAttempt(row),closedEmpty:true,correct:null,total:0,xp:0,newBadges:[]};
    } else if(chat ? chatMessages(row,-1).filter(m=>m.role==='user').length<2 : row.position!==row.items.length)fail(400,chat?'Ответьте собеседнику не менее двух раз.':'Сначала выполните все упражнения.');
    const xp=await recordPoints(sql,user,row);
    [final]=await sql`update attempts set finished=true,finished_at=now(),xp=${xp},score=${free?0:chat?1:row.score} where id=${row.id} returning *`;
    await sql`insert into activity_days(user_id,day,completed) values(${user.id},${day},1) on conflict(user_id,day) do update set completed=activity_days.completed+1`;
    rewards=await awardAfterFinish(sql,user,day,await stats(sql,user,day),final);
    if(rewards.bonusXp)[final]=await sql`update attempts set xp=xp+${rewards.bonusXp} where id=${row.id} returning *`;
  }
  const stat=await stats(sql,user,day),attempt=publicAttempt(final);return {attempt,correct:attempt.score,total:attempt.total,streak:stat.streak,xp:attempt.xp,...rewards};
}
export async function practiceAction(action,data,user){
  if(action==='practice.playback')return playbackAction(user,data,speech);
  let review=null;
  if(action==='practice.transcribe'){
    requireAgeForOwnWords(user);
    if(data.ageEligible!==true)fail(400,'Для записи подтвердите выбор микрофона.');
    const row=await transaction(async sql=>{const a=await owned(sql,user,data.id);await stillAssigned(sql,user,a);if(a.finished||a.position!==data.index||a.items[data.index]?.type!=='pronunciation')fail(409,'Откройте текущее голосовое задание.');a.voiceAccent=await exampleAccent(sql,user);return a;});
    const {inspectSpokenAnswer}=await import('./voice-practice.js');
    return inspectSpokenAnswer({user,row,index:data.index,audio:data.audio});
  }
  if(action==='practice.answer'){
    const row=await transaction(sql=>owned(sql,user,data.id));const item=row.items[data.index];
    if(item?.type==='composition' && !(item.required===false&&data.skip===true&&!data.answer) && Number.isInteger(data.index) && data.index===row.position && !row.finished){
      const val=clean(data.answer,5001);if(!val||val.length>5000)fail(400,'Введите текст длиной до 5000 символов.');
      if(row.assignment_id)await transaction(sql=>stillAssigned(sql,user,row));
      review=await reviewComposition({...user,level:row.level},currentBrief(item,row),val,data.ageEligible===true);
    }
  }
  return transaction(sql=>{
  if(action==='practice.start')return start(sql,user,data);
  if(action==='practice.answer')return answer(sql,user,data,review);
  if(action==='practice.finish')return finish(sql,user,data);fail(404,'Действие не найдено.');
});}
function existingTurn(row,index,clientId,fingerprint) {
  const offset=row.messages.findIndex(m=>m.index===index && m.role==='user' && m.clientId===clientId);
  if(offset<0)return null;
  const sent=row.messages[offset],received=row.messages[offset+1];
  if(sent.fingerprint!==fingerprint)fail(409,'Этот запрос уже сохранён с другой репликой.');
  if(received?.role!=='assistant' || received.index!==index)fail(409,'Ответ ещё сохраняется. Повторите запрос.');
  return {messages:chatMessages(row,index),reply:received.text,transcript:sent.text,suggestions:suggestionsFor(row,index),
    ...(sent.audioInsight?{audioInsight:sent.audioInsight}:{}),...(isFreeConversation(row)?{free:true}:{})};
}

async function exampleAccent(sql,user) {
  const [settings]=await sql`select accent from preferences where user_id=${user.id}`;
  return settings?.accent||'en-GB';
}

function requireAgeForOwnWords(user) {
  if (Number.isInteger(user.age) && user.age<13) fail(403,'Для этого возраста доступны готовые реплики и письменное повторение.');
}

export async function chatTurn(data,user) {
  if(data.clientId!=null&&!uuid(data.clientId))fail(400,'Недействительный идентификатор реплики.');
  const input=clean(data.message,1400),clientId=data.clientId||randomUUID(),token=randomUUID();
  const fingerprint=digest(Number.isInteger(data.preset)?'preset:'+data.preset:input?'text:'+input:'audio:'+String(data.audio));
  const start=await transaction(async sql=>{
    const row=await owned(sql,user,data.id,true);
    await stillAssigned(sql,user,row);
    if(row.study_key?.startsWith('conversation:live:v1:'))fail(409,'Откройте телефонный разговор.');
    const free=isFreeConversation(row),index=free?-1:chatIndex(row,data.index),item=row.items[index];
    const prior=existingTurn(row,index,clientId,fingerprint);
    if(prior)return {prior};
    if(row.finished || (row.kind!=='conversation' && (row.position!==index||item?.type!=='conversation')))fail(409,'Диалог завершён или недоступен.');
    if(free&&data.preset!=null)fail(400,'Напишите или запишите собственную реплику.');
    const history=chatMessages(row,index);
    if(!free&&history.length>=36)fail(409,'Диалог завершён. Сохраните результат занятия.');
    const preset=Number.isInteger(data.preset)?suggestionsFor(row,index)[data.preset]:null;
    if(!preset) {
      requireAgeForOwnWords(user);
      if(data.ageEligible!==true)fail(400,free?'Подтвердите отправку своей реплики собеседнику.':'Выберите готовую реплику или включите свободный разговор.');
    }
    const message=preset||input;
    if(!message&&!data.audio)fail(400,'Введите или запишите реплику.');
    const published=row.messages.filter(m=>m.role!=='pending'||m.until>Date.now());
    const pending=published.find(m=>m.role==='pending'&&m.index===index);
    if(pending)fail(409,pending.clientId===clientId?'Эта реплика ещё отправляется. Повторите чуть позже.':'Собеседник отвечает на предыдущую реплику.');
    const messages=[...published,{index,role:'pending',clientId,token,until:Date.now()+180000}];
    await sql`update attempts set messages=${sql.json(messages)} where id=${row.id}`;
    const mode=free?'open':preset?'cards':'free';
    const modelHistory=preset?published.filter(m=>m.index===index&&m.mode==='cards').map(({role,text})=>({role,text})):history;
    let topic=free?'Free conversation':row.topic||item?.topic||item?.prompt||'Everyday English';
    if(preset){
      const safeWord=words.find(w=>topic.toLowerCase().includes('using the word')&&topic.toLowerCase().includes(w.term.toLowerCase()));
      topic=row.assignment_id?item?.topic||item?.prompt:safeWord?'Using the word '+safeWord.term+' in an imagined situation':cardScenario(row,index)[1];
    }
    return {index,free,mode,message,history:modelHistory,topic,position:row.position,
      level:free?user.level||row.level:row.level,accent:preset?'en-GB':await exampleAccent(sql,user),
      evidence:free?await teachingEvidence(sql,user,row.id):null};
  });
  if(start.prior)return start.prior;
  try {
    await consumeLimit(`chat:${user.id}`,55,86400);
    const {transcript,audioInsight}=start.message?{transcript:start.message}:
      await hearRecording(data.audio,{level:start.level,accent:start.accent,recognize:transcribe});
    const plan=start.free?buildTeachingPlan({...start.evidence,level:start.level,topic:transcript,
      currentMessages:[...start.history.slice(-19),{role:'user',text:transcript}]}):null;
    const output=await tutorReply(start.level,start.topic,start.history,transcript,{free:start.free,audioInsight,accent:start.accent,plan});
    return await transaction(async sql=>{
      const row=await owned(sql,user,data.id,true);
      const prior=existingTurn(row,start.index,clientId,fingerprint);if(prior)return prior;
      if(row.finished||row.position!==start.position||!row.messages.some(m=>m.role==='pending'&&m.token===token))fail(409,'Состояние занятия изменилось. Откройте его снова.');
      const base={index:start.index,mode:start.mode};
      const userMessage={...base,role:'user',text:transcript,clientId,fingerprint,...(audioInsight?{audioInsight}:{})};
      const assistantMessage={...base,role:'assistant',text:output.reply};
      const rec=start.mode==='cards'?null:observedSuggestion(transcript)||confirmedSuggestion(output.recommendation,[transcript]);
      if(rec && !row.messages.slice(-6).some(m=>m.index===start.index && m.recommendation?.id===rec.id))assistantMessage.recommendation=rec;
      if(!start.free)assistantMessage.suggestions=output.suggestions.length===3?output.suggestions:cardScenario(row,start.index)[2];
      const messages=[...row.messages.filter(m=>m.role!=='pending'||m.token!==token),userMessage,assistantMessage];
      const [saved]=await sql`update attempts set messages=${sql.json(messages)},level=${start.level} where id=${row.id} returning *`;
      return existingTurn(saved,start.index,clientId,fingerprint);
    });
  } catch(error) {
    await transaction(async sql=>{
      const row=await owned(sql,user,data.id,true);
      if(row.messages.some(m=>m.role==='pending'&&m.token===token)) {
        await sql`update attempts set messages=${sql.json(row.messages.filter(m=>m.role!=='pending'||m.token!==token))} where id=${row.id}`;
      }
    });
    throw error;
  }
}
