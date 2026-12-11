// Run against a local test database after pnpm build. Serves the built app on loopback.
import {installedContext} from './installed-phone.mjs';
import assert from 'node:assert/strict';
import {randomBytes,randomUUID} from 'node:crypto';
import {createServer} from 'node:http';
import {readFile,stat} from 'node:fs/promises';
import {existsSync} from 'node:fs';
import {extname,resolve,sep} from 'node:path';
import {chromium,devices} from 'playwright';
import {httpHandler} from '../server/http.js';
import {digest,transaction} from '../server/db.js';

assert(['localhost','127.0.0.1','[::1]'].includes(new URL(process.env.DATABASE_URL).hostname),'Use a local QA database.');
const dist=resolve('dist'),mime={'.html':'text/html; charset=utf-8','.js':'text/javascript','.css':'text/css','.json':'application/json','.webp':'image/webp','.woff2':'font/woff2','.svg':'image/svg+xml','.png':'image/png','.ico':'image/x-icon'};
const server=createServer(async(req,res)=>{
  const path=new URL(req.url,'http://localhost').pathname;
  if(path==='/api/speechy'||path==='/api/media')return httpHandler(req,res,path==='/api/media');
  try{
    const file=resolve(dist,'.'+(path==='/'?'/index.html':decodeURIComponent(path)));
    if(!file.startsWith(dist+sep)||!(await stat(file)).isFile())throw Error();
    res.writeHead(200,{'content-type':mime[extname(file)]||'application/octet-stream'});res.end(await readFile(file));
  }catch{res.writeHead(404);res.end();}
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const origin='http://127.0.0.1:'+server.address().port,created=[];
const chrome=process.env.CHROME_PATH||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const browser=await chromium.launch({headless:true,...(existsSync(chrome)?{executablePath:chrome}:{})});
async function profile(role,mobile=false) {
  const identity=randomUUID(),token=randomBytes(32).toString('base64url');
  await transaction(async sql=>{
    await sql`insert into accounts(id,username,name,role,level,password_hash,recovery_hash,timezone)
      values(${identity},${'reportsqa_'+identity.replaceAll('-','')},${role==='teacher'?'Tutor QA':'Pupil QA'},${role},'A2','','','UTC')`;
    await sql`insert into sessions(token_hash,user_id,expires_at) values(${digest(token)},${identity},now()+interval '20 minutes')`;
  });
  created.push(identity);
  const c=await installedContext(browser,{...(mobile?devices['Pixel 7']:{}),locale:'ru-RU',serviceWorkers:'block',viewport:mobile?{width:390,height:844}:{width:1210,height:850},isMobile:mobile,hasTouch:mobile});
  await c.addCookies([{name:'speechy_session',value:token,url:origin,sameSite:'Lax',httpOnly:true}]);
  return {c,id:identity};
}
async function api(context,action,data={}) {
  const res=await context.request.post(origin+'/api/speechy',{data:{...data,action}}),body=await res.json();
  assert.equal(res.status(),200,action+' '+String(body.error||''));return body;
}
try{
  const owner=await profile('teacher'),pupil=await profile('student',true);
  const {class:group}=await api(owner.c,'class.create',{name:'Window QA'});await api(pupil.c,'class.join',{code:group.code});
  const item={id:'book',type:'gap',prompt:'Впишите множественное число.',context:'Two ___ (book).',answer:'books',explanation:'Two takes a plural.'};
  const {lesson}=await api(owner.c,'lesson.save',{title:'Window practice',topic:'Library visits',level:'A2',items:[item],blocks:[],source:''});
  const page=await owner.c.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.goto(origin+'/#/editor?id='+lesson.id+'&step=publish&classId='+group.id);
  const opening=page.getByLabel('Доступно с',{exact:false}),due=page.getByLabel('Срок сдачи',{exact:false});
  await opening.waitFor({timeout:15000});
  const local=(days)=>{const d=new Date();d.setDate(d.getDate()+days);d.setMinutes(d.getMinutes()-d.getTimezoneOffset());return d.toISOString().slice(0,16);};
  await opening.fill(local(2));await due.fill(local(1));
  await page.getByLabel('Что увидит ученик').selectOption('correctness');
  await page.getByLabel('Перемешивать упражнения в каждой попытке').check();
  await page.getByRole('button',{name:'Назначить',exact:true}).click();
  await page.getByText('Срок сдачи должен быть позже открытия.',{exact:true}).waitFor();
  await due.fill(local(3));await page.reload();await opening.waitFor();
  assert.equal(await opening.inputValue(),local(2));assert.equal(await page.getByLabel('Что увидит ученик').inputValue(),'correctness');
  assert(await page.getByLabel('Перемешивать упражнения в каждой попытке').isChecked());
  const sent=page.waitForResponse(r=>r.request().method()==='POST'&&r.url().endsWith('/api/speechy')&&r.request().postDataJSON().action==='assignment.publish');
  await page.getByRole('button',{name:'Назначить',exact:true}).click();
  const response=await sent;assert.equal(response.status(),200);const id=(await response.json()).assignments[0].id;
  assert(!(await api(pupil.c,'class.get',{id:group.id})).assignments.some(a=>a.id===id));
  await transaction(sql=>sql`update lesson_assignments set available_from=now()-interval '5 minutes' where id=${id}`);
  const {attempt}=await api(pupil.c,'practice.start',{kind:'assignment',id});
  await api(pupil.c,'practice.answer',{id:attempt.id,index:0,answer:'books'});
  await api(pupil.c,'practice.finish',{id:attempt.id});
  await page.goto(origin+'/#/reports/'+group.id);
  await page.getByRole('link',{name:/Средний балл/}).click();
  await page.getByRole('heading',{name:'Распределение результатов'}).waitFor();
  await page.getByText('Library visits',{exact:true}).waitFor();
  assert.equal(await page.getByRole('progressbar').count(),5);
  await page.goBack();await page.getByRole('link',{name:/Что повторить/}).click();
  await page.getByRole('link',{name:'Все упражнения',exact:true}).click();
  await page.getByText('100% верных ответов',{exact:true}).waitFor();
  await page.goto(origin+'/#/reports/'+group.id);
  await page.getByRole('link',{name:/История попыток/}).click();await page.locator('.cr-filters summary').click();await page.getByLabel('Ученик',{exact:true}).selectOption(pupil.id);
  await page.getByRole('heading',{name:'Динамика ученика'}).waitFor();
  const mobile=await pupil.c.newPage();mobile.on('pageerror',e=>errors.push(e.message));
  await mobile.goto(origin+'/#/reports/'+group.id);await mobile.locator('.cc-record summary').click();await mobile.getByText('Впишите множественное число.',{exact:true}).waitFor();
  assert.equal(await mobile.getByText('Two takes a plural.',{exact:true}).count(),0);
  assert(await mobile.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth));
  assert.deepEqual(errors,[]);
  console.log('Built Chromium UI passed: scheduling, validation, persisted controls, weighted reports, individual trend and mobile student feedback.');
}finally{
  await browser.close();await new Promise(r=>server.close(r));
  if(created.length)await transaction(sql=>sql`delete from accounts where id=any(${created}::uuid[])`);
}
