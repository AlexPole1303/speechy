import React, { useEffect, useRef, useState } from 'react';
import {LoadSignal} from './StatusPages'

const prefix = 'speechy-pair-v2.';
export function parsePair(text, challenge) {
  const match = /^speechy-pair-v2\.([A-Za-z0-9_-]{24})\.([A-Za-z0-9_-]{43})$/.exec(text || '');
  return match && match[1] === challenge ? match[2] : null;
}
export function PairImage({ challenge, proof }) {
  const [url, setUrl] = useState('');
  useEffect(() => {
    let live = true;
    import('qrcode-generator').then(({ default: make }) => {
      const qr = make(0, 'M'); qr.addData(prefix + challenge + '.' + proof); qr.make();
      if (live) setUrl(qr.createDataURL(6, 24));
    }).catch(() => { if (live) setUrl('error'); });
    return () => { live = false; };
  }, [challenge, proof]);
  if (url === 'error') return <p role="alert">Не удалось показать QR-код. Вставьте ссылку из Telegram.</p>;
  return url ? <img className="tg-qr" src={url} alt="QR-код для подтверждения на вашем втором устройстве"/> : <LoadSignal as="p" role="status">Готовим QR-код…</LoadSignal>;
}
async function readCode(canvas, source, decode) {
  const w = source.videoWidth || source.naturalWidth, h = source.videoHeight || source.naturalHeight;
  if (!w || !h) return null;
  const scale = Math.min(1, 900 / Math.max(w, h)); canvas.width = Math.round(w * scale); canvas.height = Math.round(h * scale);
  const ctx = canvas.getContext('2d', { willReadFrequently: true }); ctx.drawImage(source, 0, 0, canvas.width, canvas.height);
  const frame = ctx.getImageData(0, 0, canvas.width, canvas.height);
  return decode(frame.data, frame.width, frame.height, { inversionAttempts: 'dontInvert' })?.data;
}
export function PairScanner({ challenge, onRead }) {
  const video = useRef(null), onReadRef = useRef(onRead), upload = useRef(null), active = useRef(true);
  const [error, setError] = useState(''), [camera, setCamera] = useState(true); onReadRef.current = onRead;
  useEffect(() => {
    let live = true, timer, stream, reading = false; active.current = true;
    const stop = () => { clearTimeout(timer); if (stream) stream.getTracks().forEach(t => t.stop()); };
    const run = async () => {
      const {default: decode} = await import('jsqr');
      if (!live) return;
      if (!navigator.mediaDevices?.getUserMedia) throw new Error('В этом браузере камера недоступна. Выберите снимок QR-кода.');
      stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: 'environment' } } });
      if (!live || !video.current) { stop(); return; }
      video.current.srcObject = stream; await video.current.play(); const canvas = document.createElement('canvas');
      const scan = async () => {
        if (!live || reading || !video.current) return;
        let text; if (video.current.readyState >= 2) text = await readCode(canvas, video.current, decode);
        if (!live) return;
        if (text) {
          const proof = parsePair(text, challenge);
          if (proof) { reading = true; stop(); await onReadRef.current(proof); return; }
          setError('Это QR-код другого запроса. Откройте QR-код своей вкладки Speechy.');
        }
        timer = setTimeout(scan, 180);
      };
      await scan();
    };
    run().catch(error => { if (live) { stop(); setCamera(false); setError(error.name === 'NotAllowedError' ? 'Доступ к камере закрыт. Выберите снимок своего QR-кода.' : 'Камера недоступна. Выберите снимок своего QR-кода.'); } });
    return () => { live = false; active.current = false; stop(); };
  }, [challenge]);
  async function photo(event) {
    const file = event.target.files?.[0]; event.target.value = ''; if (!file) return;
    let url;
    try {
      if (file.size > 12_000_000) throw new Error('Выберите изображение размером до 12 МБ.');
      const {default: decode} = await import('jsqr'); url = URL.createObjectURL(file);
      const img = new Image(); img.src = url; await img.decode();
      const text = await readCode(document.createElement('canvas'), img, decode), proof = parsePair(text, challenge);
      if (!proof) throw new Error('Не удалось прочитать QR-код этого запроса. Попробуйте снова.');
      if (active.current) await onReadRef.current(proof);
    } catch (reason) { if (active.current) setError(reason.message || 'Не удалось прочитать изображение.'); }
    finally { if (url) URL.revokeObjectURL(url); }
  }
  return <section className="tg-scanner">{camera && <video ref={video} playsInline muted autoPlay aria-label="Сканер QR-кода"/>}
    {error && <p role="alert">{error}</p>}<input type="file" accept="image/*" ref={upload} hidden onChange={photo}/><button type="button" className="tg-secondary" onClick={() => upload.current?.click()}>Выбрать снимок QR-кода</button></section>;
}
