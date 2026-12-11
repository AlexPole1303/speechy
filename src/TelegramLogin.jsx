import React, {useCallback, useEffect, useRef, useState} from 'react';
import {LoadSignal} from './StatusPages'
import {Camera, CheckCircle, Clock, Copy, Laptop, Link as LinkIcon, NavArrowLeft, NavArrowRight, OpenNewWindow, PasteClipboard, QrCode, Telegram, Xmark} from 'iconoir-react';
import {api} from './api';
import {PairImage, PairScanner} from './TelegramPairing';
import {beginEntry, captureTelegramEntry, closeLocalEntry, dismissMini, enterMini, entryFor, finishDestination, flowHash, forgetReceipt, miniDismissed, miniLaunch, navigateHash, nextStep, receiptFromLink, rememberDestination, rememberOrigin, resumeInApp, returnHash, returnReceipt, returnStep, saveEntry, stepBack} from './telegram-navigation';
import './telegram.css';

export {captureTelegramEntry};
const steps=['open','wait','method','paste','qr','expired'];
const parents={wait:'open',method:'wait',paste:'method',qr:'method'};
function useMini() {
  const [mini,setMini]=useState(miniLaunch);
  useEffect(()=>{
    const ready=()=>setMini(miniLaunch());
    ready(); window.addEventListener('speechy-telegram-ready',ready);
    return ()=>window.removeEventListener('speechy-telegram-ready',ready);
  },[]);
  return mini;
}
function useLatest(value) {const ref=useRef(value);ref.current=value;return ref;}
export default function TelegramLogin({link=false}) {
  const intent=link?'link':'login', mini=useMini();
  const prior=entryFor(intent);
  const resume=prior?.opened && Date.parse(prior.expiresAt)>Date.now();
  const href=flowHash(intent,resume?(prior.confirmed?'method':'wait'):'open');
  useEffect(()=>{if(mini&&!link&&!miniDismissed()){rememberOrigin(intent);navigateHash(flowHash(intent,'open'),true);}},[mini,link,intent]);
  return <a className="tg-launcher" href={href} onClick={()=>{if(mini)dismissMini(false);rememberOrigin(intent);}}><Telegram aria-hidden="true"/>
    <span>{link?'Привязать Telegram':resume?'Продолжить вход через Telegram':'Войти через Telegram'}</span><NavArrowRight aria-hidden="true"/></a>;
}
function Frame({scene,title,intro,art,back,onCancel,children}) {
  const heading=useRef(null);
  useEffect(()=>{heading.current?.focus({preventScroll:true});},[scene]);
  return <main className="tg-flow" aria-labelledby="tg-title"><header className="tg-flow-bar">
    {back?<button type="button" className="tg-back" onClick={back}><NavArrowLeft aria-hidden="true"/>Назад</button>:<span/>}
    <span className="tg-brand" lang="en">speechy</span>
    {onCancel?<button type="button" className="tg-close" aria-label="Отмена" onClick={onCancel}><Xmark aria-hidden="true"/></button>:<span/>}
  </header><section key={scene} className="tg-flow-scene" data-step={scene}>
    <img className="tg-art" width="106" height="106" src={'/owls/'+art+'.webp'} alt=""/>
    <h1 id="tg-title" tabIndex="-1" ref={heading}>{title}</h1>{intro&&<p className="tg-intro">{intro}</p>}
    <div className="tg-content">{children}</div>
  </section></main>;
}
function Choice({Icon,label,detail,onClick}) {
  return <button type="button" className="tg-choice" onClick={onClick}><Icon aria-hidden="true"/><span><strong>{label}</strong><small>{detail}</small></span><NavArrowRight aria-hidden="true"/></button>;
}
function Device({entry}) {
  const local=new Date(entry.createdAt);
  return <div className="tg-device"><Laptop aria-hidden="true"/><span><small>Устройство запроса</small><strong>{entry.device}</strong></span>
    {Number.isFinite(+local)&&<time dateTime={local.toISOString()}>{local.toLocaleTimeString(document.documentElement.lang,{hour:'2-digit',minute:'2-digit'})}</time>}</div>;
}
function DownloadLink({entry,onOpen,repeat=false}) {
  return <a href={entry.url} className={repeat?'tg-secondary':'tg-primary'} target="_blank" rel="noopener noreferrer" onClick={onOpen}>
    <Telegram aria-hidden="true"/>{repeat?'Открыть Telegram ещё раз':'Открыть Telegram'}<OpenNewWindow aria-hidden="true"/></a>;
}
function Alert({error}) {return error?<p className="tg-error" role="alert">{error}</p>:null;}

export function TelegramFlow({intent='login',step='open',onSuccess,onCancel}) {
  // Separate component identity prevents restoring one intent's request into the other.
  return <OriginFlow key={intent} intent={intent} step={steps.includes(step)?step:'open'} onSuccess={onSuccess} onCancel={onCancel}/>;
}
function OriginFlow({intent,step,onSuccess,onCancel}) {
  const link=intent==='link',mini=useMini();
  const [entry,setEntry]=useState(()=>entryFor(intent)), [error,setError]=useState(''), [busy,setBusy]=useState(false);
  const [retry,setRetry]=useState(0),[qr,setQr]=useState(''),[value,setValue]=useState('');
  const latest=useLatest({entry,step,onSuccess,onCancel});
  const finishing=useRef(false), cancelling=useRef(false),input=useRef(null);
  const active=useRef(true);
  useEffect(()=>{active.current=true;return()=>{active.current=false;};},[]);
  function update(row) {saveEntry(intent,row);setEntry(row);latest.current.entry=row;}
  function go(to,replace=false) {const hash=flowHash(intent,to);if(replace)navigateHash(hash,true);else nextStep(hash);}
  useEffect(()=>{setError('');setValue('');setQr('');},[step]);
  const expire=useCallback(()=>{
    if(cancelling.current||finishing.current)return;
    closeLocalEntry(intent,latest.current.entry?.challenge);setEntry(null);setQr('');setError('');
    navigateHash(flowHash(intent,'expired'),true);
  },[intent,latest]);
  const finish=useCallback(async()=>{
    if(finishing.current||cancelling.current||!active.current)return;
    finishing.current=true;setBusy(true);
    const current=latest.current.entry;
    const target=finishDestination(current?.challenge,intent);
    try { if(latest.current.onSuccess)await latest.current.onSuccess(target);else resumeInApp(target);
      closeLocalEntry(intent,current?.challenge);
    } catch(e) {if(active.current)setError(e.message);finishing.current=false;}
    finally{if(active.current)setBusy(false);}
  },[intent,latest]);
  useEffect(()=>{
    let live=true;
    if(mini || step==='expired')return;
    if(entry){
      const remaining=Date.parse(entry.expiresAt)-Date.now();
      if(remaining<=0){expire();return;}
      const timer=setTimeout(expire,remaining);return()=>clearTimeout(timer);
    }
    if(step!=='open'){expire();return;}
    beginEntry(intent).then(result=>{
      if(cancelling.current){void api('telegram.cancel',{challenge:result.challenge}).catch(()=>{});return;}
      if(!live)return;
      rememberDestination(result,intent);
      const row={...result,opened:false,confirmed:false};saveEntry(intent,row);setEntry(row);
    }).catch(e=>{if(live)setError(e.message);});
    return()=>{live=false;};
  },[mini,intent,entry,step,retry,expire]);
  useEffect(()=>{
    if(!mini||link)return;
    let live=true;setBusy(true);
    enterMini('login').then(()=>{if(live)return finish();}).catch(e=>{if(live)setError(e.message);}).finally(()=>{if(live)setBusy(false);});
    return()=>{live=false;};
  },[mini,link,retry,finish]);
  const challenge=entry?.challenge, opened=entry?.opened;
  useEffect(()=>{
    if(mini || !challenge || !opened || step==='expired' || step==='open')return;
    let live=true,checking=false,timer;
    async function poll() {
      if(!live||document.hidden||checking||finishing.current||cancelling.current)return;
      clearTimeout(timer);checking=true;
      try{
        const r=await api('telegram.poll',{challenge});
        if(!live||finishing.current||cancelling.current)return;
        if(r.approved){await finish();return;}
        if((r.stage==='return'||r.stage==='session') && !latest.current.entry?.confirmed){
          const row={...latest.current.entry,confirmed:true};saveEntry(intent,row);latest.current.entry=row;setEntry(row);
          if(latest.current.step==='wait')nextStep(flowHash(intent,'method'));
        }
      }catch(e){if(!live)return;if(e.status===410){expire();return;}
        if(e.status===403||e.status===409){setError(e.message);return;}
      }finally{checking=false;}
      if(live)timer=setTimeout(poll,1600);
    }
    poll(); window.addEventListener('focus',poll);document.addEventListener('visibilitychange',poll);
    return()=>{live=false;clearTimeout(timer);window.removeEventListener('focus',poll);document.removeEventListener('visibilitychange',poll);};
  },[intent,challenge,opened,mini,step,finish,expire,latest,retry]);
  useEffect(()=>{
    if(step!=='qr'||!entry?.confirmed||!challenge)return;
    let live=true;
    api('telegram.pair',{challenge}).then(r=>{if(live)setQr(r.proof);}).catch(e=>{if(live){if(e.status===410)expire();else setError(e.message);}});
    return()=>{live=false;};
  },[step,challenge,entry?.confirmed,retry,expire]);
  async function cancel(){
    if(cancelling.current||finishing.current)return;
    cancelling.current=true;setBusy(true);setError('');
    try{
      if(mini&&!link)dismissMini();
      if(entry&&!mini){try{await api('telegram.cancel',{challenge:entry.challenge});}catch(e){if(![403,410].includes(e.status))throw e;}}
      closeLocalEntry(intent,entry?.challenge,true);
      if(latest.current.onCancel)latest.current.onCancel();else navigateHash(link?'#/account':'#/login',true);
    }catch(e){setError(e.message);cancelling.current=false;setBusy(false);}
  }
  function open(){
    if(!entry)return;
    update({...entry,opened:true});go('wait');
  }
  function restart(){setError('');setEntry(null);closeLocalEntry(intent,entry?.challenge,true);setRetry(v=>v+1);go('open',true);}
  function back(){if(parents[step])stepBack(flowHash(intent,parents[step]));else void cancel();}
  async function miniLink(){
    if(busy)return;setBusy(true);setError('');
    try{await enterMini('link');await finish();}catch(e){if(active.current)setError(e.message);}finally{if(active.current)setBusy(false);}
  }
  async function redeem(event){
    event.preventDefault();if(busy)return;
    const grant=receiptFromLink(value);
    if(!grant||grant.challenge!==challenge){setError('Вставьте ссылку, которую бот прислал для этого запроса.');input.current?.focus();return;}
    setBusy(true);setError('');
    try{const r=await api('telegram.return',grant);if(r.approved)await finish();else setError('Для этой ссылки откройте вкладку, в которой начали вход.');}
    catch(e){if(e.status===410)expire();else setError(e.message);}finally{if(active.current)setBusy(false);}
  }
  async function paste(){
    try {const text=await navigator.clipboard.readText();if(text)setValue(text);}catch{}
    input.current?.focus();
  }
  const retryAction=<button type="button" className="tg-secondary" onClick={()=>{setError('');setRetry(v=>v+1);}}>Попробовать ещё раз</button>;
  const backAction=<button type="button" className="tg-text" disabled={busy} onClick={cancel}>Отменить запрос</button>;
  const always={back,onCancel:cancel};
  if(mini)return <Frame {...always} scene="mini" art="welcome" title={link?'Привязать Telegram':'Вход через Telegram'}
    intro={link?'Этот Telegram станет способом входа в открытый профиль Speechy.':'Проверяем запуск из Telegram и открываем ваш профиль Speechy.'}>
    {link?<button className="tg-primary" disabled={busy} onClick={miniLink}><Telegram/>{busy?'Подтверждаем…':'Привязать к этому профилю'}</button>:!error&&<p className="tg-status" role="status">Входим через Telegram…</p>}
    <Alert error={error}/>{error&&!link&&retryAction}</Frame>;
  if(step==='expired')return <Frame {...always} scene="expired" art="detective" title="Время подтверждения истекло" intro="Начните новый запрос и подтвердите его в личном чате с ботом."><button type="button" className="tg-primary" onClick={restart}>Начать ещё раз</button></Frame>;
  if(step==='open')return <Frame {...always} scene="open" art="welcome" title={link?'Привязка Telegram':'Вход через Telegram'}
    intro={link?'Откройте личный чат с ботом и подтвердите привязку к вашему профилю Speechy.':'Откройте личный чат с ботом и подтвердите вход в Speechy для этого устройства.'}>
    {entry?<><Device entry={entry}/><DownloadLink entry={entry} onOpen={open}/></>:!error&&<LoadSignal as="p" className="tg-status" role="status">Готовим ссылку для Telegram…</LoadSignal>}
    <Alert error={error}/>{error&&!entry&&retryAction}</Frame>;
  if(step==='wait')return <Frame {...always} scene="wait" art="detective" title={entry?.confirmed?'Telegram подтвердил запрос':'Подтвердите запрос в Telegram'}
    intro={entry?.confirmed?'Выберите, как вернуться в эту вкладку Speechy.':'В сообщении бота проверьте устройство и время, затем нажмите кнопку подтверждения.'}>
    {entry&&<Device entry={entry}/>}{!entry?.confirmed&&<p className="tg-status" role="status"><Clock aria-hidden="true"/>Ждём подтверждения</p>}
    {entry&&!entry.confirmed&&<DownloadLink entry={entry} repeat/>}
    <button type="button" className={entry?.confirmed?'tg-primary':'tg-secondary'} onClick={()=>go('method')}>{entry?.confirmed?'Выбрать способ возврата':'У меня уже есть ссылка'}</button>
    <Alert error={error}/>{backAction}</Frame>;
  if(step==='method')return <Frame {...always} scene="method" art="laptop" title={link?'Завершите привязку':'Завершите вход'}
    intro="Если Telegram вернул вас в исходный браузер, профиль откроется автоматически. Для другого браузера выберите способ подтверждения.">
    <Choice Icon={LinkIcon} label="Вставить ссылку" detail="Скопируйте подтверждение из чата с ботом" onClick={()=>go('paste')}/>
    <Choice Icon={QrCode} label="Показать QR-код" detail="Отсканируйте его с устройства, где открыт Telegram" onClick={()=>go('qr')}/>
    <Alert error={error}/>{backAction}</Frame>;
  if(step==='paste')return <Frame {...always} scene="paste" art="laptop" title="Вставьте ссылку из Telegram" intro="Скопируйте ссылку с кнопки подтверждения в чате с ботом и вставьте её в это поле.">
    <form className="tg-paste-form" onSubmit={redeem}><label htmlFor="tg-proof-link">Ссылка подтверждения</label>
      <input id="tg-proof-link" ref={input} value={value} inputMode="url" autoComplete="off" autoCapitalize="none" spellCheck="false" placeholder="https://…" onChange={e=>{setValue(e.target.value);setError('');}}/>
      <button type="button" className="tg-inline" onClick={paste}><PasteClipboard/>Вставить из буфера</button>
      <Alert error={error}/><button type="submit" className="tg-primary" disabled={!value.trim()||busy}>{busy?'Подтверждаем…':link?'Подтвердить привязку':'Подтвердить вход'}</button>
    </form></Frame>;
  return <Frame {...always} scene="qr" art="laptop" title="QR-код для второго устройства"
    intro={entry?.confirmed?'На устройстве с Telegram откройте подтверждение из чата, выберите сканер и наведите камеру на этот код.':'Откройте ссылку подтверждения из чата с ботом на втором устройстве. После этого здесь появится QR-код.'}>
    {qr?<PairImage challenge={challenge} proof={qr}/>:!error&&<LoadSignal as="p" className="tg-status" role="status"><Clock aria-hidden="true"/>{entry?.confirmed?'Готовим QR-код…':'Ждём подтверждения'}</LoadSignal>}
    <Alert error={error}/>{error&&retryAction}<button type="button" className="tg-text" onClick={()=>stepBack(flowHash(intent,'method'))}>Выбрать другой способ</button></Frame>;
}

export function TelegramReturn() {
  const [step,setStep]=useState(returnStep), [grant]=useState(returnReceipt);
  const [result,setResult]=useState(null), [error,setError]=useState(''), [retry,setRetry]=useState(0);
  const [copied,setCopied]=useState(false),[manual,setManual]=useState(false),[processing,setProcessing]=useState(false);
  const manualRef=useRef(null),currentStep=useLatest(step);
  const [target]=useState(()=>finishDestination(grant?.challenge,'login'));
  useEffect(()=>{
    const update=()=>{setStep(returnStep());setError('');setManual(false);setCopied(false);};
    window.addEventListener('hashchange',update);return()=>window.removeEventListener('hashchange',update);
  },[]);
  const done=useRef(false),confirmedForTab=useRef(null);
  function expired(){forgetReceipt();navigateHash(returnHash('expired'),true);}
  useEffect(()=>{
    if(step==='expired'||step==='done'||!grant)return;
    if(result?.needsPair)return;
    let live=true,timer,checks=0;
    async function receive(out){
      if(!live||done.current)return;
      if(out.approved){done.current=true;forgetReceipt();resumeInApp(target);return;}
      if(out.stage==='session'){
        if(++checks>20){setError('Вернитесь во вкладку Speechy, в которой начали вход.');return;}
        timer=setTimeout(()=>api('telegram.poll',{challenge:grant.challenge}).then(receive).catch(onError),450);
        return;
      }
      if(out.needsPair){setResult(out);if(!['copy','scan','method'].includes(currentStep.current))navigateHash(returnHash('method'),true);}
    }
    function onError(e){if(!live)return;if(e.status===410)expired();else setError(e.message);}
    // One return request per mounted tab. Reload can repeat it safely on the server.
    if(!confirmedForTab.current) confirmedForTab.current=api('telegram.return',grant).catch(e=>{confirmedForTab.current=null;throw e;});
    confirmedForTab.current.then(receive).catch(onError);
    return()=>{live=false;clearTimeout(timer);};
  },[grant,target,retry,currentStep,result?.needsPair,step]);
  useEffect(()=>{
    if(!result?.expiresAt||step==='expired'||step==='done')return;
    const timer=setTimeout(expired,Math.max(0,Date.parse(result.expiresAt)-Date.now()));return()=>clearTimeout(timer);
  },[result?.expiresAt,step]);
  const href=grant?location.origin+'/?telegram_return=1#'+grant.challenge+'.'+grant.receipt:'';
  function close(){forgetReceipt();location.replace('/');}
  function back(){if(['copy','scan'].includes(step))stepBack(returnHash('method'));else close();}
  async function copy(){
    try{await navigator.clipboard.writeText(href);setCopied(true);}
    catch{setManual(true);requestAnimationFrame(()=>{manualRef.current?.focus();manualRef.current?.select();});}
  }
  async function accept(proof){
    if(processing)return;setProcessing(true);setError('');
    try{const response=await api('telegram.return',{...grant,pairProof:proof});
      if(response.paired){done.current=true;forgetReceipt();navigateHash(returnHash('done'),true);}
      else if(response.approved){done.current=true;forgetReceipt();resumeInApp(target);}
    }catch(e){if(e.status===410)expired();else setError(e.message);}finally{setProcessing(false);}
  }
  const base={back,onCancel:close};
  if(step==='done')return <Frame scene="return-done" art="win" title="Устройство подтверждено" intro="Вернитесь в исходную вкладку Speechy. Она откроет ваш профиль автоматически."><p className="tg-status"><CheckCircle aria-hidden="true"/>Запрос завершён</p></Frame>;
  if(step==='expired'||!grant)return <Frame scene="return-expired" art="detective" title={step==='expired'?'Время подтверждения истекло':'Откройте ссылку из Telegram'} intro="Вернитесь во вкладку Speechy, начните новый запрос и откройте ссылку из личного чата с ботом."><button type="button" className="tg-primary" onClick={close}>Открыть Speechy</button></Frame>;
  if(!result?.needsPair)return <Frame {...base} scene="return-check" art="welcome" title="Подтверждение в Telegram" intro="Проверяем ссылку и устройство, с которого начался запрос.">{error?<><Alert error={error}/><button type="button" className="tg-secondary" onClick={()=>{setError('');setRetry(v=>v+1);}}>Попробовать ещё раз</button></>:<LoadSignal as="p" className="tg-status" role="status">Проверяем подтверждение…</LoadSignal>}</Frame>;
  if(step==='copy')return <Frame {...base} scene="return-copy" art="laptop" title="Скопируйте ссылку" intro="Вернитесь в исходную вкладку Speechy, выберите «Вставить ссылку» и подтвердите вход.">
    <button className="tg-primary" type="button" onClick={copy}><Copy/>{copied?'Ссылка скопирована':'Скопировать подтверждение'}</button>
    {copied&&<p className="tg-status" role="status">Теперь откройте исходную вкладку Speechy.</p>}
    {manual&&<label className="tg-manual">Скопируйте ссылку вручную<input readOnly value={href} ref={manualRef} autoComplete="off" onFocus={e=>e.target.select()}/></label>}</Frame>;
  if(step==='scan')return <Frame {...base} scene="return-scan" art="detective" title="Отсканируйте QR-код" intro="Покажите QR-код в исходной вкладке Speechy и наведите на него камеру этого устройства.">
    {processing?<p className="tg-status" role="status">Подтверждаем…</p>:<PairScanner challenge={grant.challenge} onRead={accept}/>}<Alert error={error}/></Frame>;
  return <Frame {...base} scene="return-method" art="laptop" title="Вернитесь в исходный браузер" intro="Для завершения запроса подтвердите, что исходная вкладка Speechy открыта у вас.">
    <div className="tg-device"><Laptop aria-hidden="true"/><span><small>Устройство запроса</small><strong>{result.device}</strong></span></div>
    <Choice Icon={Copy} label="Скопировать ссылку" detail="Если исходная вкладка на этом устройстве" onClick={()=>nextStep(returnHash('copy'))}/>
    <Choice Icon={Camera} label="Сканировать QR-код" detail="Если исходная вкладка на другом устройстве" onClick={()=>nextStep(returnHash('scan'))}/>
    <Alert error={error}/></Frame>;
}
