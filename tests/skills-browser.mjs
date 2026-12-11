// node tests/skills-browser.mjs URL [report.json]. No remote account or audio provider is used.
import {installedContext} from './installed-phone.mjs';
import assert from 'node:assert/strict';
import {dirname,resolve} from 'node:path';
import {mkdir,writeFile} from 'node:fs/promises';
import {chromium,devices,webkit} from 'playwright';

const origin=new URL(process.argv[2]).origin;
const output=resolve(process.argv[3]||'test-results/skills-browser.json');
const WAV='/__speechy_fixtures__/listening.wav';
const rate=16000,seconds=6;
function tone(){
  const samples=seconds*rate;
  const data=Buffer.alloc(44+samples*2);
  data.write('RIFF',0);data.writeUInt32LE(data.length-8,4);data.write('WAVEfmt ',8);
  data.writeUInt32LE(16,16);data.writeUInt16LE(1,20);data.writeUInt16LE(1,22);
  data.writeUInt32LE(rate,24);data.writeUInt32LE(rate*2,28);data.writeUInt16LE(2,32);data.writeUInt16LE(16,34);
  data.write('data',36);data.writeUInt32LE(samples*2,40);
  for(let i=0;i<samples;i++)data.writeInt16LE(Math.round(1800*Math.sin(2*Math.PI*320*i/rate)),44+i*2);
  return data;
}
const wav=tone();
const user={id:'sample-writer',username:'sample',name:'Аня',role:'student',level:'A2',goal:1,sound:false};
const stats={today:'2026-12-10',streak:0,total:0,days:[],completedToday:0,xp:0,skillRatings:{}};
const items={
  listening:{id:'sound',type:'listening',prompt:'Which day do they meet?',audioUrl:WAV,audioText:'Please meet me on Friday.',options:['Friday','Sunday']},
  writing:{id:'write',type:'composition',prompt:'Tell a friend what you are going to do.',writingGoal:{minWords:3,maxSentences:1}},
};
function fixture(theme){
  let attempt;
  const saved={signed:true,log:[],respond(input){
    if(input.action==='state')return saved.signed?{user,stats,assignments:[],classes:[],dictionary:[],favorites:[],preferences:{language:'ru',theme}}:{user:null};
    if(input.action==='login'){saved.signed=true;return {ok:true};}
    if(input.action==='practice.start'){
      saved.log.push({action:input.action,kind:input.kind,theme:input.theme,length:input.length});
      attempt={id:'sample-'+input.kind,kind:input.kind,level:'A2',title:'Тренировка',position:0,answers:[],showAnswers:true,score:0,finished:false,total:1,items:[items[input.kind]]};
      return {attempt};
    }
    if(input.action==='practice.answer'){
      saved.log.push({action:input.action,answer:input.answer});
      attempt={...attempt,answers:[{index:0,itemId:attempt.items[0].id,answer:input.answer,correct:true}],position:1,score:1};
      return {attempt,correct:true,expected:input.answer,explanation:'Верно.',method:'form'};
    }
    if(input.action==='practice.finish'){attempt={...attempt,finished:true};return {attempt,correct:1,total:1,streak:1,xp:5,newBadges:[]};}
    return {ok:true};
  }};return saved;
}
async function run(browser,device,phone){
  const context=await installedContext(browser,{...device,locale:'ru-RU',serviceWorkers:'block',reducedMotion:'reduce'}), data=fixture(phone?'dark':'light');
  await context.route('**/api/speechy',r=>r.fulfill({json:data.respond(r.request().postDataJSON())}));
  let audioRequests=0;
  await context.route('**'+WAV,r=>{audioRequests++;return r.fulfill({body:wav,contentType:'audio/wav',headers:{'accept-ranges':'bytes'}});});
  // Record actual media elements created by the frontend. Their implementation, clock,
  // playback events and decoders are supplied by the browser.
  await context.addInitScript(()=>{
    window.skillPlayers=[];
    const Audio=window.Audio;
    window.Audio=new Proxy(Audio,{construct(target,args,newTarget){
      const media=Reflect.construct(target,args,newTarget);window.skillPlayers.push(media);return media;
    }});
  });
  const page=await context.newPage(),result={browser:browser.version(),viewport:device.viewport},errors=[];
  page.on('pageerror',e=>errors.push(e.message));page.setDefaultTimeout(7500);
  const cta=page.locator('.pr-footer .pr-primary');
  const media=()=>page.evaluate(suffix=>{
    const clip=window.skillPlayers.find(m=>m.currentSrc.endsWith(suffix));
    return clip?{time:clip.currentTime,duration:clip.duration,paused:clip.paused,rate:clip.playbackRate,preservesPitch:clip.preservesPitch}:null;
  },WAV);
  const waitReal=()=>page.waitForFunction(path=>window.skillPlayers.some(m=>m.currentSrc.endsWith(path)&&m.currentTime>.25&&!m.paused),WAV);
  const measureClock=()=>page.evaluate(async path=>{
    const clip=window.skillPlayers.find(m=>m.currentSrc.endsWith(path));
    // After resuming, audio devices in headless browsers may spend a few hundred
    // ms filling their output buffer before currentTime again advances smoothly.
    await new Promise(r=>setTimeout(r,430));
    const time=()=>({wall:performance.now()/1000,media:clip.currentTime});
    const points=[time()];
    while(points.at(-1).wall-points[0].wall<1.15){await new Promise(r=>setTimeout(r,50));points.push(time());}
    const mean=key=>points.reduce((sum,p)=>sum+p[key],0)/points.length;
    const x=mean('wall'),y=mean('media');
    const slope=points.reduce((sum,p)=>sum+(p.wall-x)*(p.media-y),0)/points.reduce((sum,p)=>sum+(p.wall-x)**2,0);
    return {slope:+slope.toFixed(3),media:+(points.at(-1).media-points[0].media).toFixed(3),elapsed:+(points.at(-1).wall-points[0].wall).toFixed(3)};
  },WAV);
  const width=()=>page.evaluate(()=>document.documentElement.scrollWidth-document.documentElement.clientWidth);
  const turn=()=>page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
  try{
    await page.goto(origin+'/?screen-qa=listen#/practice/listening');await page.locator('.sk-player').waitFor();
    assert(await cta.isDisabled());assert(await page.locator('.pr-option').first().isDisabled());
    await page.getByRole('button',{name:'Прослушать запись'}).click();await waitReal();
    const start=await media();assert(Math.abs(start.duration-seconds)<.03);assert.equal(start.rate,1);
    const normalClock=await measureClock();
    await page.getByRole('button',{name:'Пауза'}).click();
    const paused=await media();assert(paused.paused);await page.waitForTimeout(280);
    const hold=await media();assert(Math.abs(hold.time-paused.time)<.02);
    await page.locator('.sk-rate').click();assert.equal((await media()).rate,.8);
    await page.getByRole('button',{name:'Продолжить запись'}).click();
    const slower=await measureClock();const ratio=slower.slope/normalClock.slope;
    assert(ratio>.70 && ratio<.90,'Actual 0.8x vs initial media clock '+JSON.stringify({normalClock,slower,ratio}));
    await page.locator('.sk-rate').click();assert.equal((await media()).rate,1);
    await page.getByRole('button',{name:'Прослушать ещё раз'}).waitFor();
    assert(await page.locator('.pr-option').first().isEnabled());assert(await cta.isDisabled());
    await page.locator('.pr-option').first().click();assert(await cta.isEnabled());
    await cta.click();await page.locator('.pr-feedback').waitFor();
    assert.equal(data.log.find(x=>x.action==='practice.answer')?.answer,'Friday');
    result.audio={source:'Generated 16kHz mono WAV, native HTMLAudioElement',duration:start.duration,requests:audioRequests,
      pauseDriftMs:Math.round(Math.abs(hold.time-paused.time)*1000),normalClock,slowClock:slower,relativeSlowClock:+ratio.toFixed(3),rates:[1,.8,1],preservesPitch:start.preservesPitch};
    assert(await width()<=1);
    data.signed=false;
    const target='/practice/writing?theme=travel&length=5&from=training';
    await page.goto(origin+'/?screen-qa=deep#'+target);await page.locator('.sp-auth-form').waitFor();
    await page.locator('input[name=username]').fill('sample');
    await page.locator('input[name=password]').fill('test-sample-only');
    await page.locator('.sp-auth-submit').click();await page.locator('.sk-writing textarea').waitFor();
    const href=new URL(page.url()),deep=new URL(href.hash.slice(1),'http://demo.invalid');
    assert.equal(deep.pathname,'/practice/writing');assert.equal(deep.searchParams.get('theme'),'travel');assert.equal(deep.searchParams.get('length'),'5');
    const sent=data.log.findLast(v=>v.action==='practice.start');assert.equal(sent.theme,'travel');assert.equal(sent.length,5);assert.equal(sent.kind,'writing');
    const field=page.locator('.sk-writing textarea'); const before=(await field.boundingBox()).height;
    assert(await cta.isDisabled());await field.click();
    let keyboard;
    if(phone){
      await page.setViewportSize({width:device.viewport.width,height:510});
      await page.waitForFunction(()=>document.documentElement.dataset.keyboard==='open');
      keyboard='WebKit visualViewport resize from 852 to 510 CSS px while textarea focused';
    }
    await field.fill('I will visit the station and meet my friends for an English lesson. '.repeat(5));
    const grown=(await field.boundingBox()).height;
    assert(grown>before+10,'Textarea grows with a multi-line draft');assert(await width()<=1);
    await field.fill('Wednesday'.repeat(43));assert(await width()<=1);
    await field.fill('I will meet my friend at the station.');await turn();
    const short=(await field.boundingBox()).height;
    assert(short<grown);assert(await cta.isEnabled());
    const sizes=await field.evaluate(n=>({textSize:parseFloat(getComputedStyle(n).fontSize),fieldWidth:n.clientWidth,textWidth:n.scrollWidth,scale:visualViewport.scale}));
    assert(sizes.textSize>=16);assert.equal(sizes.scale,1);
    assert.equal(await page.locator('.sk-write-foot [aria-label]').innerText(),'Слов · 8');
    // Plain Enter is a line break for composition; submitting requires a deliberate action.
    await field.press('End');await field.press('Enter');assert((await field.inputValue()).endsWith('\n'));
    const placement=await cta.evaluate(n=>{n.scrollIntoView({block:'nearest',behavior:'instant'});const r=n.getBoundingClientRect();return {left:r.left,right:r.right,bottom:r.bottom,viewport:visualViewport.height,available:innerWidth};});
    assert(placement.left>=0 && placement.right<=placement.available+1 && placement.bottom<=placement.viewport+1,'CTA remains reachable in the resized viewport '+JSON.stringify(placement));
    if(phone){await cta.tap();}else{await field.press('Control+Enter');}
    await page.locator('.pr-feedback').waitFor();assert.equal(data.log.filter(v=>v.action==='practice.answer').at(-1).answer,'I will meet my friend at the station.');
    assert.equal(await page.locator('.pr-footer button').innerText(),'Результат');
    await cta.click();await page.locator('.pr-result').waitFor();
    await page.locator('.pr-result-actions .pr-primary').click();await page.locator('.sl-formats').waitFor();
    result.writing={deepLink:deep.pathname+deep.search,heightBefore:before,heightLong:grown,heightShort:short,...sizes,keyboard:keyboard||'Desktop Control+Enter',cta:phone?'touch tap':'keyboard submit',overflowPx:await width()};
    assert.deepEqual(errors,[]);return result;
  }finally{await context.close();}
}
const chrome=await chromium.launch(process.env.PLAYWRIGHT_CHROME?{executablePath:process.env.PLAYWRIGHT_CHROME}:{}), safari=await webkit.launch();
const result={origin,runs:{}};await mkdir(dirname(output),{recursive:true});
try {
  for(const [name,browser,device,phone] of [['desktop',chrome,{viewport:{width:1280,height:840}},false],['phone',safari,{...devices['iPhone 13'],viewport:{width:393,height:852}},true]]){
    if(process.env.SKILLS_DEVICE && process.env.SKILLS_DEVICE!==name)continue;
    result.runs[name]=await run(browser,device,phone);await writeFile(output,JSON.stringify(result,null,2));console.log(name,result.runs[name]);
  }
}finally{await chrome.close();await safari.close();}
