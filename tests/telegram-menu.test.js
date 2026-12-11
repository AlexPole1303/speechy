import assert from 'node:assert/strict';
import test from 'node:test';
import {randomInt, randomUUID} from 'node:crypto';
import {telegramWebhook, configureTelegramBot} from '../server/telegram.js';
import {telegramSection, telegramBotSettings} from '../server/telegram-menu.js';
import {dayInZone, previousDay, transaction} from '../server/db.js';
import {wordForDay} from '../server/curriculum.js';

const origin = 'https://speechy.example';
const sections = ['home', 'daily', 'dictionary', 'classroom', 'call', 'streak'];
const commandSections = {learn: 'daily', words: 'dictionary', class: 'classroom', talk: 'call', streak: 'streak'};
const actor = id => ({id, first_name: 'Пробный профиль'});
const privateChat = id => ({id, type: 'private'});
const msg = (id, text) => ({message: {message_id: 23, from: actor(id), chat: privateChat(id), text}});
const click = (id, data) => ({callback_query: {id: randomUUID(), from: actor(id), message: {chat: privateChat(id), message_id: 23}, data}});
const allButtons = body => body.reply_markup.inline_keyboard.flat();
function checkUrls(body) {
  return allButtons(body).filter(b => b.web_app).map(b => {
    const url = new URL(b.web_app.url), section = url.searchParams.get('section');
    assert.equal(url.origin, origin);
    assert.equal(url.pathname, '/');
    assert.equal(url.searchParams.get('telegram'), '1');
    assert.deepEqual([...url.searchParams.keys()].sort(), ['section', 'telegram']);
    assert.equal(url.hash, '');
    assert(sections.includes(section));
    assert.deepEqual(Object.keys(b).sort(), ['text', 'web_app']);
    return section;
  });
}
function offlineBot(t) {
  const values = {APP_ORIGIN: origin, TELEGRAM_BOT_TOKEN: '000000:offline-speechy-menu-tests',
    TELEGRAM_BOT_USERNAME: 'OfflineSchoolBot', TELEGRAM_WEBHOOK_SECRET: randomUUID()};
  for (const [key, value] of Object.entries(values)) {
    const previous = process.env[key];
    process.env[key] = value;
    t.after(() => { if (previous === undefined) delete process.env[key]; else process.env[key] = previous; });
  }
  const sent = [], replies = [];
  t.mock.method(globalThis, 'fetch', async (url, opts) => {
    const endpoint = new URL(url);
    assert.equal(endpoint.origin, 'https://api.telegram.org');
    assert.equal(endpoint.pathname.split('/')[1], 'bot' + values.TELEGRAM_BOT_TOKEN);
    assert.equal(opts.method, 'POST');
    sent.push({method: endpoint.pathname.split('/').at(-1), body: JSON.parse(opts.body)});
    const {status = 200, json = {ok: true}} = replies.shift() || {};
    return Response.json(json, {status});
  });
  async function hook(update, secret = values.TELEGRAM_WEBHOOK_SECRET) {
    const res = {setHeader(k, v) {assert.equal(k, 'Cache-Control'); assert.equal(v, 'no-store');}, end() {}};
    await telegramWebhook({method: 'POST', headers: {'x-telegram-bot-api-secret-token': secret}, body: update}, res);
    return res.statusCode;
  }
  return {sent, replies, hook};
}

test('private start and menu open all six Mini App destinations without sending an identity or signing in', async t => {
  const {sent, hook} = offlineBot(t);
  for (const text of ['/start', '/menu', '/menu@offlineschoolbot', '/start unrecognised']) {
    assert.equal(await hook(msg(100, text)), 200);
    const {body, method} = sent.at(-1);
    assert.equal(method, 'sendMessage'); assert.equal(body.chat_id, '100'); assert.equal(body.protect_content, true);
    assert.deepEqual(checkUrls(body).sort(), [...sections].sort());
    assert.deepEqual(allButtons(body).filter(b=>b.callback_data).map(b=>b.callback_data).sort(), ['speechy:help','speechy:progress','speechy:word']);
    assert(body.reply_markup.inline_keyboard.length <= 5); assert(!body.text.includes('100'));
  }
  for (const [command, section] of Object.entries(commandSections)) {
    for (const text of ['/' + command, '/start ' + section]) {
      assert.equal(await hook(msg(100, text)), 200);
      const {body} = sent.at(-1);
      assert.deepEqual(checkUrls(body), [section]); assert.equal(allButtons(body).at(-1).callback_data, 'speechy:menu');
    }
  }
  assert.equal(await hook(msg(100, '/help')), 200);
  assert.match(sent.at(-1).body.text, /\/progress/);
  assert.equal(await hook(click(100, 'speechy:menu')), 200);
  assert.deepEqual(sent.slice(-2).map(o=>o.method), ['answerCallbackQuery', 'editMessageText']);
  assert.deepEqual(checkUrls(sent.at(-1).body).sort(), [...sections].sort());
});

test('rejects users outside their own private chat, unrelated bot mentions and payloads that address another profile', async t => {
  const {sent, hook} = offlineBot(t);
  for (const update of [
    {message: {...msg(100, '/word').message, chat: {id: 100, type:'group'}}},
    {message: {...msg(100, '/progress').message, chat: privateChat(101)}},
    {message: {...msg(100, '/learn').message, from: {id: 100, is_bot: true}}},
    {callback_query: {...click(100, 'speechy:progress').callback_query, message: {chat: privateChat(101)}}},
    {callback_query: {...click(100, 'speechy:word').callback_query, message: {chat: {id:-101,type:'supergroup'}}}},
    msg(100, '/learn@OtherSchoolBot'), msg(100, '/progress 101'), msg(100, 'ordinary text'),
    click(100, 'speechy:progress:101'), click(100, 'speechy:__proto__'), {edited_message: msg(100, '/learn').message},
  ]) assert.equal(await hook(update), 200);
  assert.equal(await hook(msg(100, '/start'), 'invalid'), 403); assert.deepEqual(sent, []);
  for (const value of ['constructor', '__proto__', '#/profile', 'https://other.example', 'home?token=123', '', null]) assert.equal(telegramSection(value), null);
  assert.equal(await hook(msg(100, '/start login_invalid')), 200);
  assert.match(sent[0].body.text, /истёк/); assert.equal(sent[0].body.reply_markup, undefined);
});

test('temporary delivery failures can be retried, concurrent redelivery is coalesced, and stale menu editors recover', async t => {
  const {sent, replies, hook} = offlineBot(t);
  const event = {update_id: randomInt(100_000,900_000), ...msg(101, '/menu')};
  replies.push({status: 429, json:{ok:false,error_code:429,description:'Too Many Requests'}});
  assert.equal(await hook(event), 502);
  const results = await Promise.all([hook(event), hook(event)]);
  assert.deepEqual(results, [200,200]); assert.equal(sent.length, 2);
  assert.equal(await hook(event), 200); assert.equal(sent.length, 2);
  replies.push({status:400, json:{ok:false,description:'Bad Request: query is too old'}},
    {status:400, json:{ok:false,description:'Bad Request: message is not modified'}});
  assert.equal(await hook(click(101, 'speechy:menu')), 200);
  replies.push({}, {status:400, json:{ok:false,description:'Bad Request: message to edit not found'}});
  assert.equal(await hook(click(101, 'speechy:help')), 200);
  assert.deepEqual(sent.slice(-3).map(x=>x.method), ['answerCallbackQuery','editMessageText','sendMessage']);
  replies.push({status:403, json:{ok:false,error_code:403,description:'Forbidden: bot was blocked by the user'}});
  assert.equal(await hook(msg(101,'/help')), 200);
});

test('settings preview is offline and configuring only publishes a private command list, bot profile and default Mini App button', async t => {
  const {sent} = offlineBot(t);
  const draft = await configureTelegramBot();
  assert.deepEqual(draft, telegramBotSettings(origin)); assert.deepEqual(sent, []);
  const commands = draft.filter(o => o.method === 'setMyCommands');
  assert.equal(commands.length, 2);
  for (const {body} of commands) {
    assert.deepEqual(body.scope, {type:'all_private_chats'});
    assert.deepEqual(body.commands.map(c=>c.command).sort(), ['start','menu','learn','words','class','talk','streak','word','progress','help'].sort());
    assert(body.commands.every(c=>/[а-яё]/i.test(c.description)));
  }
  for (const setting of draft.filter(o=>o.method.includes('Description'))) {
    assert(setting.body.description ? setting.body.description.length <= 512 : setting.body.short_description.length <= 120);
  }
  assert.deepEqual(draft.at(-1), {method:'setChatMenuButton',body:{menu_button:{type:'web_app',text:'Открыть Speechy',web_app:{url:origin+'/?telegram=1&section=home'}}}});
  assert(!draft.some(o=>'chat_id' in o.body));
  assert.deepEqual(await configureTelegramBot(true), draft); assert.deepEqual(sent, draft);
  for (const bad of ['http://example.test','https://example.test/other','https://example.test/?other=1','https://someone@example.test']) assert.throws(()=>telegramBotSettings(bad));
});

test('chat day word matches the app level and timezone, and progress reads only the privately linked account', {skip:!process.env.DATABASE_URL, timeout:30000}, async t => {
  const {sent, hook} = offlineBot(t);
  const ids = [], one = 7_490_000_000_000 + randomInt(1_000_000), two = one + 2_000_000, guest = one + 4_000_000;
  const zone = 'Pacific/Kiritimati', today = dayInZone(zone), yesterday = previousDay(today);
  try {
    await transaction(async sql => {
      for (const [telegramId, level] of [[one, 'C1'],[two, 'A2']]) {
        const [u] = await sql`insert into accounts(username,name,password_hash,recovery_hash,role,level,timezone)
          values(${'qa-telegram-menu-'+randomUUID()},'Menu QA','temporary','temporary','student',${level},${zone}) returning id`;
        ids.push(u.id);
        await sql`insert into telegram_accounts(telegram_id,user_id) values(${String(telegramId)},${u.id})`;
      }
      await sql`insert into activity_days(user_id,day,completed) values(${ids[0]},${today},1),(${ids[0]},${yesterday},2)`;
      for (const [uid, points, finished] of [[ids[0],14,true],[ids[0],11,true],[ids[0],93,false],[ids[1],87,true]]) {
        await sql`insert into attempts(user_id,kind,study_key,title,level,finished,xp)
          values(${uid},'reading',${randomUUID()},'Temporary','A2',${finished},${points})`;
      }
    });
    for (const [id, level, day] of [[one,'C1',today],[guest,'A1',dayInZone('Europe/Moscow')]]) {
      const expected = wordForDay(level, day);
      for (const event of [msg(id, '/word'),click(id,'speechy:word')]) {
        assert.equal(await hook(event), 200);
        const {body} = sent.at(-1);
        for (const text of [level, expected.term, expected.meaning, expected.ipa, expected.example, expected.translation]) assert(body.text.includes(text), text);
        assert.equal(body.chat_id, String(id)); assert.deepEqual(checkUrls(body), ['dictionary']);
      }
    }
    assert.equal(await hook(msg(one,'/progress')), 200);
    let response = sent.at(-1).body;
    assert.equal(response.protect_content,true); assert.match(response.text,/Серия — 2 дня/); assert.match(response.text,/25 XP/);
    assert.deepEqual(checkUrls(response), ['streak']);
    assert.equal(await hook(click(two,'speechy:progress')), 200);
    response=sent.at(-1).body;
    assert.equal(response.chat_id,String(two)); assert.match(response.text,/Серия — 0 дней/); assert.match(response.text,/87 XP/); assert(!response.text.includes('25 XP'));
    assert.equal(await hook(msg(guest,'/progress')), 200);
    response=sent.at(-1).body;assert.match(response.text,/Привязать Telegram/); assert.equal(allButtons(response)[0].text,'Войти в Speechy');
    assert(!response.text.includes('XP')); assert.deepEqual(checkUrls(response), ['home']);
    assert.equal(await hook(click(guest,'speechy:menu')), 200);
    response=sent.at(-1).body;assert(!response.text.includes('XP')); assert.deepEqual(checkUrls(response).sort(),[...sections].sort());
  } finally {
    if (ids.length) await transaction(sql => sql`delete from accounts where id=any(${ids}::uuid[])`);
  }
});
