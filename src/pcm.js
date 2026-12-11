// Web Audio decodes the container supported by this browser and resamples to one common rate.
export async function speechPcm(blob,{preserveWhole=false}={}){
  const Offline=window.OfflineAudioContext||window.webkitOfflineAudioContext;
  if(!Offline)return blob;
  try{
    const rate=16000,context=new Offline(1,1,rate),audio=await context.decodeAudioData(await blob.arrayBuffer());
    if(preserveWhole && audio.length>rate*62)return blob;
    const count=Math.min(audio.length,rate*62);if(!count) return blob;
    const out=new ArrayBuffer(44+count*2),view=new DataView(out);
    function tag(at,word){for(let i=0;i<word.length;i++)view.setUint8(at+i,word.charCodeAt(i));}
    tag(0,'RIFF');view.setUint32(4,36+count*2,true);tag(8,'WAVE');tag(12,'fmt ');view.setUint32(16,16,true);view.setUint16(20,1,true);view.setUint16(22,1,true);view.setUint32(24,rate,true);view.setUint32(28,rate*2,true);view.setUint16(32,2,true);view.setUint16(34,16,true);tag(36,'data');view.setUint32(40,count*2,true);
    const channels=Array.from({length:audio.numberOfChannels},(_,c)=>audio.getChannelData(c));
    for(let i=0;i<count;i++){let mix=0;for(const ch of channels)mix+=ch[i];const sample=Math.max(-1,Math.min(1,mix/channels.length));view.setInt16(44+i*2,Math.round(sample*(sample<0?32768:32767)),true);}
    return new Blob([out],{type:'audio/wav'});
  }catch{return blob;}
}
