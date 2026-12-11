import test from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { digest, transaction } from '../server/db.js'
import { liveCallAction } from '../server/live-call.js'

test('hanging up before negotiation reaches the server cancels only that dial', {skip:!process.env.DATABASE_URL}, async t=>{
  const id=randomUUID()
  const user={id,role:'student',age:19,level:'A2',timezone:'UTC'}
  const canceled=randomUUID(),next=randomUUID()
  const offer={sdp:'v=0\r\nm=audio 9 UDP/TLS/RTP/SAVPF 111\r\n',selection:{topic:'free',goal:'fluency',level:'A2'}}
  const transport=t.mock.method(globalThis,'fetch',async()=>Response.json({transport:{sdp:offer.sdp},session:{id:'fixture-call'}}))
  const originalKey=process.env.OPENAI_API_KEY
  if(!originalKey)process.env.OPENAI_API_KEY='local-test'
  try {
    await transaction(sql=>sql`insert into accounts(id,username,name,role,age,level,password_hash,recovery_hash) values(${id},${'cancel_'+id.slice(0,12)},'Voice test','student',19,'A2','fixture','fixture')`)
    for(let i=0;i<2;i++)await liveCallAction('live.end',{callId:canceled,cancelPending:true,turns:[]},user)
    await assert.rejects(liveCallAction('live.start',{callId:canceled,...offer},user),{status:409})
    assert.equal(transport.mock.callCount(),0)
    assert.equal((await liveCallAction('live.start',{callId:next,...offer},user)).callId,next)
    assert.equal(transport.mock.callCount(),1)
    await liveCallAction('live.end',{callId:next,turns:[]},user)
    const [remaining]=await transaction(sql=>sql`select count(*)::int as open from live_calls where user_id=${id} and ended_at is null`)
    assert.equal(remaining.open,0)
  } finally {
    if(!originalKey)delete process.env.OPENAI_API_KEY
    await transaction(async sql=>{
      await sql`delete from accounts where id=${id}`
      await sql`delete from rate_buckets where bucket=${digest('voice-call:'+id+'|86400|'+Math.floor(Date.now()/86400000))}`
    })
  }
})
