import {installedContext} from './installed-phone.mjs';
import assert from 'node:assert/strict';
import {setTimeout as delay} from 'node:timers/promises';
import {pathToFileURL} from 'node:url';
import {devices} from 'playwright';

// Keep native input, MediaRecorder and HTMLMediaElement. The optional gate delays
// the permission promise and lets the test release its finger before it resolves.
function observeDevices() {
  const audit = window.__talkAudit = {gate:false, waiting:false, streams:[], recordings:0, played:[], events:[]};
  const devices = Object.getPrototypeOf(navigator.mediaDevices);
  const getUserMedia = devices.getUserMedia;
  devices.getUserMedia = async function (...args) {
    if (audit.gate) {
      audit.waiting = true;
      await new Promise(resolve => { audit.unlock = resolve; });
      audit.waiting = false;
    }
    const stream = await getUserMedia.apply(this, args);
    audit.streams.push(stream);
    return stream;
  };
  const start = MediaRecorder.prototype.start;
  MediaRecorder.prototype.start = function (...args) {
    audit.recordings++;
    audit.recorder = this;
    return start.apply(this,args);
  };
  const play = HTMLMediaElement.prototype.play;
  HTMLMediaElement.prototype.play = function (...args) {
    if (this.src.startsWith('data:audio/') && this.src.length > 1000) {
      audit.played.push(this);
    }
    return play.apply(this,args);
  };
  for (const type of ['pointerdown','pointerup','pointercancel']) document.addEventListener(type, event => {
    if (event.target.closest('.talk-mic')) audit.events.push({type, trusted:event.isTrusted, kind:event.pointerType});
  },true);
}

const words = text => text.toLowerCase().replace(/[^a-z ]/g,'').trim().replace(/\s+/g,' ');
const noExtraStep = '.talk-preview, .talk-mode-sheet, .talk-body dialog[open]';
const actionOf = request => request.method()==='POST' && new URL(request.url()).pathname==='/api/speechy' ? request.postDataJSON() : null;

export async function checkHoldConversation({browser,account,origin,phrase,seconds,screenshot,serverCall}) {
  const context = await installedContext(browser,{...devices['iPhone 13'], locale:'ru-RU', timezoneId:'UTC', serviceWorkers:'block'});
  await context.addCookies([{name:'speechy_session',value:account.token,url:origin,httpOnly:true,secure:origin.startsWith('https:'),sameSite:'Lax'}]);
  await context.addInitScript(observeDevices);
  const page = await context.newPage(), requests = [], speechResponses = [], errors = [];
  page.on('pageerror',err=>errors.push(err.message));
  page.on('request',request=>{
    const body = actionOf(request);
    if (['chat.turn','speech'].includes(body?.action)) requests.push(body);
  });
  page.on('response',response=>{
    if (actionOf(response.request())?.action==='speech') speechResponses.push(response);
  });
  const cdp = await context.newCDPSession(page);
  const responseFor = (action, predicate=()=>true) => page.waitForResponse(response=>{
    const body = actionOf(response.request());
    return body?.action===action && predicate(body);
  },{timeout:100_000});
  async function finger(type) {
    let touchPoints=[];
    if (type==='touchStart') {
      const point = await page.locator('.talk-mic').evaluate(node=>{
        const r=node.getBoundingClientRect(), x=r.x+r.width/2, y=r.y+r.height/2;
        if (!node.contains(document.elementFromPoint(x,y))) throw new Error('The microphone is obscured.');
        return {x,y,id:1};
      });
      touchPoints=[point];
    }
    await cdp.send('Input.dispatchTouchEvent',{type,touchPoints});
  }
  async function noOpenStream(count) {
    await page.waitForFunction(count=>{
      const audit=window.__talkAudit;
      return audit.streams.length===count && audit.streams.every(s=>s.getTracks().every(t=>t.readyState==='ended')) &&
        !document.querySelector('.talk-mic.is-live');
    },count,{timeout:10_000});
  }
  const recording = () => page.locator('.talk-mic[aria-label^="Отпустите"]').waitFor({timeout:10_000});
  try {
    await page.goto(origin+'/#/practice/conversation?topic=Ordering+food+at+a+caf%C3%A9');
    const keyboard = page.getByRole('button',{name:'Ответить текстом'});
    await keyboard.tap();
    await page.waitForFunction(()=>document.activeElement?.matches('.talk-input textarea'));
    assert.equal(await page.locator(noExtraStep).count(),0);
    const presets = page.getByRole('button',{name:'Готовые реплики',exact:true});
    const utility=await presets.boundingBox(), dock=await page.locator('.talk-dock').boundingBox();
    assert(utility && dock && utility.y+utility.height<=dock.y+2,'Preset replies should be above the bottom controls.');
    await screenshot(page,'chrome-conversation-text');
    await presets.tap();
    assert.equal(await page.locator('.talk-suggestions button').count(),3);
    assert.equal(await page.locator('.talk-input, '+noExtraStep).count(),0);

    // Reload into the public free-topic deep link as a separate user visit.
    const freeStart = responseFor('practice.start', body=>body.free===true);
    await page.goto(origin+'/?voice-browser=free#/practice/conversation?free=1');
    const started = await (await freeStart).json();
    assert.equal(started.attempt?.free,true,'The server must return its open-ended free conversation.');
    await page.locator('.talk-mic').waitFor();
    assert.equal(await page.getByRole('button',{name:'Готовые реплики'}).count(),0);
    assert.equal(await page.locator(noExtraStep).count(),0);

    await finger('touchStart');
    await recording();
    await delay(350);
    await finger('touchCancel');
    await noOpenStream(1);
    assert.equal(requests.length,0,'A cancelled hold must not send speech.');

    await page.evaluate(()=>{window.__talkAudit.gate=true;});
    await finger('touchStart');
    await page.waitForFunction(()=>window.__talkAudit.waiting);
    await delay(250);
    await finger('touchEnd');
    await page.evaluate(()=>{const a=window.__talkAudit; a.gate=false; a.unlock();});
    await noOpenStream(2);
    assert.equal(await page.evaluate(()=>window.__talkAudit.recordings),1,'Releasing during permission must not start another recorder.');
    assert.equal(requests.length,0);

    await finger('touchStart');
    await finger('touchEnd');
    await noOpenStream(3);
    assert.equal(requests.length,0,'A brief tap must not send a voice turn.');

    await finger('touchStart');
    await recording();
    await delay(350);
    await page.evaluate(()=>window.__talkAudit.recorder.stop());
    await noOpenStream(4);
    await finger('touchEnd');
    assert.equal(requests.length,0,'A recorder interrupted before release must not send a partial turn.');

    const longHold = process.env.SPEECHY_TEST_LONG_HOLD === '1';
    if (longHold) {
      await finger('touchStart');
      await recording();
      await delay(61_000);
      assert.equal(await page.locator('.talk-mic[aria-label^="Отпустите"]').count(),1);
      assert.equal(requests.length,0,'A hold longer than a minute must still be waiting for release.');
      await finger('touchCancel');
      await noOpenStream(5);
    }

    await finger('touchStart');
    await recording();
    const start=Date.now();
    await screenshot(page,'chrome-conversation-hold');
    await delay(Math.max(0,Math.round((seconds+.52)*1000)-(Date.now()-start)));
    assert.equal(requests.length,0,'A held microphone must wait for release.');
    assert.equal(await page.locator(noExtraStep+', .talk-send').count(),0);
    const [turn] = await Promise.all([responseFor('chat.turn'),finger('touchEnd')]);
    const body = await turn.json();
    assert(turn.ok(),'Free conversation returned '+turn.status()+' '+(body.error||''));
    assert.equal(words(body.transcript),words(phrase));
    assert.equal(body.messages.length,2);
    assert.deepEqual(body.messages.map(m=>m.role),['user','assistant']);
    assert.equal(body.messages[1].text,body.reply);
    assert.match(body.reply,/[A-Za-z]+/);
    // A cached reply can finish before the chat response body has been read.
    const voice = speechResponses.at(-1) || await responseFor('speech');
    const output = await voice.json();
    assert(voice.ok(),'Spoken reply returned '+voice.status()+' '+(output.error||''));
    assert.equal(voice.request().postDataJSON().text,body.reply);
    assert.match(output.audio,/^data:audio\//);
    const playing = await page.waitForFunction(size=>{
      const element=window.__talkAudit.played.find(p=>p.src.length===size && p.currentTime>.06 && Number.isFinite(p.duration));
      return element && {duration:+element.duration.toFixed(3),currentTime:+element.currentTime.toFixed(3),rate:element.playbackRate};
    },output.audio.length,{timeout:12_000});
    const media = await playing.jsonValue();
    await playing.dispose();
    assert.equal(await page.locator('.talk-user p').innerText(),body.transcript);
    assert.equal(await page.locator('.talk-assistant p').innerText(),body.reply);
    assert.equal(await page.locator(noExtraStep+', .talk-send').count(),0);
    await noOpenStream(longHold?6:5);
    await screenshot(page,'chrome-conversation-reply');
    await page.waitForFunction(size=>window.__talkAudit.played.some(p=>p.src.length===size && p.ended),output.audio.length,{timeout:Math.ceil(media.duration*1000)+5_000});
    media.ended=true;
    const saved=await serverCall(account,'practice.start',{kind:'conversation',free:true,topic:'Free conversation',attemptId:started.attempt.id});
    assert.deepEqual(saved.attempt.messages,body.messages);
    const turns=requests.filter(r=>r.action==='chat.turn'), speeches=requests.filter(r=>r.action==='speech');
    assert.equal(turns.length,1); assert.equal(speeches.length,1);
    assert.match(turns[0].clientId,/^[a-f0-9-]{36}$/i);
    assert.match(turns[0].audio,/^data:audio\//);
    assert.equal(turns[0].message,undefined);
    const events=await page.evaluate(()=>window.__talkAudit.events);
    const expectedTypes=['pointerdown','pointercancel','pointerdown','pointerup','pointerdown','pointerup','pointerdown','pointerup'];
    if(longHold)expectedTypes.push('pointerdown','pointercancel');
    expectedTypes.push('pointerdown','pointerup');
    assert.deepEqual(events.map(e=>e.type),expectedTypes);
    assert(events.every(e=>e.trusted && e.kind==='touch'));
    assert.deepEqual(errors,[]);
    return {engine:browser.version(),directKeyboard:true,presetChoices:3,presetsAboveDock:true,free:true,
      cancelledSends:0,releasedDuringPermissionSends:0,quickTapSends:0,interruptedSends:0,longHoldAwaitedRelease:longHold,turnRequests:turns.length,speechRequests:speeches.length,
      inputFormat:turns[0].audio.split(';')[0].slice(5),modelTranscript:body.transcript,reply:body.reply,
      spokenReply:media,persistedMessages:saved.attempt.messages.length,trustedTouchEvents:events.map(e=>e.type)};
  } catch (error) {
    await screenshot(page,'chrome-conversation-error').catch(()=>{});
    throw error;
  } finally {
    await cdp.detach();
    await context.close();
  }
}

// Standalone entry point shares the same temporary account, capture file and
// cleanup lifecycle as the full voice suite. The import runs after this module
// has evaluated, so the suite can also import the scenario above.
if (process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href) {
  process.env.SPEECHY_TEST_ENGINE='talk';
  import('./voice-browser.mjs').catch(error=>{console.error(error); process.exitCode=1;});
}
