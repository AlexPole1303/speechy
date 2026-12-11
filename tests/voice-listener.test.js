import test from 'node:test';
import assert from 'node:assert/strict';
import {asksAboutSpeech,confirmListening,conversationAudioContext,hearRecording,recordingSignal} from '../server/voice-listener.js';

const makeRaw = result => ({source:'audio_model',model:'test-audio',result:{speech:'yes',confidence:'high',...result}});
const accent='en-US';
const spoken='I ordered black tea today.';
const recording = duration => {
  const pcm=new Float32Array(Math.round(duration*16000));
  for(let i=0;i<pcm.length;i++)pcm[i]=.3*Math.sin(2*Math.PI*180*i/16000);
  return pcm;
};

test('a pause needs transcribed anchors on both sides and an independently measured internal gap',()=>{
  const pcm=new Float32Array(32000);
  pcm.set(recording(.45),1600);pcm.set(recording(.5),19200);
  const gates=recordingSignal(pcm);
  assert.ok(gates.longestPauseMs>=630 && gates.longestPauseMs<=690);
  const raw=makeRaw({quote:'ordered black tea',word:'ordered',feature:'pause_after'});
  const insight=confirmListening(raw,spoken,gates,accent);
  assert.equal(insight.status,'heard');assert.equal(insight.word,'ordered');assert.equal(insight.exampleAccent,accent);
  assert.equal(confirmListening(raw,'I asked for more tea.',gates,accent).status,'uncertain');
  assert.equal(confirmListening(raw,spoken,recordingSignal(recording(1)),accent).status,'uncertain');
  assert.equal(confirmListening(makeRaw({...raw.result,word:'tea'}),spoken,gates,accent).status,'uncertain');
  assert.equal(recordingSignal(new Float32Array(16000)).silent,true);
});

test('accepts anchored percepts without a score; unanchored, implausible and low confidence details are withheld',()=>{
  const row=details=>confirmListening(makeRaw(details),'many beautiful colors',{},'en-GB');
  const stress=row({quote:'beautiful colours',word:'beautiful',feature:'word_stress',detail:1});
  assert.equal(stress.heardSyllable,1);assert.equal(stress.scores,undefined);
  assert.equal(row({quote:'beautiful colours',word:'beautiful',feature:'word_stress',detail:8}).status,'uncertain');
  assert.equal(row({quote:'many beautiful',word:'many',feature:'segment',detail:'/m/'}).heardPhone,'m');
  assert.equal(row({quote:'many beautiful',word:'many',feature:'segment',detail:'Nationality'}).status,'uncertain');
  assert.equal(row({quote:'many beautiful',word:'many',feature:'prominence',confidence:'low'}).status,'uncertain');
  assert.equal(row({quote:'completely different words',word:'different',feature:'clear'}).status,'uncertain');
  assert.equal(conversationAudioContext(null),'');assert.equal(conversationAudioContext({status:'uncertain'}),'');
  assert.ok(conversationAudioContext(stress).includes('beautiful'));
});

test('the audio model receives blind audio; ASR runs concurrently and unsupported recordings remain transcribable',async t=>{
  const previous=process.env.OPENAI_API_KEY;
  process.env.OPENAI_API_KEY='local-mock';
  let request=null,startedASR=false,release;
  const waiting=new Promise(resolve=>{release=resolve;});
  t.mock.method(globalThis,'fetch',async(url,options)=>{
    assert.match(url,/\/chat\/completions$/);request=JSON.parse(options.body);await waiting;
    return Response.json({choices:[{message:{content:'JSON='+JSON.stringify({speech:'yes',confidence:'high',quote:'black tea',word:'tea',feature:'clear',detail:null})}}]});
  });
  const upload={mime:'audio/wav',body:Buffer.from('fixture')};
  try{
    const reply=await hearRecording('local',{upload,samples:recording(.8),level:'C1',accent,recognize:async()=>{
      assert.ok(request);assert.ok(!JSON.stringify(request).includes(spoken));startedASR=true;release();return spoken;
    }});
    assert.ok(startedASR);assert.equal(request.store,false);assert.deepEqual(request.modalities,['text']);
    assert.equal(request.messages[1].content[1].input_audio.format,'wav');assert.equal(reply.audioInsight.feature,'clear');
    assert.equal(JSON.stringify(request).includes('en-US'),true);
    request=null;const fallback=await hearRecording('local',{upload:{...upload,mime:'audio/webm'},samples:null,recognize:async()=>spoken});
    assert.equal(request,null);assert.equal(fallback.audioInsight.reason,'unsupported_format');assert.equal(fallback.transcript,spoken);
    await assert.rejects(hearRecording('quiet',{upload,samples:new Float32Array(16000),recognize:()=>assert.fail('silent recording reached ASR')}),{status:422});
    assert.equal(request,null);
  } finally {if(previous===undefined)delete process.env.OPENAI_API_KEY;else process.env.OPENAI_API_KEY=previous;}
});


test('ordinary speech stays conversational and questions about an earlier recording may use its grounded observation',async t=>{
  for (const text of ['How did I pronounce beautiful?', 'Как прозвучало моё ударение?', 'Did I say it correctly?']) assert.equal(asksAboutSpeech(text),true);
  assert.equal(asksAboutSpeech('I ordered black tea today.'),false);
  const original=process.env.OPENAI_API_KEY, requests=[];
  process.env.OPENAI_API_KEY='local-mock';
  t.mock.method(globalThis,'fetch',async(url,options)=>{
    requests.push(JSON.parse(options.body));
    return Response.json({status:'completed',output:[{content:[{type:'output_text',text:'Tea sounds good.'}]}]});
  });
  const insight={status:'heard',word:'beautiful',quote:'many beautiful colours',feature:'word_stress',heardSyllable:1};
  try {
    const {tutorReply}=await import('../server/ai.js');
    await tutorReply('A2','Free conversation',[],spoken,{free:true,audioInsight:insight,accent:'en-US'});
    assert.ok(!requests.at(-1).instructions.includes('many beautiful colours'));
    await tutorReply('B1','Free conversation',[{role:'user',text:'Many beautiful colours.',audioInsight:insight},{role:'assistant',text:'Yes!'}],'How did I pronounce beautiful?',{free:true});
    assert.ok(requests.at(-1).instructions.includes('many beautiful colours'));
    assert.ok(requests.at(-1).instructions.includes('earlier recording'));
    await tutorReply('B1','Free conversation',[],'How do I sound?',{free:true});
    assert.ok(requests.at(-1).instructions.includes('no reliable acoustic'));
  } finally {if(original===undefined)delete process.env.OPENAI_API_KEY;else process.env.OPENAI_API_KEY=original;}
});
