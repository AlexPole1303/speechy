import test from 'node:test'
import assert from 'node:assert/strict'
import {makePractice,levels} from '../server/curriculum.js'
import {checkWritingForm} from '../server/writing-briefs.js'
import {reviewComposition} from '../server/ai.js'

test('all levels set short task goals and the basic reviewer accepts a complete A1 request',async()=>{
  for(const level of levels) for(const theme of ['study','work','travel']){
    const item=makePractice('writing',level,{date:'2026-12-10',length:5,theme}).items[0]
    assert.equal(item.type,'composition');assert(item.writingGoal.maxSentences<=2)
    assert(!/3[–-]5/.test(item.prompt));assert(item.context.length<290)
  }
  const item=makePractice('writing','A1',{date:'2026-12-10'}).items[0]
  assert.equal((await reviewComposition({level:'A1'},item,'Two tickets, please.',false)).correct,true)
  assert.equal((await reviewComposition({level:'A1'},item,'Два билета.',false)).correct,false)
  assert.equal(checkWritingForm("I'm here!",item.writingGoal).words,2)
})

test('old custom composition tasks keep their specified long-form rubric',async()=>{
  const item={type:'composition',prompt:'Write three sentences about the trip.'}
  assert.equal((await reviewComposition({level:'B1'},item,'We arrived at noon.',false)).correct,false)
  assert.equal((await reviewComposition({level:'B1'},item,'Our bus arrived at noon. We visited the gallery. Then we went home.',false)).correct,true)
})
