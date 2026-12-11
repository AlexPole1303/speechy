import React, { useEffect, useRef, useState } from 'react';
import { Check, Eye, MagicWand, Sparks, Trash } from 'iconoir-react';
import { api } from './api';
import { ErrorNote, itemMechanic, LEVELS, Loading, Modal, TYPES, versionLevel, VERSIONS, words } from './ClassroomCommon';
import { tidyAI } from './ClassroomItems';

const alternatives=['support','challenge'];
const summaries={
  main:'Для ученика, чей уровень и результаты соответствуют уроку.',
  support:'Та же цель с более простыми формулировками, опорами и короткими шагами.',
  challenge:'Та же цель с более сложным контекстом и меньшим количеством подсказок.'
};
function selectedSource(draft) {
  return [draft.source?.trim(),...draft.blocks.filter(b=>b.selected && b.text.trim()).map(b=>b.title+'\n'+b.text)].filter(Boolean).join('\n\n');
}
function reference(items) {
  return items.map((item,i)=>[`${i+1}. ${item.prompt}`,item.context,item.topic,item.audioText!==item.answer?item.audioText:'',
    item.type==='match'?(item.pairs || []).map(p=>p.join(' → ')).join(', '):item.answer].filter(Boolean).join(' — ')).join('\n');
}
function itemsFromGeneration(data) {
  const valid=(data?.items || []).filter(item=>item && TYPES[item.type] && (item.prompt || item.topic));
  if(!valid.length)throw new Error('ИИ не вернул упражнения. Проверьте текст и повторите подготовку.');
  return valid.slice(0,100).map(tidyAI);
}
function GenerateVariants({draft,update,onSelect,onClose,onMaterial}) {
  const [mechanic,setMechanic]=useState(itemMechanic(draft.items[0]) || 'gap');
  const [working,setWorking]=useState(false),[stage,setStage]=useState({}),[error,setError]=useState('');
  const abort=useRef(null),active=useRef(true);
  useEffect(()=>{active.current=true;return()=>{active.current=false;abort.current?.abort();};},[]);
  const material=selectedSource(draft), source=material || reference(draft.items);
  const close=()=>{abort.current?.abort();onClose();};
  const generate=async()=>{
    if(working || !source.trim())return;
    if(source.length>15000){setError('Выберите меньше блоков материала. Для одного урока можно отправить до 15 000 знаков.');return;}
    setWorking(true);setError('');setStage({});
    const controller=new AbortController();abort.current=controller;
    const run=async(key,level,source,topic)=>{
      if(active.current)setStage(s=>({...s,[key]:'working'}));
      try {
        const response=await api('ai.generate',{source,level,mechanic,...(topic?{topic}:{}),...(key==='main'?{}:{adaptation:key})},{signal:controller.signal});
        const items=itemsFromGeneration(response);
        if(controller.signal.aborted)throw new DOMException('Отменено','AbortError');
        if(active.current){
          if(key==='main')update(c=>({...c,title:c.title.trim()?c.title:response.title || '',items:c.items.length?c.items:items}));
          else update(c=>({...c,variants:{...c.variants,[key]:{title:response.title || c.title,level,items}}}));
          setStage(s=>({...s,[key]:'done'}));
        }
        return items;
      } catch(e) {if(active.current && !controller.signal.aborted)setStage(s=>({...s,[key]:e.message || 'Ошибка подготовки.'}));throw e;}
    };
    try {
      let baseItems=draft.items;
      const topic=baseItems.find(item=>item.type==='conversation')?.topic;
      if(!baseItems.length)baseItems=await run('main',draft.level,source,topic);
      if(controller.signal.aborted)return;
      const remaining=15000-source.length;
      const extra=reference(baseItems);
      const note=remaining>140?'\n\nУпражнения основного уровня '+draft.level+' по этому материалу:\n'+extra:'';
      const anchored=source+note.slice(0,remaining);
      const requested=alternatives.filter(key=>!draft.variants?.[key]);
      const results=await Promise.allSettled(requested.map(key=>run(key,versionLevel(draft.level,key),anchored,topic)));
      if(!active.current || controller.signal.aborted)return;
      if(results.every(result=>result.status==='fulfilled')){
        onSelect(requested[0] || 'main');onClose();
      }else setError('Готовые варианты сохранены в редакторе. Можно повторить подготовку недостающего варианта.');
    }catch(e){if(active.current && !controller.signal.aborted)setError(e.message);}
    finally{if(active.current)setWorking(false);}
  };
  return <Modal title="Подготовить варианты по уровню" wide onClose={close}><div className="cc-stack">
    <p className="cc-help">Проверьте материал. ИИ сохранит тему и учебную цель, затем подготовит задания с поддержкой и задания повышенной сложности.</p>
    <div><label className="cc-field">Материал для адаптации<textarea rows={4} readOnly value={source} placeholder="Пока нет материала или упражнений."/></label>
      <button type="button" className="cc-link cc-section-gap" disabled={working} onClick={()=>{onClose();onMaterial();}}>Исправить исходный текст</button></div>
    <label className="cc-field">Формат новых упражнений<select value={mechanic} disabled={working} onChange={e=>setMechanic(e.target.value)}>
      {Object.entries(TYPES).map(([v,label])=><option key={v} value={v}>{label}</option>)}</select></label>
    <div className="cc-stage-list">{Object.entries(VERSIONS).map(([key,label])=>{
      const exists=key==='main'?draft.items.length>0:!!draft.variants?.[key];
      const status=stage[key];
      return <div key={key}><span><strong>{label}</strong> · {draft.variants?.[key]?.level || versionLevel(draft.level,key)}</span>
        <small>{status==='working'?'Готовим…':status==='done'||exists?'Готово':status || 'К подготовке'}</small></div>;
    })}</div>
    <ErrorNote>{error}</ErrorNote><div className="cc-actions"><button type="button" className="cc-btn cc-primary" disabled={working || !source.trim()} onClick={generate}>
      <MagicWand/>{working?'Готовим варианты…':'Подтвердить текст и создать'}</button>
      <button type="button" className="cc-btn cc-secondary" onClick={close}>{working?'Остановить':'Закрыть'}</button></div>
    </div></Modal>;
}
export default function ClassroomAdaptation({draft,update,version,onSelect,onPreview,onMaterial}) {
  const [generate,setGenerate]=useState(false),[deleting,setDeleting]=useState(false);
  const existing=draft.variants || {},selected=existing[version];
  const remove=()=>{
    update(c=>{const variants={...c.variants};delete variants[version];return {...c,variants};});
    onSelect('main');setDeleting(false);
  };
  return <section className="cc-panel cc-adapt-panel"><div className="cc-panel-title"><div><h2>Варианты по уровню</h2>
    <p>Ученик получит вариант по своему уровню и результатам в навыке урока.</p></div><span className="cc-mini-symbol"><Sparks/></span></div>
    <div className="cc-version-tabs" aria-label="Редактируемый вариант">{Object.entries(VERSIONS).map(([key,label])=>{
      const available=key==='main'||existing[key],items=key==='main'?draft.items:existing[key]?.items;
      return <button type="button" key={key} aria-pressed={version===key} className={available?'':'cc-version-pending'} onClick={()=>available?onSelect(key):setGenerate(true)}>
        <strong>{label}</strong><small>{available?(key==='main'?draft.level:existing[key].level)+' · '+words(items.length,'задание','задания','заданий'):'Подготовить'}</small></button>;
    })}</div>
    <p className="cc-version-explainer">{summaries[version]}</p>
    {selected && <div className="cc-form-grid cc-variant-fields"><label className="cc-field">Название варианта<input value={selected.title || ''} maxLength={150}
      onChange={e=>{const title=e.target.value;update(c=>({...c,variants:{...c.variants,[version]:{...c.variants[version],title}}}));}}/></label>
      <label className="cc-field">Уровень варианта<select value={selected.level} onChange={e=>{const level=e.target.value;update(c=>({...c,variants:{...c.variants,[version]:{...c.variants[version],level}}}));}}>
        {LEVELS.map(v=><option key={v}>{v}</option>)}</select></label></div>}
    <div className="cc-actions cc-section-gap">{alternatives.some(key=>!existing[key]) && <button type="button" className="cc-btn cc-secondary cc-btn-small" onClick={()=>setGenerate(true)}><MagicWand/>Подготовить варианты по уровню</button>}
      {selected && <><button type="button" className="cc-link" onClick={onPreview}><Eye/>Предпросмотр варианта</button>
        <button type="button" className="cc-link cc-danger" onClick={()=>setDeleting(true)}><Trash/>Удалить вариант</button></>}</div>
    {generate && <GenerateVariants draft={draft} update={update} onSelect={onSelect} onClose={()=>setGenerate(false)} onMaterial={onMaterial}/>}
    {deleting && <Modal title="Удалить вариант?" onClose={()=>setDeleting(false)}><div className="cc-stack"><p>Упражнения варианта «{VERSIONS[version]}» будут удалены из черновика.</p>
      <div className="cc-actions"><button type="button" className="cc-btn cc-primary" onClick={remove}>Удалить вариант</button>
        <button type="button" className="cc-btn cc-secondary" onClick={()=>setDeleting(false)}>Отмена</button></div></div></Modal>}
  </section>;
}
