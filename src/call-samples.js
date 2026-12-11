const rate=16000;
function wavUri(frames){
  const count=frames.reduce((n,f)=>n+f.samples.length,0);
  if(count<rate*.25||count>rate*10)return null;
  const bytes=new Uint8Array(44+count*2),view=new DataView(bytes.buffer);
  function tag(at,s){for(let i=0;i<s.length;i++)bytes[at+i]=s.charCodeAt(i);}
  tag(0,'RIFF');view.setUint32(4,bytes.length-8,true);tag(8,'WAVE');tag(12,'fmt ');view.setUint32(16,16,true);
  view.setUint16(20,1,true);view.setUint16(22,1,true);view.setUint32(24,rate,true);view.setUint32(28,rate*2,true);
  view.setUint16(32,2,true);view.setUint16(34,16,true);tag(36,'data');view.setUint32(40,count*2,true);
  let at=44;for(const frame of frames)for(const y of frame.samples){const v=Math.min(1,Math.max(-1,y));view.setInt16(at,Math.round(v*(v<0?32768:32767)),true);at+=2;}
  let binary='';for(let i=0;i<bytes.length;i+=8192)binary+=String.fromCharCode(...bytes.subarray(i,i+8192));
  return 'data:audio/wav;base64,'+btoa(binary);
}
export function selectSpeechFrames(frames,at,duration,lastEnd=0) {
  if(!frames.length||duration>9700)return [];
  const volumes=frames.map(f=>f.rms).sort((a,b)=>a-b);
  const threshold=Math.max(.006,Math.min(.03,volumes[Math.floor(volumes.length*.2)]*2.7));
  const segments=[];let current;
  for(const frame of frames){
    if(frame.rms<threshold)continue;
    if(!current||frame.end-current.end>600){current={start:frame.end-40,end:frame.end};segments.push(current);}
    else current.end=frame.end;
  }
  const candidates=segments.filter(s=>s.end-s.start>=200&&s.end-s.start<=9600&&s.start>lastEnd-100&&
    s.end>=at-4300&&s.end<=at+1500&&(!duration||Math.abs(s.end-s.start-duration)<Math.max(1650,duration*.55)));
  candidates.sort((a,b)=>Math.abs(a.end-at)-Math.abs(b.end-at));
  const target=candidates[0];if(!target)return [];
  return frames.filter(f=>f.end>=target.start-120&&f.end<=target.end+180);
}
export function openTurnCapture() {
  const Audio=window.AudioContext||window.webkitAudioContext;
  if(!Audio||!window.AudioWorkletNode)return null;
  let ctx;try{ctx=new Audio();void ctx.resume().catch(()=>{});}catch{return null;}
  let source,node,silent,ended=false,lastEnd=0;const frames=[];
  return {
    async attach(stream){
      try{
        await ctx.audioWorklet.addModule('/call-pcm-worklet.js');if(ended)return;
        source=ctx.createMediaStreamSource(stream);node=new AudioWorkletNode(ctx,'speechy-call-pcm');
        silent=ctx.createGain();silent.gain.value=0;source.connect(node);node.connect(silent);silent.connect(ctx.destination);
        node.port.onmessage=({data})=>{
          if(ended||!data?.samples?.length)return;
          let power=0;for(const v of data.samples)power+=v*v;
          const end=performance.now()-Math.max(0,ctx.currentTime-data.end)*1000;
          frames.push({samples:data.samples,end,rms:Math.sqrt(power/data.samples.length)});
          while(frames.length>400)frames.shift();
        };
      }catch{this.close();}
    },
    take(at,duration){
      const selected=selectSpeechFrames(frames,at,duration,lastEnd);
      if(!selected.length)return null;const uri=wavUri(selected);
      if(uri)lastEnd=selected.at(-1).end;return uri;
    },
    close(){if(ended)return;ended=true;frames.length=0;source?.disconnect();node?.disconnect();silent?.disconnect();node?.port.close();if(ctx.state!=='closed')void ctx.close().catch(()=>{});}
  };
}
