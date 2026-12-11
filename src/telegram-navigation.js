import {api} from './api';

const challengeFormat = /^[A-Za-z0-9_-]{24}$/;
const receiptFormat = /^#?([A-Za-z0-9_-]{24})\.([A-Za-z0-9_-]{43})$/;
const localKey = 'speechy.telegram.destination.v2.';
const tabEntry = intent => 'speechy.telegram.entry.v2.'+intent;
const receiptKey = 'speechy.telegram.return.v2';
const afterAuth = 'speechy.after-auth.v1';
const pending = new Map();
let activeLaunch = '', sdkStarted = false, autoLogin, received;

function store(kind, key, value) {
  try {
    const storage = window[kind];
    if (value === undefined) return storage.getItem(key);
    if (value === null) storage.removeItem(key);
    else storage.setItem(key,value);
  } catch { /* Navigation and sign-in still work while this tab remains open. */ }
  return null;
}
function object(kind, key) {
  try {return JSON.parse(store(kind,key));} catch {return null;}
}
function localHash(value) {
  if (typeof value !== 'string' || value.length > 2000 || !/^#\/[a-z][\w-]*(?:[/?][^\s\\#]*)?$/i.test(value)) return '';
  return /^#\/(?:login|register|recover|onboarding|telegram|telegram-link|telegram-confirm)(?:[/?]|$)/.test(value) ? '' : value;
}
function joinCode(value) {
  return typeof value === 'string' && /^[a-z0-9_-]{2,64}$/i.test(value) ? value : '';
}
function destination(intent) {
  return {returnHash:intent==='link'?'#/account':localHash(store('sessionStorage',afterAuth)),
    join:intent==='link'?'':joinCode(new URLSearchParams(location.search).get('join'))};
}
export function rememberOrigin(intent) {
  const hash=localHash(location.hash);
  if (intent==='login' && hash && hash!=='#/home') store('sessionStorage',afterAuth,hash);
}
export function rememberDestination(entry,intent) {
  const key=localKey+entry.challenge;
  const prior=object('localStorage',key);
  const target=destination(intent);
  const value={returnHash:target.returnHash||localHash(prior?.returnHash),join:target.join||joinCode(prior?.join),
    expiresAt:entry.expiresAt};
  store('localStorage',key,JSON.stringify(value));
  // Records contain only an internal route and an optional class invitation.
  try {for(const k of Object.keys(localStorage)) {
    if(k.startsWith(localKey) && Date.parse(object('localStorage',k)?.expiresAt||0)<Date.now()) localStorage.removeItem(k);
  }} catch {}
  return value;
}
export function finishDestination(challenge,intent) {
  const saved=challenge && object('localStorage',localKey+challenge);
  const current=destination(intent);
  return {returnHash:localHash(saved?.returnHash)||current.returnHash,join:joinCode(saved?.join)||current.join};
}
export function resumeInApp(target) {
  const url=new URL('/',location.origin);
  if (target?.join) url.searchParams.set('join',joinCode(target.join));
  const hash=localHash(target?.returnHash);
  if (hash) {url.hash=hash;store('sessionStorage',afterAuth,hash);}
  location.replace(url.href);
}
export function closeLocalEntry(intent,challenge,cancel=false) {
  const saved=object('sessionStorage',tabEntry(intent));
  if (!challenge || !saved || saved.challenge===challenge) store('sessionStorage',tabEntry(intent),null);
  if (challenge && cancel) store('localStorage',localKey+challenge,null);
}
export function entryFor(intent) {
  const e=object('sessionStorage',tabEntry(intent));
  if (!e || !challengeFormat.test(e.challenge) || !Number.isFinite(Date.parse(e.expiresAt))) return null;
  try {
    const url=new URL(e.url);
    if (url.origin!=='https://t.me' || url.searchParams.get('start')!=='login_'+e.challenge) return null;
    return e;
  } catch {return null;}
}
export function saveEntry(intent,entry) {store('sessionStorage',tabEntry(intent),JSON.stringify(entry));}
export function beginEntry(intent) {
  if (!pending.has(intent)) pending.set(intent,api('telegram.begin',{intent}).finally(()=>pending.delete(intent)));
  return pending.get(intent);
}
export const flowHash=(intent,step)=>'#/'+(intent==='link'?'telegram-link':'telegram')+'/'+step;
export const returnHash=step=>'#/telegram-confirm/'+step;
export const returnStep=()=>location.hash.replace(/^#\/telegram-confirm\//,'')||'check';
export function navigateHash(hash,replace=false) {
  if (hash===location.hash) return;
  if(!replace){location.hash=hash;return;}
  const oldURL=location.href, url=new URL(oldURL);url.hash=hash;
  history.replaceState({...history.state,speechyHash:hash},'',url);
  window.dispatchEvent(new HashChangeEvent('hashchange',{oldURL,newURL:url.href}));
}
export function nextStep(hash) {
  // Mark the next state for native Back and for the visible back button on a pasted deep link.
  const old=location.hash;
  navigateHash(hash);
  if(location.hash===hash) history.replaceState({...history.state,tgPrevious:old},'');
}
export function stepBack(parent) {
  if(history.state?.tgPrevious===parent) history.back();
  else navigateHash(parent,true);
}
function inTelegramClient() {
  if (typeof window.TelegramWebviewProxy?.postEvent==='function' || typeof window.external?.notify==='function') return true;
  if (window.parent===window) return false;
  try {
    const origin=location.ancestorOrigins?.[0]||new URL(document.referrer).origin;
    return ['https://web.telegram.org','https://webk.telegram.org','https://webz.telegram.org'].includes(origin);
  } catch {return false;}
}
export function parseReceipt(raw) {
  const m=receiptFormat.exec(raw||'');
  return m?{challenge:m[1],receipt:m[2]}:null;
}
export function receiptFromLink(text) {
  try {
    const url=new URL(text.trim());
    if (url.origin===location.origin && url.pathname==='/' && url.searchParams.get('telegram_return')==='1') return parseReceipt(url.hash);
  } catch {}
  return null;
}
export function captureTelegramEntry() {
  if(typeof window==='undefined') return;
  const search=new URLSearchParams(location.search);
  if(search.get('telegram_return')==='1') {
    const value=parseReceipt(location.hash);
    if(value){
      received={...value,until:Date.now()+7*60000};
      store('sessionStorage',receiptKey,JSON.stringify(received));
      history.replaceState(history.state,'',location.pathname+location.search+returnHash('check'));
    }
    return;
  }
  if(!inTelegramClient() || document.documentElement.hasAttribute('data-telegram-app')) return;
  const data=window.Telegram?.WebApp?.initData||new URLSearchParams(location.hash.slice(1)).get('tgWebAppData');
  if(data && data.length<=16384) activeLaunch=data;
  if((data||search.get('telegram')==='1') && !sdkStarted){
    sdkStarted=true;
    if(window.Telegram?.WebApp) window.Telegram.WebApp.ready?.();
    else{
      const script=document.createElement('script');
      script.src='https://telegram.org/js/telegram-web-app.js?65';script.async=true;
      script.onload=()=>{
        const app=window.Telegram?.WebApp;
        if(app?.initData && app.initData.length<=16384 && inTelegramClient()) activeLaunch=app.initData;
        app?.ready?.();window.dispatchEvent(new Event('speechy-telegram-ready'));
      };
      script.onerror=()=>{
        sdkStarted=false;
        script.remove();
        window.dispatchEvent(new Event('speechy-telegram-sdk-failed'));
      };
      document.head.appendChild(script);
    }
  }
}
export const miniLaunch=()=>Boolean(activeLaunch);
// Only a short fingerprint of the current launch is retained when the learner chooses Back.
const currentLaunchKey=()=>new URLSearchParams(activeLaunch).get('hash')?.slice(0,12)||'';
export const miniDismissed=()=>Boolean(activeLaunch && store('sessionStorage','speechy.telegram.dismissed')===currentLaunchKey());
export function dismissMini(dismiss=true){store('sessionStorage','speechy.telegram.dismissed',dismiss?currentLaunchKey():null);}
export function enterMini(intent) {
  const resume=Boolean(currentLaunchKey()&&store('sessionStorage','speechy.telegram.launch.v3')===currentLaunchKey());
  const exec=()=>api('telegram.webapp',{initData:activeLaunch,intent,embedded:window.parent!==window,...(resume?{resume:true}:{})});
  if(intent==='link') return exec();
  if(!autoLogin) autoLogin=exec().catch(error=>{autoLogin=undefined;throw error;});
  return autoLogin;
}
export function returnReceipt() {
  const value=received||object('sessionStorage',receiptKey);
  return value && value.until>Date.now() && parseReceipt(value.challenge+'.'+value.receipt);
}
export function forgetReceipt() {received=null;store('sessionStorage',receiptKey,null);}
export function finishMiniLaunch(result) {
  const paths={home:'#/home',daily:'#/practice/daily',dictionary:'#/dictionary',classroom:'#/classroom',call:'#/call',streak:'#/streak'};
  const url=new URL(location.href), fingerprint=currentLaunchKey();
  const fresh=fingerprint!==store('sessionStorage','speechy.telegram.launch.v3');
  const section=result.section||url.searchParams.get('section');
  const cleanRoute=localHash(url.hash);
  const next=fresh&&Object.hasOwn(paths,section)?paths[section]:cleanRoute||paths.home;
  if (fingerprint)store('sessionStorage','speechy.telegram.launch.v3',fingerprint);
  url.searchParams.delete('section');url.searchParams.set('telegram','1');url.hash=next;
  history.replaceState(history.state,'',url);
  // Keep the SDK's own launch cache for a refresh inside the same authenticated
  // webview. No launch data or identity goes into a browser link or PWA manifest.
  activeLaunch='';autoLogin=undefined;
  window.dispatchEvent(new CustomEvent('speechy-telegram-auth-finished',{detail:{confirmed:true}}));
}
captureTelegramEntry();
