import test from 'node:test';
import assert from 'node:assert/strict';
import { levels, makePractice, curriculumItem, curriculumBankStats, gradeAnswer } from '../server/curriculum.js';
import { variantFamilies } from '../server/curriculum-variants.js';

test('every indexed variant has distinct content and a stable, internally consistent key', () => {
  const keys=new Set(), contents=new Set(), stats=curriculumBankStats();
  for(const level of levels) {
    let enumerated=0;
    for(const family of variantFamilies(level)) for(let i=0;i<family.count;i++) {
      const item=family.at(i);
      assert(!keys.has(item.id),item.id);keys.add(item.id);enumerated++;
      const signature=JSON.stringify([item.type,item.prompt,item.context,item.audioText,item.options,item.answer]);
      assert(!contents.has(signature),item.id);contents.add(signature);
      assert.deepEqual(curriculumItem(item.id),item);
      assert(item.difficulty>=200 && item.difficulty<=1200,item.id);
      if(item.type==='composition') continue;
      assert(gradeAnswer(item,item.answer),item.id);assert(!gradeAnswer(item,'___wrong___'),item.id);
      if(['choice','listening'].includes(item.type)) {
        assert(item.options.includes(item.answer),item.id);assert.equal(new Set(item.options).size,item.options.length,item.id);
        assert(item.options.length>=3,item.id);
      } else if(['bank','order'].includes(item.type)) {
        assert(item.options.length>=3,item.id);
        // The builder stores the intended order before the per-attempt presentation shuffle.
        assert(item.answer.startsWith(item.options[0]),item.id);
      }
    }
    assert.equal(enumerated,Object.values(stats[level].generated).reduce((a,b)=>a+b,0));
  }
});

test('skill rating changes difficulty, with neighbouring levels and both authored and generated tasks', () => {
  for(const level of levels) for(const skill of ['grammar','listening','reading','writing','puzzle']) {
    const averages=[100,1400].map(rating=>{
      let sum=0,count=0;
      for(let step=0;step<12;step++) {
        const {items}=makePractice(skill,level,{step,date:'2026-12-10',skillRatings:{[skill]:rating}});
        assert.equal(items.length,4);assert.equal(new Set(items.map(item=>item.id)).size,4);
        assert(items.some(item=>item.id.startsWith('v1.')));
        if(skill!=='writing')assert(items.some(item=>!item.id.startsWith('v1.')));
        for(const item of items) {
          const itemLevel=item.id.startsWith('v1.')?item.id.split('.')[1]:item.id.split('-')[0];
          assert(Math.abs(levels.indexOf(itemLevel)-levels.indexOf(level))<=1);
          sum+=item.difficulty;count++;
        }
      }
      return sum/count;
    });
    assert(averages[1]>averages[0]+75,level+'/'+skill);
  }
});

test('a generated mistake can be restored by ID and a corrected item yields to new material', () => {
  const settings={date:'2026-12-10',step:4};
  const first=makePractice('listening','B2',settings).items;
  const missed=first.find(item=>item.id.startsWith('v1.'));
  const history=first.map(item=>({itemId:item.id,correct:item.id!==missed.id}));
  assert.equal(makePractice('listening','B2',{...settings,history}).items[0].id,missed.id);
  assert(makePractice('review','B2',{...settings,history}).items.some(item=>item.id===missed.id));
  const corrected=[...history,{itemId:missed.id,correct:true}];
  const next=makePractice('listening','B2',{...settings,history:corrected}).items;
  assert(next.every(item=>!first.some(previous=>previous.id===item.id)));
});
