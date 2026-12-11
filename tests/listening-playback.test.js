import test from 'node:test'
import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {readFile} from 'node:fs/promises'
import {classroomAction} from '../server/classroom.js'
import {fail,transaction} from '../server/db.js'
import {playbackAction,playbackRange,protectedPlayback} from '../server/listening-playback.js'
import {practiceAction} from '../server/practice.js'
import {serveMedia,uploadMedia} from '../server/media.js'

test('byte ranges handle WebKit probes, suffixes, and unavailable ranges',()=>{
  assert.deepEqual(playbackRange(100,undefined),{start:0,end:99,partial:false})
  assert.deepEqual(playbackRange(100,'bytes=0-1'),{start:0,end:1,partial:true})
  assert.deepEqual(playbackRange(100,'bytes=-12'),{start:88,end:99,partial:true})
  assert.deepEqual(playbackRange(100,'bytes=98-'),{start:98,end:99,partial:true})
  for(const r of ['bytes=-','bytes=100-','bytes=80-79','bytes=-0','bytes=1-2,4-7','bytes=a-b'])assert.equal(playbackRange(100,r),null)
})

test('teacher publishes once, unsuccessful synthesis spends zero, overlapping requests share one synthesis and one play',{skip:!process.env.DATABASE_URL},async()=>{
  const teacher={id:randomUUID(),role:'teacher',level:'A2',timezone:'UTC'},learner={id:randomUUID(),role:'student',level:'A2',timezone:'UTC'}
  const ids=[teacher.id,learner.id]
  const act=(u,action,data)=>transaction(sql=>classroomAction(action,data,{sql,user:u,fail}))
  try{
    await transaction(async sql=>{
      for(const u of [teacher,learner])await sql`insert into accounts(id,username,name,role,level,password_hash,recovery_hash) values(${u.id},${'aud_'+u.id.slice(0,14)},'Audio QA',${u.role},'A2','fixture','fixture')`
    })
    const {class:group}=await act(teacher,'class.create',{name:'Audio QA'})
    await act(learner,'class.join',{code:group.code})
    const exercise={id:randomUUID(),type:'listening',prompt:'Which train?',audioText:'The train to Leeds.',answer:'Leeds',options:['York','Leeds'],explanation:'The train is going to Leeds.',listening:{limit:1,transcript:'Private transcript'}}
    await assert.rejects(act(teacher,'lesson.save',{title:'Limit',level:'A2',items:[{...exercise,listening:{limit:''}}]}),{status:400})
    const {lesson}=await act(teacher,'lesson.save',{title:'Listen for a destination',level:'A2',items:[exercise]})
    const {assignments:[assignment]}=await act(teacher,'assignment.publish',{lessonId:lesson.id,version:lesson.version,targets:[{classId:group.id,scope:'class'}],publishToken:randomUUID()})
    const {attempt}=await practiceAction('practice.start',{kind:'assignment',id:assignment.id},learner)
    assert.deepEqual(attempt.items[0].listening,{managed:true,limit:1})
    for(const k of ['audioText','audioUrl','answer','transcript'])assert(!Object.hasOwn(attempt.items[0],k))
    const play=(mode,data={},synth)=>playbackAction(learner,{id:attempt.id,index:0,mode,...data},synth)
    const requestId=randomUUID()
    await assert.rejects(play('open',{requestId},async()=>{throw new Error('test provider unavailable')}),/test provider unavailable/)
    assert.deepEqual(await play('status'),{limit:1,used:0,remaining:1,heard:false,active:null})

    let release,signal,providers=0
    const entered=new Promise(resolve=>{signal=resolve}),pause=new Promise(resolve=>{release=resolve})
    const wav=await readFile(new URL('../deliverables/English-A2.wav',import.meta.url))
    const synth=async(user,payload,options)=>{
      providers++;assert.equal(user.id,learner.id);assert.equal(payload.text,exercise.audioText);assert.equal(options.maxCharacters,4000)
      signal();await pause;return {audio:'data:audio/wav;base64,'+wav.toString('base64')}
    }
    const generating=play('open',{requestId},synth)
    await entered
    try{
      const concurrent=await play('open',{requestId:randomUUID()},synth)
      assert.equal(concurrent.preparing,true);assert.equal(concurrent.active,null);assert.equal(concurrent.used,0)
    }finally{release()}
    const state=await generating,playId=state.active.id
    assert.equal(providers,1);assert.equal(state.used,0)
    const [same,head]=await Promise.all([play('open',{requestId},synth),protectedPlayback(learner,playId,'HEAD')])
    assert.equal(same.active.id,playId);assert(head.body.equals(wav));assert.equal((await play('status')).used,0)
    await protectedPlayback(learner,playId,'GET','bytes=99999999-')
    assert.equal((await play('status')).remaining,1)
    await Promise.all(['bytes=0-1','bytes=30-','bytes=-20'].map(range=>protectedPlayback(learner,playId,'GET',range)))
    let stateAfter=await play('status');assert.equal(stateAfter.used,1);assert.equal(stateAfter.remaining,0)
    await play('progress',{playId,positionMs:700});await play('progress',{playId,positionMs:350})
    stateAfter=await play('open',{requestId},synth);assert.equal(stateAfter.active.positionMs,700);assert.equal(stateAfter.used,1)
    await Promise.all([play('finish',{playId,positionMs:2000}),play('finish',{playId,positionMs:2000})])
    await assert.rejects(protectedPlayback(learner,playId,'GET'),{status:410})
    await assert.rejects(play('open',{requestId:randomUUID()},synth),{status:409})
    assert.equal((await play('open',{requestId},synth)).active,null)
    assert.equal(providers,1)
    await practiceAction('practice.answer',{id:attempt.id,index:0,answer:exercise.answer},learner)
    const done=await practiceAction('practice.finish',{id:attempt.id},learner);assert.equal(done.correct,1)
  }finally{await transaction(sql=>sql`delete from accounts where id=any(${ids}::uuid[])`)}
})

test('an original assigned as an example opens for its teacher and for the class only after its release',{skip:!process.env.DATABASE_URL},async()=>{
  const teacher={id:randomUUID(),role:'teacher',level:'A2'},learner={id:randomUUID(),role:'student',level:'A2'}
  const act=(u,action,data)=>transaction(sql=>classroomAction(action,data,{sql,user:u,fail}))
  const ids=[teacher.id,learner.id]
  const read=(user,url)=>{
    let bytes
    const response={setHeader(){},end(data){bytes=data}}
    return serveMedia({method:'GET',url,headers:{}},response,user).then(()=>bytes)
  }
  try{
    await transaction(async sql=>{for(const u of [teacher,learner])await sql`insert into accounts(id,username,name,role,level,password_hash,recovery_hash) values(${u.id},${'aud_'+u.id.slice(0,14)},'Audio QA',${u.role},'A2','fixture','fixture')`})
    const {class:group}=await act(teacher,'class.create',{name:'Scheduled audio'})
    await act(learner,'class.join',{code:group.code})
    const wav=await readFile(new URL('../deliverables/English-A2.wav',import.meta.url))
    const {url}=await uploadMedia(teacher,{audio:'data:audio/wav;base64,'+wav.toString('base64')})
    const item={id:randomUUID(),type:'choice',presentation:'translation',prompt:'Choose the place.',audioText:'Station',audioUrl:url,options:['Station','School'],answer:'Station',explanation:'They meet at a station.'}
    const {lesson}=await act(teacher,'lesson.save',{title:'Example release',level:'A2',items:[item]})
    const {assignments:[assignment]}=await act(teacher,'assignment.publish',{lessonId:lesson.id,version:lesson.version,targets:[{classId:group.id,scope:'class'}],availableFrom:new Date(Date.now()+3600000).toISOString(),publishToken:randomUUID()})
    assert((await read(teacher,url)).equals(wav))
    await assert.rejects(read(learner,url),{status:404})
    await transaction(sql=>sql`update lesson_assignments set available_from=now()-interval '1 minute' where id=${assignment.id} and owner_id=${teacher.id}`)
    assert((await read(learner,url)).equals(wav))
  }finally{await transaction(sql=>sql`delete from accounts where id=any(${ids}::uuid[])`)}
})
