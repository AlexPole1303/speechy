// Follow a bot button as a first-time user. Keep all Telegram and account traffic in the fixture.
import assert from 'node:assert/strict';
import {chromium,devices,webkit} from 'playwright';

const origin=new URL(process.argv[2]||'http://127.0.0.1:4217').origin;
for(const [engine,device,role,section] of [
  [webkit,devices['iPhone 13'],'student','dictionary'],
  [chromium,devices['Pixel 7'],'teacher','classroom'],
]) {
  const browser=await engine.launch(engine===chromium?{channel:'chrome'}:{});
  try {
    const ctx=await browser.newContext({...device,serviceWorkers:'block',locale:'ru-RU'});
    let profileRole=null;
    const actions=[];
    await ctx.addInitScript(()=>{
      window.TelegramWebviewProxy={postEvent(){}};
      const app={initData:'hash=first-launch-fixture',isVersionAtLeast:()=>false,ready(){},expand(){},onEvent(){}};
      window.Telegram={WebApp:app};
    });
    await ctx.route('**/api/speechy', async route=>{
      const data=route.request().postDataJSON();
      actions.push(data.action);
      if(data.action==='onboarding') profileRole=data.role;
      const word={id:'station',term:'station',meaning:'станция',example:'At the station.',translation:'На станции.'};
      const profile={user:{id:'qa-new',name:'Аня',username:'new',level:'A1',role:profileRole},
        preferences:{language:'ru',theme:'light'},word,dictionary:[word],classes:[],assignments:[],
        stats:{streak:0,completedToday:0,total:0,xp:0,days:[],skillRatings:{}}};
      const reply=data.action==='telegram.webapp'?{approved:true}:data.action==='state'?profile:
        data.action==='word.search'?{words:[word],more:false}:{classes:[],assignments:[],materials:[]};
      await route.fulfill({json:reply});
    });
    const page=await ctx.newPage(),errors=[];
    page.on('pageerror',error=>errors.push(error.message));
    await page.goto(origin+'/?telegram=1&section='+section);
    const wizard=page.locator('.sp-wizard');
    await wizard.waitFor();
    assert.equal(actions[0],'telegram.webapp');
    assert.equal(new URL(page.url()).hash,'#/'+section);
    await wizard.getByRole('button',{name:role==='student'?/Я учусь/:/Я преподаю/}).click();
    const next=wizard.getByRole('button',{name:'Дальше',exact:true});
    await next.click();
    if(role==='student') {
      await next.click();
      await wizard.getByText('Учусь в школе',{exact:true}).click();
      await next.click();
      await next.click();
    }
    await wizard.getByRole('button',{name:'Готово'}).click();
    await page.locator('.sp-route-'+section+'[data-account-role="'+role+'"]').waitFor();
    await page.locator(role==='student'?'.sp-search':'.cc-hub-hero').waitFor();
    assert.equal(new URL(page.url()).hash,'#/'+section);
    assert.deepEqual(errors,[]);
    assert.equal(actions.filter(action=>action==='onboarding').length,1);
    assert.equal(actions.includes('practice.start'),false);
    console.log(engine.name()+': first '+role+' → onboarding → '+section);
    if(role==='student') {
      await page.evaluate(()=>{location.hash='/call'});
      await page.getByRole('heading',{name:'Выберите тему разговора'}).waitFor();
      await page.evaluate(()=>{location.hash='/practice/conversation?word=receipt'});
      await page.getByRole('button',{name:/receipt/}).click({timeout:4000});
      await page.getByRole('heading',{name:'Что хотите потренировать?'}).waitFor();
      await page.evaluate(()=>{location.hash='/call?word=station'});
      await page.getByRole('button',{name:/station/}).waitFor({timeout:4000});
      assert.equal(await page.getByRole('button',{name:/receipt/}).count(),0);
      assert.equal(actions.includes('live.start'),false);
      console.log(engine.name()+': conversation links change the selected word before dialing');
    }
  } finally {await browser.close();}
}

