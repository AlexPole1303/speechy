import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { consumeLimit, transaction, fail, digest, clean, dayInZone, streakForDays } from './db.js';
import { attachSession, issueSession } from './auth.js';
import { telegramChatReply, telegramSection, telegramCommandView, telegramCallbackView, telegramBotSettings } from './telegram-menu.js';

const deviceName = 'speechy_tg_device';
const challengePattern = /^[A-Za-z0-9_-]{24}$/;
const proofPattern = /^[A-Za-z0-9_-]{43}$/;
const publicOrigin = () => (process.env.APP_ORIGIN || 'https://speechy-campus.vercel.app').replace(/\/+$/, '');
const miniAvailable = () => Boolean(process.env.TELEGRAM_BOT_TOKEN);
export const telegramAvailable = () => Boolean(miniAvailable() && /^[A-Za-z0-9_]{5,32}$/.test(process.env.TELEGRAM_BOT_USERNAME || '') && process.env.TELEGRAM_WEBHOOK_SECRET);
const randomProof = () => randomBytes(32).toString('base64url');
const expired = () => fail(410, 'Срок входа истёк. Начните вход в Speechy ещё раз.');
function equal(a, b) {
  return typeof a === 'string' && typeof b === 'string' && b.length > 0 && timingSafeEqual(Buffer.from(digest(a), 'hex'), Buffer.from(digest(b), 'hex'));
}
function browserCookie(req) {
  const value = (req.headers.cookie || '').split(';').map(part => part.trim()).find(part => part.startsWith(deviceName + '='))?.slice(deviceName.length + 1);
  return proofPattern.test(value || '') ? value : '';
}
function setDevice(req, res, device) {
  const secure = process.env.VERCEL || req.headers['x-forwarded-proto'] === 'https' || req.socket?.encrypted;
  res.setHeader('Set-Cookie', `${deviceName}=${device}; Path=/; Max-Age=600; HttpOnly; SameSite=Lax${secure ? '; Secure' : ''}`);
}
function requestDevice(req) {
  const ua = String(req.headers['user-agent'] || '').slice(0, 800);
  const os = /iPhone/i.test(ua) ? 'iPhone' : /iPad/i.test(ua) ? 'iPad' : /Android/i.test(ua) ? 'Android' : /Windows/i.test(ua) ? 'Windows' : /Macintosh|Mac OS/i.test(ua) ? 'Mac' : /Linux/i.test(ua) ? 'Linux' : '';
  const browser = /Edg[A-Za-z]*\//.test(ua) ? 'Edge' : /Firefox|FxiOS/i.test(ua) ? 'Firefox' : /Chrome|CriOS/i.test(ua) ? 'Chrome' : /Safari/i.test(ua) ? 'Safari' : 'Браузер';
  return [browser, os].filter(Boolean).join(' · ');
}
function throttle(req, bucket, count) {
  const ip = String(req.headers['x-vercel-forwarded-for'] || req.socket?.remoteAddress || 'local').split(',')[0].trim();
  return consumeLimit(`telegram:${bucket}:${ip}`, count, 1800);
}
function display(name) { return clean(name, 70).replace(/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g, ' ').trim() || 'Ученик'; }
function idString(id) { return Number.isSafeInteger(id) && id > 0 && id < 2 ** 52 ? String(id) : null; }
const mac = (message, key = process.env.TELEGRAM_BOT_TOKEN) => createHmac('sha256', key).update(message).digest('base64url');

/** Validate the unmodified Telegram.WebApp.initData launch payload before using any identity field. */
export function validateTelegramInitData(raw, botToken, now = Math.floor(Date.now() / 1000)) {
  return readTelegramAssertion(raw,botToken,now,false);
}
function readTelegramAssertion(raw, botToken, now, resumeExisting) {
  const invalid = () => fail(403, 'Telegram не подтвердил запуск. Откройте Speechy заново из меню бота.');
  if (typeof raw !== 'string' || raw.length < 24 || raw.length > 16384 || !botToken) return invalid();
  const data = new URLSearchParams(raw), fields = [], seen = new Set();
  for (const [k,v] of data) {
    if (!/^[a-z_]+$/.test(k) || seen.has(k) || /[\r\n]/.test(v)) return invalid();
    seen.add(k); if (k !== 'hash') fields.push([k,v]);
  }
  const signed = data.get('hash');
  if (!/^[a-f0-9]{64}$/.test(signed || '')) return invalid();
  fields.sort(([a],[b]) => a < b ? -1 : a > b ? 1 : 0);
  const key = createHmac('sha256', 'WebAppData').update(botToken).digest();
  const expected = createHmac('sha256', key).update(fields.map(([k,v]) => `${k}=${v}`).join('\n')).digest('hex');
  if (!equal(signed, expected)) return invalid();
  const time = data.get('auth_date');
  if (!/^\d{10}$/.test(time || '') || Number(time) > now + 30 || (!resumeExisting && Number(time) < now - 300)) return invalid();
  let person; try { person = JSON.parse(data.get('user') || 'null'); } catch { return invalid(); }
  const telegramId = idString(person?.id);
  if (!telegramId || person.is_bot) return invalid();
  const section=telegramSection(data.get('start_param'));
  return { telegramId, name: display(person.first_name), assertion: digest(expected), expires: new Date((Number(time) + 360) * 1000), ...(section?{section}:{}) };
}
async function profileForTelegram(sql, telegramId, name, ownerId) {
  await sql`select pg_advisory_xact_lock(${telegramId}::bigint)`;
  if (ownerId) await sql`select id from accounts where id=${ownerId} for update`;
  const [linked] = await sql`select user_id from telegram_accounts where telegram_id=${telegramId}`;
  if (linked) {
    if (ownerId && linked.user_id !== ownerId) fail(409, 'Этот Telegram уже привязан к другому профилю.');
    return linked.user_id;
  }
  let id = ownerId;
  if (id) {
    const [existing] = await sql`select telegram_id from telegram_accounts where user_id=${id}`;
    if (existing) fail(409, 'К профилю уже привязан другой Telegram.');
  } else {
    const [created] = await sql`insert into accounts(username,name,password_hash,recovery_hash) values(${`tg_${randomBytes(12).toString('hex')}`},${display(name)},${'telegram-only:' + randomProof()},${digest(randomProof())}) returning id`;
    id = created.id;
  }
  await sql`insert into telegram_accounts(telegram_id,user_id) values(${telegramId},${id})`;
  return id;
}
async function miniLogin(req, res, user, data) {
  if (!miniAvailable()) fail(503, 'Вход через Telegram временно недоступен.');
  await throttle(req, 'mini', 90);
  const linking = data.intent === 'link';
  // A restored Mini App can present its previous signed launch only to confirm an
  // already authenticated session for exactly the same linked Telegram identity.
  const resumeExisting = Boolean(user && !linking && data.resume === true);
  const who=readTelegramAssertion(data.initData,process.env.TELEGRAM_BOT_TOKEN,Math.floor(Date.now()/1000),resumeExisting);
  if (linking && !user) fail(403, 'Войдите в профиль, чтобы привязать Telegram.');
  const token = randomProof();
  const result = await transaction(async sql => {
    if (user && !linking) {
      const [same] = await sql`select 1 from telegram_accounts where user_id=${user.id} and telegram_id=${who.telegramId}`;
      if (same) return { approved: true, existing: true };
      fail(409, 'В этом браузере уже открыт другой профиль. Выйдите из него для входа через Telegram.');
    }
    await sql`delete from telegram_webapp_assertions where expires_at < now()`;
    const inserted = await sql`insert into telegram_webapp_assertions(assertion_hash,expires_at) values(${who.assertion},${who.expires}) on conflict do nothing returning assertion_hash`;
    if (!inserted.length) fail(409, 'Этот запуск Telegram уже использован. Откройте приложение из меню бота ещё раз.');
    const id = await profileForTelegram(sql, who.telegramId, who.name, linking ? user.id : null);
    if (!linking) await issueSession(sql, id, token);
    return { approved: true, linked: linking };
  });
  if (!result.linked && !result.existing) attachSession(req, res, token, data.embedded===true);
  return who.section?{...result,section:who.section}:result;
}
function publicRequest(row) {
  return { challenge: row.challenge, url: `https://t.me/${process.env.TELEGRAM_BOT_USERNAME}?start=login_${row.challenge}`,
    device: row.device_label, createdAt: row.created_at, expiresAt: row.expires_at };
}
async function begin(req, res, user, data) {
  const linking = data.intent === 'link';
  if (linking && !user) fail(403, 'Войдите в профиль для привязки Telegram.');
  if (user && !linking) fail(409, 'Вы уже вошли в Speechy.');
  await throttle(req, 'begin', 60);
  const device = browserCookie(req) || randomProof(), hash = digest(device), owner = linking ? user.id : null;
  const result = await transaction(async sql => {
    await sql`select pg_advisory_xact_lock(hashtextextended(${`tg-browser:${hash}`},0))`;
    await sql`delete from telegram_logins where expires_at<now()`;
    const [existing] = await sql`select * from telegram_logins where protocol=2 and device_hash=${hash} and owner_id is not distinct from ${owner}::uuid and consumed_at is null and expires_at > now()+interval '10 seconds' order by created_at desc limit 1 for update`;
    if (existing) return publicRequest(existing);
    const challenge = randomBytes(18).toString('base64url');
    const [row] = await sql`insert into telegram_logins(challenge,device_hash,owner_id,protocol,device_label) values(${challenge},${hash},${owner},2,${requestDevice(req)}) returning *`;
    return publicRequest(row);
  });
  setDevice(req, res, device); return result;
}
async function lockedRequest(sql, challenge) {
  if (!challengePattern.test(challenge || '')) return expired();
  const [row] = await sql`select * from telegram_logins where protocol=2 and challenge=${challenge} and expires_at>now() for update`;
  if (!row) return expired();
  return row;
}
function owns(row, device) { return Boolean(device && equal(digest(device), row.device_hash)); }
async function complete(sql, row, user, token) {
  if (row.owner_id && row.owner_id !== user?.id) fail(403, 'Откройте исходный профиль для привязки Telegram.');
  if (row.consumed_at) {
    if (user) {
      const [match] = await sql`select 1 from telegram_accounts where telegram_id=${row.telegram_id} and user_id=${user.id}`;
      if (match) return { approved: true, linked: Boolean(row.owner_id) };
    }
    return { approved: false, stage: 'session' }; // The sibling tab may be receiving its Set-Cookie response.
  }
  if (user && !row.owner_id) {
    const [match] = await sql`select 1 from telegram_accounts where telegram_id=${row.telegram_id} and user_id=${user.id}`;
    if (!match) fail(409, 'В браузере уже открыт другой профиль. Начните вход заново.');
  }
  const id = await profileForTelegram(sql, String(row.telegram_id), row.display_name, row.owner_id);
  await sql`update telegram_logins set consumed_at=now() where challenge=${row.challenge}`;
  if (!row.owner_id && !user) { await issueSession(sql, id, token); return { approved: true, linked: false, issue: true }; }
  return { approved: true, linked: Boolean(row.owner_id) };
}
async function handoff(req, res, user, data) {
  const device = browserCookie(req), token = randomProof();
  const result = await transaction(async sql => {
    const row = await lockedRequest(sql, data.challenge), original = owns(row, device);
    if (data.action === 'telegram.return') {
      if (!row.telegram_id || !proofPattern.test(data.receipt || '') || !equal(digest(data.receipt), row.return_hash)) fail(403, 'Ссылка подтверждения недействительна.');
      if (!row.approved) await sql`update telegram_logins set approved=true where challenge=${row.challenge}`;
      if (!original) {
        if (!data.pairProof) return { approved: false, needsPair: true, device: row.device_label, expiresAt: row.expires_at };
        if (!proofPattern.test(data.pairProof) || !equal(digest(data.pairProof), row.pair_hash)) fail(403, 'QR-код относится к другому запросу.');
        if (!row.returned_at) await sql`update telegram_logins set returned_at=now() where challenge=${row.challenge}`;
        return { approved: false, paired: true }; // Never issue a session to the scanning device.
      }
      if (!row.returned_at) await sql`update telegram_logins set returned_at=now() where challenge=${row.challenge}`;
      return complete(sql, row, user, token);
    }
    if (!original) fail(403, 'Откройте вкладку, из которой начали вход.');
    if (row.owner_id && row.owner_id !== user?.id) fail(403, 'Откройте исходный профиль для привязки Telegram.');
    if (data.action === 'telegram.cancel') { if (!row.consumed_at) await sql`delete from telegram_logins where challenge=${row.challenge}`; return { ok: true }; }
    if (data.action === 'telegram.pair') {
      if (!row.approved || row.consumed_at) fail(409, 'Сначала подтвердите запрос в Telegram.');
      const proof = mac(`speechy/browser-qr/v2/${row.challenge}/${device}`);
      await sql`update telegram_logins set pair_hash=${digest(proof)} where challenge=${row.challenge}`;
      return { proof };
    }
    if (!row.returned_at) return { approved: false, stage: row.approved ? 'return' : 'telegram' };
    return complete(sql, row, user, token);
  });
  if (result.issue) { attachSession(req, res, token); delete result.issue; }
  return result;
}
export async function tgAction(req, res, user, data) {
  if (data.action === 'telegram.status') return { enabled: telegramAvailable(), miniApp: miniAvailable() };
  if (data.action === 'telegram.webapp') return miniLogin(req, res, user, data);
  if (!telegramAvailable()) fail(503, 'Вход через Telegram временно недоступен.');
  if (data.action === 'telegram.begin') return begin(req, res, user, data);
  if (['telegram.poll','telegram.return','telegram.cancel','telegram.pair'].includes(data.action)) return handoff(req, res, user, data);
  fail(404, 'Действие не найдено.');
}
async function bot(method, body) {
  const response = await fetch(`https://api.telegram.org/bot${process.env.TELEGRAM_BOT_TOKEN}/${method}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.timeout(9000) });
  const detail = await response.json().catch(() => ({}));
  if (response.ok && detail.ok === true) return;
  const reason = String(detail.description || '');
  if (method === 'editMessageText' && /message is not modified/i.test(reason)) return;
  if (method === 'answerCallbackQuery' && /query is too old|query id is invalid|QUERY_ID_INVALID/i.test(reason)) return;
  if (method === 'editMessageText' && /message to edit not found|message can.t be edited/i.test(reason)) return 'uneditable';
  if ((method === 'sendMessage' || method === 'editMessageText') && detail.error_code === 403 && /bot was blocked by the user|user is deactivated/i.test(reason)) return;
  throw new Error('Temporary Telegram delivery failure');
}
export async function configureTelegramBot(apply = false) {
  const settings = telegramBotSettings(publicOrigin());
  if (apply) {
    if (!process.env.TELEGRAM_BOT_TOKEN) throw new Error('Задайте TELEGRAM_BOT_TOKEN.');
    for (const {method, body} of settings) {
      try { await bot(method, body); }
      catch { throw new Error(`Telegram не подтвердил ${method}. Повторите настройку после проверки подключения и прав бота.`); }
    }
  }
  return settings;
}
function privateSender(sender, chat) {
  const from = idString(sender?.id);
  return from && !sender.is_bot && chat?.type === 'private' && idString(chat.id) === from ? from : null;
}
async function chatDetail(view, from) {
  if (view !== 'word' && view !== 'progress') return;
  const profile = await transaction(async sql => {
    const [linked] = await sql`select a.id,a.level,a.timezone from telegram_accounts t join accounts a on a.id=t.user_id
      where t.telegram_id=${from} and a.role is not null`;
    const day = dayInZone(linked?.timezone || 'Europe/Moscow');
    if (view === 'word') return {level: linked?.level || 'A1', day};
    if (!linked) return null;
    const days = await sql`select day::text as day from activity_days where user_id=${linked.id} and day<=${day}`;
    const [{xp}] = await sql`select coalesce(sum(xp),0)::text as xp from attempts where user_id=${linked.id} and finished`;
    return {streak: streakForDays(days.map(row => row.day), day), xp};
  });
  if (view !== 'word') return profile;
  const {wordForDay} = await import('./curriculum.js');
  return wordForDay(profile.level, profile.day);
}
async function replyInChat(from, view, messageId) {
  const reply = telegramChatReply(view, publicOrigin(), await chatDetail(view, from));
  if (messageId) {
    const result = await bot('editMessageText', {chat_id: from, message_id: messageId, ...reply});
    if (result !== 'uneditable') return;
  }
  await bot('sendMessage', {chat_id: from, protect_content: true, ...reply});
}
const clock = value => new Intl.DateTimeFormat('ru-RU', { timeZone: 'UTC', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }).format(new Date(value)) + ' UTC';
async function handleMessage(message) {
  const from = privateSender(message.from, message.chat);
  if (!from || typeof message.text !== 'string') return;
  const command = /^\/([a-z][a-z0-9_]{0,31})(?:@([a-z0-9_]{5,32}))?(?:[ \t]+([^\s]+))?$/i.exec(message.text.trim());
  if (!command || (command[2] && command[2].toLowerCase() !== process.env.TELEGRAM_BOT_USERNAME.toLowerCase())) return;
  const view = telegramCommandView(command[1].toLowerCase()), payload = command[3];
  if (!view || (payload && view !== 'start')) return;
  if (view !== 'start' || !payload?.startsWith('login_')) {
    const destination = telegramSection(payload);
    await replyInChat(from, destination && destination !== 'home' ? destination : view);
    return;
  }
  const challenge = payload.slice(6);
  const receipt = mac(`speechy/telegram-return/v2/${challenge}/${from}`);
  const [row] = challengePattern.test(challenge) ? await transaction(sql => sql`update telegram_logins set telegram_id=${from},return_hash=${digest(receipt)},display_name=${display(message.from.first_name)} where protocol=2 and challenge=${challenge} and expires_at>now() and consumed_at is null and (telegram_id is null or telegram_id=${from}) returning *`) : [];
  if (!row) { await bot('sendMessage', { chat_id: from, text: 'Этот запрос уже завершён или истёк. Начните вход заново из своей вкладки Speechy.' }); return; }
  const verb = row.owner_id ? 'Привязать и вернуться' : 'Подтвердить и вернуться';
  await bot('sendMessage', { chat_id: from, protect_content: true,
    text: `${row.owner_id ? 'Привязка Telegram к открытому профилю' : 'Запрос на вход в Speechy'}\nУстройство: ${row.device_label}\nВремя: ${clock(row.created_at)}\n\nПодтвердите, если открыли Speechy на этом устройстве.`,
    reply_markup: { inline_keyboard: [[{ text: verb, url: `${publicOrigin()}/?telegram_return=1#${row.challenge}.${receipt}` }, { text: 'Отклонить', callback_data: `no_${row.challenge}` }]] } });
}
async function handleCallback(q) {
  const from = privateSender(q.from, q.message?.chat);
  if (!from) return;
  const view = telegramCallbackView(q.data);
  if (view) {
    await bot('answerCallbackQuery', {callback_query_id: q.id});
    return replyInChat(from, view, q.message.message_id);
  }
  const match = /^no_([\w-]{24})$/.exec(q.data || ''); if (!match) return;
  await transaction(sql => sql`delete from telegram_logins where protocol=2 and challenge=${match[1]} and telegram_id=${from} and consumed_at is null`);
  await bot('answerCallbackQuery', { callback_query_id: q.id, text: 'Запрос закрыт' });
  await bot('editMessageText', { chat_id: from, message_id: q.message.message_id, text: 'Запрос входа закрыт.' });
}
const recentDeliveries = new Map();
async function deliverUpdate(update) {
  const deliver = async () => {
    if (update?.message) await handleMessage(update.message);
    if (update?.callback_query) await handleCallback(update.callback_query);
  };
  const id = update?.update_id;
  if (!Number.isSafeInteger(id) || id < 0) return deliver();
  const previous = recentDeliveries.get(id), now = Date.now();
  if (previous && now - previous.time < 600_000) return previous.promise;
  if (recentDeliveries.size >= 512) recentDeliveries.delete(recentDeliveries.keys().next().value);
  const promise = deliver();
  recentDeliveries.set(id, {time: now, promise});
  try { await promise; }
  catch (error) {
    if (recentDeliveries.get(id)?.promise === promise) recentDeliveries.delete(id);
    throw error;
  }
}
export async function telegramWebhook(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST' || !telegramAvailable() || !equal(req.headers['x-telegram-bot-api-secret-token'],process.env.TELEGRAM_WEBHOOK_SECRET)) { res.statusCode = 403; res.end(); return; }
  try {
    const update = typeof req.body === 'object' && !Buffer.isBuffer(req.body) ? req.body : JSON.parse(req.body || '{}');
    await deliverUpdate(update);
    res.statusCode = 200; res.end('ok');
  } catch { res.statusCode = 502; res.end('temporary failure'); }
}
