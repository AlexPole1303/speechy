import assert from 'node:assert/strict';
import test from 'node:test';
import {buildCheckedPhotoLesson,checkPhotoLesson,planPhotoLesson} from '../server/photo-lesson.js';
import {resolveVocabularyGlosses,vocabularyCards} from '../server/photo-lesson-vocabulary.js';
import {gradeAnswer} from '../server/grading.js';

const source='Alice opens the library every morning. Her brother Ben returns books before lunch and helps the young readers with their homework.';
const plan=planPhotoLesson(source,'A2');
const printedTerms=['Focaccias','Venison Pies','Croissants','Platter of dips','Eggs and bacon','Cakes and coffee','Home-style bread','Iced coffee','Iced chocolate','Cakes made to order'];
const printedMenu='• Focaccias • Venison Pies • Croissants • Platter of dips • Eggs and bacon ~ Cakes and coffee • Home-style bread • Iced coffee • Iced chocolate • Cakes made to order';
const fixtureMeanings=printedTerms.map((term,i)=>({term,gloss:['фокаччи','пироги с олениной','круассаны','ассорти соусов','яйца с беконом',
  'пирожные и кофе','домашний хлеб','кофе со льдом','шоколадный напиток со льдом','торты на заказ'][i]}));
const fixtureGlossary=async()=>({meanings:fixtureMeanings});
function candidate(){
  const shared={sourceQuote:'the library',explanation:'В тексте говорится о библиотеке.',hint:'Прочитайте первое предложение.',options:[],alternatives:[],pairs:[],context:'',audioText:''};
  return {title:'Утро в библиотеке',items:[
    {...shared,type:'choice',prompt:'Где происходит действие?',context:source,options:['At a school','At a library','In a shop'],answer:'At a library'},
    {...shared,type:'match',prompt:'Соотнесите слова и значения.',answer:'',pairs:[{left:'library',right:'библиотека'},{left:'lunch',right:'обед'},{left:'brother',right:'брат'}]},
    {...shared,type:'gap',prompt:'Вставьте слово.',context:'Alice opens the ___ every morning.',answer:'library'},
    {...shared,type:'order',prompt:'Составьте предложение.',answer:'Ben returns books before lunch.',options:['before','books','lunch.','returns','Ben']},
    {...shared,type:'listening',prompt:'Кто возвращает книги?',audioText:'Ben returns books before lunch.',answer:'Ben',options:['Alice','Ben','Sam']},
    {...shared,type:'choice',prompt:'Когда Бен возвращает книги?',context:source,options:['Before lunch','After lunch','At night'],answer:'Before lunch'}]};
}
test('lesson planning uses the chosen CEFR and separately measures eligible English passages',()=>{
  assert.equal(plan.kind,'reading');assert.equal(plan.level,'A2');assert.equal(plan.readability.passages,1);assert(plan.readability.model);
  assert.equal(planPhotoLesson('Впишите слово: I ___ at home.','B2').kind,'grammar');
  assert.equal(planPhotoLesson('A: Nice to meet you.\nB: I am pleased to meet you too.','A1').kind,'dialogue');
  const menu=planPhotoLesson('• Iced coffee\n• Fresh bread\n• Cakes made to order','A2');
  assert.equal(menu.kind,'vocabulary');assert.deepEqual(menu.sourceTerms,['Iced coffee','Fresh bread','Cakes made to order']);
  assert.equal(menu.readability.band,'list');assert.equal(menu.readability.passages,0);
  assert.equal(planPhotoLesson('Прочитайте небольшой текст и определите тему.','B1').readability.band,'insufficient');
  assert.throws(()=>planPhotoLesson('cat','A1'),e=>e.status===400);
  assert.throws(()=>planPhotoLesson('a word '.repeat(4000)),e=>e.status===400);
});
test('complete candidate passes publishing and recovers a usable token inventory without changing the answer',()=>{
  const good=candidate();good.items[3].options=['wrong','tokens'];good.items[0].options.push('at a school');
  const result=checkPhotoLesson(good,source,plan);assert.deepEqual(result.issues,[]);assert.deepEqual(result.repairs,['duplicate-options','order-tokens']);
  assert.equal(result.items[3].answer,good.items[3].answer);assert.deepEqual(result.items[3].options.slice().sort(),good.items[3].answer.split(' ').sort());
  assert.equal(result.items[1].answer,JSON.stringify(['библиотека','обед','брат']));
});
test('the confirmed one-line OCR and printed lines produce identical entries without splitting hyphenated food names',()=>{
  const inline=planPhotoLesson(printedMenu,'A2'),lines=planPhotoLesson(printedTerms.map(term=>'• '+term).join('\n'),'A2');
  assert.deepEqual(inline,lines);assert.deepEqual(inline.sourceTerms,printedTerms);
  assert.equal(inline.kind,'vocabulary');assert.equal(inline.readability.band,'list');assert.equal(inline.readability.passages,0);
  assert.equal(planPhotoLesson('We baked home-style bread for the teachers. They really enjoyed it.', 'A2').kind,'reading');
  assert.deepEqual(planPhotoLesson('1. Iced coffee\n2. Green tea\n3. Apple juice','A2').sourceTerms,['Iced coffee','Green tea','Apple juice']);
  assert.equal(planPhotoLesson('- Pencil case\n- Ruler\n- Notebook','A2').kind,'vocabulary');
  assert.equal(planPhotoLesson('— Hello there\n— How are you\n— Very well thanks','A2').kind,'dialogue');
});
const passReview=({items})=>({checks:items.map(it=>({number:it.number,accept:true,reason:''}))});
const requestsFrom=(requests,items)=>({updates:requests.map(({number})=>({number,item:items[number-1]}))});
test('unmatched evidence, broken blanks and missing correct options send only the rejected cards to repair',async()=>{
  const bad=candidate();bad.items[0].sourceQuote='An invented fact';bad.items[2].context='No blank here';bad.items[4].options=['Sam','Alex','Bob'];
  assert.equal(checkPhotoLesson(bad,source,plan).issues.length,3);
  const reviews=[],patches=[];let calls=0;
  const output=await buildCheckedPhotoLesson({source,level:'A2',generate:async()=>{calls++;return bad;},repair:async payload=>{
    assert(!Object.hasOwn(payload,'previous'));assert(!Object.hasOwn(payload,'items'));
    for(const request of payload.requests){assert.equal(request.type,plan.formats[request.number-1]);assert(request.issues.length);assert.equal(request.previous,bad.items[request.number-1]);}
    patches.push(payload.requests.map(r=>r.number));return requestsFrom(payload.requests,candidate().items);
  },verify:async payload=>{reviews.push(payload.items.map(it=>it.number));return passReview(payload);}});
  assert.equal(calls,1);assert.deepEqual(patches,[[1,3,5]]);assert.deepEqual(reviews,[[2,4,6],[1,3,5]]);
  assert.equal(output.review.repairPasses,1);assert.equal(output.review.semanticChecks,6);
  let rejected=0;await assert.rejects(buildCheckedPhotoLesson({source,level:'A2',generate:async()=>bad,
    repair:async({requests})=>{rejected++;return requestsFrom(requests,bad.items);},verify:passReview}),e=>e.status===422);assert.equal(rejected,2);
});
test('a semantic contradiction triggers a single-card repair and preserves reviews and keys for all other positions',async()=>{
  const reviews=[],bad=candidate();bad.items[4].answer='Sam';
  const result=await buildCheckedPhotoLesson({source,level:'A2',generate:async()=>bad,repair:async({requests})=>{
    assert.deepEqual(requests.map(r=>r.number),[5]);assert.match(requests[0].issues[0],/contradicts/);
    return {updates:[{number:5,item:candidate().items[4]},{number:1,item:bad.items[4]}]};
  },verify:async payload=>{
    reviews.push(payload.items.map(it=>it.number));return {checks:payload.items.map(it=>({number:it.number,accept:it.number!==5||it.answer==='Ben',reason:'The key contradicts the spoken passage.'}))};
  }});
  assert.deepEqual(reviews,[[1,2,3,4,5,6],[5]]);assert.equal(result.items[4].answer,'Ben');assert.equal(result.items[0].answer,'At a library');
});
test('elementary menu cards have exact evidence, unambiguous original keys, and pass an independent review before use',async()=>{
  const reviews=[];
  const result=await buildCheckedPhotoLesson({source:printedMenu,level:'A2',glossary:fixtureGlossary,generate:()=>assert.fail('the confirmed list already supplies a complete candidate'),
    verify:payload=>{reviews.push(payload.items.map(it=>it.number));return passReview(payload);}});
  assert.deepEqual(reviews,[[1,2,3,4,5,6]]);assert.deepEqual(result.review.templateNumbers,[1,2,3,4,5,6]);
  assert.deepEqual(result.items.map(it=>it.type),['choice','match','gap','listening','order','choice']);
  assert(result.items.every(it=>printedMenu.includes(it.sourceQuote)&&gradeAnswer(it,it.answer)));
  const [choice,matching,gap,listening,order]=result.items;
  for(const closed of [choice,listening,result.items[5]])for(const other of closed.options.filter(o=>o!==closed.answer))assert.equal(gradeAnswer(closed,other),false);
  assert(matching.pairs.every(([term])=>matching.sourceQuote.includes(term)));
  assert.equal(gap.sourceQuote,'Iced coffee');assert.equal(gap.answer,'coffee');assert.equal(gradeAnswer(gap,'chocolate'),false);
  assert.match(listening.audioText,/iced chocolate/i);assert.equal(order.answer,'Cakes made to order');
  assert(!vocabularyCards(printedMenu,planPhotoLesson(printedMenu,'C1')).complete);
  assert(!vocabularyCards('• Take notes • Ask a question • Raise a hand',planPhotoLesson('• Take notes • Ask a question • Raise a hand','A1')).complete);
});
test('a template that fails semantic review also requires a reviewed correction, and repeated rejection keeps the draft unpublished',async()=>{
  const badNumber=4,rejected={number:badNumber,accept:false,reason:'The audio recording must uniquely identify the requested item.'};
  const reviews=[],generated=vocabularyCards(printedMenu,planPhotoLesson(printedMenu,'A2'),fixtureMeanings).cards;
  const repair=async({requests})=>{assert.deepEqual(requests.map(r=>r.number),[4]);return requestsFrom(requests,generated);};
  await assert.rejects(buildCheckedPhotoLesson({source:printedMenu,level:'A2',glossary:fixtureGlossary,generate:()=>assert.fail(),repair,verify:payload=>{
    reviews.push(payload.items.map(i=>i.number));return {checks:passReview(payload).checks.map(c=>c.number===badNumber?rejected:c)};
  }}),e=>e.status===422);
  assert.deepEqual(reviews,[[1,2,3,4,5,6],[4],[4]]);
});
test('closed-question distractors cannot be accepted and the listening script must be hidden until playback',()=>{
  const bad=candidate();bad.items[0].alternatives=['In a shop'];bad.items[4].alternatives=['Sam'];bad.items[4].prompt+=' '+bad.items[4].audioText;
  const checked=checkPhotoLesson(bad,source,plan);assert.deepEqual(checked.items[0].alternatives,[]);assert.deepEqual(checked.items[4].alternatives,[]);
  assert.equal(gradeAnswer(checked.items[0],'In a shop'),false);assert.equal(gradeAnswer(checked.items[4],'Sam'),false);
  assert.match(checked.issues.join('\n'),/Item 5:.*transcript/);
  const menuPlan=planPhotoLesson(printedMenu,'A2'),{cards}=vocabularyCards(printedMenu,menuPlan,fixtureMeanings);
  cards[2].alternatives=['croissants','eggs'];
  const menu=checkPhotoLesson({title:'Меню',items:cards},printedMenu,menuPlan);assert.deepEqual(menu.issues,[]);assert.deepEqual(menu.items[2].alternatives,[]);
});
test('a different classroom list uses exact dictionary entries, resolves polysemy, and sends only missing or ambiguous terms for clarification',async()=>{
  const source='• Pencil case • Ruler • Glue stick • Highlighter • Index card • Ring binder • Scientific calculator • Pair of scissors';
  const plan=planPhotoLesson(source,'A2');
  const singles={'pencil case':'пенал','glue stick':'клеящий карандаш','highlighter':'текстовыделитель','index card':'учётная карточка'};
  const rows=Object.entries(singles).map(([norm,t])=>({norm,senses:[{gloss:'a classroom object',translations:[t]}]}));
  rows.push({norm:'ruler',senses:[{gloss:'leader',translations:['правитель']},{gloss:'measuring instrument',translations:['линейка']}]});
  const lookup=async keys=>{assert.deepEqual(keys,plan.sourceTerms.map(t=>t.toLowerCase()));return rows;};
  const clarify=async({requests})=>{
    assert.deepEqual(requests.map(r=>r.term),['Ruler','Ring binder','Scientific calculator','Pair of scissors']);
    return {title:'Школьные принадлежности',meanings:[{number:2,sense:2,gloss:'линейка'},
      {number:6,sense:0,gloss:'папка на кольцах'},{number:7,sense:0,gloss:'научный калькулятор'},{number:8,sense:0,gloss:'ножницы'}]};
  };
  const glossary=await resolveVocabularyGlosses({source,level:'A2',plan},lookup,clarify);
  assert.deepEqual(glossary.counts,{terms:8,dictionary:5,generated:3,unresolved:0});
  const result=await buildCheckedPhotoLesson({source,level:'A2',glossary:()=>glossary,generate:()=>assert.fail('all six tasks have sufficient lexical evidence'),verify:passReview});
  assert.equal(result.title,'Школьные принадлежности');assert.equal(result.items.length,6);assert(result.items.every(it=>source.includes(it.sourceQuote)));
  assert(result.items.every(it=>gradeAnswer(it,it.answer)));assert.doesNotMatch(JSON.stringify(result.items),/кафе|посетитель|блюдо|продукт/iu);
  const unconfirmed=await resolveVocabularyGlosses({source,level:'A2',plan},lookup,async()=>({meanings:[{number:2,sense:1,gloss:'линейка'},{number:6,sense:0,gloss:''}]}));
  assert.equal(unconfirmed.counts.unresolved,4);assert(!unconfirmed.meanings.some(m=>m.term==='Ruler'));
  const raw=vocabularyCards(source,plan,[]).cards[3];assert.equal(raw.sourceQuote,raw.answer);assert.match(raw.audioText,/ruler/i);
});
test('a malformed review is retried against the same material without repaying for exercise generation',async()=>{
  let calls=0;
  const result=await buildCheckedPhotoLesson({source,level:'A2',generate:candidate,repair:()=>assert.fail('the cards were never rejected'),verify:payload=>{
    const verdicts=passReview(payload);if(!calls++)verdicts.checks.push({number:99,accept:true,reason:''});return verdicts;
  }});
  assert.equal(calls,2);assert.equal(result.review.semanticChecks,6);assert.deepEqual(result.review.modelRepairs,[]);
});
test('three single-word entries can support a complete lesson without invented facts about their topic',async()=>{
  const source='• spring • summer • winter',meanings=[{term:'spring',gloss:'весна'},{term:'summer',gloss:'лето'},{term:'winter',gloss:'зима'}];
  const result=await buildCheckedPhotoLesson({source,level:'A1',glossary:async()=>({meanings}),generate:()=>assert.fail(),verify:passReview});
  assert.equal(result.items.length,6);assert(result.items.every(it=>source.includes(it.sourceQuote)&&gradeAnswer(it,it.answer)));
  assert.equal(result.items[4].answer,'Please spell winter.');assert.equal(result.items[2].answer,'spring');
});
