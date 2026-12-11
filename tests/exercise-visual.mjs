// Real backend and browser. A disposable lesson reproduces the reference at steps 2, 3 and 4.
import {installedContext} from './installed-phone.mjs';
import assert from 'node:assert/strict';
import {randomBytes,randomUUID} from 'node:crypto';
import {mkdir} from 'node:fs/promises';
import {chromium,webkit,devices} from 'playwright';
import {transaction,digest,dayInZone} from '../server/db.js';
const base=process.argv[2];if(!base)throw new Error('Specify the local or deployed application URL');
const target=process.argv[3]||'mobile';const destination=process.argv[4]||'test-results';await mkdir(destination,{recursive:true});
const phone=target==='mobile',day=dayInZone('Europe/Moscow'),id=randomUUID(),token=randomBytes(32).toString('base64url');
const phrase='They possess a large house in the countryside.';
const items=[{id:'one',type:'gap',skill:'grammar',prompt:'Вставьте слово',answer:'are'},
  {id:'two',type:'order',skill:'puzzle',prompt:'Расставьте слова в правильном порядке',options:['They','possess','a','large','house'],answer:'They possess a large house'},
  {id:'three',type:'pronunciation',skill:'conversation',prompt:'Произнесите фразу',audioText:phrase,answer:phrase},
  {id:'four',type:'choice',skill:'vocab',presentation:'translation',audioText:'possess',prompt:'Выберите правильный перевод',options:['обладать','терять','искать','создавать'],answer:'обладать'},
  {id:'five',type:'choice',skill:'reading',prompt:'Выберите синоним',options:['own','give','find'],answer:'own'}];
let browser;
try{
 await transaction(async sql=>{
  await sql`insert into accounts(id,username,name,role,level,password_hash,recovery_hash) values(${id},${'ui_'+id},'Визуальная проверка','student','B1','fixture','fixture')`;
  await sql`insert into sessions(token_hash,user_id,expires_at) values(${digest(token)},${id},now()+interval '30 minutes')`;
  await sql`insert into attempts(user_id,kind,study_key,title,level,items,answers,position,score,practice_day) values(${id},'daily',${'daily:B1:'+day},'Урок дня','B1',${sql.json(items)},${sql.json([{index:0,itemId:'one',answer:'are',correct:true}])},1,1,${day})`;
 });
 browser=phone?await webkit.launch():await chromium.launch(process.env.PLAYWRIGHT_CHROME?{executablePath:process.env.PLAYWRIGHT_CHROME}:{});
 const context=await installedContext(browser,{...phone?{...devices['iPhone 13'],viewport:{width:390,height:844}}:{viewport:{width:1366,height:900}},colorScheme:'dark',locale:'ru-RU',timezoneId:'Europe/Moscow'});
 await context.addCookies([{name:'speechy_session',value:token,url:base,httpOnly:true,sameSite:'Lax',secure:base.startsWith('https:')}]);
 const errors=[];const page=await context.newPage();page.on('pageerror',error=>errors.push(error.message));
 await page.goto(base+'/#/practice/daily');await page.locator('.pr-word-pool').waitFor({timeout:30000});
 assert.equal(await page.locator('html').getAttribute('data-theme'),'light');
 async function capture(name){await page.evaluate(async()=>{await document.fonts.ready;await Promise.all([...document.images].map(im=>im.decode().catch(()=>{})));});await page.screenshot({path:destination+'/'+target+'-'+name+'.png',animations:'disabled'});assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);}
 await capture('order');
 for(const t of ['They','possess'])await page.getByRole('button',{name:t+', добавить во фразу',exact:true}).click();
 await page.getByRole('button',{name:'Сбросить порядок слов'}).click();assert.equal(await page.locator('.pr-tile-used').count(),0);
 for(const t of items[1].options)await page.getByRole('button',{name:t+', добавить во фразу',exact:true}).click();
 await page.getByRole('button',{name:'Проверить',exact:true}).click();await page.getByRole('button',{name:'Далее',exact:true}).click();
 await page.locator('.ex-mic').waitFor();await capture('voice');await page.getByRole('button',{name:'Ответить без микрофона'}).click();await page.getByRole('textbox').fill(phrase);
 await page.getByRole('button',{name:'Проверить',exact:true}).click();await page.getByRole('button',{name:'Далее',exact:true}).click();
 await page.getByRole('button',{name:'обладать',exact:true}).click();await capture('translation');await page.getByRole('button',{name:'Далее',exact:true}).click();
 await page.getByRole('button',{name:'own',exact:true}).click();await page.getByRole('button',{name:'Проверить',exact:true}).click();await page.getByRole('button',{name:'Результат',exact:true}).click();
 await page.getByRole('heading',{name:'Занятие завершено!'}).waitFor();await page.getByRole('button',{name:/Посмотреть награду/}).first().click();await page.getByRole('heading',{name:'Практика завершена!'}).waitFor();await capture('award');
 assert.deepEqual(errors,[]);console.log('PASS',target,'light on a dark OS, order/reset, phrase entry, translation, scoring, earned badge; no overflow or page exceptions');
} finally {await browser?.close();await transaction(sql=>sql`delete from accounts where id=${id} and username=${'ui_'+id}`);}
