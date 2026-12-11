import React, { useEffect, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, Camera, Check, Crop, MediaImage, Page, Plus, ScanQrCode, Trash, Upload, Xmark } from 'iconoir-react';
import { api } from './api';
import { ErrorNote, Loading, uid } from './ClassroomCommon';
import {normalizeBox,normalizeSheet} from './worksheet-image';
import {Refresh,MagicWand} from 'iconoir-react';
import './worksheet-tools.css';

const REQUEST_BYTES = 3 * 1024 * 1024;
const clamp = (v, min=0, max=1) => Math.min(max,Math.max(min,v));
function fileData(file) {
  return new Promise((resolve,reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(new Error('Не удалось прочитать файл.'));
    reader.readAsDataURL(file.type!=='application/pdf'&&/\.pdf$/i.test(file.name||'')?new Blob([file],{type:'application/pdf'}):file);
  });
}
function loadImage(src) {
  return new Promise((resolve,reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Не удалось открыть изображение. Выберите JPG, PNG или WebP.'));
    img.src = src;
  });
}
function preparedImage(img, rect) {
  const size = [img.naturalWidth || img.width,img.naturalHeight || img.height];
  const box = rect || {x:0,y:0,w:1,h:1};
  const width = Math.max(1,Math.round(size[0] * box.w));
  const height = Math.max(1,Math.round(size[1] * box.h));
  const scale = Math.min(1,2050 / Math.max(width,height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1,Math.round(width*scale));
  canvas.height = Math.max(1,Math.round(height*scale));
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = 'white';
  ctx.fillRect(0,0,canvas.width,canvas.height);
  ctx.drawImage(img,size[0]*box.x,size[1]*box.y,width,height,0,0,canvas.width,canvas.height);
  for (const quality of [0.94,0.84,0.72,0.56]) {
    const image = canvas.toDataURL('image/jpeg',quality);
    if ((image.length-image.indexOf(',')-1)*0.75 <= REQUEST_BYTES) return image;
  }
  throw new Error('Область слишком большая. Выделите только нужное упражнение.');
}
async function pdfDocument(file) {
  const [pdfjs, worker] = await Promise.all([import('pdfjs-dist'),import('pdfjs-dist/build/pdf.worker.min.mjs?url')]);
  pdfjs.GlobalWorkerOptions.workerSrc = worker.default;
  return await pdfjs.getDocument({data: await file.arrayBuffer(),isEvalSupported:false}).promise;
}
async function renderPage(doc, num) {
  const page = await doc.getPage(num);
  const dimensions = page.getViewport({scale:1});
  const viewport = page.getViewport({scale: Math.min(3,2050 / Math.max(dimensions.width,dimensions.height))});
  const canvas = document.createElement('canvas');
  canvas.width = Math.ceil(viewport.width);
  canvas.height = Math.ceil(viewport.height);
  try {
    await page.render({canvasContext:canvas.getContext('2d'),canvas,viewport,background:'white'}).promise;
    return preparedImage(canvas);
  } finally { page.cleanup(); }
}
function CropView({src, editing, rect, marked=[],found=[],onToggle,onChange}) {
  const start = useRef(null);
  const point = event => {
    const b = event.currentTarget.getBoundingClientRect();
    return {x:clamp((event.clientX-b.left)/b.width),y:clamp((event.clientY-b.top)/b.height)};
  };
  const drag = event => {
    if (!editing || !start.current) return;
    const p = point(event), first = start.current;
    onChange({x:Math.min(p.x,first.x), y:Math.min(p.y,first.y),
      w:Math.abs(p.x-first.x), h:Math.abs(p.y-first.y)});
  };
  return <div className="cc-sheet-preview"><div className={'cc-crop-surface' + (editing ? ' cc-can-crop' : '')}
    onPointerDown={event => {
      if (!editing || event.button > 0) return;
      start.current = point(event);
      event.currentTarget.setPointerCapture(event.pointerId);
      onChange(null);
    }} onPointerMove={drag} onPointerUp={event => {drag(event); start.current=null;}}
    onPointerCancel={() => {start.current=null;}}>
    <img alt="Предпросмотр материала для распознавания" src={src} draggable="false"/>
    {marked.map((box,i)=><span key={i} className="cc-crop-box worksheet-mark" style={boxStyle(box)}><b>{i+1}</b></span>)}
    {found.map((block,i)=>block.box&&<button type="button" className={'worksheet-found'+(block.selected?' picked':'')} key={block.id} style={boxStyle(block.box)} onClick={()=>onToggle(block.id)} aria-label={block.title} aria-pressed={block.selected}><b>{i+1}</b></button>)}
    {editing && rect && <span className="cc-crop-box" style={{left:`${rect.x*100}%`,top:`${rect.y*100}%`,width:`${rect.w*100}%`,height:`${rect.h*100}%`}}/>}
  </div></div>;
}
function boxStyle(b){return {left:b.x*100+'%',top:b.y*100+'%',width:b.w*100+'%',height:b.h*100+'%'};}
export function FileImport({onBlocks,quick=false,draftId}) {
  const inputRef = useRef(null);
  const cameraRef = useRef(null);
  const docRef = useRef(null);
  const sourceFiles=useRef(new WeakMap());
  const seq = useRef(0);
  const [asset,setAsset] = useState(null);
  const [mode,setMode] = useState('page');
  const [rect, setRect] = useState(null);
  const [marked,setMarked]=useState([]),[found,setFound]=useState([]),[queue,setQueue]=useState([]);
  const [busy,setBusy] = useState('');
  const [error,setError] = useState('');
  const [success,setSuccess] = useState('');
  useEffect(() => () => {
    seq.current++;
    docRef.current?.destroy().catch(() => {});
  }, []);
  const clear = () => {
    seq.current++;
    if (docRef.current) docRef.current.destroy().catch(() => {});
    docRef.current=null; setAsset(null);setBusy('');setError('');setSuccess('');setRect(null);setMarked([]);setFound([]);setQueue([]);
    if (inputRef.current) inputRef.current.value='';
    if (cameraRef.current) cameraRef.current.value='';
  };
  const choose = async file => {
    if (!file) return;
    clear();
    const ticket = seq.current;
    setBusy('Открываем материал…');
    try {
      if (file.size > 40 * 1024 * 1024) throw new Error('Файл больше 40 МБ. Выберите отдельную страницу или уменьшите размер.');
      const pdf = file.type==='application/pdf' || /\.pdf$/i.test(file.name);
      let src, pages=1;
      if (pdf) {
        const document = await pdfDocument(file);
        if (ticket !== seq.current) { await document.destroy(); return; }
        docRef.current = document;
        pages=document.numPages;
        src=await renderPage(document,1);
      } else {
        const url = URL.createObjectURL(file);
        try { src=preparedImage(await loadImage(url)); } finally { URL.revokeObjectURL(url); }
      }
      const original=src;
      if(!pdf)src=preparedImage(normalizeSheet(await loadImage(original)));
      if (ticket === seq.current) {setAsset({file,src,original,quarter:0,enhance:!pdf,page:1,pages,pdf});setMode('page');}
    } catch (e) {if (ticket===seq.current) setError(e.message || 'Не удалось открыть материал.');}
    finally {if (ticket===seq.current) setBusy('');}
  };
  async function chooseMany(list){const files=Array.from(list||[]);if(!files.length)return;
    if(files.length>8){setError('За один раз можно выбрать до 8 файлов.');return;}
    if(files.some(file=>file.size>40*1024*1024)){setError('Файл больше 40 МБ. Выберите отдельную страницу или уменьшите размер.');return;}
    await choose(files[0]);setQueue(files.slice(1));}
  async function adjust(quarter,enhance){if(!asset)return;const ticket=++seq.current;setBusy('Готовим страницу…');setError('');
    try{const img=await loadImage(asset.original);const src=preparedImage(normalizeSheet(img,{quarter,enhance}));
      if(ticket===seq.current){setAsset({...asset,quarter,enhance,src});setMarked([]);setFound([]);setRect(null);}}
    catch(e){if(ticket===seq.current)setError(e.message);}finally{if(ticket===seq.current)setBusy('');}}
  const turn = async page => {
    if (!asset || !docRef.current || page<1 || page>asset.pages) return;
    const ticket=++seq.current;
    setBusy('Открываем страницу…');setError('');setSuccess('');setRect(null);
    try {
      const src=await renderPage(docRef.current,page);
      if (ticket===seq.current) {setAsset({...asset,page,src,original:src,quarter:0,enhance:false});setMarked([]);setFound([]);}
    } catch(e) {if (ticket===seq.current) setError(e.message);}
    finally {if (ticket===seq.current) setBusy('');}
  };
  const areas=mode==='crop'?[...marked,...(normalizeBox(rect)?[rect]:[])]:[];
  const toggle=id=>setFound(blocks=>blocks.map(b=>b.id===id?{...b,selected:!b.selected}:b));
  function keepPage(file,preview,page){
    const pdf=file.type==='application/pdf'||/\.pdf$/i.test(file.name);
    const original=file.size<=REQUEST_BYTES&&(pdf||['image/png','image/jpeg','image/webp'].includes(file.type));
    const key=original?'file':page;
    let pages=sourceFiles.current.get(file);
    if(!pages){pages=new Map();sourceFiles.current.set(file,pages);}
    if(pages.has(key))return pages.get(key);
    const task=(async()=>{
      const body=original?await fileData(file):preview;
      const name=pdf&&!original?file.name+' · '+page:file.name;
      const {sourceId}=await api('lesson.source',{file:body,format:original&&pdf?'pdf':'image',name});
      return {sourceId,sourceName:name};
    })().catch(error=>{pages.delete(key);throw error;});
    pages.set(key,task);return task;
  }
  async function recognize(detect=false) {
    const ticket=++seq.current;setBusy(detect?'Ищем упражнения…':'Распознаём материал…');setError('');setSuccess('');
    try{
      const gathered=[];
      const extract=async(payload,box=null,file=asset.file,page=asset.page,preview=asset.original)=>{
        const [data,original]=await Promise.all([
          api('ai.extract',{...payload,draftId,originalName:file.name,...(quick?{purpose:'lesson'}:{})}),
          payload.pdf?null:keepPage(file,preview,page)
        ]);
        for(const b of data.blocks||[]){if(!b.text?.trim())continue;
          let bounds=normalizeBox(b.box);
          if(box)bounds=bounds?{x:box.x+bounds.x*box.w,y:box.y+bounds.y*box.h,w:bounds.w*box.w,h:bounds.h*box.h}:box;
          gathered.push({id:uid(),title:b.title||'Упражнение '+(gathered.length+1),text:b.text,uncertain:!!b.uncertain||b.confidence<.65,confidence:Number.isFinite(b.confidence)?Math.min(1,Math.max(0,b.confidence)):undefined,box:bounds,sourceId:original?.sourceId||data.sourceId,sourceName:original?.sourceName||file.name,page:payload.pdf?b.page||1:page,selected:true});}
      };
      if(!detect&&mode==='found'&&found.length){gathered.push(...found.filter(b=>b.selected));}
      else if(!detect&&mode==='pdf')await extract({pdf:await fileData(asset.file)});
      else if(!detect&&areas.length){const img=await loadImage(asset.src);for(const box of areas){if(ticket!==seq.current)return;await extract({image:preparedImage(img,box)},box);}}
      else await extract({image:asset.src});
      if(!detect)for(const [i,file] of queue.entries()){
        if(ticket!==seq.current)return;
        setBusy('Распознаём файл '+(i+2)+' / '+(queue.length+1)+'…');
        if(file.type==='application/pdf'||/\.pdf$/i.test(file.name)){if(file.size>REQUEST_BYTES)throw Error('Для большого PDF выберите отдельную страницу.');await extract({pdf:await fileData(file)},null,file,1);}
        else{const url=URL.createObjectURL(file);try{const img=await loadImage(url);await extract({image:preparedImage(normalizeSheet(img))},null,file,1,preparedImage(img));}finally{URL.revokeObjectURL(url);}}
      }
      if(ticket!==seq.current)return;
      if(!gathered.length)throw Error('Текст не найден. Выберите другую область или введите текст вручную.');
      if(detect){setFound(gathered);setMode('found');}
      else{onBlocks(gathered,quick?asset.src:undefined);setSuccess('Распознанные блоки добавлены ниже.');}
    }catch(e){if(ticket===seq.current)setError(e.message);}
    finally{if(ticket===seq.current)setBusy('');}
  }
  return <div className="cc-import-body">
    <input ref={inputRef} className="cc-visually-hidden" type="file" accept="image/jpeg,image/png,image/webp,image/avif,application/pdf,.pdf"
      aria-label="Фото или PDF" multiple onChange={event => chooseMany(event.target.files)}/>
    {quick && <input ref={cameraRef} className="cc-visually-hidden" type="file" accept="image/*" capture="environment"
      aria-label="Снять страницу на камеру" onChange={event=>choose(event.target.files?.[0])}/>}
    {quick && !asset && !busy && <button type="button" className="cc-btn cc-primary cc-photo-camera" onClick={()=>cameraRef.current?.click()}><Camera/>Сфотографировать страницу</button>}
    {!asset && !busy && <button type="button" className="cc-drop" onClick={()=>inputRef.current?.click()}
      onDragOver={event=>event.preventDefault()} onDrop={event=>{event.preventDefault();chooseMany(event.dataTransfer.files);}}>
      <span className="cc-drop-icon"><Upload/></span><strong>Выберите фото или PDF</strong>
      <small>JPG, PNG, WebP или PDF. Можно перетащить файл сюда.</small></button>}
    {asset && <><div className="cc-filebar"><span>{asset.pdf?<Page/>:<MediaImage/>}<strong>{asset.file.name}</strong></span>
      <button type="button" className="cc-icon-btn" onClick={clear} aria-label="Убрать файл"><Xmark/></button></div>
      <div className="cc-import-toolbar"><div className="cc-segments" aria-label="Область распознавания">
        <button type="button" aria-pressed={mode==='page'} disabled={!!busy} onClick={()=>setMode('page')}>{asset.pdf?'Страница':'Всё фото'}</button>
        <button type="button" aria-pressed={mode==='crop'} disabled={!!busy} onClick={()=>setMode('crop')}><Crop/>Область</button>
        {asset.pdf && asset.pages>1 && asset.file.size<=REQUEST_BYTES && <button type="button" aria-pressed={mode==='pdf'} disabled={!!busy} onClick={()=>setMode('pdf')}>Весь PDF</button>}
      </div>
      {asset.pdf && asset.pages>1 && mode!=='pdf' && <div className="cc-pager">
        <button type="button" className="cc-icon-btn" disabled={asset.page<=1 || !!busy} aria-label="Предыдущая страница" onClick={()=>turn(asset.page-1)}><ArrowLeft/></button>
        <span>{asset.page} / {asset.pages}</span><button type="button" className="cc-icon-btn" disabled={asset.page>=asset.pages || !!busy} aria-label="Следующая страница" onClick={()=>turn(asset.page+1)}><ArrowRight/></button></div>}</div>
      {queue.length>0&&<p className="cc-help">Ещё файлов в очереди · {queue.length}</p>}
      {mode!=='pdf'&&<div className="worksheet-toolbar"><button type="button" disabled={!!busy} onClick={()=>adjust(asset.quarter+1,asset.enhance)}><Refresh/>Повернуть</button><button type="button" disabled={!!busy} aria-pressed={asset.enhance} onClick={()=>adjust(asset.quarter,!asset.enhance)}><MagicWand/>Улучшить фото</button>
        <button type="button" disabled={!!busy} onClick={()=>recognize(true)}><ScanQrCode/>Найти упражнения</button></div>}
      <CropView src={asset.src} editing={mode==='crop' && !busy} rect={rect} onChange={setRect} marked={mode==='crop'?marked:[]} found={mode==='found'?found:[]} onToggle={toggle}/>
      {mode==='found'&&<div className="worksheet-choice">{found.map(b=><label key={b.id}><input type="checkbox" checked={b.selected} onChange={()=>toggle(b.id)}/>{b.title}</label>)}</div>}
      {mode==='crop' && <><p className="cc-help">Проведите по странице от одного угла нужной области к противоположному.</p>
        <details className="cc-detail"><summary>Задать границы в процентах</summary><div className="cc-four-fields">
          {[['x','Слева'],['y','Сверху'],['w','Ширина'],['h','Высота']].map(([key,label])=><label key={key} className="cc-field">{label}<input type="number" min={0} max={100}
            value={Math.round((rect?.[key] ?? (key==='w'||key==='h'?1:0))*100)}
            onChange={event=>{const box={x:0,y:0,w:1,h:1,...rect,[key]:clamp(Number(event.target.value)/100)};
              box.w=Math.min(box.w,1-box.x);box.h=Math.min(box.h,1-box.y);setRect(box);}}/></label>)}</div></details></>}
      {mode==='crop'&&<div className="worksheet-toolbar"><button type="button" disabled={!!busy||!normalizeBox(rect)||marked.length>=7} onClick={()=>{setMarked([...marked,rect]);setRect(null);}}><Plus/>Добавить рамку</button>
        {marked.length>0&&<button type="button" disabled={!!busy} onClick={()=>setMarked(marked.slice(0,-1))}><Trash/>Убрать последнюю</button>}</div>}
      {!busy && <button type="button" className="cc-btn cc-primary" disabled={mode==='crop'&&!areas.length || mode==='found'&&!found.some(b=>b.selected)} onClick={()=>recognize(false)}>
        <ScanQrCode/>{mode==='found'?'Взять выбранные':mode==='crop'?(areas.length>1?'Распознать области':'Распознать область'):mode==='pdf'?'Распознать документ':'Распознать текст'}</button>}</>}
    {busy && <Loading>{busy}</Loading>}{success && <p className="cc-inline-success" role="status"><Check/>{success}</p>}
    <ErrorNote>{error}</ErrorNote>
  </div>;
}
export default function ClassroomImport({draft, update, draftId}) {
  const [tab,setTab] = useState('file');
  const editBlock = (id, patch) => update(current=>({...current,blocks:current.blocks.map(block=>block.id===id?{...block,...patch}:block)}));
  return <div className="cc-stack">
    <section className="cc-panel"><div className="cc-panel-title"><div><h2>Исходный материал</h2>
      <p>Выберите фото, страницу PDF или вставьте текст.</p></div></div>
      <div className="cc-segments cc-wide-segments"><button type="button" aria-pressed={tab==='file'} onClick={()=>setTab('file')}><MediaImage/>Фото или PDF</button>
        <button type="button" aria-pressed={tab==='text'} onClick={()=>setTab('text')}><Page/>Вставить текст</button></div>
      <div hidden={tab!=='file'}><FileImport draftId={draftId} onBlocks={blocks=>update(current=>({...current,blocks:[...current.blocks,...blocks]}))}/></div>
      {tab==='text' && <label className="cc-field cc-section-gap">Текст или конспект<textarea rows="7" maxLength="40000" value={draft.source}
        placeholder="Текст урока или список выражений…" onChange={e=>{const source=e.target.value;update(c=>({...c,source}));}}/></label>}
    </section>
    {draft.blocks.length>0 && <section className="cc-panel"><div className="cc-panel-title"><div><h2>Распознанные блоки</h2>
      <p>Исправьте текст и отметьте блоки, которые войдут в генерацию.</p></div><span className="cc-pill">{draft.blocks.filter(b=>b.selected).length} / {draft.blocks.length}</span></div>
      <div className="cc-stack">{draft.blocks.map((block,i)=><div className="cc-block" key={block.id}>
        <div className="cc-block-header"><label className="cc-checkbox"><input type="checkbox" checked={block.selected} onChange={e=>editBlock(block.id,{selected:e.target.checked})}/>
          <strong>{block.title || `Блок ${i+1}`}</strong></label>
          <button type="button" className="cc-icon-btn" aria-label={`Удалить блок ${i+1}`} onClick={()=>update(c=>({...c,blocks:c.blocks.filter(b=>b.id!==block.id)}))}><Trash/></button></div>
        {block.uncertain && <span className="cc-warn-tag">Проверьте распознавание</span>}
        <textarea aria-label={`Текст блока ${i+1}`} rows={4} maxLength={18000} value={block.text} onChange={e=>editBlock(block.id,{text:e.target.value})}/></div>)}</div></section>}
  </div>;
}
