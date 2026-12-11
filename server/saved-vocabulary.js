import {catalogByIds} from './catalog.js';
import {senseBase} from './word-senses.js';
import {fail,uuid} from './db.js';
import {callVocabularyPool,conversationWordCards,upgradeWordExamples} from './conversation-vocabulary.js';
import {observedSuggestion} from './learning-recommendations.js';

export async function refreshCallExamples(sql,user,row){
  const old=row.learning_review;
  if(old?.v!==2||old.exampleVersion===1||old.pending)return old;
  const turns=(row.messages||[]).filter(m=>m.mode==='live'&&m.callId===row.id&&['assistant','user'].includes(m.role)&&typeof m.text==='string');
  const corrections=[...(old.suggestions||[]),...turns.filter(t=>t.role==='user').map(t=>observedSuggestion(t.text)).filter(Boolean)];
  const pool=await callVocabularyPool(sql,turns,row.selection?.level||row.level);
  const pairs=[];
  function upgrade(cards){
    const updated=upgradeWordExamples(cards||[],pool,corrections);
    updated.forEach((card,i)=>pairs.push({old:cards[i],card}));
    return [...new Map(updated.filter(Boolean).map(w=>[w.id,w])).values()];
  }
  const updated={...old,exampleVersion:1,words:upgrade(old.words),earlierWords:upgrade(old.earlierWords)};
  const changedTerms=new Set(pairs.filter(p=>p.card&&p.card.id!==p.old.id).map(p=>p.card.term));
  if(changedTerms.size){
    const restored=conversationWordCards(pool,[],corrections).filter(w=>changedTerms.has(w.term)&&!updated.words.some(c=>c.id===w.id));
    updated.words=updated.words.concat(restored).slice(0,8);
  }
  const [changed]=await sql`update live_calls set learning_review=${sql.json(updated)} where id=${row.id} and user_id=${user.id}
    and learning_review->>'v'='2' and not (learning_review ? 'exampleVersion') and not (learning_review ? 'pending') returning id`;
  if(!changed||!pairs.length)return updated;
  const saved=await sql`select word_id,origin_context from saved_words where user_id=${user.id} and word_id=any(${pairs.map(p=>p.old.id)}::text[]) order by word_id for update`;
  for(const record of saved){
    const pair=pairs.find(p=>p.old.id===record.word_id&&p.old.example===record.origin_context?.example);
    if(!pair)continue;
    const next=pair.card;
    if(next&&next.id!==record.word_id){
      const [word]=await catalogByIds(sql,[next.id]);
      if(!word)continue;
      await saveCollectionWord(sql,user,{...word,example:next.example,exampleSource:next.exampleSource});
      await sql`delete from saved_words where user_id=${user.id} and word_id=${record.word_id}`;
    }else{
      const patch={example:next?.example||'',exampleSource:next?.exampleSource||'callQuote'};
      await sql`update saved_words set origin_context=origin_context||${sql.json(patch)} where user_id=${user.id} and word_id=${record.word_id}`;
    }
  }
  return updated;
}

async function repairSavedExamples(sql,user,records){
  const needed=records.filter(r=>r.origin_context?.example&&!r.origin_context.exampleSource)
    .map(r=>({id:r.word_id,example:r.origin_context.example}));
  if(!needed.length)return false;
  const rows=await sql`select c.id,c.learning_review,c.selection,a.messages,a.level from live_calls c join attempts a on a.id=c.attempt_id and a.user_id=c.user_id
    where c.user_id=${user.id} and c.ended_at is not null and c.learning_review->>'v'='2' and not (c.learning_review ? 'exampleVersion')
      and not (c.learning_review ? 'pending') and exists(select 1 from jsonb_to_recordset(${sql.json(needed)}) n(id text,example text)
        cross join lateral jsonb_array_elements(coalesce(c.learning_review->'words','[]'::jsonb)||coalesce(c.learning_review->'earlierWords','[]'::jsonb)) w
        where n.id=w->>'id' and n.example=w->>'example') order by c.id`;
  for(const row of rows)await refreshCallExamples(sql,user,row);
  return rows.length>0;
}

export async function savedVocabulary(sql,user){
  const snapshot=()=>sql`select word_id,origin_context from saved_words where user_id=${user.id} order by saved_at desc,word_id`;
  let rows=await snapshot();
  if(await repairSavedExamples(sql,user,rows))rows=await snapshot();
  const plain=rows.filter(r=>!r.origin_context);
  const fromCatalog=await catalogByIds(sql,plain.map(r=>r.word_id),{includeMissing:true});
  const byId=new Map(plain.map((r,i)=>[r.word_id,fromCatalog[i]]));
  return rows.map(r=>r.origin_context||byId.get(r.word_id)).filter(Boolean);
}

async function reviewedExample(sql,user,id,attemptId){
  if(attemptId!=null&&!uuid(attemptId))fail(404,'Итоги звонка не найдены.');
  const filter=attemptId?sql`and attempt_id=${attemptId}`:sql``;
  const find=()=>sql`with own_calls as (
      select id,learning_review,ended_at from live_calls where user_id=${user.id} and ended_at is not null ${filter}
      order by ended_at desc limit 24
    ) select c.id,c.learning_review->>'exampleVersion' as version,c.learning_review ? 'pending' as pending,
      card->>'example' as example,card->>'exampleSource' as source from own_calls c cross join lateral
      jsonb_array_elements(coalesce(c.learning_review->'words','[]'::jsonb)||coalesce(c.learning_review->'earlierWords','[]'::jsonb)) card
      where c.learning_review->>'v'='2' and card->>'id'=${id} order by c.ended_at desc limit 1`;
  let [match]=await find();
  if(match&&!match.version&&!match.pending){
    const [row]=await sql`select c.id,c.selection,c.learning_review,a.messages,a.level from live_calls c join attempts a on a.id=c.attempt_id and a.user_id=c.user_id
      where c.id=${match.id} and c.user_id=${user.id}`;
    if(row){await refreshCallExamples(sql,user,row);[match]=await find();}
  }
  if(attemptId&&!match)fail(404,'Слово не найдено в этом разговоре.');
  return match||null;
}

export async function collectionWord(sql,user,id,attemptId){
  if(!senseBase(id))return (await catalogByIds(sql,[id]))[0];
  const snapshot=()=>sql`select word_id,origin_context from saved_words where user_id=${user.id} and word_id=${id}`;
  let [stored]=await snapshot();
  if(stored&&await repairSavedExamples(sql,user,[stored]))[stored]=await snapshot();
  if(stored?.origin_context&&!attemptId)return stored.origin_context;
  const word=stored?.origin_context||(await catalogByIds(sql,[id]))[0];
  if(!word)return null;
  const example=await reviewedExample(sql,user,id,attemptId);
  return example?{...word,example:example.example,exampleSource:example.source||'callQuote'}:word;
}

export async function saveCollectionWord(sql,user,word){
  const context=senseBase(word.id)?sql.json(word):null;
  await sql`insert into saved_words(user_id,word_id,origin_context) values(${user.id},${word.id},${context})
    on conflict(user_id,word_id) do update set origin_context=excluded.origin_context
    where excluded.origin_context is not null and coalesce(saved_words.origin_context->>'example','')=''`;
}
