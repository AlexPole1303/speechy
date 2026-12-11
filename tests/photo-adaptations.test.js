import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {photoAdaptations} from '../server/photo-adaptations.js';
import {assignmentForPractice,classroomAction,validForPublishing} from '../server/classroom.js';
import {gradeAnswer} from '../server/grading.js';
import {buildCheckedPhotoLesson} from '../server/photo-lesson.js';
import {practiceAction} from '../server/practice.js';
import {transaction,fail} from '../server/db.js';

const passage='The library opens before lunch. Ben returns the books after his morning class.';
const checked=[
  {id:'c',type:'choice',prompt:'Когда открывается библиотека?',context:passage,sourceQuote:'The library opens before lunch.',options:['Before lunch','After lunch','In the evening'],answer:'Before lunch',explanation:'В тексте сказано «before lunch».',hint:'Найдите время открытия.'},
  {id:'m',type:'match',prompt:'Соотнесите слова и значения.',sourceQuote:'The library opens before lunch.',pairs:[['library','библиотека'],['lunch','обед'],['class','занятие']],answer:'["библиотека","обед","занятие"]',hint:'Прочитайте слова.',explanation:'Library — библиотека, lunch — обед, class — занятие.'},
  {id:'g',type:'gap',prompt:'Вставьте форму глагола.',context:'The library ___ before lunch.',sourceQuote:'The library opens before lunch.',answer:'opens',alternatives:[],hint:'Проверьте форму глагола.',explanation:'После library нужна форма opens.'},
  {id:'o',type:'order',prompt:'Составьте предложение.',sourceQuote:'Ben returns the books after his morning class.',answer:'Ben returns the books after his morning class.',options:['books','Ben','the','returns','class.','morning','his','after'],explanation:'Ben returns the books after his morning class.'},
  {id:'l',type:'listening',prompt:'Кто возвращает книги?',sourceQuote:'Ben returns the books',audioText:'Ben returns the books after his morning class.',options:['Ben','Alice','Tom'],answer:'Ben',explanation:'В записи говорится о Бене.'},
  {id:'i',type:'listening',prompt:'Что посетитель хочет сделать?',sourceQuote:'Could I renew these books?',audioText:'Could I renew these books? I need them for another week.',options:['Keep the books for longer','Donate the books','Sell the books'],answer:'Keep the books for longer',explanation:'В записи звучит просьба о продлении.'},
];

function checkKeys(items) {
  for(const item of items) {
    assert.equal(gradeAnswer(item,item.answer),true,item.id);
    assert.equal(gradeAnswer(item,'an unrelated answer 987'),false,item.id);
    if(item.type==='match')assert.equal(gradeAnswer(item,JSON.stringify(item.pairs.map(p=>p[1]).toReversed())),false,item.id);
    if(item.type==='choice'||item.type==='listening'&&item.options?.length){
      assert.deepEqual(item.options.filter(v=>gradeAnswer(item,v)),[item.answer],item.id);
    }
    if(item.type==='order'){
      assert.ok(item.options.every(token=>item.answer.includes(token)));
      assert.equal(gradeAnswer(item,item.options),false,item.id);
    }
  }
}

test('produces two directly publishable grounded versions at all CEFR levels without mutating main',()=>{
  const original=structuredClone(checked),levels=['A1','A2','B1','B2','C1','C2'];
  for(const [index,level] of levels.entries()){
    const versions=photoAdaptations(checked,level,'Библиотека');
    assert.equal(versions.support.level,levels[Math.max(0,index-1)]);
    assert.equal(versions.challenge.level,levels[Math.min(5,index+1)]);
    assert.deepEqual(versions,photoAdaptations(checked,level,'Библиотека'));
    const ids=new Set(checked.map(it=>it.id));
    for(const kind of ['support','challenge']){
      const version=versions[kind];validForPublishing(version);checkKeys(version.items);
      assert.equal(version.items.length,checked.length);
      version.items.forEach((it,i)=>{assert.equal(it.sourceQuote,checked[i].sourceQuote);assert.ok(!ids.has(it.id));ids.add(it.id);});
    }
    assert.equal(versions.support.items[0].options.length,2);
    assert.ok(versions.support.items[3].options.length<checked[3].options.length);
    assert.ok(versions.challenge.items.filter(item=>item.type==='listening').length>checked.filter(item=>item.type==='listening').length);
    assert.equal(versions.challenge.items[1].type,'gap');
    assert.equal(versions.challenge.items.at(-1).answer,checked.at(-1).answer);
    assert.deepEqual(versions.challenge.items.at(-1).options,checked.at(-1).options);
  }
  assert.deepEqual(checked,original);
  const versions=photoAdaptations(checked,'A2','Библиотека');
  assert.match(versions.support.items[1].context,/class и занятие/);
  assert.equal(versions.support.items[2].answer,'opens');
  assert.equal(versions.challenge.items[0].audioText,passage);
  assert.equal(versions.challenge.items[0].context,'');
  assert.equal(versions.challenge.items[0].options.includes('Before lunch'),true);
  assert.match(versions.challenge.items[2].audioText,/library opens before lunch/);
  assert.equal(versions.challenge.items[2].context.replace('___',versions.challenge.items[2].answer),versions.challenge.items[2].audioText);
  assert.equal(gradeAnswer(versions.challenge.items.at(-1),'Extend the loan'),false);
});
test('uses an exact quoted expression even for an open semantic cue, preserves numerical and inferred closed questions',()=>{
  const dict={id:'color',type:'choice',sourceQuote:'Favourite colour',answer:'Favourite colour',prompt:'Выберите выражение.',options:['Favourite colour','First name','Address'],hint:'Смотрите на оба слова.',explanation:'В списке указано Favourite colour.'};
  const item=photoAdaptations([dict],'A1','Список').challenge.items[0];
  assert.equal(item.type,'listening');assert.equal(item.options,undefined);assert.equal(item.audioText,dict.sourceQuote);
  assert.equal(gradeAnswer(item,'favorite color'),true);assert.equal(gradeAnswer(item,'favourite color'),true);assert.equal(gradeAnswer(item,'favorite colour'),true);assert.equal(gradeAnswer(item,'loveliest shade'),false);
  const measured={...checked[4],audioText:'The train leaves at 10.',prompt:'Во сколько отходит поезд?',answer:'10',options:['9','10','11']};
  const read=photoAdaptations([measured],'C2','Время').challenge.items[0];
  assert.equal(read.type,'listening');assert.deepEqual(read.options,measured.options);
  const ambiguous={...checked[0],sourceQuote:'the library',context:'',answer:'A place to borrow books',options:['A place to borrow books','A theatre','A café']};
  const safe=photoAdaptations([ambiguous],'B2','Чтение').challenge.items[0];
  assert.equal(safe.type,'choice');assert.deepEqual(safe.options,ambiguous.options);
});
test('verified vocabulary-list cards adapt without inventing menus, prices, hours, or a fresh model request',async()=>{
  const entries=[['Ring binder','папка'],['Scientific calculator','научный калькулятор'],['Coloured pencils','цветные карандаши'],['Index card','учётная карточка'],['Ruler','линейка']];
  const source=entries.map(([term])=>'• '+term).join(' ');
  const certified=await buildCheckedPhotoLesson({source,level:'A2',glossary:async()=>({meanings:entries.map(([term,gloss])=>({term,gloss})),title:'Школьные предметы'}),
    generate:()=>assert.fail('complete authored source'),verify:async({items})=>({checks:items.map(item=>({number:item.number,accept:true,reason:''}))})});
  const variants=photoAdaptations(certified.items,'A2',certified.title);
  for(const version of Object.values(variants)){
    checkKeys(version.items);validForPublishing(version);assert.equal(version.items.length,6);
    assert.ok(version.items.every(it=>source.includes(it.sourceQuote)));
    assert.doesNotMatch(JSON.stringify(version.items),/£|\$|\brestaurant\b|\bcafé\b/iu);
  }
});

test('actual publication selects weak/strong versions for equal CEFR and scores both through the normal player API',{skip:!process.env.DATABASE_URL,timeout:60000},async()=>{
  const owners=[];
  async function person(role) {
    const [u]=await transaction(sql=>sql`insert into accounts(username,name,password_hash,recovery_hash,role,level,timezone)
      values(${'photoqa_'+randomUUID().replaceAll('-','')},'Test','','',${role},'A2','UTC') returning id,role,level,timezone`);
    owners.push(u.id);return u;
  }
  const action=(user,name,data)=>transaction(sql=>classroomAction(name,data,{user,sql,fail}));
  try{
    const teacher=await person('teacher'),pupils=[await person('student'),await person('student')];
    const {class:group}=await action(teacher,'class.create',{name:'Isolated photo lesson'});
    for(const pupil of pupils)await action(pupil,'class.join',{code:group.code});
    const variants=photoAdaptations(checked,'A2','Библиотека');
    const {lesson}=await action(teacher,'lesson.save',{title:'Библиотека',level:'A2',skill:'reading',items:checked,variants,blocks:[],source:passage});
    const {assignments}=await action(teacher,'assignment.publish',{lessonId:lesson.id,version:lesson.version,publishToken:randomUUID(),targets:[{classId:group.id}],showAnswers:true});
    const id=assignments[0].id;
    for(const [index,pupil] of pupils.entries()){
      const version=index?'challenge':'support', expected=variants[version];
      await transaction(sql=>sql`insert into skill_ratings(user_id,skill,rating,observations) values(${pupil.id},'reading',${index?900:200},2)`);
      const snapshot=await transaction(sql=>assignmentForPractice(sql,pupil,id));
      assert.equal(snapshot.adaptation,version);assert.equal(snapshot.level,expected.level);
      const {attempt}=await practiceAction('practice.start',{kind:'assignment',id},pupil);
      assert.equal(attempt.adaptation,version);assert.equal(attempt.items.length,checked.length);
      assert.ok(attempt.items.every(item=>!Object.hasOwn(item,'answer')&&!Object.hasOwn(item,'sourceQuote')));
      for(const [i,item] of expected.items.entries()){
        const wrong=i===index,answer=wrong?'an unrelated answer 987':item.answer;
        const feedback=await practiceAction('practice.answer',{id:attempt.id,index:i,answer},pupil);
        assert.equal(feedback.correct,!wrong,version+' '+i);assert.equal(feedback.expected,item.answer);
      }
      const result=await practiceAction('practice.finish',{id:attempt.id},pupil);
      assert.equal(result.correct,checked.length-1);assert.equal(result.total,checked.length);
    }
  } finally {if(owners.length)await transaction(sql=>sql`delete from accounts where id=any(${owners}::uuid[])`);}
});
