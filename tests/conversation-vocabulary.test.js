import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash,randomUUID} from 'node:crypto';
import {conversationWordCards,vocabularyChoices,vocabularyPoolFromRows} from '../server/conversation-vocabulary.js';
import {catalogSense,senseBase,senseWord} from '../server/word-senses.js';
import {transaction} from '../server/db.js';
import {reviewAction} from '../server/learning-review.js';
import {getState,handleWord} from '../server/practice.js';
import {lexicalPractice} from '../server/catalog.js';
import {buildTeachingPlan,teachingEvidence,teachingInstructions} from '../server/conversation-teaching.js';
import {observedSuggestion} from '../server/learning-recommendations.js';

const original='Could we meet at the station on Saturday?';
const sense=(pos,gloss,...translations)=>({pos,gloss,translations});
function entry(term,senses){
  return {id:'lex-'+createHash('sha256').update(term).digest('hex').slice(0,20),term,norm:term.toLowerCase(),band:1,practice:true,senses};
}
// Source entries are reduced to the attested senses needed to reproduce the bug, including misleading synonyms.
const rows=[
  entry('meet',[sense('adj','(archaic in English) suitable, right; proper','подходящий'),sense('v','to gather for a formal or social discussion; to hold a meeting','встретиться','встречаться'),sense('v','to satisfy; to comply with','соответствовать','отвечать')]),
  entry('station',[sense('n','military base','база'),sense('n','place where one stands or stays','пункт','позиция','дислокация','местоположение','станция'),sense('n','place where a vehicle may stop','станция','вокзал','остановка')]),
  entry('bank',[sense('n',"branch office · gambling: banker's funds · institution · fund of pieces to draw from",'банк'),sense('n','edge of river or lake','банк','берег','брег')]),
  entry('book',[sense('n','collection of sheets of paper bound together containing printed or written material','книга','книжка'),sense('v','to reserve','забронировать')]),
  entry('bass',[sense('n','musical instrument','бас'),sense('n','fish of the order Perciformes','окунь')]),
  entry('Saturday',[sense('adv','on Saturday','суббота'),sense('n','day of the week','суббота')]),
  entry('order',[sense('n','request for some product or service','заказ','ордер','порядок','приказ'),sense('n','command','приказ'),
    sense('v','to request some product or service','заказывать','заказать','приказывать'),sense('v','to issue a command','приказывать','приказать','заказывать')])
];
const turns=(...lines)=>lines.map(text=>({role:'user',text}));
const poolFor=(...lines)=>vocabularyPoolFromRows(rows,turns(...lines),'A2');
const meanings=cards=>Object.fromEntries(cards.map(c=>[c.term,c.meaning]));

test('a station rendezvous resolves both senses offline and overrides a conflicting but in-range provider choice',()=>{
  const pool=poolFor(original),menu=vocabularyChoices(pool);
  const wrong=['station','meet'].map(term=>({word:menu.find(e=>e.term===term).word,line:1,sense:1,translation:1}));
  for(const candidate of [[],wrong]){
    const cards=conversationWordCards(pool,candidate);
    assert.deepEqual(meanings(cards),{meet:'встретиться',station:'станция',Saturday:'суббота'});
    assert(cards.every(c=>c.example===original));
    for(const card of cards){
      const source=rows.find(r=>r.id===senseBase(card.id));
      const reversed={...source,senses:source.senses.toReversed().map(s=>({...s,translations:s.translations.toReversed()}))};
      const resolved=catalogSense(reversed,card.id);
      assert.equal(resolved.meaning,card.meaning);
      assert.deepEqual(resolved.senses[0].translations,[card.meaning]);
    }
  }
});

test('different uses of a homonym across a conversation retain independent sense IDs and exact examples',()=>{
  const lines=['I sat on the river bank.','I need some cash from the bank.','Could you book a room?','I read a book.','We meet the requirements.'];
  const cards=conversationWordCards(poolFor(...lines));
  assert.equal(new Set(cards.map(c=>c.id)).size,cards.length);
  for(const [index,meaning] of ['берег','банк','забронировать','книга','соответствовать'].entries())
    assert(cards.some(c=>c.meaning===meaning&&c.example===lines[index]));
});

test('uncertain, out-of-range and wrong-line choices never create an invented sense; a grounded numeric choice works',()=>{
  const bare=poolFor('I saw a bass.');
  assert.deepEqual(conversationWordCards(bare),[]);
  assert.deepEqual(conversationWordCards(bare,[{word:1,line:1,sense:1,translation:1}]),[]);
  const pool=poolFor('We caught a bass and put it back in the pond.','I play the piano.');
  const menu=vocabularyChoices(pool),word=menu.find(e=>e.term==='bass').word;
  assert.deepEqual(conversationWordCards(pool,[{word,line:2,sense:1,translation:1},{word,line:1,sense:99,translation:1},{word,line:1,sense:2,translation:99}]),[]);
  assert.equal(conversationWordCards(pool,[{word,line:1,sense:2,translation:1}])[0].meaning,'окунь');
});

const stationTurns=[
  {role:'assistant',text:'Shall we meet at the station? There is a quiet platform near the entrance.'},
  {role:'user',text:'Yesterday I go to the station to buy a ticket.'},
  {role:'assistant',text:'You went to the station! Which ticket did you choose?'}
];
const orderTurns=[{role:'user',text:'I would like to order a cup of tea, please.'},{role:'assistant',text:'Where is my order?'}];
test('a selected learner sentence keeps its correction in the review, while the dictionary prefers an attested tutor example of the same sense',()=>{
  const learner=stationTurns[1],repair=observedSuggestion(learner.text),pool=vocabularyPoolFromRows(rows,stationTurns,'A2');
  const option=vocabularyChoices(pool).find(e=>e.term==='station');
  const choices=[{word:option.word,line:3,sense:option.senses.findIndex(s=>s[1].includes('vehicle'))+1,translation:1}];
  const card=conversationWordCards(pool,choices,[repair]).find(w=>w.term==='station');
  assert.equal(card.example,'Shall we meet at the station?');assert.equal(card.exampleSource,'tutor');
  assert.deepEqual([repair.quote,repair.revision],['Yesterday I go','Yesterday I went']);
  const lone=poolFor(learner.text);
  const corrected=conversationWordCards(lone,[],[repair]).find(w=>w.term==='station');
  assert.equal(corrected.example,'Yesterday I went to the station to buy a ticket.');assert.equal(corrected.exampleSource,'revision');
  const losesTerm={quote:'I go to the station to buy a ticket',revision:'I went to buy a ticket'};
  const quoted=conversationWordCards(lone,[],[losesTerm]).find(w=>w.term==='station');
  assert.equal(quoted.example,learner.text);assert.equal(quoted.exampleSource,'learnerQuote');
  const banks=vocabularyPoolFromRows(rows,[{role:'user',text:'I sat on the river bank.'},{role:'assistant',text:'I need some cash from the bank.'}],'A2');
  assert.equal(conversationWordCards(banks).find(w=>w.meaning==='берег').example,'I sat on the river bank.');
});

test('verb and possessive frames disallow swapped model senses, including order and unlisted verbs',()=>{
  const pool=vocabularyPoolFromRows(rows,orderTurns,'A2'),menu=vocabularyChoices(pool).find(e=>e.term==='order');
  const verb=menu.senses.findIndex(s=>s[0]==='v')+1,noun=menu.senses.findIndex(s=>s[0]==='n')+1;
  const wrong=[{word:menu.word,line:1,sense:noun,translation:1},{word:menu.word,line:2,sense:verb,translation:2}];
  for(const selection of [wrong,[]]){
    const cards=conversationWordCards(pool,selection).filter(w=>w.term==='order');
    assert.deepEqual(cards.map(w=>[w.meaning,w.example]).sort(),[['заказать',orderTurns[0].text],['заказ',orderTurns[1].text]].sort());
  }
  const paint=entry('paint',[sense('n','coloured substance','краска'),sense('v','apply a colour','красить')]);
  for(const line of ['I want to paint today.','I need to paint.','We should paint tomorrow.','Can we paint?']){
    const p=vocabularyPoolFromRows([paint],turns(line),'A2');
    assert.deepEqual(vocabularyChoices(p)[0].senses.map(s=>s[0]),['v']);
    assert.equal(conversationWordCards(p)[0]?.meaning,'красить');
  }
});

test('an old call upgrades locally; word page, account dictionary, vocabulary practice and tutor retain the chosen sense',
  {skip:!process.env.DATABASE_URL,timeout:120000},async()=>{
  const uid=randomUUID(),other=randomUUID(),attemptId=randomUUID(),callId=randomUUID(),inserted=[];
  const user={id:uid,role:'student',level:'A2',timezone:'UTC'},stranger={...user,id:other};
  const lines=[original,'We sat on the river bank.','I withdrew money from the bank.'];
  const messages=turns(...lines).map((m,index)=>({...m,mode:'live',index:-1,callId,turnId:randomUUID(),role:index===1?'assistant':'user'}));
  try{
    await transaction(async sql=>{
      // The deployed catalog is read-only for the application. Seed missing fixture rows only on loopback.
      const available=await sql`select id from lexicon where id=any(${rows.map(r=>r.id)}::text[])`;
      const missing=rows.filter(row=>!available.some(r=>r.id===row.id));
      if(missing.length)assert(['127.0.0.1','localhost','[::1]'].includes(new URL(process.env.DATABASE_URL).hostname),'Required dictionary data is absent');
      for(const row of missing){
        const [added]=await sql`insert into lexicon(id,term,norm,ipa,meaning,ru_index,senses,pos,band,practice)
          values(${row.id},${row.term},${row.norm},'',${row.senses[0].translations[0]},'',${sql.json(row.senses)},'n',3,true)
          on conflict do nothing returning id`;
        if(added)inserted.push(added.id);
      }
      for(const id of [uid,other])await sql`insert into accounts(id,username,name,role,level,password_hash,recovery_hash) values(${id},${'vw_'+id},'QA','student','A2','test','test')`;
      await sql`insert into attempts(id,user_id,kind,study_key,title,level,messages,practice_day,finished) values(${attemptId},${uid},'conversation',${'conversation:live:v1:'+callId},'QA','A2',${sql.json(messages)},current_date,true)`;
      const old={v:1,suggestions:[],words:[{id:rows[1].id,term:'station',meaning:'база, пункт, позиция',example:original},{id:rows[0].id,term:'meet',meaning:'подходящий',example:original}]};
      await sql`insert into live_calls(id,user_id,attempt_id,ended_at,selection,learning_review) values(${callId},${uid},${attemptId},now(),${sql.json({level:'A2'})},${sql.json(old)})`;
    });
    const response=await reviewAction('recommendation.call',{attemptId},user);
    assert.equal(meanings(response.words).meet,'встретиться');assert.equal(meanings(response.words).station,'станция');
    const [cached]=await transaction(sql=>sql`select learning_review from live_calls where id=${callId}`);
    assert.equal(cached.learning_review.v,2);const banks=cached.learning_review.words.filter(w=>w.term==='bank');
    assert.deepEqual(new Set(banks.map(w=>w.meaning)),new Set(['берег','банк']));
    const cards=[...response.words.filter(c=>['station','meet'].includes(c.term)),...banks];
    for(const card of cards){
      assert.equal((await handleWord('word.get',{id:card.id},user)).word.example,card.example);
      await handleWord('word.save',{id:card.id,attemptId,meaning:'подложный перевод',example:'Injected example.'},user);
      await handleWord('word.save',{id:card.id},user);
      assert.equal((await handleWord('word.get',{id:card.id},stranger)).word.example,'');
    }
    await assert.rejects(handleWord('word.save',{id:banks[0].id,attemptId},stranger),err=>err.status===404);
    await transaction(async sql=>{
      await sql`update live_calls set learning_review=null where id=${callId} and user_id=${uid}`;
      await sql`update attempts set messages='[]'::jsonb where id=${attemptId} and user_id=${uid}`;
    });
    const dictionary=(await getState(user)).dictionary;
    assert.equal(dictionary.length,cards.length);
    for(const card of cards){
      const saved=dictionary.find(w=>w.id===card.id);
      assert.equal(saved.meaning,card.meaning);assert.equal(saved.example,card.example);assert.equal(saved.senses.length,1);
    }
    const river=dictionary.find(w=>w.meaning==='берег');
    const tutor=await transaction(sql=>teachingEvidence(sql,user));
    assert(tutor.savedWords.some(w=>w.term==='bank'&&w.gloss.includes('river')));
    const plan=buildTeachingPlan({level:'B2',topic:'a walk by the river',savedWords:tutor.savedWords});
    assert.equal(plan.targets.find(t=>t.term==='bank')?.sense?.meaning,'берег');
    assert(teachingInstructions(plan).includes('edge of river'));
    const [q]=await transaction(sql=>lexicalPractice(sql,{user,kind:'review',day:'2026-12-10',step:0,recent:[],saved:[river],ratings:{vocab:600}}));
    assert(q?.id.startsWith(river.id));assert(q.explanation.includes('берег'));assert(!q.explanation.includes('branch office'));
    await handleWord('word.remove',{id:river.id},user);
    assert.deepEqual((await getState(user)).dictionary.filter(w=>w.term==='bank').map(w=>w.meaning),['банк']);
    await handleWord('word.save',{id:'a1-ticket'},user);
    assert((await getState(user)).dictionary.some(w=>w.id==='a1-ticket'&&w.term==='ticket'));

    // Reproduce previously saved v2 cards from the released call, then open the dictionary before reopening the report.
    const call2=randomUUID(),attempt2=randomUUID(),mistake=stationTurns[1].text,repair=observedSuggestion(mistake);
    const turns2=[...stationTurns,...orderTurns].map(m=>({...m,mode:'live',index:-1,callId:call2,turnId:randomUUID()}));
    const station=dictionary.find(w=>w.term==='station');
    const orderEntry=rows.find(r=>r.term==='order'),nominal=senseWord(orderEntry,orderEntry.senses[0],'заказ');
    const oldStation={...station,example:mistake};delete oldStation.exampleSource;
    const oldOrder={...nominal,example:orderTurns[0].text};
    await transaction(async sql=>{
      await sql`insert into attempts(id,user_id,kind,study_key,title,level,messages,practice_day,finished) values(${attempt2},${uid},'conversation',${'conversation:live:v1:'+call2},'QA','A2',${sql.json(turns2)},current_date,true)`;
      const old={v:2,suggestions:[repair],words:[oldStation,oldOrder]};
      await sql`insert into live_calls(id,user_id,attempt_id,ended_at,selection,learning_review) values(${call2},${uid},${attempt2},now(),${sql.json({level:'A2'})},${sql.json(old)})`;
      await sql`update saved_words set origin_context=${sql.json(oldStation)} where user_id=${uid} and word_id=${station.id}`;
      await sql`insert into saved_words(user_id,word_id,origin_context) values(${uid},${nominal.id},${sql.json(oldOrder)})`;
    });
    const repaired=(await getState(user)).dictionary;
    assert.equal(repaired.find(w=>w.id===station.id).example,'Shall we meet at the station?');
    assert.deepEqual(repaired.filter(w=>w.term==='order').map(w=>[w.meaning,w.example]),[['заказать',orderTurns[0].text]]);
    const after=await reviewAction('recommendation.call',{attemptId:attempt2},user);
    assert.equal(after.words.find(w=>w.id===station.id).example,'Shall we meet at the station?');
    assert(after.words.some(w=>w.term==='order'&&w.meaning==='заказ'&&w.example===orderTurns[1].text));
    assert.equal(after.suggestions.find(s=>s.id===repair.id).quote,'Yesterday I go');
    assert.equal((await handleWord('word.get',{id:station.id},user)).word.exampleSource,'tutor');
  }finally{
    await transaction(async sql=>{
      await sql`delete from accounts where id=any(${[uid,other]}::uuid[])`;
      if(inserted.length)await sql`delete from lexicon where id=any(${inserted}::text[])`;
    });
  }
});
