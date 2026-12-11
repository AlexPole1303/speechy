// Copies only the local microphone input, mixing available channels into 16 kHz mono frames.
class SpeechyCallPCM extends AudioWorkletProcessor {
  constructor(){super();this.frame=new Float32Array(640);this.index=0;this.phase=0;this.sum=0;this.count=0;}
  process(inputs){
    const channels=inputs[0];if(!channels?.length)return true;
    for(let i=0;i<channels[0].length;i++){
      let value=0;for(const channel of channels)value+=channel[i]||0;
      this.sum+=value/channels.length;this.count++;this.phase+=16000;
      if(this.phase<sampleRate)continue;
      this.phase-=sampleRate;this.frame[this.index++]=this.sum/this.count;this.sum=0;this.count=0;
      if(this.index===this.frame.length){
        this.port.postMessage({samples:this.frame,end:currentTime+i/sampleRate},[this.frame.buffer]);
        this.frame=new Float32Array(640);this.index=0;
      }
    }
    return true;
  }
}
registerProcessor('speechy-call-pcm',SpeechyCallPCM);
