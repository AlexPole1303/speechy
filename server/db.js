import postgres from 'postgres';
import { createHash } from 'node:crypto';

let pool;
export function transaction(fn) {
  if (!process.env.DATABASE_URL) throw new Error('Database connection missing');
  pool ??= postgres(process.env.DATABASE_URL, { prepare: false, max: 3, idle_timeout: 15, connect_timeout: 10, ssl: 'require', onnotice() {} });
  return pool.begin(async sql => {
    await sql`set local search_path = speechy_web, pg_catalog, pg_temp`;
    return fn(sql);
  });
}
export function fail(status, message) { throw Object.assign(new Error(message), { status }); }
export function digest(value) { return createHash('sha256').update(value).digest('hex'); }
export function clean(value, max = 500) { return typeof value === 'string' ? value.trim().slice(0, max) : ''; }
export function uuid(value) { return typeof value === 'string' && /^[a-f\d]{8}-[a-f\d]{4}-[a-f\d]{4}-[a-f\d]{4}-[a-f\d]{12}$/i.test(value); }
export function dayInZone(zone, now = new Date()) {
  const parts = new Intl.DateTimeFormat('en-CA', {timeZone:zone, year:'numeric', month:'2-digit', day:'2-digit'}).formatToParts(now);
  const val = part => parts.find(x => x.type === part).value;
  return `${val('year')}-${val('month')}-${val('day')}`;
}
export function previousDay(date) { const curr = new Date(`${date}T12:00:00Z`); curr.setUTCDate(curr.getUTCDate()-1); return curr.toISOString().slice(0,10); }
export function streakForDays(list, today) {
  const days = new Set(list); let end = days.has(today) ? today : previousDay(today); let n = 0;
  while (days.has(end)) { n += 1; end = previousDay(end); }
  return n;
}
export async function consumeLimit(key, count, seconds) {
  const window = Math.floor(Date.now() / (seconds * 1000));
  const [row] = await transaction(async sql => {
    if (Math.random()<0.015) await sql`delete from rate_buckets where expires_at < now()`;
    return sql`insert into rate_buckets(bucket,hits,expires_at) values (${digest(`${key}|${seconds}|${window}`)},1,now()+${seconds}*interval '1 second') on conflict(bucket) do update set hits=rate_buckets.hits+1 returning hits`;
  });
  if (row.hits > count) fail(429,'Лимит запросов исчерпан. Попробуйте позже.');
}
