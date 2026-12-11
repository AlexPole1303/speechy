import test from 'node:test';
import assert from 'node:assert/strict';
import {selectLesson,observedSuggestion,confirmedSuggestion} from '../server/learning-recommendations.js';
import {acousticTip,evidenceTopics} from '../server/learning-review.js';
import {handbookChapter} from '../server/handbook-content.js';
import {attachControls,teacherControls} from '../server/teacher-plan.js';

const user={id:'recommendation-fixture',level:'A2'},day='2026-12-10';
const rating=skill=>[{skill,rating:208,observations:10}];
test('a recommended lesson uses complete gradable items and changes focus with measured performance',()=>{
  const listening=selectLesson({user,ratings:rating('listening'),day});
  const writing=selectLesson({user,ratings:rating('writing'),day});
  assert.equal(listening.chapter.skill,'listening');assert.equal(writing.chapter.skill,'writing');
  for(const plan of [listening,writing]){
    assert.equal(plan.reason,'skill');assert.equal(plan.items.length,5);assert.equal(new Set(plan.items.map(x=>x.id)).size,5);
    assert(plan.items.every(it=>it.prompt&&(it.answer||it.type==='composition'&&it.writingGoal)&&it.type!=='conversation'));assert(handbookChapter(plan.chapter.id));
  }
  assert.deepEqual(selectLesson({user,ratings:rating('listening'),day}).items,listening.items);
});
test('recent errors, completed lessons and first-time learners have different evidence',()=>{
  const starter=selectLesson({user,day});assert.equal(starter.reason,'start');
  const first=observedSuggestion('Yesterday I go to a museum.') ;
  const attempt={kind:'conversation',finished:true,id:'call',items:[],answers:[],review:{suggestions:[first]}};
  const repair=selectLesson({user,recent:[attempt],day});
  assert.equal(repair.reason,'error');assert.equal(repair.chapter.id,'hb-a2-past');
  const finished={id:'complete',finished:true,kind:'recommended',topic:repair.chapter.id,items:repair.items,answers:repair.items.map((it,index)=>({index,correct:true,itemId:it.id}))};
  const next=selectLesson({user,recent:[finished,attempt],day});
  assert.notDeepEqual(next.items.map(x=>x.id),repair.items.map(x=>x.id));
});
test('recommendations require an exact learner quote, a real topic, and a distinct recast',()=>{
  const phrase='Yesterday I go to the station.';
  const suggestion=observedSuggestion(phrase);
  assert.equal(suggestion.revision,'Yesterday I went');
  assert.equal(observedSuggestion('Yesterday I went to the station.'),null);
  assert.equal(observedSuggestion('How do you say “yesterday I go”?'),null);
  const learner=[{role:'user',text:'I went to the station.'},{role:'assistant',text:phrase}];
  assert.deepEqual(evidenceTopics(learner,[suggestion]),[]);
  assert.equal(confirmedSuggestion({...suggestion,id:'unpublished-x'},[phrase]),null);
  assert.equal(confirmedSuggestion({...suggestion,revision:suggestion.quote},[phrase]),null);
});
test('an acoustic correction requires a live word, two matching transcriptions and invariant lexical stress',()=>{
  const info={source:'audio_model',status:'heard',feature:'word_stress',quote:'a banana',word:'banana',heardSyllable:1};
  assert.equal(acousticTip(info,'I ate a banana','I ate a banana').expected,2);
  assert.equal(acousticTip({...info,heardSyllable:2},'a banana','a banana'),null);
  assert.equal(acousticTip(info,'a museum','a banana'),null);
  assert.equal(acousticTip({...info,source:'unavailable'},'a banana','a banana'),null);
  assert.equal(acousticTip({...info,quote:'a record',word:'record'},'a record','a record'),null);
});
test('teacher brief preserves requested count, constraints and learning objectives across variants',()=>{
  const c=teacherControls({count:12,level:'B1',difficulty:'harder',vocabulary:['platform','ticket','platform'],topic:'At a station'});
  const p=attachControls({formats:['choice','gap','order']},c);assert.equal(p.formats.length,12);assert.deepEqual(p.teaching.vocabulary,['platform','ticket']);
  assert.throws(()=>teacherControls({count:13}));assert.throws(()=>teacherControls({level:'Z1'}));
});

