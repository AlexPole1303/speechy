import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { levels, curriculumThemes, curriculumEntries, curriculumBankStats, curriculumItem, makePractice, gradeAnswer } from '../server/curriculum.js';
import { caseItems } from '../server/curriculum-cases.js';
import { extraCaseItems } from '../server/curriculum-case-extensions.js';
import { topicWordItems, topicWordFacts } from '../server/curriculum-theme-words.js';
import { themePatterns, eligibility } from '../server/curriculum-theme-patterns.js';

test('bank totals match genuinely different learner activities and every objective key grades', () => {
  const ids=new Set(), signatures=new Set();
  const counts=curriculumBankStats();
  for(const level of levels) {
    let enumerated=0;
    for(const item of curriculumEntries(level)) {
      const signature=createHash('sha256').update(JSON.stringify([item.type,item.prompt,item.context,item.audioText,item.options,item.pairs,item.answer])).digest('hex');
      assert(!signatures.has(signature),item.id);signatures.add(signature);
      assert(!ids.has(item.id),item.id);ids.add(item.id);enumerated++;
      if(item.type!=='composition') assert(gradeAnswer(item,item.answer),item.id);
    }
    const records=counts[level];
    assert.equal(enumerated,[...Object.values(records.manual),...Object.values(records.generated)].reduce((a,b)=>a+b,0));
  }
  assert(ids.size>=46260);
});

test('each topic has separately authored listening, written material and authentic new lexical examples', () => {
  for(const level of levels) for(const {id:theme} of curriculumThemes) {
    const base=caseItems(level).filter(i=>i.theme===theme);
    const extra=extraCaseItems(level).filter(i=>i.theme===theme);
    const lexical=topicWordItems(level).filter(i=>i.theme===theme);
    assert.equal(base.length,6);
    assert.equal(extra.length,3);
    assert.equal(lexical.length,16);
    assert.equal(topicWordFacts(level,theme).length,5);
    const dictation=extra.find(i=>i.type==='listening');
    assert(!dictation.context && !dictation.options);
    assert(dictation.audioText.toLowerCase().includes(dictation.answer.toLowerCase()));
    assert.notEqual(base.find(i=>i.skill==='reading').context,base.find(i=>i.skill==='listening').audioText);
    assert(gradeAnswer(extra.find(i=>i.type==='multi'),extra.find(i=>i.type==='multi').answer));
    for(const item of [...base,...extra,...lexical]) assert.equal(curriculumItem(item.id).theme,theme);
  }
});

test('all levels, topics and supported lengths produce complete scoped lessons and avoid the first presented series', () => {
  for(const level of levels) for(const {id:theme} of curriculumThemes) {
    for(const kind of ['reading','listening','grammar','writing','puzzle','vocab','daily','review']) {
      for(const length of [5,10,15]) {
        const options={theme,length,step:0,date:'2026-12-10'};
        const first=makePractice(kind,level,options).items;
        const ids=first.map(item=>item.id);
        assert.equal(first.length,length,level+theme+kind);
        assert.equal(new Set(ids).size,length);
        assert(first.every(item=>item.theme===theme));
        if(length===15) {
          const second=makePractice(kind,level,{...options,step:1,recentIds:ids}).items;
          assert.equal(second.length,length);
          assert(second.every(item=>item.theme===theme && !ids.includes(item.id)),level+theme+kind);
          if(kind==='reading'||kind==='listening') {
            const families=new Set(first.map(i=>i.id.startsWith('v1.')?i.id.split('.')[2]:i.id));
            assert(families.size>=5,level+theme+kind);
          }
        }
      }
    }
  }
});

test('changing the actual rule while preserving both stated facts changes eligibility', () => {
  for(const level of ['B2','C1','C2']) for(const {id:theme} of curriculumThemes) {
    for(const rule of themePatterns[theme].rules) {
      for(const skill of ['reading','listening']) {
        const both=eligibility(level,skill,rule,0,0,1,0);
        const either=eligibility(level,skill,rule,1,0,1,0);
        assert.match(both.answer,/outside/);assert.match(either.answer,/meets/);
        assert.match(eligibility(level,skill,rule,0,1,0,1).answer,/second/);
        assert.match(eligibility(level,skill,rule,0,1,1,1).answer,/Neither/);
      }
    }
  }
});
