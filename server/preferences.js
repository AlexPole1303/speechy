import { transaction, fail, digest, clean } from './db.js';
import {catalogByIds} from './catalog.js';
import * as webpush from 'web-push';
export const defaults={theme:'light',language:'ru',voice:'marin',accent:'en-GB',reminders:false,reminderTime:'19:00',weekdays:[1,3,5]};
export async function preferencesFor(sql,user){
  const [prefs]=await sql`select theme,language,voice,accent,reminders,reminder_time as "reminderTime",weekdays from preferences where user_id=${user.id}`;
  const f=await sql`select word_id from favorites where user_id=${user.id} order by created_at desc`;
  return {preferences:{...defaults,...prefs},favorites:await catalogByIds(sql,f.map(v=>v.word_id)),pushPublicKey:process.env.WEB_PUSH_PUBLIC_KEY||null};
}
export async function preferenceAction(sql,user,data){
  if(data.action==='favorite.toggle'){
    const [word]=await catalogByIds(sql,[clean(data.id,140)]);if(!word)fail(404,'Слово не найдено.');
    await sql`select id from accounts where id=${user.id} for update`;
    const rows=await sql`delete from favorites where user_id=${user.id} and word_id=${word.id} returning word_id`;
    if(!rows.length)await sql`insert into favorites(user_id,word_id) values(${user.id},${word.id})`;
    return {ok:true,saved:!rows.length};
  }
  if(data.action==='preferences.save'){
    await sql`select id from accounts where id=${user.id} for update`;
    const current=(await preferencesFor(sql,user)).preferences;const v={...current,...data};
    if(!['system','light','dark'].includes(v.theme)||!['ru','en'].includes(v.language)||!['marin','cedar','coral','sage','ash'].includes(v.voice)||!['en-GB','en-US','en-AU','en-IE'].includes(v.accent)||typeof v.reminders!=='boolean'||!/^([01]\d|2[0-3]):[0-5]\d$/.test(v.reminderTime)||!Array.isArray(v.weekdays)||!v.weekdays.length||v.weekdays.some(d=>!Number.isInteger(d)||d<0||d>6))fail(400,'Проверьте настройки.');
    const days=[...new Set(v.weekdays)].sort();await sql`insert into preferences(user_id,theme,language,voice,accent,reminders,reminder_time,weekdays) values(${user.id},${v.theme},${v.language},${v.voice},${v.accent},${v.reminders},${v.reminderTime},${days}::smallint[]) on conflict(user_id) do update set theme=excluded.theme,language=excluded.language,voice=excluded.voice,accent=excluded.accent,reminders=excluded.reminders,reminder_time=excluded.reminder_time,weekdays=excluded.weekdays`;return {ok:true};
  }
  const s=data.subscription, endpoint=clean(s?.endpoint||data.endpoint,3200);let parsed;
  try{parsed=new URL(endpoint)}catch{fail(400,'Недействительная подписка.');}
  const allowed=['fcm.googleapis.com','updates.push.services.mozilla.com','push.services.mozilla.com','push.apple.com','notify.windows.com','wns.windows.com'];
  if(parsed.protocol!=='https:'||parsed.port||parsed.username||parsed.password||!allowed.some(d=>parsed.hostname===d||parsed.hostname.endsWith('.'+d)))fail(400,'Служба push этого браузера не поддерживается.');
  if(data.action==='push.unsubscribe'){await sql`delete from push_subscriptions where user_id=${user.id} and endpoint_hash=${digest(endpoint)}`;return {ok:true};}
  if(!/^[a-zA-Z0-9_=-]{85,90}$/.test(s?.keys?.p256dh)||!/^[a-zA-Z0-9_=-]{20,24}$/.test(s?.keys?.auth))fail(400,'Недействительные ключи подписки.');
  await sql`insert into push_subscriptions(user_id,endpoint_hash,subscription) values(${user.id},${digest(endpoint)},${sql.json({endpoint,keys:s.keys})}) on conflict(endpoint_hash) do update set user_id=excluded.user_id,subscription=excluded.subscription,last_sent=null`;
  return {ok:true};
}
export async function sendDueReminders(){
  const rows=await transaction(sql=>sql`with due as (select s.id from push_subscriptions s join accounts a on a.id=s.user_id join preferences p on p.user_id=a.id cross join lateral (select now() at time zone a.timezone as t) localtime_info where p.reminders and extract(dow from t)::int=any(p.weekdays) and (t::date+p.reminder_time::time) between t-interval '15 minutes' and t and s.last_sent is distinct from t::date and (s.in_flight is null or s.in_flight<now()-interval '4 minutes') order by s.id limit 100 for update of s skip locked) update push_subscriptions s set in_flight=now() from due,accounts a,preferences p where s.id=due.id and a.id=s.user_id and p.user_id=a.id returning s.id,s.subscription,(now() at time zone a.timezone)::date::text as day,p.language`);
  const stats={due:rows.length,sent:0,expired:0,failed:0};
  await Promise.all(rows.map(async sub=>{
    try{const en=sub.language==='en';await webpush.sendNotification(sub.subscription,JSON.stringify({title:en?'Time for English':'Время для английского',body:en?'Your Speechy practice is ready.':'В Speechy вас ждёт дневное занятие.',url:'/#/practice/daily'}),{TTL:900,timeout:8500,vapidDetails:{subject:'https://speechy-campus.vercel.app',publicKey:process.env.WEB_PUSH_PUBLIC_KEY,privateKey:process.env.WEB_PUSH_PRIVATE_KEY}});
      await transaction(sql=>sql`update push_subscriptions set last_sent=${sub.day},in_flight=null where id=${sub.id}`);stats.sent++;
    }catch(error){if([404,410].includes(error.statusCode)){await transaction(sql=>sql`delete from push_subscriptions where id=${sub.id}`);stats.expired++;}else stats.failed++;}
  }));return stats;
}
