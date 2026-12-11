// node --env-file=.env.local tests/voice-browser.mjs https://YOUR-SPEECHY-ORIGIN [output-directory]
// The database must belong to this origin. Set PLAYWRIGHT_CHROME to use an installed Chrome.
// A synthetic WAV can be supplied via SPEECHY_VOICE_FIXTURE. Otherwise the application can synthesise the sample.
import {installedContext} from './installed-phone.mjs';
import assert from 'node:assert/strict';
import {createHash, randomBytes, randomUUID} from 'node:crypto';
import {mkdir, mkdtemp, readFile, rm, writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join, resolve} from 'node:path';
import {chromium, devices, webkit} from 'playwright';
import {dayInZone, digest, transaction} from '../server/db.js';
import {checkHoldConversation} from './talk-browser.mjs';

if (!process.argv[2]) throw new Error('Provide the URL of the Speechy application under test.');
const origin = new URL(process.argv[2]).origin;
const output = resolve(process.argv[3] || 'test-results/voice-browser');
const spokenPhrase = 'Could we meet at the station on Saturday?';
const writtenPhrase = 'The train leaves after lunch.';
const durationLimit = 100_000;
const engine = process.env.SPEECHY_TEST_ENGINE || 'both';
assert(['both','chromium','webkit','talk'].includes(engine));
const runStart = Date.now();
const profiles = [];
const report = {origin, syntheticPhrase:spokenPhrase, runs:{}, cleanup:{}};
const chromeOptions = process.env.PLAYWRIGHT_CHROME ? {executablePath:process.env.PLAYWRIGHT_CHROME} : {};
const webkitOptions = process.env.PLAYWRIGHT_WEBKIT ? {executablePath:process.env.PLAYWRIGHT_WEBKIT} : {};
const screenshot = async (page, name) => {
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({path:join(output, name + '.png'), animations:'disabled', fullPage:true});
};

async function profile(tag) {
  const id = randomUUID(), attemptId = randomUUID();
  const token = randomBytes(32).toString('base64url'), username = 'voiceqa_' + randomBytes(9).toString('hex');
  const items = [spokenPhrase, writtenPhrase].map((phrase, index) => ({
    id:'voice-check-' + index, type:'pronunciation', skill:'pronunciation', difficulty:400,
    prompt:'Произнесите фразу', audioText:phrase, answer:phrase, explanation:'Повторите английскую фразу целиком.',
  }));
  await transaction(async sql => {
    await sql`insert into accounts(id,username,name,role,level,password_hash,recovery_hash) values(${id},${username},'Тест произношения','student','A2','fixture','fixture')`;
    await sql`insert into sessions(token_hash,user_id,expires_at) values(${digest(token)},${id},now()+interval '30 minutes')`;
    if(tag!=='conversation') await sql`insert into attempts(id,user_id,kind,study_key,title,level,items,practice_day) values(${attemptId},${id},'pronunciation','pronunciation:A2','Произношение','A2',${sql.json(items)},${dayInZone('UTC')})`;
  });
  const result = {id,username,token,attemptId,tag};
  profiles.push(result);
  const state = await serverCall(result,'state');
  assert.equal(state.user?.id, id, 'The origin and the SQL test account must use the same database.');
  assert.equal(state.stats.total, 0);
  result.before = state.stats;
  return result;
}

async function serverCall(account, action, args={}) {
  const response = await fetch(origin + '/api/speechy', {
    method:'POST', headers:{'Content-Type':'application/json', Cookie:'speechy_session=' + account.token},
    body:JSON.stringify({action,...args}), signal:AbortSignal.timeout(durationLimit),
  });
  const body = await response.json();
  assert(response.ok, `${action}: ${response.status} ${body.error || ''}`);
  return body;
}

async function removeProfile(account) {
  await transaction(async sql => {
    const deleted = await sql`delete from accounts where id=${account.id} and username=${account.username} returning id`;
    assert.equal(deleted.length, 1);
    // These limits are stored as hashes without a foreign key. Only this test's exact keys are removed.
    const buckets = [];
    for (let day=Math.floor(runStart / 86_400_000); day<=Math.floor(Date.now()/86_400_000); day++) {
      for (const kind of ['pronunciation','speech','chat']) buckets.push(digest(`${kind}:${account.id}|86400|${day}`));
    }
    await sql`delete from rate_buckets where bucket=any(${buckets}::text[])`;
    const [remaining] = await sql`select (select count(*) from attempts where user_id=${account.id})::int as attempts,
      (select count(*) from pronunciation_checks where attempt_id=${account.attemptId})::int as checks,
      (select count(*) from skill_ratings where user_id=${account.id})::int as ratings`;
    assert.deepEqual({...remaining}, {attempts:0,checks:0,ratings:0});
  });
  report.cleanup[account.tag] = true;
}

function pcmWave(samples, rate, channels=1) {
  const result = Buffer.alloc(44 + samples.length * channels * 2);
  result.write('RIFF'); result.writeUInt32LE(result.length-8,4); result.write('WAVEfmt ',8);
  result.writeUInt32LE(16,16); result.writeUInt16LE(1,20); result.writeUInt16LE(channels,22);
  result.writeUInt32LE(rate,24); result.writeUInt32LE(rate*channels*2,28); result.writeUInt16LE(channels*2,32);
  result.writeUInt16LE(16,34); result.write('data',36); result.writeUInt32LE(result.length-44,40);
  for (let i=0; i<samples.length; i++) for(let c=0; c<channels; c++) result.writeInt16LE(samples[i],44+(i*channels+c)*2);
  return result;
}

// Decode the supplied recording with a real browser and reserve quiet lead-out so the fake input never loops into the next utterance.
async function captureFiles(account, folder) {
  let bytes;
  try { bytes = await readFile(process.env.SPEECHY_VOICE_FIXTURE || new URL('../test-results/voice-a2-marin.wav',import.meta.url)); }
  catch (error) {
    if (error.code !== 'ENOENT' || process.env.SPEECHY_VOICE_FIXTURE) throw error;
    const {audio} = await serverCall(account,'speech',{text:spokenPhrase,level:'A2'});
    bytes = Buffer.from(audio.split(',')[1],'base64');
  }
  const browser = engine==='webkit' ? await webkit.launch(webkitOptions) : await chromium.launch(chromeOptions);
  let decoded;
  try {
    const page = await browser.newPage();
    decoded = await page.evaluate(async base64 => {
      const audio = Uint8Array.from(atob(base64),char=>char.charCodeAt(0));
      const decoder = new OfflineAudioContext(1,1,48000);
      const source = await decoder.decodeAudioData(audio.buffer);
      const channels = Array.from({length:source.numberOfChannels}, (_,c)=>source.getChannelData(c));
      const samples = new Int16Array(source.length);
      for (let i=0;i<samples.length;i++) {
        let mix=0; for(const channel of channels) mix+=channel[i];
        samples[i]=Math.round(32767*Math.max(-1,Math.min(1,mix/channels.length)));
      }
      let raw='';const data=new Uint8Array(samples.buffer);
      for(let i=0;i<data.length;i+=16000) raw+=String.fromCharCode(...data.subarray(i,i+16000));
      return {rate:source.sampleRate,seconds:source.duration,pcm:btoa(raw)};
    },bytes.toString('base64'));
  } finally { await browser.close(); }
  assert.equal(decoded.rate,48000); assert(decoded.seconds>1 && decoded.seconds<12);
  const raw=Buffer.from(decoded.pcm,'base64'), samples = new Int16Array(Math.ceil((decoded.seconds+1.6)*decoded.rate));
  for(let i=0; i<raw.length/2; i++) samples[Math.floor(.12*decoded.rate)+i]=raw.readInt16LE(i*2);
  const clean = join(folder,'spoken.wav'), silent = join(folder,'silent.wav');
  await writeFile(clean,pcmWave(samples,decoded.rate,2));
  await writeFile(silent,pcmWave(new Int16Array(48000*3),48000,2));
  return {clean,silent,bytes,seconds:decoded.seconds};
}

// Inspect the POST actually sent by the UI. Do not retain the recording in the test report.
function requestPcm(request) {
  const {audio} = request.postDataJSON(); assert.match(audio,/^data:audio\/wav;base64,/);
  const wav=Buffer.from(audio.slice(audio.indexOf(',')+1),'base64');
  assert.equal(wav.toString('ascii',0,4),'RIFF'); assert.equal(wav.toString('ascii',8,12),'WAVE');
  assert.equal(wav.readUInt16LE(20),1); assert.equal(wav.readUInt16LE(22),1);
  assert.equal(wav.readUInt32LE(24),16000); assert.equal(wav.readUInt16LE(34),16);
  assert.equal(wav.readUInt32LE(40),wav.length-44);
  return {format:'PCM16LE',channels:1,rate:16000,seconds:+((wav.length-44)/32000).toFixed(3)};
}
function onAction(page,action) {
  return page.waitForResponse(response=>{
    const request=response.request();
    return new URL(response.url()).pathname==='/api/speechy' && request.method()==='POST' && request.postDataJSON()?.action===action;
  },{timeout:durationLimit});
}
async function actionFromClick(page,action,control) {
  const [response]=await Promise.all([onAction(page,action),control.click()]);
  const body=await response.json();assert(response.ok(),`${action}: ${response.status()} ${body.error||''}`);
  return body;
}

async function openPractice(browser,account,{phone=false,injectedAudio}={}) {
  const context = await installedContext(browser,{...(phone?devices['iPhone 13']:{viewport:{width:1180,height:840}}),locale:'ru-RU',timezoneId:'UTC',colorScheme:'light'});
  await context.addCookies([{name:'speechy_session',value:account.token,url:origin,httpOnly:true,secure:origin.startsWith('https:'),sameSite:'Lax'}]);
  if(injectedAudio) await context.addInitScript(data=>{
    window.__speechyFixtureDiagnostics=['installed',Boolean(navigator.mediaDevices)];
    if(!navigator.mediaDevices) return;
    // WebKit exposes no file-backed microphone switch. Only the source stream is injected.
    // The browser still decodes, records, encodes, decodes again and uploads via the real page.
    Object.defineProperty(Object.getPrototypeOf(navigator.mediaDevices),'getUserMedia',{configurable:true,value:async()=>{
      window.__speechyFixtureDiagnostics.push('requested');
      const audio=new AudioContext(); await audio.resume(); window.__speechyFixtureDiagnostics.push('resumed');
      const input=Uint8Array.from(atob(data),c=>c.charCodeAt(0));
      const buffer=await audio.decodeAudioData(input.buffer); window.__speechyFixtureDiagnostics.push('decoded');
      const source=audio.createBufferSource(),output=audio.createMediaStreamDestination();
      source.buffer=buffer; source.connect(output); source.start(audio.currentTime+.12);
      window.__speechyTestAudio={audio,source,decodedSeconds:buffer.duration,sampleRate:buffer.sampleRate};
      window.__speechyFixtureDiagnostics.push('stream');return output.stream;
    }});
  },injectedAudio.toString('base64'));
  const errors=[],page=await context.newPage();page.on('pageerror',error=>errors.push(error.message));
  await page.goto(origin+'/#/practice/pronunciation');await page.locator('.ex-mic').waitFor({timeout:45_000});
  assert.equal(await page.locator('.ex-sample span').innerText(),spokenPhrase);
  const build=await page.locator('script[type=module][src]').first().getAttribute('src');
  return {page,context,errors,build};
}

async function record(page,millis) {
  console.log('Recording',millis,'ms through the exercise microphone');
  const touch=await page.evaluate(()=>navigator.maxTouchPoints>0);
  const press=control=>touch?control.tap():control.click();
  await press(page.locator('.ex-mic'));
  await page.waitForFunction(()=>document.querySelector('.ex-voice-consent, .ex-mic.is-live, .ex-mic:disabled, .ex-voice .pr-error'));
  const consent=page.locator('.ex-voice-consent button');
  if(await consent.isVisible())await press(consent);
  try{await page.locator('.ex-mic.is-live').waitFor({timeout:10_000});}catch(error){
    const detail=await page.locator('.ex-voice').innerText();
    await screenshot(page,'recording-start-error');
    const diagnostic=await page.evaluate(()=>window.__speechyFixtureDiagnostics||[]);
    throw new Error('Microphone did not start: '+detail.replace(/\s+/g,' ')+' '+JSON.stringify(diagnostic),{cause:error});
  }
  await new Promise(resolve=>setTimeout(resolve,millis));
  const [response]=await Promise.all([Promise.race([
    onAction(page,'practice.transcribe'),
    page.locator('.ex-voice .pr-error').waitFor({state:'visible',timeout:durationLimit}).then(async()=>{
      throw new Error('Recorder stopped before transcription: '+await page.locator('.ex-voice .pr-error').innerText());
    }),
  ]),press(page.locator('.ex-mic.is-live'))]);
  return {response,pcm:requestPcm(response.request()),body:await response.json()};
}
async function expectUnusable(page,millis,label,pattern) {
  const {response,pcm,body}=await record(page,millis);
  assert.equal(response.status(),422,`${label}: ${JSON.stringify(body).slice(0,140)}`);
  const error=await page.locator('.ex-voice .pr-error').innerText();assert.match(error,pattern);
  assert.equal(await page.locator('.ex-coach').count(),0);assert.equal(await page.locator('.ex-transcript').count(),0);
  assert.equal(await page.locator('.pr-footer [type=submit]').count(),0);
  await screenshot(page,'chrome-'+label);
  return {status:response.status(),pcm,error};
}

const wordsOnly = text => text.toLowerCase().replace(/[^a-z ]/g,'').trim().replace(/\s+/g,' ');
async function sampleVoices(page,verification) {
  // Observe the media element instantiated by the app. Its native play method still plays the audio.
  await page.evaluate(()=>{
    const play=HTMLMediaElement.prototype.play;
    window.__speechyPlayers=[];
    HTMLMediaElement.prototype.play=function(...args){
      window.__speechyPlayers.push({size:this.src.length,rate:this.playbackRate,preservesPitch:this.preservesPitch});
      return play.apply(this,args);
    };
  });
  const samples=[];
  for(const [selector,slow] of [['.ex-sample',false],['.ex-voice-bottom .ex-reset',true]]) {
    await page.evaluate(()=>{window.__speechyPlayers=[];});
    const [response]=await Promise.all([onAction(page,'speech'),page.locator(selector).click()]);
    const input=response.request().postDataJSON();assert.equal(input.level,'A2');assert.equal(input.slow,slow);
    assert(response.ok(),'Sample synthesis returned '+response.status());
    const body=await response.json();const bytes=body.audio.split(',')[1];
    const duration=await page.evaluate(async data=>{
      const source=Uint8Array.from(atob(data),c=>c.charCodeAt(0));
      const audio=await new OfflineAudioContext(1,1,16000).decodeAudioData(source.buffer);
      return audio.duration;
    },bytes);
    assert(duration>1&&duration<15);
    const element=await page.waitForFunction(size=>{
      return window.__speechyPlayers.findLast(item=>item.size===size);
    },body.audio.length,{timeout:10_000});
    const player=await element.jsonValue();await element.dispose();
    samples.push({level:input.level,slow,duration:+duration.toFixed(3),playbackRate:player.rate,preservesPitch:player.preservesPitch,
      effectiveSeconds:+(duration/player.rate).toFixed(3),digest:createHash('sha256').update(Buffer.from(bytes,'base64')).digest('hex')});
    if(!slow){
      const canonical=await serverCall(verification,'practice.transcribe',{id:verification.attemptId,index:0,ageEligible:true,audio:body.audio});
      samples[0].transcript=canonical.transcript;
    }
    const playing=page.locator('.ex-sample[aria-pressed=true]');
    if(await playing.isVisible())await playing.click();
    await page.locator('.ex-sample[aria-pressed=false]').waitFor();
  }
  return samples;
}

async function complete(page,account,files,label) {
  const recording=await record(page,Math.round((files.seconds+.55)*1000));
  assert(recording.response.ok(), `Transcription returned ${recording.response.status()}: ${recording.body.error||''}`);
  const {transcript,assessment,checkId}=recording.body;assert(checkId);assert.equal(assessment?.available,true);
  assert.equal(wordsOnly(transcript),wordsOnly(spokenPhrase));
  for(const key of ['fluency','accuracy','prosody']) assert(Number.isFinite(assessment.scores[key])&&assessment.scores[key]>=0&&assessment.scores[key]<=100);
  assert(assessment.modelVersion);assert(assessment.tip);assert(assessment.glossary?.length);
  await page.locator('.ex-coach-score').waitFor();assert.equal(await page.locator('.ex-transcript strong').innerText(),transcript);
  const visibleScores=await page.locator('.ex-coach-score p strong').allTextContents();
  assert.deepEqual(visibleScores.map(text=>parseInt(text,10)),['fluency','accuracy','prosody'].map(key=>Math.round(assessment.scores[key])));
  assert((await page.locator('.ex-coach').innerText()).includes(assessment.tip));
  await page.locator('.ex-coach summary').click();assert(await page.locator('.ex-coach li').count()>0);
  await screenshot(page,label+'-coach');
  const spoken=await actionFromClick(page,'practice.answer',page.locator('.pr-footer [type=submit]'));
  assert.equal(spoken.method,'voice');assert.equal(spoken.correct,true);assert.equal(spoken.voice?.modelVersion,assessment.modelVersion);
  await page.locator('.pr-feedback').waitFor();await page.locator('.pr-footer .pr-primary').click();
  await page.getByText(writtenPhrase,{exact:true}).waitFor();
  let mismatch;
  if(label==='chrome'){
    const wrong=await record(page,Math.round((files.seconds+.55)*1000));
    assert(wrong.response.ok());assert.equal(wrong.body.assessment.available,false);assert.equal(wrong.body.assessment.reason,'different_words');
    await page.getByText(/распознаны другие слова/).waitFor();assert.equal(await page.locator('.ex-coach-score').count(),0);
    mismatch={reason:wrong.body.assessment.reason,transcript:wrong.body.transcript,scoresShown:false};
    await screenshot(page,'chrome-other-words');
  }
  await page.locator('.ex-alt').click();
  await page.locator('.pr-write-label textarea').fill(writtenPhrase);await screenshot(page,label+'-written');
  const written=await actionFromClick(page,'practice.answer',page.locator('.pr-footer [type=submit]'));
  assert.equal(written.method,'written-repetition');assert.equal(written.voice,undefined);assert.equal(written.correct,true);
  await page.locator('.pr-feedback').waitFor();const finished=await actionFromClick(page,'practice.finish',page.locator('.pr-footer .pr-primary'));
  assert.equal(finished.attempt.finished,true);assert.equal(finished.correct,2);assert(finished.xp>0);
  await page.locator('.pr-result').waitFor();await screenshot(page,label+'-result');
  const fresh=await serverCall(account,'state');const before=account.before, after=fresh.stats;
  assert.equal(after.total,before.total+1);assert.equal(after.completedToday,before.completedToday+1);assert.equal(after.streak,1);
  assert.equal(after.xp-before.xp,finished.xp);assert(after.skillRatings.pronunciation>before.skillRatings.pronunciation);
  const [row]=await transaction(sql=>sql`select (select count(*) from pronunciation_checks where attempt_id=${account.attemptId})::int as checks,
    (select observations from skill_ratings where user_id=${account.id} and skill='pronunciation') as observations`);
  assert.deepEqual({...row},{checks:mismatch?2:1,observations:1});
  return {pcm:recording.pcm,transcript,modelVersion:assessment.modelVersion,scores:assessment.scores,coachingTip:assessment.tip,
    glossaryEntries:assessment.glossary.length,methods:[spoken.method,written.method],checks:row.checks,ratingObservations:row.observations,
    mismatch,xp:after.xp,completed:after.total,streak:after.streak,rating:[before.skillRatings.pronunciation,after.skillRatings.pronunciation]};
}

const folder = await mkdtemp(join(tmpdir(),'speechy-voice-browser-'));
function summary() {
  const lines=['# Проверка голосового упражнения','',
    process.exitCode ? 'В ходе проверки обнаружено расхождение. Подробности записаны в JSON.' : 'Проверка пройдена.',
    '', 'Тестовая фраза — «'+spokenPhrase+'». Запись синтетическая. Для Chrome тест подключает WAV как системный тестовый микрофон, для WebKit — как источник Web Audio. Выбранные движки используют собственный MediaRecorder и сервер Speechy.', ''];
  for(const name of ['chrome','webkit']){
    const r=report.runs[name];if(!r)continue;
    lines.push('## '+(name==='chrome'?'Chrome ':'WebKit ')+r.engine,'',
      'Сервер получил моно PCM16LE '+r.pcm.rate+' Гц длительностью '+r.pcm.seconds+' с. Распознанный текст — «'+r.transcript+'».',
      '', 'Модель `'+r.modelVersion+'` показала плавность '+r.scores.fluency+', чёткость '+r.scores.accuracy+' и ритм '+r.scores.prosody+' из 100. За занятие начислено '+r.xp+' XP. Рейтинг произношения изменился с '+r.rating[0]+' до '+r.rating[1]+'. Сервер сохранил рейтинговых наблюдений — '+r.ratingObservations+'.',
      '', '[Разбор произношения]('+name+'-coach.png) · [Письменный ответ]('+name+'-written.png) · [Результат]('+name+'-result.png)','');
  }
  if(report.runs.quiet && report.runs.short)lines.push('Тихая запись ('+report.runs.quiet.pcm.seconds+' с) и короткая запись ('+report.runs.short.pcm.seconds+' с) получили код HTTP 422 и разные подсказки для повторной записи. [Тихая запись](chrome-quiet.png) · [Короткая запись](chrome-short.png)','');
  if(report.runs.chrome?.mismatch)lines.push('При несовпадении услышанных слов с образцом получен ответ `different_words`, числовая оценка скрыта. [Другие слова](chrome-other-words.png)','');
  if(report.runs.sampleVoices?.length===2){
    const [normal,slow]=report.runs.sampleVoices;
    lines.push('Образец A2 в обычном режиме занял '+normal.effectiveSeconds+' с, в медленном — '+slow.effectiveSeconds+' с. Фактические скорости плеера — '+normal.playbackRate+' и '+slow.playbackRate+'. Проверка распознала образец как «'+normal.transcript+'».','');
  }
  if(report.runs.conversation){
    const c=report.runs.conversation;
    lines.push('## Свободный разговор','',
      'Отмена касания и отпускание во время запроса разрешения не создали сообщений. После полного удержания и отпускания в беседу ушла одна запись. Распознанный текст — «'+c.modelTranscript+'».',
      '', 'Собеседник ответил «'+c.reply+'». Браузер воспроизвёл озвучку длительностью '+c.spokenReply.duration+' с. При повторном открытии сервер вернул обе реплики.',
      '', '[Текстовый режим](chrome-conversation-text.png) · [Удержание микрофона](chrome-conversation-hold.png) · [Ответ собеседника](chrome-conversation-reply.png)','');
  }
  lines.push('Удаление одноразовых профилей подтверждено для '+Object.values(report.cleanup).filter(Boolean).length+' из '+Object.keys(report.cleanup).length+'. [Данные проверки](report.json)','');
  return lines.join('\n');
}
await mkdir(output,{recursive:true});
try {
  console.log('Opening isolated audio test account on', origin);
  const first = await profile(engine === 'talk' ? 'conversation' : engine === 'webkit' ? 'webkit' : 'chrome');
  const files = await captureFiles(first,folder);
  if (engine !== 'webkit') {
    const chromeWithFile = file => chromium.launch({...chromeOptions, args:[
      '--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', '--use-file-for-fake-audio-capture='+file,
    ]});
    if(engine!=='talk'){
      const quiet = await chromeWithFile(files.silent);
      try {
        const test = await openPractice(quiet,first);
        report.runs.quiet = await expectUnusable(test.page,1400,'quiet',/тих|не слышно/i);
        assert.deepEqual(test.errors,[]);
      } finally { await quiet.close(); }
    }
    const chrome = await chromeWithFile(files.clean);
    try {
      if(engine!=='talk'){
        const test = await openPractice(chrome,first);
        const verification = await profile('synthesis');
        report.runs.sampleVoices = await sampleVoices(test.page,verification);
        report.runs.short = await expectUnusable(test.page,210,'short',/коротк|пуст/i);
        report.runs.chrome = {engine:chrome.version(), build:test.build, input:'file-backed Chrome microphone', ...await complete(test.page,first,files,'chrome')};
        assert.deepEqual(test.errors,[]);
      }
      const account = engine==='talk' ? first : await profile('conversation');
      report.runs.conversation = await checkHoldConversation({browser:chrome,account,origin,phrase:spokenPhrase,seconds:files.seconds,screenshot,serverCall});
    } finally { await chrome.close(); }
  }
  if (engine === 'both' || engine === 'webkit') {
    const account = engine === 'webkit' ? first : await profile('webkit');
    const browser = await webkit.launch(webkitOptions);
    try {
      const test = await openPractice(browser,account,{phone:true,injectedAudio:files.bytes});
      report.runs.webkit = {engine:browser.version(), build:test.build, input:'synthetic Web Audio MediaStream', ...await complete(test.page,account,files,'webkit')};
      report.runs.webkit.decode = await test.page.evaluate(()=>({seconds:window.__speechyTestAudio.decodedSeconds,rate:window.__speechyTestAudio.sampleRate}));
      assert.deepEqual(test.errors,[]);
    } finally { await browser.close(); }
  }
  if (report.runs.sampleVoices) {
    const [normal,slow] = report.runs.sampleVoices;
    assert.equal(wordsOnly(normal.transcript),wordsOnly(spokenPhrase),'The model must speak precisely the displayed sample.');
    assert.equal(normal.digest,slow.digest,'Normal and slow playback must use the same canonical speech.');
    assert.equal(normal.playbackRate,1);
    assert.equal(slow.playbackRate,.8);
    assert(normal.preservesPitch && slow.preservesPitch);
    assert(Math.abs(slow.effectiveSeconds/normal.effectiveSeconds-1.25)<.01);
  }
} catch (error) {
  report.failure=error.message;
  process.exitCode=1;
  console.error(error.message);
} finally {
  for (const entry of profiles) {
    try { await removeProfile(entry); }
    catch (error) {
      report.cleanup[entry.tag]=false;
      process.exitCode=1;
      console.error('Cleanup failed for synthetic '+entry.tag+' profile: '+error.message);
    }
  }
  await rm(folder,{recursive:true,force:true});
  await writeFile(join(output,'report.json'),JSON.stringify(report,null,2)+'\n');
  await writeFile(join(output,'summary.md'),summary());
  console.log(JSON.stringify({passed:!process.exitCode,runs:Object.keys(report.runs),cleanup:report.cleanup,output}));
}
