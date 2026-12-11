import assert from 'node:assert/strict'
import {mkdir,writeFile} from 'node:fs/promises'
import {webkit} from 'playwright'

const origin=process.env.SPEECHY_TEST_ORIGIN||'http://127.0.0.1:4331'
assert(['127.0.0.1','localhost','[::1]'].includes(new URL(origin).hostname),'Run with the local Vite server')
const browser=await webkit.launch()
try{
  const page=await browser.newPage()
  await page.goto(origin)
  const report=await page.evaluate(async()=>{
    const {makeListeningClip,mergeListeningClips}=await import('/src/listening-clip.js')
    const rate=8000,seconds=106,samples=rate*seconds,buffer=new ArrayBuffer(44+2*samples),view=new DataView(buffer)
    function tag(at,word){[...word].forEach((value,i)=>view.setUint8(at+i,value.charCodeAt(0)))}
    tag(0,'RIFF');view.setUint32(4,36+2*samples,true);tag(8,'WAVE');tag(12,'fmt ');view.setUint32(16,16,true)
    view.setUint16(20,1,true);view.setUint16(22,1,true);view.setUint32(24,rate,true);view.setUint32(28,rate*2,true)
    view.setUint16(32,2,true);view.setUint16(34,16,true);tag(36,'data');view.setUint32(40,2*samples,true)
    for(let i=0;i<samples;i++)view.setInt16(44+i*2,Math.round(1000*Math.sin(i*2*Math.PI*180/rate)),true)
    const clip=await makeListeningClip(buffer.slice(0),.5,105)
    const context=new OfflineAudioContext(1,1,16000),decoded=await context.decodeAudioData(await clip.arrayBuffer())
    let invalid=false;try{await makeListeningClip(buffer,104,101)}catch{invalid=true}
    const original={id:'a',audioUrl:'/api/media?id=original',listening:{start:.5,end:3}}
    const saved={items:[{...original,listening:{...original.listening,clipUrl:'prepared'}}],variants:{support:{items:[{...original,listening:{...original.listening,clipUrl:'prepared'}}]}}}
    const current={items:[{...original,listening:{...original.listening,end:2}}],variants:{support:{items:[{...original,listening:{...original.listening,transcript:'new teacher note'}}]}}}
    const merged=mergeListeningClips(current,saved)
    const preserved=!merged.items[0].listening.clipUrl&&merged.items[0].listening.end===2&&merged.variants.support.items[0].listening.clipUrl==='prepared'&&merged.variants.support.items[0].listening.transcript==='new teacher note'
    return {editorChangesPreserved:preserved,engine:'WebKit',inputSeconds:seconds,inputBytes:44+2*samples,requestedSeconds:104.5,decodedSeconds:decoded.duration,type:clip.type,bytes:clip.size,invalidRangeRejected:invalid}
  })
  assert.equal(report.type,'audio/mpeg');assert(report.bytes>0&&report.bytes<3*1024*1024);assert(Math.abs(report.decodedSeconds-104.5)<.2);assert(report.invalidRangeRejected);assert(report.editorChangesPreserved)
  await mkdir('test-results/listening-playback',{recursive:true})
  await writeFile('test-results/listening-playback/long-clip.json',JSON.stringify(report,null,2))
  console.log(JSON.stringify(report))
}finally{await browser.close()}
