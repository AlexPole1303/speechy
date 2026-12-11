import test from 'node:test';
import assert from 'node:assert/strict';
import {handbookChapter,handbookChapters,handbookLevels,handbookSkills,searchHandbook} from '../server/handbook-content.js';
import {makeHandbookPractice} from '../server/handbook-practice.js';
import {gradeAnswer} from '../server/grading.js';

const oldKeys=[
  ['routine','clock','signs','note','request'],['past','correction','directions','invitation','cafe'],
  ['conditions','sequence','reason','message','clarify'],['past-condition','reservation','evidence','tradeoff','negotiate'],
  ['inversion','concession','scope','summary','challenge'],['focus','implication','silence','synthesis','qualify']
];

test('the original thirty links and sixty response IDs remain addressable',()=>{
  handbookLevels.forEach((level,i)=>{
    const original=oldKeys[i].map(slug=>'hb-'+level.toLowerCase()+'-'+slug);
    assert.deepEqual(handbookChapters.filter(c=>c.level===level).slice(0,5).map(c=>c.id),original);
    for(const id of original) assert.deepEqual(makeHandbookPractice(id).items.map(i=>i.id),[id+'-practice-1',id+'-practice-2']);
  });
  assert.equal(handbookChapter('unknown'),null);
  assert.equal(makeHandbookPractice('__proto__'),null);
});

test('each level covers all teaching strands with standalone, differentiated lessons',()=>{
  assert.equal(handbookChapters.length,102);
  for(const key of ['id','title','goal'])assert.equal(new Set(handbookChapters.map(c=>c[key])).size,102,key);
  const inlineQuestions=new Set(),examples=new Set(),exercises=new Set();
  for(const level of handbookLevels){
    const chapters=handbookChapters.filter(chapter=>chapter.level===level);
    assert.equal(chapters.length,17);
    assert.deepEqual([...new Set(chapters.map(c=>c.skill))].sort(),Object.keys(handbookSkills).sort());
    for(const chapter of chapters){
      assert.match(chapter.id,/^hb-[abc][12]-[a-z-]+$/);
      assert.equal(chapter.paragraphs.length,2);
      assert(chapter.paragraphs.every(p=>p.length>37),chapter.id);
      assert.equal(chapter.examples.length,2);
      for(const [en,ru] of chapter.examples){assert.match(en,/[a-z]/i);assert.match(ru,/[а-яё]/i);assert(!examples.has(en),en);examples.add(en);}
      assert(chapter.aliases.length>=2 && chapter.mistake.example && chapter.mistake.explanation);
      assert(!inlineQuestions.has(chapter.check.question),chapter.id);inlineQuestions.add(chapter.check.question);
      assert.equal(new Set(chapter.check.options).size,chapter.check.options.length);assert.equal(chapter.check.options.length,3);
      assert(chapter.check.options[chapter.check.correct] && chapter.check.explanation);
      const lesson=makeHandbookPractice(chapter.id);
      assert.equal(lesson.level,level);assert.equal(lesson.title,chapter.title);assert.equal(lesson.items.length,chapter.practiceCount);
      for(const item of lesson.items){
        assert(item.prompt && item.explanation && item.skill===chapter.skill,chapter.id);
        assert.notEqual(item.prompt,chapter.check.question);
        const signature=JSON.stringify([item.type,item.prompt,item.context,item.audioText,item.options,item.pairs,item.topic]);
        assert(!exercises.has(signature),item.id);exercises.add(signature);
        assert(gradeAnswer(item,item.answer),item.id);assert(!gradeAnswer(item,'___wrong___'),item.id);
        for(const answer of item.alternatives||[])assert(gradeAnswer(item,answer),item.id);
        if(['choice','listening'].includes(item.type)){
          assert.equal(new Set(item.options).size,item.options.length);assert(item.options.includes(item.answer));
          for(const distractor of item.options.filter(o=>o!==item.answer))assert(!gradeAnswer(item,distractor),item.id);
        }
        if(item.type==='listening')assert(item.audioText && !item.context,item.id);
        if(item.type==='pronunciation')assert(item.focusWord && item.audioText===item.answer && item.audioText.toLowerCase().includes(item.focusWord.toLowerCase()),item.id);
        if(item.type==='order'){assert(gradeAnswer(item,JSON.stringify(item.options)),item.id);assert(!gradeAnswer(item,[...item.options].reverse()),item.id);}
        if(item.type==='match'){assert.equal(new Set(item.pairs.map(p=>p[1])).size,item.pairs.length);assert(!gradeAnswer(item,item.pairs.map(p=>p[1]).reverse()),item.id);}
        if(item.type==='conversation')assert(item.topic);
      }
    }
  }
  assert.equal(exercises.size,204);
});

test('catalogue search, distinct scoring snapshots and level/strand filters',()=>{
  assert.equal(searchHandbook().length,102);
  assert.equal(searchHandbook('  ',{level:'C2',skill:'grammar'}).length,4);
  for(const [query,id] of [['present continuous','hb-a1-now'],['how many','hb-a2-quantities'],['артиклями','hb-a1-articles'],['collocations','hb-b2-collocations'],['homophones','hb-c2-homophone-repair'],['производные слова','hb-b1-word-family-stress']])
    assert(searchHandbook(query).some(c=>c.id===id),query);
  assert.deepEqual(searchHandbook('абракадабра'),[]);
  const a=makeHandbookPractice('hb-a1-family'),b=makeHandbookPractice('hb-a1-family');
  a.items[1].pairs[0][1]='changed';assert.notEqual(a.items[1].pairs[0][1],b.items[1].pairs[0][1]);
  assert.deepEqual(makeHandbookPractice('hb-a1-family'),b);
});

test('all catalogue links open real saved attempts and all 198 objective answers advance their own exercise', {skip:!process.env.DATABASE_URL,timeout:12*60*1000},async()=>{
  const [{transaction},{practiceAction},{randomUUID}]=await Promise.all([import('../server/db.js'),import('../server/practice.js'),import('node:crypto')]);
  const users=await transaction(async sql=>{
    const accounts=[];
    for(const level of handbookLevels){
      const [learner]=await sql`insert into accounts(username,name,password_hash,recovery_hash,role,level,timezone)
        values(${'handbookqa_'+randomUUID().replaceAll('-','')},'Test','','','student',${level},'UTC') returning id,role,level,timezone`;
      accounts.push(learner);
    }
    return accounts;
  });
  async function completeLevel(user){
    let answered=0;
    for(const chapter of handbookChapters.filter(chapter=>chapter.level===user.level)){
      const params={kind:'handbook',id:chapter.id},expected=makeHandbookPractice(chapter.id);
      const {attempt}=await practiceAction('practice.start',params,user);
      assert.equal(attempt.level,chapter.level);assert.equal(attempt.title,chapter.title);
      assert.deepEqual(attempt.items.map(i=>i.id),expected.items.map(i=>i.id));
      for(const [index,item] of expected.items.entries()){
        const visible=attempt.items[index];
        assert(!Object.hasOwn(visible,'answer')&&!Object.hasOwn(visible,'explanation'),item.id);
        if(item.type==='conversation')continue;
        if(item.options)assert.deepEqual([...visible.options].sort(),[...item.options].sort());
        const result=await practiceAction('practice.answer',{id:attempt.id,index,answer:item.answer},user);
        assert.equal(result.correct,true,item.id);answered++;
      }
      const resumed=(await practiceAction('practice.start',{...params,attemptId:attempt.id},user)).attempt;
      assert.equal(resumed.position,expected.items.filter(i=>i.type!=='conversation').length);
      if(resumed.position===expected.items.length){
        const result=await practiceAction('practice.finish',{id:attempt.id},user);
        assert.equal(result.correct,2,chapter.id);
      }
    }
    return answered;
  }
  try{
    const runs=await Promise.allSettled(users.map(completeLevel));
    const failed=runs.find(run=>run.status==='rejected');
    if(failed)throw failed.reason;
    assert.equal(runs.reduce((total,run)=>total+run.value,0),198);
  }finally{await transaction(sql=>sql`delete from accounts where id=any(${users.map(user=>user.id)}::uuid[])`);}
});
