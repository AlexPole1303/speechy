import assert from 'node:assert/strict';
import test from 'node:test';
import { createHmac, randomInt, randomUUID } from 'node:crypto';
import { tgAction, telegramWebhook, validateTelegramInitData } from '../server/telegram.js';
import { transaction } from '../server/db.js';
import { sessionUser } from '../server/auth.js';

const testToken = '000000:offline-speechy-telegram-tests';
function launchFor(id, now = Math.floor(Date.now() / 1000), query = randomUUID()) {
  const fields = new URLSearchParams({ user: JSON.stringify({ id, first_name:'QA' }), query_id: query, auth_date: String(now), signature:'opaque-test-signature' });
  const key = createHmac('sha256','WebAppData').update(testToken).digest();
  const signature = createHmac('sha256',key).update(Array.from(fields,([k,v])=>`${k}=${v}`).sort().join('\n')).digest('hex');
  fields.set('hash',signature); return fields.toString();
}
const status = code => error => error.status === code;
function browser() {
  const jar = new Map(), ip = 'qa-' + randomUUID();
  const request = () => ({headers:{cookie:[...jar].map(([k,v])=>`${k}=${v}`).join('; '),'user-agent':'Mozilla/5.0 (iPhone) Version/18.0 Mobile Safari/605.1.15'},socket:{remoteAddress:ip}});
  return { request, async call(action,data={}) {
    const req=request(), current=await sessionUser(req), cookies=[];
    const value=await tgAction(req,{setHeader(k,v){if(k.toLowerCase()==='set-cookie')cookies.push(v);}},current,{...data,action});
    for (const header of cookies) {const item=header.split(';',1)[0], i=item.indexOf('=');jar.set(item.slice(0,i),item.slice(i+1));}
    return value;
  },user(){return sessionUser(request());} };
}
function response() { return {statusCode:0,setHeader(){},end(){}}; }

test('validates Telegram HMAC, signed user, timestamp and duplicate fields', () => {
  const now=1_800_000_000, native=launchFor(123456,now);
  assert.equal(validateTelegramInitData(native,testToken,now).telegramId,'123456');
  const fields=new URLSearchParams(native);fields.set('user',JSON.stringify({id:654321,first_name:'QA'}));
  for(const v of [fields.toString(),native+'&user=extra',launchFor(123456,now-301),launchFor(123456,now+31)]) assert.throws(()=>validateTelegramInitData(v,testToken,now),status(403));
  assert.throws(()=>validateTelegramInitData(native,'different-test-token',now),status(403));
});

test('browser handoff, isolated-device pairing and Mini App sessions use real PostgreSQL with offline bot delivery', {skip:!process.env.DATABASE_URL,timeout:85000}, async t => {
  const keys=['TELEGRAM_BOT_TOKEN','TELEGRAM_BOT_USERNAME','TELEGRAM_WEBHOOK_SECRET'];
  const previous=keys.map(k=>process.env[k]); const hookSecret='offline-webhook-'+randomUUID();
  [process.env.TELEGRAM_BOT_TOKEN,process.env.TELEGRAM_BOT_USERNAME,process.env.TELEGRAM_WEBHOOK_SECRET]=[testToken,'SpeechyOfflineTestBot',hookSecret];
  const realFetch=globalThis.fetch,updates=[], ids=[0,1,2].map(()=>7_500_000_000_000+randomInt(100_000_000)), challenges=[],assertions=[],created=[];
  globalThis.fetch=async (url,options)=>{ assert.equal(new URL(url).origin,'https://api.telegram.org'); updates.push({method:new URL(url).pathname.split('/').at(-1),body:JSON.parse(options.body)}); return new Response('{"ok":true}'); };
  async function webhook(data) { const res=response(); await telegramWebhook({method:'POST',headers:{'x-telegram-bot-api-secret-token':hookSecret},body:data},res);assert.equal(res.statusCode,200); }
  async function start(browser,telegramId,intent='login') {
    const entry=await browser.call('telegram.begin',{intent}); challenges.push(entry.challenge);
    assert.equal(new URL(entry.url).origin,'https://t.me'); const startParam=new URL(entry.url).searchParams.get('start');
    assert.equal(startParam,'login_'+entry.challenge);
    await webhook({message:{message_id:12,chat:{id:telegramId,type:'private'},from:{id:telegramId,first_name:'QA'},text:'/start '+startParam}});
    const msg=updates.at(-1);assert.equal(msg.method,'sendMessage');assert.equal(msg.body.protect_content,true);assert.match(msg.body.text,/Safari · iPhone/);assert.match(msg.body.text,/UTC/);
    const [confirm,deny]=msg.body.reply_markup.inline_keyboard[0]; const ret=new URL(confirm.url);assert.equal(ret.searchParams.get('telegram_return'),'1');
    const [challenge,receipt]=ret.hash.slice(1).split('.');assert.equal(challenge,entry.challenge);assert.equal(receipt.length,43);
    return {entry,grant:{challenge,receipt},deny};
  }
  function fresh(id) {const initData=launchFor(id);assertions.push(validateTelegramInitData(initData,testToken).assertion);return {initData};}
  try {
    await t.test('confirming in the Telegram browser requires the independent originating browser proof', async()=>{
      const original=browser(),phone=browser(),stranger=browser(),{entry,grant}=await start(original,ids[0]);
      assert.deepEqual(await original.call('telegram.poll',{challenge:entry.challenge}),{approved:false,stage:'telegram'});
      assert.equal((await phone.call('telegram.return',grant)).needsPair,true);assert.equal(await phone.user(),null);
      assert.deepEqual(await original.call('telegram.poll',{challenge:entry.challenge}),{approved:false,stage:'return'});
      await assert.rejects(stranger.call('telegram.pair',{challenge:entry.challenge}),status(403));
      const {proof}=await original.call('telegram.pair',{challenge:entry.challenge});
      await assert.rejects(phone.call('telegram.return',{...grant,pairProof:'x'.repeat(43)}),status(403));
      assert.deepEqual(await phone.call('telegram.return',{...grant,pairProof:proof}),{approved:false,paired:true});assert.equal(await phone.user(),null);
      const signed=await original.call('telegram.poll',{challenge:entry.challenge});assert.equal(signed.approved,true);const user=await original.user();assert.ok(user);created.push(user.id);
      assert.equal((await original.call('telegram.poll',{challenge:entry.challenge})).approved,true);
      await assert.rejects(stranger.call('telegram.poll',{challenge:entry.challenge}),status(403));
    });
    await t.test('return in the original browser completes directly and reuses the already linked identity',async()=>{
      const original=browser(),{entry,grant}=await start(original,ids[0]);
      assert.equal((await original.call('telegram.return',grant)).approved,true);assert.equal((await original.user()).id,created[0]);
      assert.equal((await original.call('telegram.poll',{challenge:entry.challenge})).approved,true);
    });
    await t.test('Mini App launch is redeemable once, refresh reuses an existing cookie, and an open profile is never linked implicitly',async()=>{
      const first=browser(),other=browser(),launch=fresh(ids[1]);
      assert.equal((await first.call('telegram.webapp',launch)).approved,true);const a=await first.user();created.push(a.id);
      assert.equal((await first.call('telegram.webapp',launch)).existing,true);
      const reordered = new URLSearchParams(launch.initData);reordered.sort(); await assert.rejects(other.call('telegram.webapp',{initData:reordered.toString()}),status(409));
      const newcomer=fresh(ids[2]);await assert.rejects(first.call('telegram.webapp',newcomer),status(409));assert.equal((await first.user()).id,a.id);
      await assert.rejects(first.call('telegram.webapp',{...newcomer,intent:'link'}),status(409));
      assert.equal((await other.call('telegram.webapp',fresh(ids[1]))).approved,true);assert.equal((await other.user()).id,a.id);
      const {grant}=await start(first,ids[0],'link');await assert.rejects(first.call('telegram.return',grant),status(409));assert.equal((await first.user()).id,a.id);
    });
    await t.test('rejecting a request and expiration close the handoff',async()=>{
      const origin=browser(),{entry,deny}=await start(origin,ids[0]);
      await webhook({callback_query:{id:randomUUID(),data:deny.callback_data,from:{id:ids[0]},message:{message_id:8,chat:{id:ids[0],type:'private'}}}});
      await assert.rejects(origin.call('telegram.poll',{challenge:entry.challenge}),status(410));
      const next=await start(origin,ids[0]);await transaction(sql=>sql`update telegram_logins set expires_at=now()-interval '1 second' where challenge=${next.entry.challenge}`);
      await assert.rejects(origin.call('telegram.return',next.grant),status(410));
      const res=response();await telegramWebhook({method:'POST',headers:{},body:{}},res);assert.equal(res.statusCode,403);
    });
  } finally {
    globalThis.fetch=realFetch;
    await transaction(async sql=>{for(const key of challenges)await sql`delete from telegram_logins where challenge=${key}`;for(const key of assertions)await sql`delete from telegram_webapp_assertions where assertion_hash=${key}`;for(const id of ids)await sql`delete from accounts where id in (select user_id from telegram_accounts where telegram_id=${String(id)})`;});
    keys.forEach((k,i)=>{ if(previous[i]===undefined)delete process.env[k];else process.env[k]=previous[i]; });
  }
});
