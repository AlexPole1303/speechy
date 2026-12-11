// node tests/theme-browser.mjs URL OUTPUT [--baseline]
// Intercept all application API calls. Only synthetic student/teacher data enters the browser.
import {installedContext} from './installed-phone.mjs';
import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
import {resolve,join} from 'node:path';
import {chromium,webkit,devices} from 'playwright';

const origin=new URL(process.argv[2]).origin, out=resolve(process.argv[3]||'test-results/theme');
const baseline=process.argv.includes('--baseline'), subset=process.env.SPEECHY_THEME_RUN;
const word={id:'station',term:'station',ipa:'/ˈsteɪʃən/',meaning:'станция',example:'Meet me at the station.',translation:'Встретимся на станции.',phrase:'train station',senses:[{pos:'noun',gloss:'a place where trains stop',translations:['станция']}]};
const group={id:'sample-group',name:'English A2',code:'QA-SAMPLE',count:2};
const exerciseItems={
  listening:{type:'listening',options:['Thursday','Friday'],prompt:'When do they meet?',audioText:'Let us meet on Friday.'},
  writing:{type:'composition',writingGoal:{minWords:3,maxSentences:1},prompt:'Write a message to a friend.'}
};
const addedScreens=new Set(['practice/listening','practice/writing','call','404']);
const badge={id:'one',path:'streak',target:1,progress:1,xp:5,earned:true,seen:true};
const rewards={currentStreak:1,bestStreak:1,week:Array.from({length:7},(_,i)=>({date:'2026-12-'+(10+i),active:i===0,today:i===0})),goal:{target:3,progress:1},badges:[badge,{...badge,id:'next',target:3,earned:false}],metrics:{streak:1},earnedCount:1,totalCount:2,bonusXp:5};
function fixture() {
  const data={signed:true,role:'student',theme:'light'};
  data.respond=input=>{
    switch(input.action){
      case 'state':return data.signed?{user:{id:'qa-theme',username:'sample',name:'Аня',age:data.age??18,role:data.role,level:'A2',goal:1,sound:false,timezone:'UTC'},preferences:{theme:data.theme,language:'ru'},stats:{today:'2026-12-10',streak:1,total:1,days:[],completedToday:0,xp:5,skillRatings:{reading:400}},word,dictionary:[word],favorites:[word],classes:[group],assignments:[],rewards}:{user:null};
      case 'preferences.update':case 'preferences.save':data.theme=input.theme||data.theme;return {ok:true};
      case 'word.search':return {words:[word],more:false,total:1};
      case 'word.get':return {word};
      case 'class.get':return {class:group,students:[],assignments:[]};
      case 'class.materials':return {materials:[{id:'one',title:'At the station',body:'Revision material for the class.',createdAt:'2026-12-10'}]};
      case 'class.messages':return {messages:[{id:'one',authorId:'other',authorName:'Кира',role:'student',text:'Good morning!',createdAt:'2026-12-10'},{id:'two',authorId:'qa-theme',authorName:'Аня',role:'teacher',text:'Our next topic is travel.',createdAt:'2026-12-10'}]};
      case 'lesson.list':return {lessons:[{id:'one',title:'At the station',level:'A2',itemCount:2,updatedAt:'2026-12-10'}]};
      case 'practice.start':return {attempt:{id:'sample-'+input.kind,kind:input.kind,level:'A2',position:0,answers:[],showAnswers:true,score:0,finished:false,
        topic:input.topic,free:input.free,items:[{id:'choose',type:'choice',prompt:'Choose the correct word.',options:['Station','Stationary'],...exerciseItems[input.kind]}],messages:[],suggestions:['Hello!','Where?','When?'],total:1}};
      case 'telegram.status':return {enabled:false};
      default:return {ok:true};
    }
  };
  return data;
}

// Measure foregrounds against a real rendered screenshot, including gradients,
// artwork and translucent fills. Hiding only the glyphs preserves their backdrop.
async function sample(page, selectors) {
  const points=await page.evaluate(selectors=>selectors.flatMap(spec=>{
    const [selector,kind='text']=spec.split('|'), node=[...document.querySelectorAll(selector)].find(e=>e.getClientRects().length);
    if(!node)return [];
    const walker=document.createTreeWalker(node,NodeFilter.SHOW_TEXT,{acceptNode(t){return t.textContent.trim() && t.parentElement?.getClientRects().length && !t.parentElement.closest('svg,.sp-sr') ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT;}});
    const txt=kind==='text'?walker.nextNode():null;
    const target=txt?.parentElement||node, style=getComputedStyle(target,kind==='placeholder'?'::placeholder':null);
    let box=target.getBoundingClientRect();
    if(txt){const range=document.createRange();range.selectNodeContents(txt);box=range.getClientRects()[0]||box;}
    let alpha=1;
    for(let p=target;p;p=p.parentElement)alpha*=Number(getComputedStyle(p).opacity);
    if(kind==='placeholder')alpha*=Number(style.opacity);
    const color=kind==='icon' ? style.color : style.webkitTextFillColor || style.color;
    return [{selector,kind,foreground:color,alpha,large:parseFloat(style.fontSize)>=24 || (parseFloat(style.fontSize)>=18.66&&parseInt(style.fontWeight)>=700),
      x:box.x+box.width*.5+scrollX,y:box.y+box.height*.5+scrollY,scheme:style.colorScheme}];
  }),selectors);
  const suppress=await page.addStyleTag({content:'html *{ -webkit-text-fill-color:transparent!important;text-shadow:none!important } html svg,.talk-bars {visibility:hidden!important} input::placeholder,textarea::placeholder{color:transparent!important}'});
  let png;
  try {png=await page.screenshot({fullPage:true,scale:'css',animations:'disabled'});} finally {await suppress.evaluate(async node=>{node.remove();await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));});}
  return page.evaluate(async({data,points})=>{
    const img=new Image();img.src='data:image/png;base64,'+data;await img.decode();
    const canvas=document.createElement('canvas');canvas.width=img.width;canvas.height=img.height;
    const ctx=canvas.getContext('2d',{willReadFrequently:true});ctx.drawImage(img,0,0);
    const color=document.createElement('canvas').getContext('2d',{willReadFrequently:true});
    const channel=v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4;
    const lum=rgb=>[.2126,.7152,.0722].reduce((n,k,i)=>n+k*channel(rgb[i]/255),0);
    const values=points.map(p=>{
      const y=Math.min(img.height-1,Math.max(0,Math.floor(p.y))),x=Math.min(img.width-1,Math.max(0,Math.floor(p.x)));
      const bg=[...ctx.getImageData(x,y,1,1).data].slice(0,3);
      color.clearRect(0,0,1,1);color.fillStyle=p.foreground;color.fillRect(0,0,1,1);
      const rgba=[...color.getImageData(0,0,1,1).data], fg=rgba.slice(0,3), alpha=p.alpha*rgba[3]/255;
      const a=lum(fg.map((value,i)=>value*alpha+bg[i]*(1-alpha))),b=lum(bg);
      return {selector:p.selector,kind:p.kind,foreground:fg,background:bg,ratio:+((Math.max(a,b)+.05)/(Math.min(a,b)+.05)).toFixed(2),limit:p.kind==='icon'||p.large?3:4.5,scheme:p.scheme,luminance:+b.toFixed(3)};
    });
    const top=[...ctx.getImageData(3,1,1,1).data].slice(0,3);
    const notch=[...ctx.getImageData(3,24,1,1).data].slice(0,3);
    color.fillStyle=document.querySelector('meta[name=theme-color]').content;color.fillRect(0,0,1,1);
    const browserTint=[...color.getImageData(0,0,1,1).data].slice(0,3);
    return {values,top,notch,browserTint};
  },{data:png.toString('base64'),points});
}

const screens=[
  ['home','.sp-home',['.sp-hero-count','.sp-hero-label','.sp-skill-card>span','.sp-day-term strong','.sp-day-term>span','.sp-more']],
  ['dictionary','.sp-word-list',['.sp-dictionary-hero h1','.sp-dictionary-hero p','.sp-segment [aria-pressed=true]','.sp-word-row strong','.sp-word-row span','.sp-search input|placeholder']],
  ['word/station','.sp-word-head',['.sp-word-head h1','.sp-word-head .sp-ipa','.sp-small-logo','.sp-meaning','.sp-example p','.sp-word-actions .sp-dark-button','.sp-word-head .sp-audio-credit']],
  ['training','.sl-formats',['.sl-head h1','.sl-head p','.sl-formats button[aria-pressed=true]','.sl-length button','.sl-additional button']],
  ['practice/reading','.pr-option',['.pr-prompt','.pr-option span','.pr-footer .pr-primary','.ex-nav>span']],
  ['practice/listening','.sk-player',['.sk-nav-title','.sk-time','.sk-rate','.sk-listen-cue','.pr-option span','.pr-footer .pr-primary']],
  ['practice/writing','.sk-writing',['.sk-nav-title','.sk-write-label','.sk-writing textarea|placeholder','.sk-write-foot','.pr-composition-options label','.pr-footer .pr-primary']],
  ['call','.lc-view',['.lc-nav h1','.lc-scene h2','.lc-scene p','.lc-start']],
  ['404','.sp-not-found-scene',['.sp-not-found-scene h1','.sp-not-found-scene p','.sp-not-found-scene a']],
  ['practice/conversation?free=1','.talk-round',['.talk-nav h1','.talk-greeting p','.talk-mic|icon','.talk-hold-hint']],
  ['profile','.sp-settings-form',['.sp-settings-form input|input','.sp-goal-picker output span','.sp-level.is-selected span','.sp-signout']],
  ['settings','.pref-list',['.pref-heading h1','.pref-row span']],
  ['reminders','.pref-mascot',['.pref-mascot h2','.pref-control span','.pref-week button[aria-pressed=true]','.pref-week button[aria-pressed=false]','.pref-hint']],
  ['handbook','.hb-row',['.hb-intro h1','.hb-filters legend','.hb-levels [aria-pressed=true]','.hb-row h3','.hb-row p','.hb-search input|placeholder']],
  ['rewards/streak','.rw-badge',['.rw-screen h1','.rw-filters [aria-pressed=true]','.rw-badge-label strong','.rw-badge-label small','.rw-collection-total']],
  ['streak','.rw-current',['.rw-screen h1','.rw-current strong','.rw-weekday>span','.rw-goal-main h2','.rw-record-line>span','.rw-primary']],
  ['celebration/one','.rw-congrats',['.rw-congrats h1','.rw-congrats p','.rw-bonus','.rw-primary']],
  ['classroom','.cc-hub-links',['.cc-hub-hero h1','.cc-hub-links button span','.cc-hub-foot button','.cc-aside-card h2','.cc-aside-card p']],
  ['classroom?id=sample-group&section=chat','.cc-message',['.cc-chat-bar>span','.cc-message p','.cc-message-own p','.cc-message time','.cc-compose textarea|placeholder','.cc-compose button|icon']],
  ['classroom?id=sample-group&section=materials','.cc-resource',['.cc-resource h2','.cc-resource p','.cc-resource small','.cc-primary']],
  ['library','.cc-lesson-card',['.cc-header h1','.cc-lesson-card h2','.cc-lesson-card p','.cc-primary','.cc-search input|placeholder']],
  ['editor','.tc-method-list',['.cc-header h1','.tc-method-list h3','.tc-method-list p','.tc-method-icon|icon']],
  ['editor?mode=manual&step=material','.cc-editor-layout',['.cc-header h1','.cc-field','.cc-field input|input','.cc-field select|input','.cc-aside-card h3','.cc-btn']],
];

async function run(browser,device,label,theme) {
  const phone=Boolean(device.isMobile), store=fixture(), errors=[], samples=[];
  store.theme=theme;
  const context=await installedContext(browser,{...device,locale:'ru-RU',reducedMotion:'reduce',colorScheme:theme==='dark'?'light':'dark',serviceWorkers:'block'});
  await context.route('**/api/speechy',r=>r.fulfill({json:store.respond(r.request().postDataJSON())}));
  const page=await context.newPage();page.setDefaultTimeout(7500);page.setDefaultNavigationTimeout(30000);page.on('pageerror',e=>errors.push(e.message));
  async function check(name,selectors){
    await page.evaluate(()=>document.fonts.ready);
    if(addedScreens.has(name))await page.locator('main img, .lc-view img').evaluateAll(async images=>{
      for(const img of images.filter(n=>n.getClientRects().length))await img.decode();
      if(document.documentElement.scrollWidth>document.documentElement.clientWidth+1)throw Error('Horizontal page overflow');
    });
    const route=await page.evaluate(()=>({theme:document.documentElement.dataset.theme,surface:document.documentElement.dataset.surface,meta:document.querySelector('meta[name=theme-color]').content,canvas:getComputedStyle(document.body).backgroundColor}));
    assert.equal(route.theme,theme,name+' preference');
    if(!baseline && phone && ['practice/listening','practice/writing'].includes(name)){
      assert.equal(route.surface,'plain',name+' uses the plain page background behind iOS system chrome');
    }
    if((phone || addedScreens.has(name)) && ['home','word/station','practice/reading','practice/listening','practice/writing','call','404','rewards/streak','classroom','register'].includes(name)){
      await page.screenshot({path:join(out,label+'-'+name.replaceAll('/','-')+'.png'),scale:'css',animations:'disabled'});
    }
    const measured=await sample(page,selectors);
    samples.push({screen:name,...route,...measured});
    if(phone && !baseline && ['practice/reading','word/station','rewards/streak','celebration/one','register'].includes(name)){
      const style=await page.addStyleTag({content:':root{--sp-inset-top:47px!important}'});
      try{
        const band=await sample(page,[]);
        assert(band.notch.every((v,i)=>Math.abs(v-band.browserTint[i])<=2),name+' simulated 47px inset '+JSON.stringify(band));
      }finally{await style.evaluate(n=>n.remove());}
    }

  }
  let documentVisit=0;
  async function open(path,selector){
    documentVisit+=1;
    await page.goto(origin+'/?theme-qa='+encodeURIComponent(path)+'&visit='+documentVisit+'#/'+path);
    await page.locator(selector).first().waitFor();
    await page.waitForFunction(()=>!document.querySelector('[data-route-phase]'));
  }
  try {
    for(const [path,selector,probes] of screens){
      if(baseline && addedScreens.has(path))continue;
      if(path==='classroom')store.role='teacher';
      await open(path,selector); await check(path,probes);
      if(path==='practice/reading'){
        await page.locator('.pr-option').first().click();await check('exercise-selected',['.pr-option.pr-picked span','.pr-footer .pr-primary']);
      }
      if(path.startsWith('practice/conversation')){
        await page.getByRole('button',{name:'Ответить текстом'}).click();await check('conversation-text',['.talk-input textarea|placeholder','.talk-send|icon']);
      }
      if(path==='call'){
        store.age=12;await open('call','.lc-start:disabled');await check('call-age-limit',['.lc-scene p','.lc-start']);
        store.age=18;
      }
      if(path==='404'){
        assert.equal(await page.locator('.sp-not-found-scene a').getAttribute('href'),'/#/home');
        await page.locator('.sp-not-found-scene a').click();await page.locator('.sp-home').waitFor();
      }
      if(path==='settings'){
        await page.getByText('Оформление',{exact:true}).click();
        await check('theme-choice',['.pref-choices button[aria-pressed=true]','.pref-choices button[aria-pressed=false]']);
      }
      if(path.includes('section=materials')){
        await page.locator('.cc-primary').first().click();await page.locator('dialog[open]').waitFor();
        await check('classroom-dialog',['.cc-dialog h2','.cc-dialog .cc-field','.cc-dialog input|input','.cc-dialog textarea|input','.cc-dialog .cc-primary','.cc-dialog .cc-secondary']);
      }
      if(path==='rewards/streak'){
        await page.locator('.rw-badge').first().click();await check('reward-dialog',['.rw-detail h2','.rw-detail p','.rw-detail small','.rw-detail .rw-primary']);
      }
    }
    store.role=null;await open('onboarding','.sp-roles');await page.locator('.sp-role').first().click();
    await check('onboarding',['.sp-wizard-main h1','.sp-role.is-selected strong','.sp-role.is-selected small','.sp-wizard-main>.sp-dark-button']);
    if(!baseline){
      const next=page.locator('.sp-wizard-main > .sp-dark-button');
      await next.click();await page.locator('.student-range').waitFor();
      await check('onboarding-age',['.student-range label','.student-range-value strong','.student-range-marks span','.student-adjust|icon']);
      await next.click();await page.locator('.student-school-choice label').first().click();
      await check('onboarding-school',['.student-school-choice .is-selected strong','.student-school-choice .is-selected small','.student-range-value strong']);
      await next.click();await page.locator('.student-range').waitFor();
      await check('onboarding-level',['.student-range label','.student-range-value strong','.student-range p','.sp-wide-link small']);
    }
    store.signed=false;
    await open('register','.sp-auth-form');await check('register',['.sp-auth-formbox h1','.sp-auth-art .sp-logo','.sp-auth-form input|placeholder','.sp-auth-submit','.sp-auth-switch a']);
    await open('login','.sp-auth-form');await check('login',['.sp-auth-formbox h1','.sp-auth-form input|placeholder','.sp-auth-submit','.sp-forgot','.sp-auth-switch a']);
    if(theme==='dark'){
      await page.evaluate(()=>localStorage.clear());
      await page.emulateMedia({colorScheme:'dark'});
      await page.reload();await page.locator('.sp-auth-form').waitFor();
      assert.equal(await page.locator('html').getAttribute('data-theme'),'light','New session defaults to light even on a dark OS');
      store.signed=true;store.role='student';store.theme='light';
      await open('settings','.pref-list');await page.getByText('Оформление',{exact:true}).click();
      await page.getByRole('button',{name:'Как на устройстве'}).click();
      await page.waitForFunction(()=>document.documentElement.dataset.theme==='dark');
      await page.emulateMedia({colorScheme:'light'});await page.waitForFunction(()=>document.documentElement.dataset.theme==='light');
      await page.getByRole('button',{name:'Тёмное'}).click();await page.waitForFunction(()=>document.documentElement.dataset.theme==='dark');
      await page.reload();await page.locator('.pref-list').waitFor();
      assert.equal(await page.evaluate(()=>localStorage.getItem('speechy-theme-v2')),'dark');
      assert.equal(await page.locator('html').getAttribute('data-theme'),'dark');
    }
    assert.deepEqual(errors,[]);
    return samples;
  }finally{await context.close();}
}

await mkdir(out,{recursive:true});
const result={origin,runs:{},failures:[]};
for(const [name,engine,device] of [['desktop',chromium,{viewport:{width:1280,height:840}}],['phone',webkit,{...devices['iPhone 13'],viewport:{width:393,height:852}}]]){
  if(subset && subset!==name)continue;
  const browser=await engine.launch(name==='desktop'&&process.env.PLAYWRIGHT_CHROME?{executablePath:process.env.PLAYWRIGHT_CHROME}:{});
  try{for(const theme of ['dark','light']){
    const key=name+'-'+theme, samples=await run(browser,device,key,theme);result.runs[key]=samples;
    for(const s of samples){
      for(const v of s.values)if(v.ratio<v.limit || (theme==='dark'&&v.scheme!=='dark')){
        result.failures.push({run:key,screen:s.screen,selector:v.selector,ratio:v.ratio,limit:v.limit,scheme:v.scheme});
      }
      if(name==='phone' && !s.screen.includes('dialog') && (s.top.some((v,i)=>v!==s.browserTint[i]) || (theme==='dark' && Math.max(...s.browserTint)>130))){
        result.failures.push({run:key,screen:s.screen,tint:s.browserTint,top:s.top});
      }
    }
    await writeFile(join(out,'measurements.json'),JSON.stringify(result,null,2));console.log(key,samples.length,'screens');
  }}finally{await browser.close();}
}
console.log('Contrast findings',result.failures.length);
if(!baseline)assert.deepEqual(result.failures,[]);
