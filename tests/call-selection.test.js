import test from 'node:test'
import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {callGoals,callLevels,topicSeed,validCallSelection} from '../server/call-selection.js'
import {callInstructions,liveCallAction} from '../server/live-call.js'
import {digest,transaction} from '../server/db.js'
import {selectSpeechFrames} from '../src/call-samples.js'

test('legacy topics and dictionary links can prefill only the beginning of setup',()=>{
  assert.equal(topicSeed({topic:'Ordering food at a café'},'B1').topic,'food')
  assert.equal(topicSeed({free:'1'},'C1').topic,'free')
  assert.equal(topicSeed({topic:'My trip',goal:'grammar',level:'C2'},'B1').goal,'')
  assert.deepEqual(topicSeed({word:'receipt'},'A2'),{topic:'word',word:'receipt',customTopic:'',goal:'',level:'A2'})
  assert.deepEqual(topicSeed({word:'receipt',topic:'Using the word receipt'},'A2'),topicSeed({word:'receipt'},'A2'))
  assert.equal(topicSeed({word:'receipt',topic:'Returning a purchase'},'A2').customTopic,'Returning a purchase')
  for(const selection of [null,{}, {topic:'free',level:'A1'}, {topic:'unknown',level:'A1',goal:'fluency'},{topic:'word',level:'A2',goal:'grammar'}])
    assert.equal(validCallSelection(selection),null)
  for(const level of callLevels)for(const goal of callGoals){
    const config={topic:'study',level,goal:goal.id},directions=callInstructions(level,'en-GB',null,config)
    assert.match(directions,new RegExp('CEFR '+level));assert(directions.includes(goal.instruction));assert(directions.includes('choosing a class'))
  }
})
test('sampling excludes silence, a reused utterance, and speech exceeding the limit',()=>{
  const speech=Array.from({length:200},(_,i)=>({end:i*40,rms:i>=25&&i<61?.08:.0001,samples:new Float32Array(640)}))
  const clip=selectSpeechFrames(speech,2700,1400)
  assert(clip.length>30&&clip.length<55);assert.equal(selectSpeechFrames(speech,2700,1400,clip.at(-1).end).length,0)
  assert.equal(selectSpeechFrames(speech.map(f=>({...f,rms:0})),2700,1400).length,0)
  assert.equal(selectSpeechFrames(speech,2700,10500).length,0)
})
test('different configured dials isolate conversation, actual XP, and per-owner summaries',{skip:!process.env.DATABASE_URL},async t=>{
  const id=randomUUID(),other=randomUUID(),u={id,role:'student',level:'A2',age:21,timezone:'UTC'}
  const requests=[],sdp='v=0\r\nm=audio 9 UDP/TLS/RTP/SAVPF 111\r\n'
  t.mock.method(globalThis,'fetch',async(_,init)=>{requests.push(JSON.parse(init.body));return Response.json({session:{id:'qa-real-time-'+requests.length},transport:{sdp}})})
  const original=process.env.OPENAI_API_KEY;if(!original)process.env.OPENAI_API_KEY='local-test'
  try{
    await transaction(sql=>sql`insert into accounts(id,username,name,role,age,level,password_hash,recovery_hash) values(${id},${'wiz_'+id.slice(0,12)},'Call QA','student',21,'A2','fixture','fixture')`)
    await assert.rejects(liveCallAction('live.start',{callId:randomUUID(),sdp},u),{status:400});assert.equal(requests.length,0)
    const selections=[{topic:'travel',goal:'pronunciation',level:'B1'},{topic:'custom',customTopic:'How bridges are designed',goal:'grammar',level:'C1'}],ids=[]
    for(const [i,selection] of selections.entries()){
      const callId=randomUUID(),n=await liveCallAction('live.start',{callId,selection,sdp},u);ids.push(n.attemptId)
      assert.deepEqual(requests.at(-1).session.input,[]);assert(requests.at(-1).session.instructions.includes(callGoals.find(g=>g.id===selection.goal).instruction))
      if(i)assert(requests.at(-1).session.instructions.includes(selection.customTopic))
      const turnId=randomUUID(),turns=[{role:'user',text:i?'I work on bridges.':'I travel by train.',turnId},{role:'assistant',text:'Tell me more.'}]
      const ended=await liveCallAction('live.end',{callId,turns},u);assert(ended.xp>0);assert.deepEqual(ended.selection,selection);assert.equal(ended.learnerTurns[0].turnId,turnId)
      const repeated=await liveCallAction('live.end',{callId,turns},u);assert.equal(repeated.xp,ended.xp);assert.deepEqual(repeated.turns,ended.turns)
      await assert.rejects(liveCallAction('live.summary',{attemptId:n.attemptId},{...u,id:other}),{status:404})
    }
    assert.notEqual(ids[0],ids[1]);const history=await liveCallAction('live.history',{},u)
    assert.deepEqual(history.calls.map(c=>c.selection),[selections[1],selections[0]])
  }finally{if(!original)delete process.env.OPENAI_API_KEY
    await transaction(async sql=>{await sql`delete from accounts where id=${id}`;await sql`delete from rate_buckets where bucket=${digest('voice-call:'+id+'|86400|'+Math.floor(Date.now()/86400000))}`})
  }
})
