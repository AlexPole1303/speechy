import { randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import { transaction, fail, clean, digest, consumeLimit } from './db.js';
import { containsStudentDetails, mergeStudentDetails } from './student-profile.js';

const derive = promisify(scrypt), sessionDays = 30;
const passwordRules = {N:32768,r:8,p:1,maxmem:64*1024*1024};
const sessionName = 'speechy_session';
const allowedLevels = new Set(['A1','A2','B1','B2','C1','C2']);
function validateUsername(input) {
  const value = clean(input, 256).normalize('NFKC').toLowerCase();
  if (!/^[\p{L}\p{N}_.-]{3,32}$/u.test(value) && !(value.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value))) fail(400,'Введите логин от 3 до 32 символов или адрес почты.');
  return value;
}
function validPassword(value) {
  if (typeof value !== 'string' || value.length < 8 || value.length > 128) fail(400,'Пароль должен содержать от 8 до 128 символов.');
  return value;
}
async function hashPassword(value) {
  const salt = randomBytes(16).toString('hex');
  const hash = await derive(value,salt,64,passwordRules);
  return `${salt}:${hash.toString('hex')}`;
}
async function checkPassword(value, stored) {
  const valid = typeof stored==='string' && /^[a-f0-9]{32}:[a-f0-9]{128}$/.test(stored);
  const [salt,hex] = (valid ? stored : `unknown-user-salt:${'00'.repeat(64)}`).split(':');
  return timingSafeEqual(await derive(value,salt,64,passwordRules), Buffer.from(hex,'hex')) && valid;
}
function recovery() { return randomBytes(12).toString('hex').toUpperCase().match(/.{1,4}/g).join('-'); }
function recoveryHash(code) { return digest(clean(code,48).replace(/[-\s]/g,'').toUpperCase()); }
const embeddedSession = 'speechy_tg_embed';
function cookieName(req) { return (req.headers.cookie||'').split(';').some(v=>v.trim().startsWith(sessionName+'=')) ? sessionName : embeddedSession; }
function cookieToken(req) { const name=cookieName(req);return (req.headers.cookie || '').split(';').map(v=>v.trim()).find(v=>v.startsWith(`${name}=`))?.slice(name.length+1) || ''; }
function setCookie(req,res,value,age,frame=false) {
  const secure = process.env.VERCEL || req.headers['x-forwarded-proto'] === 'https' || req.socket?.encrypted;
  const embedded=frame&&secure;
  res.setHeader('Set-Cookie', `${embedded?embeddedSession:sessionName}=${value}; Path=/; HttpOnly; SameSite=${embedded?'None':'Lax'}; Max-Age=${age}${secure?'; Secure':''}${embedded?'; Partitioned':''}`);
}
export async function sessionUser(req) {
  const token = cookieToken(req); if (!/^[A-Za-z0-9_-]{43}$/.test(token)) return null;
  const [user] = await transaction(sql => sql`
    select a.id,a.username,a.name,a.role,a.level,a.goal,a.timezone,a.sound,
           a.age,a.school_status as "schoolStatus",a.school_grade as "schoolGrade"
    from sessions s join accounts a on a.id=s.user_id where token_hash=${digest(token)} and s.expires_at>now()
  `);
  return user ?? null;
}
function issueSession(sql,id,token) { return sql`insert into sessions(token_hash,user_id,expires_at) values(${digest(token)},${id},now()+interval '30 days')`; }
export async function authAction(action,data,req,res) {
  if (action === 'logout') {
    const token=cookieToken(req); if(token) await transaction(sql=>sql`delete from sessions where token_hash=${digest(token)}`);
    setCookie(req,res,'',0,cookieName(req)===embeddedSession); return {ok:true};
  }
  const username=validateUsername(data.username), password=validPassword(data.password);
  const ip=(req.headers['x-vercel-forwarded-for'] || req.socket?.remoteAddress || 'local').toString().split(',')[0].trim();
  await consumeLimit(`${action}:ip:${ip}`,action==='register'?24:90,3600);
  if(action!=='register') await consumeLimit(`${action}:username:${username}`,25,900);
  const token=randomBytes(32).toString('base64url'); let code;
  if(action==='register') {
    code=recovery();const hash=await hashPassword(password);
    await transaction(async sql=>{
      const [a]=await sql`insert into accounts(username,name,password_hash,recovery_hash) values(${username},${username.split('@')[0]},${hash},${recoveryHash(code)}) on conflict(username) do nothing returning id`;
      if(!a) fail(409,'Этот логин уже занят. Войдите или выберите другой.');
      await issueSession(sql,a.id,token);
    });
  } else if(action==='recover') {
    code=recovery(); const newHash=await hashPassword(password);
    await transaction(async sql=>{
      const [a]=await sql`update accounts set password_hash=${newHash},recovery_hash=${recoveryHash(code)} where username=${username} and recovery_hash=${recoveryHash(data.recoveryCode)} returning id`;
      if(!a) fail(400,'Проверьте логин и код восстановления.');
      await sql`delete from sessions where user_id=${a.id}`; await issueSession(sql,a.id,token);
    });
  } else {
    await transaction(async sql=>{
      const [a]=await sql`select id,password_hash from accounts where username=${username} for share`;
      if(!await checkPassword(password,a?.password_hash)) fail(401,'Проверьте логин и пароль.');
      await issueSession(sql,a.id,token);
    });
  }
  setCookie(req,res,token,sessionDays*86400); return code?{ok:true,recoveryCode:code}:{ok:true};
}
export async function saveProfile(sql,user,data,onboarding) {
  const role = onboarding ? data.role : user.role;
  if(onboarding && user.role && role!==user.role) fail(409,'Роль аккаунта уже выбрана.');
  if(!['student','teacher'].includes(role)) fail(400,'Выберите роль.');
  const name=clean(data.name??user.name,60)||user.name, level=data.level??user.level, goal=Number(data.goal??user.goal);
  if(!allowedLevels.has(level) || !Number.isInteger(goal) || goal<1 || goal>10) fail(400,'Проверьте уровень и дневную цель.');
  const zone=clean(data.timezone??user.timezone,80); try{new Intl.DateTimeFormat('en',{timeZone:zone}).format()}catch{fail(400,'Неизвестный часовой пояс.')}
  const sound=typeof data.sound==='boolean'?data.sound:user.sound;
  let detailsUpdate=sql``;
  if (containsStudentDetails(data)) {
    const [previous]=await sql`select age,school_status as "schoolStatus",school_grade as "schoolGrade" from accounts where id=${user.id} for update`;
    if (!previous) fail(404,'Аккаунт не найден.');
    const details=mergeStudentDetails(role,previous,data);
    detailsUpdate=sql`, age=${details.age},school_status=${details.schoolStatus},school_grade=${details.schoolGrade}`;
  }
  const [result]=await sql`update accounts set name=${name},role=${role},level=${level},goal=${goal},sound=${sound},timezone=${zone} ${detailsUpdate} where id=${user.id} and (role is null or role=${role}) returning id`;
  if(!result) fail(409,'Роль уже выбрана в другой вкладке.'); return {ok:true};
}
export function attachSession(req,res,token,frame=false){ setCookie(req,res,token,sessionDays*86400,frame); }
export { issueSession };
