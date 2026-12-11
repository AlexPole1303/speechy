import {prepareSpeechPlayback} from './api'
import {openTurnCapture} from './call-samples'
export function openMicrophone() {
  if (!window.RTCPeerConnection || !navigator.mediaDevices?.getUserMedia) throw new Error('В этом браузере голосовые звонки недоступны.')
  const playback=prepareSpeechPlayback()
  const resource={playback,capture:openTurnCapture(),stream:null,expired:false}
  resource.ready=navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true,noiseSuppression:true,autoGainControl:true},video:false}).then(stream=>{
    resource.stream=stream
    if(resource.expired) {stream.getTracks().forEach(track=>track.stop());throw new DOMException('Closed','AbortError')}
    void resource.capture?.attach(stream)
    return stream
  })
  resource.ready.catch(()=>{})
  return resource
}
export function disposeMicrophone(resource) {
  if(!resource)return
  resource.expired=true
  resource.capture?.close()
  resource.stream?.getTracks().forEach(track=>track.stop())
  resource.playback.player.pause()
  resource.playback.player.srcObject=null
}
// Legacy entry points navigate to setup. Microphone and autoplay are unlocked
// exclusively by the final dial gesture in the setup screen.
export function launchCall() { location.hash='/call' }
export function callTones(enabled) {
  const Audio=window.AudioContext||window.webkitAudioContext
  if(!enabled||!Audio)return {ring(){},connected(){},hangup(){},close(){}}
  let context
  try {context=new Audio();void context.resume().catch(()=>{})} catch {return {ring(){},connected(){},hangup(){},close(){}}}
  const playing=new Set();let timer=0,ended=false
  function tone(frequency,offset,length,loudness=.045) {
    if(context.state!=='running')return
    const osc=context.createOscillator(),gain=context.createGain(),at=context.currentTime+offset
    osc.type='sine';osc.frequency.value=frequency
    gain.gain.setValueAtTime(0,at);gain.gain.linearRampToValueAtTime(loudness,at+.025);gain.gain.setValueAtTime(loudness,at+length-.035);gain.gain.linearRampToValueAtTime(0,at+length)
    osc.connect(gain);gain.connect(context.destination);playing.add(osc)
    osc.onended=()=>{playing.delete(osc);osc.disconnect();gain.disconnect()}
    osc.start(at);osc.stop(at+length+.01)
  }
  function stop(){clearInterval(timer);timer=0;for(const osc of playing){try{osc.stop()}catch{}}}
  function close(){ended=true;stop();if(context.state!=='closed')void context.close().catch(()=>{})}
  return {
    ring(){stop();const pulse=()=>{if(!ended){tone(425,0,.32);tone(425,.48,.32)}};void context.resume().then(()=>{if(!ended&&timer)pulse()}).catch(()=>{});timer=setInterval(pulse,3000)},
    connected(){stop();if(!ended){tone(560,0,.1,.027);tone(720,.105,.12,.028)}},
    hangup(){stop();if(!ended){ended=true;tone(420,0,.12,.033);tone(310,.14,.16,.03);setTimeout(close,380)}},
    close
  }
}
