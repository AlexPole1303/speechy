// DATABASE_URL must point to a local Speechy schema. First build the app, then run this file with its dist directory.
import {installedContext} from './installed-phone.mjs';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {randomBytes,randomUUID} from 'node:crypto';
import {readFile,mkdir,writeFile} from 'node:fs/promises';
import {resolve,sep,extname} from 'node:path';
import {chromium,devices,webkit} from 'playwright';
import {transaction,digest} from '../server/db.js';
import {httpHandler} from '../server/http.js';

assert(['localhost','127.0.0.1','[::1]'].includes(new URL(process.env.DATABASE_URL).hostname),'Use an isolated loopback database');
const dist=resolve(process.argv[2]||'dist'),output=resolve(process.argv[3]||'test-results/exercise-drag');
const mime={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.webp':'image/webp','.woff2':'font/woff2','.svg':'image/svg+xml','.png':'image/png','.ico':'image/x-icon'};
const server=createServer(async(req,res)=>{
  const url=new URL(req.url,'http://localhost'),path=url.pathname;
  if(path==='/api/speechy'||path==='/api/media')return httpHandler(req,res,path==='/api/media');
  try{
    const file=resolve(dist,'.'+(path==='/'?'/index.html':decodeURIComponent(path)));
    if(!file.startsWith(dist+sep))throw Error();
    const data=await readFile(file);res.writeHead(200,{'content-type':mime[extname(file)]||'application/octet-stream'});res.end(data);
  }catch{res.writeHead(404);res.end();}
});
const items=[
  {id:'drag-order',type:'order',prompt:'Составьте предложение.',options:['We','left','the','keys','on','the','table.'],answer:'We left the keys on the table.',explanation:'We left the keys on the table.'},
  {id:'drag-bank',type:'bank',prompt:'Поблагодарите собеседника двумя словами.',options:('Thank you station ticket evening morning café paper prize garden pencil music basket classroom photo table cookie wallet apple team voice teacher class result nearby cup dinner bag hello dog metro lemon lake time train visit map ship jacket weather bridge window kitchen cat shelf light food story name new book sport work office town friend note green milk week night river shop seat').split(' '),answer:'Thank you',explanation:'Thank you.'},
  {id:'drag-match',type:'match',prompt:'Соедините английские слова с переводом.',pairs:[['station','станция'],['ticket','билет'],['train','поезд']],answer:'["станция","билет","поезд"]',explanation:'Все три пары совпали.'}
];
const created=[];
async function sample(theme){
  const id=randomUUID(),attemptId=randomUUID(),token=randomBytes(32).toString('base64url');
  await transaction(async sql=>{
    await sql`insert into accounts(id,username,name,role,level,password_hash,recovery_hash) values(${id},${'tileqa_'+id},'QA','student','A2','test','test')`;
    await sql`insert into sessions(token_hash,user_id,expires_at) values(${digest(token)},${id},now()+interval '20 minutes')`;
    await sql`insert into preferences(user_id,theme) values(${id},${theme})`;
    await sql`insert into attempts(id,user_id,kind,study_key,level,title,items,practice_day) values(${attemptId},${id},'grammar','grammar:A2','A2','Порядок слов и пары',${sql.json(items)},current_date)`;
  });
  created.push(id);return {id,attemptId,token};
}

await mkdir(output,{recursive:true});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const origin='http://127.0.0.1:'+server.address().port;
const chrome=await chromium.launch(process.env.PLAYWRIGHT_CHROME?{executablePath:process.env.PLAYWRIGHT_CHROME}:{channel:'chrome'});
let safari;
const results=[];
const frames=page=>page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
async function scenario(browser,mode,device,theme,reduced=false){
  const sampleUser=await sample(theme),touch=Boolean(device.hasTouch);
  const c=await installedContext(browser,{...device,locale:'ru-RU',serviceWorkers:'block',reducedMotion:reduced?'reduce':'no-preference'});
  const p=await c.newPage(),error=[],submitted=[];
  p.setDefaultTimeout(7500);
  p.on('pageerror',e=>error.push(e.message));
  p.on('request',r=>{if(r.url()===origin+'/api/speechy'&&r.method()==='POST'){
    const payload=r.postDataJSON();if(payload.action==='practice.answer')submitted.push(payload.answer);
  }});
  await c.addCookies([{name:'speechy_session',value:sampleUser.token,url:origin,sameSite:'Lax',httpOnly:true}]);
  await p.addInitScript(theme=>{
    localStorage.setItem('speechy-theme-v2',theme);window.tileInput=[];window.dragTrace=[];
    for(const ev of ['pointermove','pointerup','pointercancel','lostpointercapture'])window.addEventListener(ev,e=>{
      const hit=document.elementFromPoint(e.clientX,e.clientY);
      window.dragTrace.push([e.type,e.clientX,e.clientY,scrollY,hit?.closest('[data-pr-drop]')?.dataset.prDrop,document.querySelector('[data-pr-carrying]')?.dataset.prCarrying]);
      if(window.dragTrace.length>14)window.dragTrace.shift();
    },true);
    for(const ev of ['pointerdown','pointerup','pointercancel'])window.addEventListener(ev,e=>window.tileInput.push([e.type,e.pointerType,e.isTrusted]),true);
  },theme);
  const cdp=mode==='chrome-touch'?await c.newCDPSession(p):null;
  const tap=async n=>touch?n.tap():n.click();
  const pool=p.locator('.pr-word-pool'),zone=p.locator('.pr-sequence');
  const source=word=>pool.getByRole('button',{name:word+', добавить во фразу',exact:true}).and(pool.locator(':enabled')).first();
  const picked=word=>zone.getByRole('button',{name:word+', убрать из фразы',exact:true}).first();
  const selected=()=>zone.locator('button').allTextContents();
  const clean=()=>p.waitForFunction(()=>!document.querySelector('.pr-flying-tile,[data-pr-lifted],[data-pr-preview],[data-pr-over],[data-pr-carrying]'));
  const settled=()=>p.evaluate(()=>Promise.all([...document.querySelectorAll('[data-pr-token]')].flatMap(n=>n.getAnimations().map(a=>a.finished.catch(()=>{})))));
  const center=async n=>{const b=await n.boundingBox();assert(b);return {x:b.x+b.width/2,y:b.y+b.height/2};};
  async function down(a){
    if(cdp){await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{...a,id:1}]});await p.locator('[data-pr-lifted]').waitFor();}
    else{await p.mouse.move(a.x,a.y);await p.mouse.down();}
  }
  const move=async a=>cdp?cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{...a,id:1}]}):p.mouse.move(a.x,a.y);
  async function release(cancel=false){
    if(cdp)await cdp.send('Input.dispatchTouchEvent',{type:cancel?'touchCancel':'touchEnd',touchPoints:[]});
    else{if(cancel)await p.keyboard.press('Escape');await p.mouse.up();}
    await clean();
  }
  async function between(a,b){
    await settled();const [l,r]=await Promise.all([a.boundingBox(),b.boundingBox()]);assert(Math.abs(l.y-r.y)<5,JSON.stringify([l,r]));
    return {x:(l.x+l.width+r.x)/2,y:Math.max(l.y,r.y)+Math.min(l.height,r.height)/2};
  }
  async function dropAt(from,into,{cancel=false,capture}={}){
    await clean();const a=await center(from);await down(a);
    for(let i=1;i<=5;i++)await move({x:a.x+(into.x-a.x)*i/5,y:a.y+(into.y-a.y)*i/5});
    await frames(p);
    if(capture){const slot=p.locator('[data-pr-slot]');assert(await slot.isVisible());assert((await slot.boundingBox()).width>35);
      assert.equal(await zone.locator('button').count(),3);await p.screenshot({path:resolve(output,mode+'-insertion.png'),scale:'css'});}
    await release(cancel);
  }
  const check=async(next=true)=>{
    await tap(p.getByRole('button',{name:'Проверить',exact:true}));await p.getByText('Верно!',{exact:true}).waitFor();
    if(next)await tap(p.getByRole('button',{name:'Далее',exact:true}));
  };
  const metric={mode,theme,reduced};
  try{
    await p.goto(origin+'/#/practice/grammar');await pool.waitFor();await p.evaluate(()=>document.fonts.ready);
    await p.locator('[data-pr-tiles]').evaluate(n=>n.scrollIntoView({block:'center',behavior:'instant'}));await frames(p);
    for(const word of ['We','the','keys'])await tap(source(word));
    if(mode==='webkit-iphone'){
      await tap(picked('keys'));await tap(picked('the'));
      for(const word of ['left','the','keys'])await tap(source(word));
    }else{
      const gap=await between(picked('We'),picked('the'));
      assert(await p.evaluate(({x,y})=>document.elementFromPoint(x,y).classList.contains('pr-sequence'),gap),'True whitespace between two chips');
      await dropAt(source('left'),gap,{capture:true});
    }
    assert.deepEqual(await selected(),['We','left','the','keys']);
    for(const word of ['on','the','table.'])await tap(source(word));
    const ids=await zone.locator('button').evaluateAll(nodes=>nodes.map(n=>n.dataset.index));
    assert.equal(new Set(ids).size,7);
    if(mode==='chrome-desktop'){
      await picked('keys').focus();await p.keyboard.press('End');
      assert.equal((await selected()).at(-1),'keys');await p.keyboard.press('Home');assert.equal((await selected())[0],'keys');
      await p.keyboard.press('Delete');await p.waitForFunction(()=>document.activeElement?.closest('.pr-word-pool')&&document.activeElement.textContent==='keys');
      await dropAt(source('keys'),await between(picked('the'),picked('on')));
    }
    await p.reload();await zone.waitFor();assert.deepEqual(await selected(),items[0].answer.split(' '));await check();
    await p.getByText(items[1].prompt,{exact:true}).waitFor();
    if(cdp){
      const first=pool.locator('button:enabled').first();const label=await first.innerText();
      await first.evaluate(n=>n.scrollIntoView({block:'center',behavior:'instant'}));await frames(p);
      const a=await center(first),start=await p.evaluate(()=>scrollY);
      const edge=await p.evaluate(()=>({x:innerWidth/2,y:innerHeight-16}));
      await down(a);await move({x:a.x+14,y:a.y});await move(edge);
      await p.waitForFunction(s=>scrollY>s+100,start);
      await p.waitForFunction(()=>{const b=document.querySelector('.pr-sequence').getBoundingClientRect();return b.bottom<=innerHeight+8 && b.top<innerHeight-25;});
      const beforeDrop=await p.evaluate(()=>scrollY);assert(beforeDrop-start>100);
      const target=await center(zone);await move(target);await frames(p);
      const hovered=await zone.getAttribute('data-pr-preview');
      assert.equal(hovered,'pool',JSON.stringify(await p.evaluate(({x,y})=>({
        x,y,scrollY,hit:document.elementFromPoint(x,y)?.outerHTML?.slice(0,240),
        rect:document.querySelector('.pr-sequence')?.getBoundingClientRect()?.toJSON(),
        active:document.querySelector('[data-pr-carrying]')?.dataset.prCarrying,
        events:window.tileInput.slice(-4)
      }),target)));
      await release();assert.deepEqual(await selected(),[label],JSON.stringify(await p.evaluate(()=>window.dragTrace)));
      metric.heldEdgeScrollPx=Math.round(beforeDrop-start);
      await tap(picked(label));
    }
    for(const word of ['Thank','you'])await tap(source(word));
    assert.deepEqual(await selected(),['Thank','you']);await check();
    await p.getByText(items[2].prompt,{exact:true}).waitFor();
    const side=(s,text)=>p.locator('[data-pr-column="'+s+'"] [data-pr-drop]').filter({has:p.getByText(text,{exact:true})}).first();
    // Both taps in the WebKit iPhone context use the browser's real touchscreen input.
    for(const [l,r] of items[2].pairs){await tap(side('left',l));await tap(side('right',r));}
    await tap(p.getByRole('button',{name:'Разъединить пару station'}));assert(await p.getByRole('button',{name:'Проверить',exact:true}).isDisabled());
    if(mode==='chrome-desktop'){
      const left=side('left','station');await left.focus();await p.keyboard.press('Enter');await p.keyboard.press('ArrowRight');
      assert.equal(await p.evaluate(()=>document.activeElement.dataset.prDrop),'right');
      await p.keyboard.press('Home');const idx=Number(await side('right','станция').getAttribute('data-index'));
      for(let i=0;i<idx;i++)await p.keyboard.press('ArrowDown');await p.keyboard.press('Enter');
      await p.keyboard.press('Backspace');assert(await p.getByRole('button',{name:'Проверить',exact:true}).isDisabled());
    }
    if(cdp||mode==='chrome-desktop'){
      await p.locator('.pr-match').evaluate(n=>n.scrollIntoView({block:'center',behavior:'instant'}));await frames(p);
      await dropAt(side('right','станция'),await center(side('left','station')),{cancel:true});
      assert(await p.getByRole('button',{name:'Проверить',exact:true}).isDisabled());
      await dropAt(side('right','станция'),await center(side('left','station')));
    }else{await tap(side('right','станция'));await tap(side('left','station'));}
    await check(false);await tap(p.getByRole('button',{name:'Результат',exact:true}));
    await p.waitForFunction(()=>!document.querySelector('.ex-card')&&document.querySelector('.pr-result'));
    const [row]=await transaction(sql=>sql`select finished,score,answers from attempts where id=${sampleUser.attemptId} and user_id=${sampleUser.id}`);
    assert.equal(row.finished,true);assert.equal(row.score,3);assert(row.answers.every(a=>a.correct));
    assert.deepEqual(submitted,[items[0].answer,items[1].answer,items[2].answer]);assert.deepEqual(error,[]);
    metric.submitted=submitted;metric.score=row.score;
    metric.trusted=await p.evaluate(()=>[...new Set(window.tileInput.filter(e=>e[2]).map(e=>e[1]))]);
    assert(metric.trusted.includes(touch?'touch':'mouse'));
    assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
    return metric;
  }finally{await cdp?.detach();await c.close();}
}
try{
  safari=await webkit.launch();
  const modes=[['chrome-desktop',chrome,{viewport:{width:1170,height:850}},'light'],['chrome-touch',chrome,{...devices['Pixel 7'],viewport:{width:390,height:844}},'dark'],
    ['webkit-iphone',safari,{...devices['iPhone 13'],viewport:{width:375,height:812}},'light',true]];
  for(const [mode,browser,device,theme,reduced] of modes){
    if(process.env.TILE_DEVICE&&process.env.TILE_DEVICE!==mode)continue;
    results.push(await scenario(browser,mode,device,theme,reduced));await writeFile(resolve(output,'results.json'),JSON.stringify(results,null,2));console.log(mode,results.at(-1));
  }
}finally{
  await Promise.all([chrome.close(),safari?.close()]);await new Promise(r=>server.close(r));
  if(created.length)await transaction(sql=>sql`delete from accounts where id=any(${created}::uuid[])`);
}
