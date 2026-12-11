import { useEffect, useRef, useState } from 'react';
import { playAudio, speak } from './api';

export function usePracticeAudio() {
  const active = useRef(null);
  const [playing, setPlaying] = useState('');
  const [error, setError] = useState('');
  useEffect(() => () => {active.current?.abort(); active.current = null;}, []);
  function stop() {
    active.current?.abort();
    active.current = null;
    setPlaying('');
  }
  async function play(key, {text, url, slow = false,level,playback,onPlayer,onSystemStart}) {
    active.current?.abort();
    const controller = new AbortController();
    active.current = controller;
    setPlaying(key);
    setError('');
    try {
      let result;
      if (url) {
        try {
          await playback?.unlocked;
          await playAudio(playback?.player || new Audio(),url,controller.signal,slow ? .8 : 1,onPlayer);
          result = {source:'file'};
        }
        catch (failure) {
          if (!text || controller.signal.aborted) throw failure;
          result = await speak(text, {slow,level,playback,onPlayer,onSystemStart,signal:controller.signal});
        }
      } else result = await speak(text, {slow,level,playback,onPlayer,onSystemStart,signal:controller.signal});
      return result?.source === 'cancelled' || controller.signal.aborted ? null : result;
    } catch (failure) {
      if (!controller.signal.aborted) setError(failure.message || 'Не удалось воспроизвести звук.');
      return null;
    } finally {
      if (active.current === controller) {
        active.current = null;
        setPlaying('');
      }
    }
  }
  return {play, stop, playing, error};
}

const recorderMessage = {
  NotAllowedError: 'Доступ к микрофону закрыт. Разрешите его в настройках сайта или введите реплику.',
  SecurityError: 'Браузер заблокировал микрофон. Проверьте разрешение для этого сайта или введите реплику.',
  NotFoundError: 'Микрофон не найден. Подключите устройство или введите реплику.',
  NotReadableError: 'Не удалось открыть микрофон. Проверьте, не занят ли он другим приложением.',
};

function stopTracks(stream) {
  stream?.getTracks().forEach(track => track.stop());
}

const maxVoiceBytes = 3 * 1024 * 1024;

export function usePracticeRecorder({holdToTalk = false} = {}) {
  const device = useRef(null);
  const alive = useRef(false);
  const request = useRef(0);
  const running = useRef(false);
  const released = useRef(false);
  const [phase, setPhase] = useState('idle');
  const [seconds, setSeconds] = useState(0);
  const [recording, setRecording] = useState(null);
  const [error, setError] = useState('');
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
      request.current++;
      const current = device.current;
      if (current?.state === 'recording') current.stop();
      stopTracks(current?.stream);
    };
  }, []);
  useEffect(() => {
    if (!recording?.url) return;
    return () => URL.revokeObjectURL(recording.url);
  }, [recording]);
  useEffect(() => {
    if (phase !== 'recording') return;
    const start = Date.now();
    const timer = window.setInterval(() => {
      const value = Math.floor((Date.now() - start) / 1000);
      setSeconds(value);
      if (!holdToTalk && value >= 60 && device.current?.state === 'recording') device.current.stop();
    }, 250);
    return () => clearInterval(timer);
  }, [phase, holdToTalk]);
  function discard() {
    request.current++;
    running.current = false;
    const current = device.current;
    device.current = null;
    if (current?.state === 'recording') current.stop();
    stopTracks(current?.stream);
    setRecording(null);
    setError('');
    setPhase('idle');
    setSeconds(0);
  }
  async function start() {
    if (running.current) return;
    setError('');
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      setError('В этом браузере запись недоступна. Откройте сайт в браузере с поддержкой микрофона или введите реплику.');
      return;
    }
    running.current = true;
    released.current = false;
    const serial = ++request.current;
    let stream;
    setPhase('requesting');
    try {
      stream = await navigator.mediaDevices.getUserMedia({audio: {echoCancellation: true, noiseSuppression: true}});
      if (!alive.current || request.current !== serial) { stopTracks(stream); return; }
      const mimeType = ['audio/webm;codecs=opus', 'audio/mp4', 'audio/ogg;codecs=opus', 'audio/webm']
        .find(mime => MediaRecorder.isTypeSupported?.(mime));
      const recorder = new MediaRecorder(stream, mimeType ? {mimeType, audioBitsPerSecond: 48000} : undefined);
      const chunks = [];
      let bytes = 0;
      const current = () => alive.current && request.current === serial;
      device.current = recorder;
      recorder.ondataavailable = event => {
        if (!current() || !event.data.size) return;
        bytes += event.data.size;
        if (bytes > maxVoiceBytes) {
          discard();
          setError('Реплика слишком длинная. Разделите её на две части.');
          return;
        }
        chunks.push(event.data);
      };
      recorder.onerror = () => {
        stopTracks(stream);
        if (!current()) return;
        request.current++;
        running.current = false;
        device.current = null;
        setPhase('idle');
        setError('Микрофон прервал запись. Попробуйте ещё раз или введите реплику.');
      };
      recorder.onstop = () => {
        stopTracks(stream);
        if (!current()) return;
        device.current = null;
        running.current = false;
        if (holdToTalk && !released.current) {
          setPhase('idle');
          setError('Микрофон отключился. Удерживайте кнопку и повторите реплику.');
          return;
        }
        const type = (recorder.mimeType || chunks[0]?.type || 'audio/webm').split(';')[0];
        const blob = new Blob(chunks, {type});
        if (blob.size < 8) {
          setPhase('idle');
          setError('Запись оказалась пустой. Попробуйте ещё раз.');
          return;
        }
        setRecording({blob, url: holdToTalk ? undefined : URL.createObjectURL(blob)});
        setPhase('ready');
      };
      if (holdToTalk) recorder.start(1000);
      else recorder.start();
      setSeconds(0);
      setPhase('recording');
    } catch (failure) {
      stopTracks(stream);
      if (!alive.current || request.current !== serial) return;
      running.current = false;
      device.current = null;
      setPhase('idle');
      setError(recorderMessage[failure.name] || 'Не удалось начать запись. Проверьте микрофон или введите реплику.');
    }
  }
  function stop() {
    if (device.current?.state === 'recording') {
      released.current = true;
      setPhase('processing');
      device.current.stop();
    } else if (running.current && !device.current) discard();
  }
  return {start, stop, discard, phase, seconds, recording, error};
}

export function voiceData(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(new Error('Не удалось прочитать запись. Запишите реплику ещё раз.'));
    reader.readAsDataURL(blob);
  });
}
