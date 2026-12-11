import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import test from 'node:test';
import manifest from '../api/install-manifest.js';

const script=readFileSync(new URL('../public/install-destination.js',import.meta.url),'utf8');
const site='https://speechy.example';
function tab(path, {storage=new Map(), cookies=new Map()}={}) {
  let location=new URL(path,site);
  const win={},document={};
  Object.defineProperty(document,'cookie',{
    get:()=>[...cookies].map(([key,value])=>key+'='+value).join('; '),
    set:value=>{
      const [pair,...options]=value.split('; ');
      const [key,token]=pair.split('=');
      if(options.includes('Max-Age=0')) cookies.delete(key); else cookies.set(key,token);
    }
  });
  const globals={URL,URLSearchParams,atob,btoa,window:win,document,
    get location(){return location;},
    history:{replaceState:(_,__,url)=>{location=new URL(url,site);}},
    localStorage:{getItem:key=>storage.get(key),setItem:(key,value)=>storage.set(key,value)}
  };
  runInNewContext(script,globals);
  return {api:win.SpeechyInstallDestination,url:()=>location,cookies};
}
function launcher(requestUrl,method='GET'){
  const headers={};let body;
  const response={setHeader:(key,value)=>{headers[key]=value;},end:value=>{body=value;}};
  manifest({method,url:requestUrl},response);
  return {headers,body:body&&JSON.parse(body),status:response.statusCode || 200};
}

test('Анонимная ссылка класса переживает отдельное хранилище установленного приложения и открывается один раз',()=>{
  const browser=tab('/school?join=exam-123&ref=ignored#/handbook/hb-b2-news?level=B2&token=secret');
  assert.equal(browser.api.joinCode(),'EXAM123');
  assert.equal(browser.api.shareHref(),site+'/school?join=EXAM123#/handbook/hb-b2-news?level=B2');
  browser.api.prepare(false);
  const {headers,body}=launcher(browser.api.manifestHref());
  assert.equal(headers['content-type'],'application/manifest+json; charset=utf-8');
  assert.equal(body.id,'/');assert.equal(body.scope,'/');assert.equal(body.display,'standalone');
  assert.equal(body.orientation,'portrait');assert(body.icons.some(icon=>icon.sizes==='512x512'));
  const storage=new Map();
  const first=tab(body.start_url,{storage});
  first.api.prepare(true);
  assert.equal(first.url().href,site+'/?join=EXAM123#/handbook/hb-b2-news?level=B2');
  const second=tab(body.start_url,{storage});
  second.api.prepare(true);
  assert.equal(second.url().href,site+'/');
});
test('iOS со статическим стартовым URL подхватывает приглашение из cookie только при первом запуске',()=>{
  const cookies=new Map();
  tab('/?join=CLASS89',{cookies}).api.prepare(false);
  const first=tab('/',{cookies});first.api.prepare(true);
  assert.equal(first.url().search,'?join=CLASS89');assert.equal(cookies.size,0);
  const next=tab('/',{cookies});next.api.prepare(true);assert.equal(next.url().search,'');
});
test('Явный переход и подтверждение Telegram сохраняют исходное назначение',()=>{
  const cookies=new Map();
  tab('/?join=CLASS89',{cookies}).api.prepare(false);
  const direct=tab('/#/word/travel',{cookies});direct.api.prepare(true);
  assert.equal(direct.url().href,site+'/#/word/travel');
  for(const path of ['/?telegram_return=1#signed.return','/?telegram=1#tgWebAppData=private','/#/telegram/open?join=CLASS89']){
    const user=tab(path);user.api.prepare(false);assert.equal(user.api.manifestHref(),'/manifest-phone.webmanifest');
    assert.equal(user.api.shareHref(),site+'/school');user.api.prepare(true);assert.equal(user.url().href,site+path);
  }
});
test('Невалидные и внешние цели не попадают в адрес запуска',()=>{
  for(const path of ['/?join=https%3A%2F%2Fexample.org','#//example.org','/#/word/https%3A%2F%2Fo.example','/#foo','/?access_token=secret','/#/404']){
    const user=tab(path);user.api.prepare(false);
    assert.equal(user.api.shareHref(),site+'/school');assert.equal(user.api.manifestHref(),'/manifest-phone.webmanifest');
  }
  assert.equal(launcher('/api/install-manifest?start=https://external.test').body.start_url,'/');
  assert.equal(launcher('/api/install-manifest','POST').status,405);assert.equal(launcher('/api/install-manifest','HEAD').body,undefined);
  const forged=Buffer.from('route=https://example.com').toString('base64url');
  const first=tab('/?install_start='+forged);first.api.prepare(true);assert.equal(first.url().href,site+'/');
});
