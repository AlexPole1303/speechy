// node tests/page-motion.mjs https://YOUR-SPEECHY-ORIGIN [output JSON]
// The production frontend receives deterministic, in-memory API fixtures. No account is created.
import {installedContext} from './installed-phone.mjs';
import assert from 'node:assert/strict';
import {mkdir, writeFile} from 'node:fs/promises';
import {dirname,resolve} from 'node:path';
import {chromium,webkit,devices} from 'playwright';

if (!process.argv[2]) throw new Error('Provide the URL of the Speechy application under test.');
const origin = new URL(process.argv[2]).origin;
const output = resolve(process.argv[3] || 'test-results/page-motion.json');
const words = ['station','shelf','ferry','borrow','morning','ticket'].map((term,index)=>({id:'m'+index,term,meaning:['станция','полка','паром','брать взаймы','утро','билет'][index],ipa:'',senses:[]}));
const badges = {currentStreak:1,bestStreak:1,week:Array.from({length:7},(_,i)=>({date:'2026-12-'+(10+i),active:i===0,today:i===0})),goal:{target:3,progress:1},badges:[{id:'one',path:'streak',target:1,progress:1,xp:5,earned:true,seen:true}],metrics:{streak:1,practice:0,conversation:0,class:0},earnedCount:1,totalCount:1,bonusXp:5};
function fixture() {
  const user={id:'motion-user',username:'motion',name:'Аня',role:'student',level:'A2',goal:1,sound:false};
  const stats={today:'2026-12-10',streak:1,days:[],completedToday:0,total:1,xp:5,skillRatings:{reading:400}};
  const drafts=new Map(), actions=[];
  const savedCall={callId:'00000000-0000-4000-8000-000000000001',attemptId:'00000000-0000-4000-8000-000000000002',createdAt:'2026-12-10T09:00:00Z',selection:{topic:'travel',goal:'fluency',level:'B1'},xp:8};
  const learnerTurn={role:'user',text:'When does the train leave?',turnId:'m1'};
  let signed=true,attempt=null;
  return {user,actions,setSigned(value){signed=value},api(input){
    actions.push(input.action);
    switch(input.action){
      case 'state':return signed?{user,stats,word:words[0],dictionary:words.slice(0,2),favorites:words.slice(1,2),assignments:[],classes:[],rewards:badges,preferences:{theme:'light',language:'ru'}}:{user:null};
      case 'word.search':return {words:words.filter(w=>!input.query||w.term.includes(input.query)),more:false,total:words.length};
      case 'word.get':return {word:words.find(w=>w.id===input.id)};
      case 'lesson.list':return {lessons:words.slice(0,4).map((w,i)=>({id:'lesson'+i,title:w.term,itemCount:2,level:'A2',updatedAt:'2026-12-10'}))};
      case 'live.history':return {calls:[savedCall]};
      case 'live.summary':assert.equal(input.callId,savedCall.callId);return {...savedCall,practised:true,learnerTurns:[learnerTurn],turns:[learnerTurn,{role:'assistant',text:'At nine.',turnId:'m2'}]};
      case 'recommendation.call':return {words:[],pronunciation:[],suggestions:[]};
      case 'ai.generate':assert.equal(input.workflow,'teacher-lesson');return {title:'Train times',items:[{id:'motion-exercise',type:'choice',prompt:'When does the train leave?',options:['At nine.','At ten.'],answer:'At nine.',explanation:'The timetable says nine.'}]};
      case 'lesson.save':{
        const {action,clientDraftId,...values}=input, id=input.id||clientDraftId;
        const lesson={...values,id,version:(drafts.get(id)?.version||0)+1};
        drafts.set(id,lesson);return {lesson};
      }
      case 'lesson.get':return {lesson:drafts.get(input.id)};
      case 'practice.start':assert.equal(input.kind,'reading');
        attempt??={id:'a',kind:'reading',level:'A2',title:'Чтение',position:0,answers:[],score:0,showAnswers:true,finished:false,total:2,items:[{id:'colour',type:'multi',prompt:'Which are colours?',options:['Red','Blue','Table']},{id:'order',type:'order',prompt:'Put the words in order.',options:['I','like','English']}]};return {attempt};
      case 'practice.answer':attempt={...attempt,position:input.index+1,score:input.index+1,answers:[...attempt.answers,{index:input.index,itemId:attempt.items[input.index].id,answer:input.answer,correct:true}]};return {attempt,correct:true,expected:input.answer,explanation:'Верно.'};
      case 'practice.finish':attempt={...attempt,finished:true};return {attempt,total:2,correct:2,xp:9,streak:1,newBadges:[]};
      case 'telegram.status':return {enabled:false};
      default:return {ok:true};
    }
  }};
}

// Only the test runner instruments frames. No observers or animation loop ship with the application.
function observe({fallback}) {
  const events=[],bad=[],phases=[],tasks=[],longFrames=[],gaps=[],slowRoutes=[],snapshots=[],directions=[],liveTaps=[];
  let previous, handle, started, active=false, trustedTouchTaps=0;
  const native=Document.prototype.startViewTransition;
  if(fallback) Object.defineProperty(Document.prototype,'startViewTransition',{configurable:true,value:undefined});
  else if(native) Document.prototype.startViewTransition=function(...args){
    const tracking=active, direction=document.documentElement.dataset.navDirection;
    const transition=native.apply(this,args);
    if(tracking){
      directions.push(direction);
      transition.ready.then(()=>{
        const root=document.documentElement, previous=getComputedStyle(root,'::view-transition-old(speechy-out)');
        // Inspect the departing image and the live, interactive destination in the same frame.
        const animations=document.getAnimations().map(a=>a.animationName).filter(Boolean);
        const rule=getComputedStyle(root);
        const surface=document.querySelector('[data-route-phase=entering]');
        const live=surface?.getAnimations().some(a=>!a.animationName && a.effect.getKeyframes().some(f=>f.opacity==='0.55'));
        snapshots.push({direction,old:previous.animationName,live:Boolean(live),
          oldX:parseFloat(rule.getPropertyValue('--sp-prev-x')),newX:parseFloat(rule.getPropertyValue('--sp-next-x')),
          concurrent:Boolean(live && animations.includes('sp-leave-screen'))});
      },()=>{});
    }
    return transition;
  };
  const supports=PerformanceObserver.supportedEntryTypes || [];
  for(const [kind,target] of [['longtask',tasks],['long-animation-frame',longFrames]]){
    if(!supports.includes(kind))continue;
    const watcher=new PerformanceObserver(entries=>{if(active)for(const e of entries.getEntries())target.push(Math.round(e.duration));});
    watcher.observe({type:kind});
  }
  const phase=new MutationObserver(records=>{
    for(const entry of records){const value=entry.target.getAttribute('data-route-phase');if(value)phases.push(value);}
  });
  phase.observe(document,{subtree:true,attributes:true,attributeFilter:['data-route-phase']});
  const gestures=window.__motionGestures=[];
  for(const name of ['pointerdown','pointerup','click'])document.addEventListener(name,event=>{
    const target=event.target.closest('button,a,input,textarea') || event.target;
    gestures.push({event:name,control:target.className||target.tagName,text:target.textContent?.trim().slice(0,20),x:event.clientX,y:event.clientY,scroll:scrollY,scale:visualViewport?.scale});
    if(gestures.length>20)gestures.splice(0,gestures.length-20);
  },true);
  document.addEventListener('pointerdown',event=>{
    if(active && event.isTrusted && event.pointerType==='touch')trustedTouchTaps++;
    if(active && event.isTrusted && event.target.closest('[data-route-phase=entering]')){
      const control=event.target.closest('button,a,input,textarea');
      if(control)liveTaps.push((control.closest('.sp-word-row') || control).classList[0] || control.tagName);
    }
  },true);
  document.addEventListener('animationstart',event=>{
    if(!active)return;
    events.push(event.animationName);
    for(const a of event.target.getAnimations()){
      if(!a.animationName || !/^(?:sp-|rw-|cc-|pr-|lc-|tc-)/.test(a.animationName))continue;
      for(const frame of a.effect.getKeyframes())for(const key of Object.keys(frame)){
        if(!['opacity','transform','offset','easing','composite','computedOffset'].includes(key))bad.push(a.animationName+':'+key);
      }
    }
  },true);
  window.__motion={start(){active=true;previous=undefined;started=performance.now();
    const frame=t=>{if(previous!==undefined){const gap=t-previous;gaps.push(gap);if(gap>50.2)slowRoutes.push({route:location.hash.split('?')[0],ms:+gap.toFixed(1)});}previous=t;handle=requestAnimationFrame(frame)};handle=requestAnimationFrame(frame);
  },end(){active=false;cancelAnimationFrame(handle);const sorted=gaps.sort((a,b)=>a-b);
    const quantile=q=>+(sorted[Math.round((sorted.length-1)*q)]||0).toFixed(2);
    return {durationMs:Math.round(performance.now()-started),frameIntervals:gaps.length,p95:quantile(.95),max:quantile(1),over50ms:gaps.filter(t=>t>50.2).length,
      longTasks:supports.includes('longtask')?tasks:null,longAnimationFrames:supports.includes('long-animation-frame')?longFrames:null,
      nativeAvailable:typeof native==='function',nativeCalls:directions.length,nativeDirections:[...new Set(directions)],liveControlsTapped:[...new Set(liveTaps)],trustedTouchTaps,
      nativeSnapshots:[...new Map(snapshots.toSorted((a,b)=>Number(a.concurrent)-Number(b.concurrent)).map(s=>[s.direction,s])).values()],
      slowRoutes,phases:[...new Set(phases)],animations:[...new Set(events)],unexpectedProperties:[...new Set(bad)]};
  }};
}

async function run(browser, options) {
  const data=fixture(), context=await installedContext(browser,{...options.device,colorScheme:'light',reducedMotion:options.reduced?'reduce':'no-preference',locale:'ru-RU',serviceWorkers:'block'});
  await context.addInitScript(observe,{fallback:Boolean(options.fallback)});
  await context.route('**/api/speechy',async route=>route.fulfill({json:data.api(route.request().postDataJSON())}));
  const page=await context.newPage(),errors=[],network=[],layoutIssues=new Map(),instantResets=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('requestfailed',request=>network.push({path:new URL(request.url()).pathname,error:request.failure()?.errorText}));
  page.on('response',response=>{if(response.status()>=400)network.push({path:new URL(response.url()).pathname,status:response.status()});});
  const visible=s=>page.locator(s).first().waitFor({state:'visible',timeout:8500});
  const button=(name,exact=true)=>page.getByRole('button',{name,exact});
  async function directTap(selector){
    const control=typeof selector==='string'?page.locator(selector).first():selector;
    await control.waitFor({state:'visible',timeout:8500});
    const pos=await control.evaluate(async n=>{
      const before=scrollY;
      n.scrollIntoView({block:'center',behavior:'instant'});
      // Input is dispatched through the OS/compositor. Give a programmatic
      // scroll a presented frame, just as a person would see before tapping.
      if(before!==scrollY) await new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done)));
      const r=n.getBoundingClientRect(), x=r.x+r.width/2, y=r.y+r.height/2, target=document.elementFromPoint(x,y);
      window.__motionGestures.push({event:'aim',control:n.className||n.tagName,x,y,scroll:scrollY,scale:visualViewport?.scale,
        width:[innerWidth,document.documentElement.clientWidth,document.documentElement.scrollWidth,visualViewport?.width],height:[innerHeight,visualViewport?.height]});
      const {clientWidth,scrollWidth}=document.documentElement, overflow=scrollWidth-clientWidth;
      const fields=overflow>1?[...document.querySelectorAll('label')].filter(el=>el.clientWidth>0&&el.scrollWidth>el.clientWidth+1)
        .map(el=>({label:el.firstChild?.textContent?.trim().slice(0,45),width:el.clientWidth,scrollWidth:el.scrollWidth})):undefined;
      return {x,y,hit:n.contains(target),target:target?.tagName+'.'+target?.className,phase:document.querySelector('[data-route-phase]')?.dataset.routePhase,
        overflow,...(overflow>1?{hash:location.hash,clientWidth,scrollWidth,fields}:{})};
    });
    assert(pos.hit,selector+' hit test failed: '+JSON.stringify(pos));
    // Keep testing navigation when the control is hittable. The process still fails after writing every observed layout regression.
    if(options.touch&&pos.overflow>1)layoutIssues.set(pos.hash,{hash:pos.hash,control:String(selector),width:pos.clientWidth,scrollWidth:pos.scrollWidth,fields:pos.fields});
    if(options.touch)await page.touchscreen.tap(pos.x,pos.y);else await page.mouse.click(pos.x,pos.y);
  }
  async function dragToken(){
    const [from,to]=await page.locator('.pr-builder').evaluate(builder=>{
      builder.scrollIntoView({block:'center',behavior:'instant'});
      return [builder.querySelector('.pr-word-pool button'),builder.querySelector('.pr-sequence')].map(node=>{
        const box=node.getBoundingClientRect();return {x:box.x+box.width/2,y:box.y+box.height/2};
      });
    });
    const touch=options.touch && browser.browserType().name()==='chromium';
    const cdp=touch?await context.newCDPSession(page):null;
    try{
      if(touch){await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{...from,id:1}]});await visible('[data-pr-lifted]');}
      else{await page.mouse.move(from.x,from.y);await page.mouse.down();}
      for(let step=1;step<=7;step++){
        const x=from.x+(to.x-from.x)*step/7,y=from.y+(to.y-from.y)*step/7;
        if(touch)await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x,y,id:1}]});
        else await page.mouse.move(x,y);
      }
      if(touch)await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});else await page.mouse.up();
      await visible('.pr-sequence .pr-tile');
      return touch?'touch':'mouse';
    }finally{await cdp?.detach();}
  }
  async function route(hash,selector){await page.evaluate(hash=>{location.hash='/'+hash;},hash);await visible(selector);}
  async function ready(){await page.waitForFunction(()=>!document.querySelector('[data-route-phase]'),null,{timeout:5000});}
  async function nativeReduced(){
    const observed=await page.evaluate(async()=>{
      const describe=a=>({
        kind:a.constructor.name,property:a.animationName||a.transitionProperty||'',pseudo:a.effect?.pseudoElement,
        duration:a.effect?.getComputedTiming().duration,delay:a.effect?.getTiming().delay
      });
      const current=document.getAnimations().filter(a=>a.playState==='running');
      // WebKit exposes the site's 0.01 ms reduced-motion reset on pseudo-elements until the next rendering update.
      const resets=current.filter(a=>{const fx=describe(a);return fx.kind==='CSSTransition'&&['::before','::after'].includes(fx.pseudo)&&fx.duration<=.011&&fx.delay===0;});
      if(!resets.length)return {active:current.map(describe),resets:[]};
      const summaries=resets.map(describe);
      await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
      return {active:current.filter(a=>!resets.includes(a)||a.playState==='running').map(describe),resets:summaries};
    });
    if(observed.resets.length)instantResets.push({hash:await page.evaluate(()=>location.hash),count:observed.resets.length,properties:[...new Set(observed.resets.map(a=>a.property))],durationMs:Math.max(...observed.resets.map(a=>a.duration))});
    return observed.active;
  }
  async function checkCallRoutes(){
    const actionsAtEntry=data.actions.length;
    await page.evaluate(()=>{
      // WebKit exposes mediaDevices after the secure document has loaded.
      const mic=window.__motionMic={requests:0,deny:null};
      Object.defineProperty(Object.getPrototypeOf(navigator.mediaDevices),'getUserMedia',{configurable:true,value:()=>{
        mic.requests++;return new Promise((_resolve,reject)=>{mic.deny=()=>reject(new DOMException('Permission denied','NotAllowedError'));});
      }});
    });
    await route('practice/conversation?topic=At+the+station','.lc-topic-grid');
    assert.equal(await page.locator('.lc-custom input').inputValue(),'At the station');
    assert.equal(await page.locator('.lc-dial').count(),0);
    await directTap(button('История звонков'));await visible('.lc-history button');
    await directTap('.lc-history button');await visible('.lc-summary .lc-transcript');
    assert.equal(await page.locator('.lc-score strong').textContent(),'+8 XP');
    await directTap('.lc-transcript summary');await visible('.lc-transcript[open] li');
    assert.equal(await page.locator('.lc-transcript li').count(),2);
    await directTap(button('Назад'));await visible('.lc-history button');
    await directTap(button('Назад'));await visible('.lc-custom input');
    assert.equal(await page.locator('.lc-custom input').inputValue(),'At the station');
    await directTap('.lc-custom button[type=submit]');await visible('.lc-goals');
    await directTap(button(/^Беглость/,false));await visible('.lc-levels');
    const level=()=>page.locator('.lc-levels [aria-pressed=true] strong').textContent();
    const defaultLevel=await level();assert.equal(defaultLevel,data.user.level);
    await directTap(button('Назад'));await visible('.lc-goals');
    assert.equal(await button(/^Беглость/,false).getAttribute('aria-pressed'),'true');
    await directTap(button(/^Лексика/,false));await visible('.lc-levels');
    await directTap(button(/^B1/,false));assert.equal(await level(),'B1');
    if(options.reduced)assert.deepEqual(await nativeReduced(),[]);
    assert.equal(await page.evaluate(()=>window.__motionMic.requests),0);
    await directTap('.lc-dial');await visible('.lc-view');
    await page.evaluate(()=>window.__motionMic.deny());
    await visible('.lc-step-level [role=alert]');
    assert.match(await page.locator('.lc-step-level [role=alert]').textContent(),/Разрешите микрофон/);
    assert.equal(await level(),'B1');
    const micRequests=await page.evaluate(()=>window.__motionMic.requests);assert.equal(micRequests,1);
    const callActions=data.actions.slice(actionsAtEntry);
    assert(callActions.includes('live.summary')&&callActions.includes('live.history'));
    assert(!callActions.some(action=>['chat.turn','practice.start','live.start'].includes(action)));
    return {prefilledTopic:'At the station',historyXp:8,transcriptTurns:2,defaultLevel,chosenLevel:await level(),micRequests,returnedAfterDenial:true};
  }
  async function checkEditorRoutes(){
    await directTap(button('Создать урок'));await visible('.tc-method-list');
    const methods=await page.locator('.tc-method-list a').evaluateAll(nodes=>nodes.map(a=>new URLSearchParams(a.hash.split('?')[1]).get('mode')));
    assert.deepEqual(methods,['photo','text','scratch','manual']);
    const choose=mode=>directTap('.tc-method-list a[href*="mode='+mode+'"]');
    await choose('photo');await visible('.cq-source');
    await directTap(button('Вставить текст'));await visible('.cq-transcript');
    await directTap(button('Выбрать другой источник'));await visible('.cq-source');
    await directTap(button('К выбору способа'));await visible('.tc-method-list');
    await choose('text');await visible('.tc-generate-form textarea[name=source]');
    const source='The train to Brighton leaves at nine. Please bring your ticket.';
    await page.locator('.tc-generate-form textarea[name=source]').fill(source);
    await page.locator('.tc-generate-form input[name=count]').fill('1');
    await directTap('.tc-generate-form button[type=submit]');await visible('.cc-editor-layout[data-editor-step=exercises]');
    await directTap(button('Предпросмотр'));await visible('.cc-preview-exercise');
    assert(await page.locator('.cc-preview-exercise').getByText('When does the train leave?',{exact:true}).isVisible());
    await directTap(page.getByRole('dialog').getByRole('button',{name:'Закрыть',exact:true}));
    await page.locator('.cc-preview-exercise').waitFor({state:'hidden',timeout:8500});
    await directTap(button('К настройкам урока'));await visible('.tc-generate-form textarea[name=source]');
    assert.equal(await page.locator('.tc-generate-form textarea[name=source]').inputValue(),source);
    await directTap(button('К выбору способа'));await visible('.tc-method-list');
    await choose('scratch');await visible('.tc-generate-form input[name=topic]');
    assert.equal(await page.locator('.tc-generate-form textarea[name=source]').count(),0);
    await page.locator('.tc-generate-form input[name=topic]').fill('Weekend plans');
    await directTap(button('Сохранить параметры'));
    await page.getByText('Параметры сохранены в библиотеке.',{exact:true}).waitFor({state:'visible',timeout:8500});
    await directTap(button('К выбору способа'));await visible('.tc-method-list');
    await choose('manual');await visible('.cc-editor-layout[data-editor-step=material]');
    await directTap(button('К упражнениям'));await visible('.cc-editor-layout[data-editor-step=exercises]');
    await page.goBack();await visible('.cc-editor-layout[data-editor-step=material]');
    if(options.reduced)assert.deepEqual(await nativeReduced(),[]);
    return {methods,photoSourceReview:true,textGenerationPreviewAndReturn:true,scratchSettingsSaved:true,manualExercisesAndBack:true};
  }
  async function captureExample() {
    const folder=resolve(process.env.SPEECHY_MOTION_CAPTURE);
    await mkdir(folder,{recursive:true});
    data.user.role='student';
    await page.goto(origin+'/?motion-sample=1#/home');
    await visible('.sp-skill-card');
    await page.evaluate(()=>document.fonts.ready);
    await ready();
    await page.screenshot({path:resolve(folder,'01-home.png'),animations:'disabled'});
    await page.evaluate(()=>{
      const native=Document.prototype.startViewTransition;
      Document.prototype.startViewTransition=function(...args){
        const transition=native.apply(this,args);
        transition.ready.then(()=>{
          const scene=document.querySelector('[data-route-phase=entering]');
          const active=document.getAnimations().filter(a=>a.animationName==='sp-leave-screen' || (!a.animationName && a.effect.target===scene));
          for(const animation of active){
            animation.pause();
            animation.currentTime=100;
          }
          window.__motionExample=active;
        },()=>{});
        return transition;
      };
    });
    await route('dictionary','.sp-word-list');
    await page.waitForFunction(()=>window.__motionExample?.length===2);
    await page.screenshot({path:resolve(folder,'02-transition-100ms.png'),animations:'allow'});
    await page.evaluate(()=>window.__motionExample.forEach(animation=>animation.play()));
    await ready();
    await page.screenshot({path:resolve(folder,'03-dictionary.png'),animations:'disabled'});
  }
  try{
    await page.goto(origin+'/#/home');await page.locator('.sp-skill-card').first().waitFor({state:'visible',timeout:25_000});
    const build=await page.locator('script[type=module][src]').first().getAttribute('src');
    await page.evaluate(()=>document.fonts.ready);await ready();
    await page.evaluate(()=>window.__motion.start());
    // Select, undo and submit while entry effects are still running, using physical pointer events.
    await directTap('a[href="#/practice/reading"]');await visible('.pr-option');await directTap('.pr-option');
    await page.waitForFunction(()=>document.querySelector('.pr-option')?.getAttribute('aria-pressed')==='true');
    await directTap('.pr-option');await page.waitForFunction(()=>document.querySelector('.pr-option')?.getAttribute('aria-pressed')==='false');
    await directTap('.pr-option');await directTap('.pr-option:nth-child(2)');await directTap('.pr-footer [type=submit]');await visible('.pr-feedback');
    await directTap('.pr-footer .pr-primary');await visible('.pr-builder');const dragInput=await dragToken();
    await directTap('.pr-word-pool .pr-tile:not(:disabled)');await directTap('.pr-word-pool .pr-tile:not(:disabled)');
    await directTap('.pr-footer [type=submit]');await visible('.pr-feedback');await directTap('.pr-footer .pr-primary');
    await visible('.pr-result');
    const resultAnimation=await page.locator('.pr-result-owl').evaluate(node=>getComputedStyle(node).animationName);
    assert.equal(resultAnimation,options.reduced?'none':'sp-result-in');
    if(options.reduced)assert.deepEqual(await nativeReduced(),[]);
    await route('dictionary','.sp-word-row');const entries=await page.locator('.sp-word-row').evaluateAll(nodes=>nodes.map(n=>getComputedStyle(n).animationName));
    assert.equal(entries.filter(name=>name.includes('sp-item-in')).length,options.reduced?0:4);
    await directTap('.sp-word-row a');await visible('.sp-word-body');await directTap('.sp-word-back');await visible('.sp-word-list');
    await route('profile','.sp-settings-form');await route('settings','.pref-list');await page.getByText('Оформление',{exact:true}).click();await visible('.pref-choices');
    await route('favorites','.pref-list');await route('reminders','.pref-mascot');await route('account','.pref-account');
    await route('handbook','.hb-row');await directTap('.hb-row');await visible('.hb-reader');await directTap('.hb-answer-options button');
    await visible('.hb-answer-options button[aria-pressed=true]');await directTap('.hb-check:enabled');await visible('.hb-response');
    await route('training','.sl-formats');await directTap('.sl-formats button[aria-pressed=false]');await directTap('.sl-length button[aria-pressed=false]');
    const call=await checkCallRoutes();
    await route('streak','.rw-streak');await route('rewards/streak','.rw-badge');await directTap('.rw-badge');await visible('dialog[open]');
    await directTap('dialog[open] .rw-primary');await visible('.rw-celebration');if(options.reduced)assert.deepEqual(await nativeReduced(),[]);
    // Only the latest navigation can settle. A back gesture must still resolve to the previous hash entry.
    await page.evaluate(async()=>{for(const section of ['dictionary','home','account','handbook']){location.hash='/'+section;await new Promise(r=>setTimeout(r,19));}});
    await visible('.hb-page');await ready();assert.equal(await page.evaluate(()=>location.hash),'#/handbook');
    await page.goBack();await visible('.pref-account');await ready();
    const sample=await page.evaluate(()=>window.__motion.end());
    assert.equal(sample.unexpectedProperties.length,0);assert(sample.frameIntervals>30);assert.deepEqual(errors,[]);
    if(options.reduced){assert.deepEqual(sample.phases,[]);assert.deepEqual(sample.animations,[]);assert.equal(sample.nativeCalls,0);}
    else{
      assert(sample.phases.includes('leaving')&&sample.phases.includes('entering'));assert(sample.animations.includes('sp-item-in'));
      assert(sample.liveControlsTapped.length>0,'A trusted pointer must reach a live control before the page entrance finishes.');
      if(sample.nativeAvailable && !options.fallback){
        assert.deepEqual([...sample.nativeDirections].sort(),['back','forward']);
        assert.equal(sample.nativeSnapshots.length,2);
        for(const s of sample.nativeSnapshots){
          assert.equal(s.old,'sp-leave-screen');assert.equal(s.live,true,JSON.stringify(s));assert.equal(s.concurrent,true,JSON.stringify(s));
          assert.equal(Math.sign(s.newX),s.direction==='back'?-1:1);assert.equal(Math.sign(s.oldX),-Math.sign(s.newX));
        }
      }else assert.equal(sample.nativeCalls,0);
    }
    // Teacher and anonymous flows are checked separately so a reload does not discard collected frame timings.
    data.user.role='teacher';await page.goto(origin+'/?motion-teacher=1#/library');await visible('.cc-library-grid');
    await page.evaluate(()=>window.__motion.start());
    const editor=await checkEditorRoutes();
    await route('classroom','.cc-hub-links');await directTap('.cc-hub-foot button');await visible('.cc-dialog[open]');
    await page.keyboard.press('Escape');await page.locator('.cc-dialog[open]').waitFor({state:'hidden',timeout:5000});
    await route('reports','.cc-view h1');
    const teacherMotion=await page.evaluate(()=>window.__motion.end());
    assert.deepEqual(teacherMotion.unexpectedProperties,[]);
    if(options.touch)assert(sample.trustedTouchTaps>0 && teacherMotion.trustedTouchTaps>0);
    if(options.reduced){assert.deepEqual(teacherMotion.phases,[]);assert.deepEqual(teacherMotion.animations,[]);assert.equal(teacherMotion.nativeCalls,0);}
    data.setSigned(false);await page.goto(origin+'/?motion-guest=1#/register');await visible('.sp-auth-form');await directTap('.sp-auth-switch a');
    await page.waitForFunction(()=>location.hash==='#/login' && document.querySelector('.sp-forgot'));await ready();
    await directTap('.sp-forgot');await visible('.sp-auth-form input[name=recoveryCode]');await ready();
    data.setSigned(true);data.user.role=null;await page.goto(origin+'/?motion-setup=1#/onboarding');
    await visible('.sp-roles');await directTap('.sp-role');await directTap('.sp-wizard-main > .sp-dark-button');
    await visible('.student-range');await directTap('.sp-wizard-main > .sp-dark-button');
    await visible('.student-school-choice');await directTap('.student-school-choice label');await directTap('.sp-wizard-main > .sp-dark-button');
    await visible('.student-range');await directTap('.student-adjust:last-child');
    await directTap('.sp-wide-link');await visible('.sp-quiz-option');await directTap('.sp-quiz-option');
    await page.waitForFunction(()=>Boolean(document.querySelector('.sp-quiz-option[aria-pressed=true]')));
    if(options.reduced)assert.deepEqual(await nativeReduced(),[]);
    if(process.env.SPEECHY_MOTION_CAPTURE && options.touch && !options.fallback && !options.reduced && browser.browserType().name()==='chromium') await captureExample();
    assert.deepEqual(errors,[]);return {engine:browser.version(),build,viewport:page.viewportSize(),reducedMotion:Boolean(options.reduced),forcedFallback:Boolean(options.fallback),dragInput,resultAnimation,call,editor,teacherMotion,layoutIssues:[...layoutIssues.values()],instantResets,...sample};
  }catch(error){
    const diagnostic=await page.evaluate(()=>({hash:location.hash,title:document.title,page:document.body?.innerText.slice(0,125),position:scrollY,phase:document.querySelector('[data-route-phase]')?.dataset.routePhase,events:window.__motionGestures})).catch(()=>null);
    throw new Error(error.message+'\n'+JSON.stringify({diagnostic,errors,network:network.slice(-8)}),{cause:error});
  }finally{await context.close();}
}

const results = {origin,fixture:'In-memory accounts, exercises, generated lesson and historical call. The microphone permission prompt is held and denied by the test. No production API writes.',runs:{}};
const only = process.env.SPEECHY_MOTION_RUN;
const phone = {...devices['iPhone 13'],viewport:{width:393,height:852}};
const save = async () => {
  await mkdir(dirname(output),{recursive:true});
  await writeFile(output,JSON.stringify(results,null,2)+'\n');
};
if (!only?.startsWith('webkit')) {
  const browser = await chromium.launch(process.env.PLAYWRIGHT_CHROME ? {executablePath:process.env.PLAYWRIGHT_CHROME} : {});
  try {
    const desktop = {device:{viewport:{width:1280,height:800}},touch:false};
    const mobile = {device:phone,touch:true};
    for (const [name,settings] of Object.entries({desktop,phone:mobile,reduced:{...mobile,reduced:true},fallback:{...mobile,fallback:true}})) {
      if (only && only !== name) continue;
      results.runs[name] = await run(browser,settings);
      await save();
      console.log(name,results.runs[name].p95+' ms p95');
    }
  } finally { await browser.close(); }
}
if (!only || only === 'webkit' || only === 'webkitReduced') {
  const browser = await webkit.launch(process.env.PLAYWRIGHT_WEBKIT ? {executablePath:process.env.PLAYWRIGHT_WEBKIT} : {});
  try {
    for(const [name,reduced] of [['webkit',false],['webkitReduced',true]]){
      if(only==='webkitReduced'&&!reduced)continue;
      results.runs[name]=await run(browser,{device:phone,touch:true,reduced});await save();
      console.log(name,results.runs[name].p95+' ms p95');
    }
  }
  finally { await browser.close(); }
}
await save();
for(const [name,run] of Object.entries(results.runs))assert.deepEqual(run.layoutIssues,[],name+' mobile viewport overflow; see '+output);
console.log('PASS',output);
