import test from 'node:test';
import assert from 'node:assert/strict';
import {estimateTextReadability,textAdjustedDifficulty} from '../server/model-readability.js';
import {variantFamilies,baseRatings} from '../server/curriculum-variants.js';

test('JavaScript reproduces scores computed by the Python training pipeline',()=>{
  const examples=[
    ['I can buy a bus ticket at the shop near my home.',-3.5577861704],
    ['Although the proposed restrictions were initially controversial, the committee subsequently approved the implementation of a comprehensive regional development strategy.',3.4399025695],
    ['The train leaves at eight on Monday. We can meet at the station before it leaves.',-1.8112510093]
  ];
  for(const [text,expected] of examples)assert.ok(Math.abs(estimateTextReadability(text).score-expected)<1e-7);
  assert.equal(textAdjustedDifficulty({context:examples[0][0]},'reading',600),556);
  assert.equal(textAdjustedDifficulty({audioText:examples[1][0]},'listening',600),644);
  assert.equal(textAdjustedDifficulty({context:examples[1][0]},'writing',600),600);
  assert.equal(textAdjustedDifficulty({context:examples[0][0]},'reading',200),200);
});
test('Unsupported inputs defer to the authored item difficulty',()=>{
  for(const text of ['',null,'An apple.','Это инструкция ученику на родном языке перед началом урока.','word '.repeat(170)])assert.equal(estimateTextReadability(text),null);
  assert.equal(textAdjustedDifficulty({audioUrl:'/api/media?id=x'},'listening',720),720);
});
test('The candidate factory scores authentic English passages before adaptive selection',()=>{
  const fam=variantFamilies('B1').find(f=>f.skill==='reading');
  const item=fam.at(0),text=estimateTextReadability(item.context);
  assert.ok(text);assert.ok(Math.abs(text.adjustment)<=45);
  assert.equal(item.rating,item.difficulty);
  assert.ok(Math.abs(item.difficulty-baseRatings.B1)<200);
});
