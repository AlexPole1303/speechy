// node tests/status-surface.mjs URL [report.json] [--baseline]
// The real browser paints the page; the network intercept supplies synthetic state
// and adds deterministic latency to a cold request and a lazy chunk.
import {installedContext} from './installed-phone.mjs';
import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
import {dirname,resolve} from 'node:path';
import {webkit,devices} from 'playwright';

const origin=new URL(process.argv[2]).origin;
const output=resolve(process.argv[3] || 'test-results/status-surface.json');
const baseline=process.argv.includes('--baseline');
const stats={streak:1,days:[],completedToday:0,total:1,xp:5,skillRatings:{}};
const word={id:'station',term:'station',meaning:'станция',example:'At the station.',translation:'На станции.'};
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
function gate(){let release,entered;return {wait:new Promise(r=>release=r),entered:new Promise(r=>entered=r),release,enter:entered};}
async function entered(gate,label){
  let limit;
  try{
    await Promise.race([gate.entered,new Promise((_,reject)=>{limit=setTimeout(()=>reject(new Error('Browser did not request '+label)),30000);})]);
  }finally{clearTimeout(limit);}
}
function traceColors(){
  const rgb=color=>{
    const hex=color?.trim().toLowerCase();
    if(/^#[0-9a-f]{3}$/i.test(hex))return '#'+[...hex.slice(1)].map(c=>c+c).join('');
    if(/^#[0-9a-f]{6}$/i.test(hex))return hex;
    const values=hex?.match(/\d+/g);
    return values?.length>=3?'#'+values.slice(0,3).map(n=>(+n).toString(16).padStart(2,'0')).join(''):null;
  };
  window.surfaceLog=[];window.surfaceFrameCount=0;
  let previous;
  requestAnimationFrame(function tick(){
    const html=document.documentElement;
    const meta=document.querySelector('meta[name=theme-color]');
    if(meta && document.body){
      window.surfaceFrameCount++;
      const data={surface:html.dataset.surface,screen:document.querySelector('.sp-app')?.className||document.querySelector('main')?.className||'',
        tint:rgb(meta.content),canvas:rgb(getComputedStyle(document.body).backgroundColor),token:rgb(getComputedStyle(html).getPropertyValue('--sp-status-color'))};
      const key=JSON.stringify(data);
      if(previous!==key){window.surfaceLog.push({...data,t:Math.round(performance.now())});previous=key;}
    }
    requestAnimationFrame(tick);
  });
}
async function pixels(page,name){
  const read=()=>page.evaluate(()=>{
    const meta=document.querySelector('meta[name=theme-color]'),root=document.documentElement;
    return {tint:meta.content,surface:root.dataset.surface,token:getComputedStyle(root).getPropertyValue('--sp-status-color').trim()};
  });
  const first=await read();
  const data=await page.screenshot({clip:{x:0,y:0,width:8,height:32},scale:'css',animations:'allow'});
  const color=await page.evaluate(async data=>{
    const img=new Image();img.src='data:image/png;base64,'+data;await img.decode();
    const ctx=document.createElement('canvas').getContext('2d',{willReadFrequently:true});ctx.drawImage(img,0,0);
    const hex=rgba=>'#'+[...rgba].slice(0,3).map(n=>n.toString(16).padStart(2,'0')).join('');
    return {top:hex(ctx.getImageData(3,1,1,1).data),safe:hex(ctx.getImageData(3,23,1,1).data)};
  },data.toString('base64'));
  const last=await read();
  const full=(value)=>value.length===4?'#'+[...value.slice(1)].map(c=>c+c).join(''):value;
  return {name,...last,tint:full(last.tint),token:full(last.token),unchanged:first.tint===last.tint&&first.surface===last.surface,...color};
}
async function run(browser,theme,mode){
  const expected=theme==='dark'?'#1b181e':'#ffffff';
  const context=await installedContext(browser,{...devices['iPhone 13'],viewport:{width:393,height:852},colorScheme:theme==='dark'?'light':'dark',reducedMotion:mode,serviceWorkers:'block'});
  await context.addInitScript(theme=>{localStorage.setItem('speechy-theme-v2',theme);},theme);
  await context.addInitScript(traceColors);
  const stateWait=gate(),chunkWait=gate();let firstState=true,held=false,styleRequests=0;
  await context.route('**/api/speechy',async r=>{
    const {action}=r.request().postDataJSON();
    if(action==='state'&&firstState){firstState=false;stateWait.enter();await stateWait.wait;}
    await r.fulfill({json:action==='state'?{user:{id:'qa-status',username:'sample',name:'Аня',age:18,role:'student',level:'A2',goal:2,sound:false},
      stats,word,dictionary:[word],favorites:[],classes:[],assignments:[],preferences:{language:'ru',theme}}:action==='word.get'?{word}:{ok:true}});
  });
  await context.route(/\/assets\/(?:index|App|base)-[^/]+\.css(?:\?|$)/,async r=>{styleRequests++;await sleep(390);await r.continue();});
  await context.route(/\/assets\/Preferences-[^/]+\.(js|css)(?:\?|$)/,async r=>{held=true;chunkWait.enter();await chunkWait.wait;await r.continue();});
  const page=await context.newPage(),out={theme,mode,expected,checks:[],frames:[],issues:[]};
  const accent=theme==='dark'?'#533a6c':'#b393ef';
  const check=async(name,color=expected)=>{
    const row=await pixels(page,name);out.checks.push(row);
    if(!row.unchanged || row.tint!==color || row.top!==color || row.safe!==color || row.token!==color)out.issues.push(row);
  };
  try{
    await page.goto(origin+'/?status-cold='+mode+'#/'+(mode==='reduce'?'profile':'home'),{waitUntil:'commit'});
    await entered(stateWait,'state');
    await page.locator('.sp-boot-screen').waitFor();
    await page.addStyleTag({content:':root{--sp-inset-top:47px!important}'});
    await check('cold loader');await page.waitForTimeout(330);await check('held loader');
    stateWait.release();
    await page.locator(mode==='reduce'?'.sp-settings-form':'.sp-home').waitFor();
    await check('first content');await page.waitForTimeout(380);await check('stable content');
    if(mode==='no-preference'){
      await page.evaluate(()=>location.hash='/word/station');
      await page.locator('.sp-word-head h1').waitFor();
      await page.waitForTimeout(430);await check('word before slow navigation',accent);
    }
    await page.evaluate(()=>location.hash='/reminders');
    await entered(chunkWait,'the lazy preferences module');
    await page.waitForTimeout(290);await check('waiting for reminders chunk',mode==='no-preference'?accent:expected);
    chunkWait.release();await page.locator('.pref-mascot').waitFor();
    if(mode==='no-preference'){
      // An animated, departing colored header can overlap the new live page.
      // Intermediate snapshots may use only the colors between the two pages.
      const transitional=[];
      for(let i=0;i<4;i++){transitional.push(await pixels(page,'colored-to-plain-'+i));await page.waitForTimeout(35);}
      const rgb=hex=>[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16));
      const from=rgb(accent),to=rgb(expected);
      let previous=from;
      for(const row of transitional){
        const color=rgb(row.top);
        if(!color.every((v,i)=>v>=Math.min(from[i],to[i]) && v<=Math.max(from[i],to[i]) &&
          (to[i]>=from[i]? v>=previous[i] : v<=previous[i])))out.issues.push({...row,phase:'non-monotonic transition'});
        previous=color;
      }
      out.transition=transitional;
    }else await check('reminders content');
    await page.waitForTimeout(440);await check('stable reminders');
    await page.evaluate(()=>location.hash='/profile');await page.locator('.sp-settings-form').waitFor();
    await check('profile content');await page.waitForTimeout(410);await check('stable profile');
    out.frames=await page.evaluate(()=>window.surfaceLog);out.observedFrames=await page.evaluate(()=>window.surfaceFrameCount);
    for(const frame of out.frames){
      const target=frame.surface==='word'?accent:expected;
      if(frame.tint && (frame.tint!==target || frame.canvas!==target || (frame.token&&frame.token!==target)))out.issues.push({...frame,phase:'frame'});
    }
    out.lateStylesheets=styleRequests;assert(styleRequests>0 && held,'Network gates were exercised in the optimized build');
    return out;
  }finally{stateWait.release();chunkWait.release();await context.close();}
}
const browser=await webkit.launch(),result={origin,runs:[]};await mkdir(dirname(output),{recursive:true});
try{for(const theme of ['dark','light'])for(const mode of ['no-preference','reduce']){
  const runResult=await run(browser,theme,mode);result.runs.push(runResult);
  await writeFile(output,JSON.stringify(result,null,2));console.log(theme,mode,runResult.checks.length,'pixel checkpoints, findings',runResult.issues.length);
}}finally{await browser.close();}
if(!baseline)assert.deepEqual(result.runs.flatMap(r=>r.issues),[]);
