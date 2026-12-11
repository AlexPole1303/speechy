import {api} from './api'

function wave(samples,rate){
  const bytes=new Uint8Array(44+samples.length*2),v=new DataView(bytes.buffer)
  function tag(at,text){for(let i=0;i<text.length;i++)bytes[at+i]=text.charCodeAt(i)}
  tag(0,'RIFF');v.setUint32(4,bytes.length-8,true);tag(8,'WAVE');tag(12,'fmt ');v.setUint32(16,16,true)
  v.setUint16(20,1,true);v.setUint16(22,1,true);v.setUint32(24,rate,true);v.setUint32(28,rate*2,true)
  v.setUint16(32,2,true);v.setUint16(34,16,true);tag(36,'data');v.setUint32(40,samples.length*2,true)
  for(let i=0;i<samples.length;i++)v.setInt16(44+i*2,samples[i],true)
  return new Blob([bytes],{type:'audio/wav'})
}
export async function makeListeningClip(buffer,start,end){
  const Offline=window.OfflineAudioContext||window.webkitOfflineAudioContext
  if(!Offline)throw new Error('В этом браузере нельзя нарезать запись. Сохраните фрагмент в другом браузере.')
  const context=new Offline(1,1,16000)
  let decoded;try{decoded=await context.decodeAudioData(buffer)}catch{throw new Error('Не удалось декодировать вложение. Попробуйте WAV или MP3.')}
  const finish=end==null?decoded.duration:Number(end),begin=Number(start||0)
  if(!Number.isFinite(begin)||!Number.isFinite(finish)||begin<0||finish<=begin||begin>=decoded.duration||finish>decoded.duration+.06)
    throw new Error('Проверьте начало и конец фрагмента по длительности вложения.')
  const first=Math.round(begin*decoded.sampleRate),last=Math.min(decoded.length,Math.round(finish*decoded.sampleRate))
  const channels=Array.from({length:decoded.numberOfChannels},(_,c)=>decoded.getChannelData(c))
  const samples=new Int16Array(last-first)
  for(let i=0;i<samples.length;i++){let sum=0;for(const c of channels)sum+=c[first+i];const v=Math.min(1,Math.max(-1,sum/channels.length));samples[i]=Math.round(v*(v<0?32768:32767))}
  const maxBytes=3*1024*1024
  if(44+samples.length*2<=maxBytes)return wave(samples,decoded.sampleRate)
  const {Mp3Encoder}=await import('@breezystack/lamejs'),duration=samples.length/decoded.sampleRate
  const kbps=[64,56,48,40,32,24,16,8].find(n=>n*1000*duration/8<maxBytes-24000)
  if(!kbps)throw new Error('Выберите более короткий фрагмент для загрузки.')
  const encoder=new Mp3Encoder(1,decoded.sampleRate,kbps),chunks=[]
  for(let i=0;i<samples.length;i+=1152){const part=encoder.encodeBuffer(samples.subarray(i,i+1152));if(part.length)chunks.push(part);if(i&&i%(1152*256)===0)await new Promise(r=>setTimeout(r,0))}
  chunks.push(encoder.flush());const result=new Blob(chunks,{type:'audio/mpeg'})
  if(result.size>maxBytes)throw new Error('Выберите более короткий фрагмент для загрузки.')
  return result
}
function asURI(blob){return new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(reader.result);reader.onerror=()=>reject(new Error('Не удалось прочитать фрагмент.'));reader.readAsDataURL(blob)})}
function signature(item){return [item.audioUrl,Number(item.listening?.start||0),item.listening?.end==null||item.listening.end===''?'':Number(item.listening.end)].join('|')}
async function withClips(lesson,prepare){
  async function prepareItems(items){
    const result=[]
    for(const item of items||[])result.push(await prepare(item))
    return result
  }
  const items=await prepareItems(lesson.items),variants={}
  for(const [key,variant] of Object.entries(lesson.variants||{}))variants[key]={...variant,items:await prepareItems(variant.items)}
  return {...lesson,items,variants}
}
export async function prepareListeningClips(lesson){
  const cache=new Map()
  return withClips(lesson,async item=>{
    const settings=item.listening
    if(item.type!=='listening'||!item.audioUrl||!settings||settings.clipUrl||!(Number(settings.start)>0||settings.end!=null&&settings.end!==''))return item
    const key=signature(item)
    if(!cache.has(key))cache.set(key,(async()=>{
      const res=await fetch(item.audioUrl,{credentials:'same-origin',cache:'no-store'});if(!res.ok)throw new Error('Не удалось загрузить исходную запись.')
      const clip=await makeListeningClip(await res.arrayBuffer(),settings.start,settings.end===''?null:settings.end)
      return (await api('media.upload',{audio:await asURI(clip)})).url
    })())
    return {...item,listening:{...settings,clipUrl:await cache.get(key)}}
  })
}
export function mergeListeningClips(current,saved){
  function merge(items,stored){
    const indexed=new Map((stored||[]).map(it=>[it.id,it]))
    return items.map(it=>{const match=indexed.get(it.id);return match?.listening?.clipUrl&&signature(it)===signature(match)?
      {...it,listening:{...it.listening,clipUrl:match.listening.clipUrl}}:it})
  }
  return {...current,items:merge(current.items,saved.items),variants:Object.fromEntries(Object.entries(current.variants||{}).map(([key,v])=>[key,{...v,items:merge(v.items,saved.variants?.[key]?.items)}]))}
}
