// PCM WAV arrives from Web Audio, or from a regular WAV upload. Other formats still support ASR.
export function monoPcm16k(buffer){
 if(buffer.length<44||buffer.toString('ascii',0,4)!=='RIFF'||buffer.toString('ascii',8,12)!=='WAVE')return null;
 let format,sourceChannels,sourceRate,bits,pcm;
 for(let offset=12;offset+8<=buffer.length;){
  const tag=buffer.toString('ascii',offset,offset+4),size=buffer.readUInt32LE(offset+4),from=offset+8;
  if(size>buffer.length-from)return null;
  if(tag==='fmt '&&size>=16){format=buffer.readUInt16LE(from);sourceChannels=buffer.readUInt16LE(from+2);sourceRate=buffer.readUInt32LE(from+4);bits=buffer.readUInt16LE(from+14);}
  else if(tag==='data')pcm=buffer.subarray(from,from+size);
  offset=from+size+(size%2);
 }
 if(!pcm||format!==1||bits!==16||sourceChannels<1||sourceChannels>8||sourceRate<8000||sourceRate>192000)return null;
 const stride=sourceChannels*2,frames=Math.floor(pcm.length/stride),ratio=sourceRate/16000;
 if(frames<1||frames/sourceRate>62)return null;
 const data=new Float32Array(Math.floor(frames/ratio));
 const averaged=(n)=>{let sum=0;for(let c=0;c<sourceChannels;c++)sum+=pcm.readInt16LE(n*stride+c*2);return sum/(sourceChannels*32768);};
 for(let i=0;i<data.length;i++){const pos=i*ratio,begin=Math.floor(pos),fraction=pos-begin;data[i]=averaged(begin)*(1-fraction)+averaged(Math.min(frames-1,begin+1))*fraction;}
 return data;
}
