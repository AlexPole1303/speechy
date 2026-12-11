// node tests/tile-drag.mjs URL [report.json]. API data stays in this browser context.
import {installedContext} from './installed-phone.mjs';
import assert from 'node:assert/strict';
import {dirname,resolve} from 'node:path';
import {mkdir,writeFile} from 'node:fs/promises';
import {chromium,devices,webkit} from 'playwright';

const origin=new URL(process.argv[2]).origin;
const output=resolve(process.argv[3]||'test-results/tile-drag.json');
const state={user:{id:'qa-tiles',username:'sample',name:'Аня',role:'student',level:'A2',goal:1,sound:false},
  preferences:{theme:'dark',language:'ru'},stats:{today:'2026-12-10',streak:0,total:0,days:[],completedToday:0,xp:0},dictionary:[],classes:[],assignments:[],favorites:[]};
const items={
  puzzle:{type:'order',options:['I','study','English','daily']},
  vocab:{type:'bank',options:['She','likes','the','music','music']},
  grammar:{type:'match',left:['station','ticket','train'],right:['поезд','станция','билет']},
  daily:{type:'bank',options:Array.from({length:78},(_,i)=>'station '+(i+1))}
};
function answer({action,kind}) {
  if(action==='state')return state;
  if(action==='practice.start')return {attempt:{id:'sample-'+kind,kind,level:'A2',title:'Соберите фразу',position:0,answers:[],score:0,showAnswers:true,finished:false,total:1,items:[{...items[kind],id:'sample',prompt:'Составьте предложение.',context:'We study at the station.'}]}};
  return {ok:true};
}
function observe() {
  const calls=window.tileMotions=[], pointer=window.tilePointers=[];
  // Sample only frames that display an active or settling tile.
  const intervals=window.tileFrameIntervals=[];
  let previous;
  requestAnimationFrame(function tick(now){
    const visible=document.querySelector('.pr-flying-tile');
    if(visible && previous!==undefined)intervals.push(now-previous);
    previous=visible?now:undefined;
    requestAnimationFrame(tick);
  });
  const animate=Element.prototype.animate;
  Element.prototype.animate=function(...args){
    const instance=animate.apply(this,args);
    if(this.matches('.pr-flying-tile,[data-pr-token]')){
      const keys=instance.effect.getKeyframes().flatMap(frame=>Object.keys(frame).filter(key=>!['offset','easing','composite','computedOffset'].includes(key)));
      calls.push({type:this.matches('.pr-flying-tile')?'settle':'reorder',duration:instance.effect.getTiming().duration,keys:[...new Set(keys)]});
    }
    return instance;
  };
  document.addEventListener('animationstart',e=>{if(['pr-tile-lift','pr-pair-linked'].includes(e.animationName))calls.push({type:e.animationName});},true);
  for(const name of ['pointerdown','pointercancel','pointerup'])window.addEventListener(name,e=>pointer.push({name,trusted:e.isTrusted,type:e.pointerType}),true);
}
async function run(browser,name,config) {
  const context=await installedContext(browser,{...config.device,locale:'ru-RU',serviceWorkers:'block',reducedMotion:config.reduced?'reduce':'no-preference'});
  await context.addInitScript(observe);
  await context.route('**/api/speechy',r=>r.fulfill({json:answer(r.request().postDataJSON())}));
  const page=await context.newPage(),error=[],metrics={name};
  page.on('pageerror',err=>error.push(err.message));
  page.setDefaultTimeout(5000);
  const cdp=config.touch?await context.newCDPSession(page):null;
  const source=i=>page.locator('.pr-word-pool [data-pr-token="'+i+'"]');
  const picked=i=>page.locator('.pr-sequence [data-pr-token="'+i+'"]');
  const zone=page.locator('.pr-sequence');
  const getOrder=()=>zone.locator('button').evaluateAll(nodes=>nodes.map(n=>Number(n.dataset.index)));
  const waitOrder=async wanted=>{await page.waitForFunction(wanted=>JSON.stringify([...document.querySelectorAll('.pr-sequence button')].map(n=>Number(n.dataset.index)))===wanted,JSON.stringify(wanted));};
  const move=(x,y)=>cdp?cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x,y,id:1}]}):page.mouse.move(x,y);
  const frames=()=>page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
  const clean=()=>page.waitForFunction(()=>!document.querySelector('.pr-flying-tile,[data-pr-lifted],[data-pr-over]'));
  async function center(node,fraction=.5){
    const b=await node.boundingBox();
    assert(b,'Target should be rendered');return {x:b.x+b.width*fraction,y:b.y+b.height*.5};
  }
  async function click(node){if(cdp)await node.tap();else await node.click();}
  async function down(p,hold=false){
    if(cdp){
      await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{...p,id:1}]});
      if(hold)await page.waitForFunction(()=>!!document.querySelector('[data-pr-lifted]'));
    }else{await page.mouse.move(p.x,p.y);await page.mouse.down();}
  }
  async function up(cancel=false){
    if(cdp)await cdp.send('Input.dispatchTouchEvent',{type:cancel?'touchCancel':'touchEnd',touchPoints:[]});
    else{if(cancel)await page.keyboard.press('Escape');await page.mouse.up();}
  }
  async function drag(from,to,{fraction=.5,invalid=false,cancel=false,zoneSelector,hold=true}={}){
    await clean();
    const a=await center(from),b=typeof to.x==='number'?to:await center(to,fraction);
    await down(a,hold);
    for(let i=1;i<=5;i++)await move(a.x+(b.x-a.x)*i/5,a.y+(b.y-a.y)*i/5);
    await frames();
    assert(await from.evaluate(n=>n.hasAttribute('data-pr-lifted')),'Original remains in place throughout the drag '+JSON.stringify(await page.evaluate(({a,b})=>({a,b,viewport:[innerWidth,innerHeight],scroll:scrollY,hit:document.elementFromPoint(a.x,a.y)?.outerHTML?.slice(0,200),pointers:window.tilePointers}),{a,b})));
    if(zoneSelector)assert(await page.locator(zoneSelector).count(),'Drop target is highlighted: '+zoneSelector);
    if(invalid)assert.equal(await page.locator('[data-pr-over]').count(),0);
    if(cdp && zoneSelector==='.pr-sequence[data-pr-over=zone]' && !metrics.preview){
      metrics.preview='tile-drag-touch-preview.png';
      await page.screenshot({path:resolve(dirname(output),metrics.preview),scale:'css'});
    }
    await up(cancel);await clean();
  }
  async function open(kind){
    await page.goto(origin+'/?tile-test='+kind+'#/practice/'+kind);await page.locator('[data-pr-tiles]').waitFor();
    await page.evaluate(()=>document.fonts.ready);await frames();
  }
  async function scrollBuilder(){await page.locator('[data-pr-tiles]').evaluate(n=>n.scrollIntoView({block:'center',behavior:'instant'}));await frames();}
  try{
    await open('puzzle');await scrollBuilder();
    await drag(source(0),zone,{zoneSelector:'.pr-sequence[data-pr-over=zone]'});await waitOrder([0]);
    await click(source(1));await click(source(2));await waitOrder([0,1,2]);await page.waitForTimeout(210);
    const beforeReorder=await zone.boundingBox();
    await drag(picked(2),picked(0),{fraction:.15,zoneSelector:'[data-pr-over=before]'});await waitOrder([2,0,1]);
    metrics.afterReorder=await getOrder();
    const afterReorder=await zone.boundingBox();
    metrics.reorderLayoutShiftPx=Math.max(...['x','y','width','height'].map(k=>Math.abs(beforeReorder[k]-afterReorder[k])));
    assert(metrics.reorderLayoutShiftPx<=1,'Reordering within the phrase preserves its outer box');
    // An English token dropped outside its builder returns without mutating state.
    await drag(picked(2),{x:3,y:9},{invalid:true});await waitOrder([2,0,1]);
    await drag(source(3),zone,{cancel:true,zoneSelector:'[data-pr-over]'});await waitOrder([2,0,1]);
    metrics.cancel=config.touch?'trusted touchCancel':'Escape during mouse drag';
    await drag(picked(0),page.locator('.pr-word-pool'),{zoneSelector:'.pr-word-pool[data-pr-over=zone]'});await waitOrder([2,1]);
    const reduced=Boolean(config.reduced);
    assert.deepEqual(await page.locator('.pr-footer .pr-primary').isDisabled(),true);
    if(!config.touch){
      await source(0).focus();await page.keyboard.press('Enter');await waitOrder([2,1,0]);
      await page.waitForFunction(()=>document.activeElement?.matches('.pr-sequence [data-pr-token="0"]'));
      await page.keyboard.press('ArrowLeft');await waitOrder([2,0,1]);
      await page.keyboard.press('Space');await waitOrder([2,1]);
      await page.waitForFunction(()=>document.activeElement?.matches('.pr-word-pool [data-pr-token="0"]'));
      metrics.keyboard='Enter, ArrowLeft, Space, focus preserved';
    }
    const puzzleMotions=await page.evaluate(()=>window.tileMotions);
    metrics.wordMotions=[...new Set(puzzleMotions.map(m=>m.type))];
    metrics.settleMs=[...new Set(puzzleMotions.filter(m=>m.type==='settle').map(m=>m.duration))];
    metrics.reorderMs=[...new Set(puzzleMotions.filter(m=>m.type==='reorder').map(m=>m.duration))];
    metrics.frameIntervals=await page.evaluate(()=>{
      const times=window.tileFrameIntervals.toSorted((a,b)=>a-b);
      return {count:times.length,p95Ms:Math.round((times[Math.round((times.length-1)*.95)]||0)*10)/10,over50Ms:times.filter(t=>t>50.2).length};
    });
    for(const motion of puzzleMotions)if(motion.keys)assert(motion.keys.every(k=>k==='transform'||k==='opacity'),'Compositor-only tile movement');
    if(reduced)assert.deepEqual(puzzleMotions,[]);
    else{assert(puzzleMotions.some(m=>m.type==='settle'));assert(puzzleMotions.some(m=>m.type==='reorder'));assert(puzzleMotions.some(m=>m.type==='pr-tile-lift'));}
    await open('vocab');await scrollBuilder();
    await click(source(3));await drag(source(4),zone,{zoneSelector:'[data-pr-over]'});await waitOrder([3,4]);
    await click(picked(3));await waitOrder([4]);assert(await source(3).isEnabled());assert(await source(4).isDisabled());assert(await page.locator('.pr-footer .pr-primary').isEnabled());
    metrics.duplicateWord='Independent token IDs, tap-to-add and tap-to-remove';
    await open('grammar');await scrollBuilder();
    const pair=(side,i)=>page.locator('.pr-pair[data-pr-drop="'+side+'"][data-index="'+i+'"]');
    await drag(pair('left',0),pair('right',1),{hold:!cdp,zoneSelector:'.pr-pair[data-pr-over=zone]'});assert.equal(await pair('left',0).locator('small').innerText(),'станция');
    await drag(pair('right',2),pair('left',1),{zoneSelector:'.pr-pair[data-pr-over=zone]'});assert.equal(await pair('left',1).locator('small').innerText(),'билет');
    await click(pair('left',2));assert.equal(await pair('left',2).getAttribute('aria-pressed'),'true');
    await click(pair('right',0));assert.equal(await pair('left',2).locator('small').innerText(),'поезд');
    metrics.pairs=cdp?'Both drag directions, tap and immediate sideways touch':'Both drag directions and click';
    if(cdp){
      await open('daily');
      const chip=source(15);await chip.evaluate(n=>n.scrollIntoView({block:'center',behavior:'instant'}));await frames();
      const p=await center(chip),before=await page.evaluate(()=>scrollY);
      assert((await page.evaluate(()=>document.documentElement.scrollHeight-innerHeight-scrollY))>140,'Fixture allows scrolling');
      await down(p,false);
      for(let i=1;i<=6;i++)await move(p.x,p.y-22*i);
      await up();
      await page.waitForFunction(y=>scrollY>y+30,before);
      const after=await page.evaluate(()=>scrollY);assert.deepEqual(await getOrder(),[]);await clean();
      metrics.nativeScrollPx=after-before;
      metrics.trustedNativeCancel=await page.evaluate(()=>window.tilePointers.some(e=>e.name==='pointercancel'&&e.trusted&&e.type==='touch'));
      assert(metrics.trustedNativeCancel,'Native scroll cancels pointer ownership');
    }
    assert.deepEqual(error,[]);return metrics;
  }finally{await cdp?.detach();await context.close();}
}
const chrome=await chromium.launch(process.env.PLAYWRIGHT_CHROME?{executablePath:process.env.PLAYWRIGHT_CHROME}:{}), safari=await webkit.launch();
const desktop={viewport:{width:1280,height:840}},phone={...devices['iPhone 13'],viewport:{width:393,height:852}};
const nativeTouch={...devices['Pixel 7'],viewport:{width:393,height:852}};
const runs=[['Chrome desktop',chrome,{device:desktop}],['Chrome touch',chrome,{device:nativeTouch,touch:true}],['WebKit mobile',safari,{device:phone}],['Chrome reduced motion',chrome,{device:desktop,reduced:true}]];
const result={origin,runs:[]};await mkdir(dirname(output),{recursive:true});
try{for(const [name,browser,config] of runs){
  if(process.env.TILE_DEVICE && name!==process.env.TILE_DEVICE)continue;
  const entry=await run(browser,name,config);result.runs.push(entry);await writeFile(output,JSON.stringify(result,null,2));console.log(name,entry);
}}finally{await chrome.close();await safari.close();}
