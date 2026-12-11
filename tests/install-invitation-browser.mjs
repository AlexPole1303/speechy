// Start the install from a normal browser. Open the received manifest in a fresh
// storage container to exercise the iOS/Android first-launch handoff.
import assert from 'node:assert/strict';
import {chromium,devices,webkit} from 'playwright';
import {installedPhone} from './installed-phone.mjs';

const origin=new URL(process.argv[2]).origin;
const word={id:'station',term:'station',meaning:'станция',example:'At the station.',translation:'На станции.'};
const signedStudent={user:{id:'qa-invite',name:'Аня',username:'invite',role:'student',level:'A2'},
  stats:{days:[],streak:0,completedToday:0,total:0,xp:0,skillRatings:{}},classes:[],assignments:[],
  word,dictionary:[word],preferences:{language:'ru',theme:'light'}};
for(const [engine,device] of [[webkit,devices['iPhone 13']],[chromium,devices['Pixel 7']]]) {
  const browser=await engine.launch(engine===chromium?{channel:'chrome'}:{});
  try {
    const regular=await browser.newContext({...device,serviceWorkers:'block'});
    const p=await regular.newPage();
    const publicActions=[];p.on('request',req=>{if(new URL(req.url()).pathname==='/api/speechy')publicActions.push(req.method());});
    await p.goto(origin+'/school?join=Test-123#/practice/listening');
    await p.waitForFunction(()=>document.documentElement.dataset.entry==='install');
    assert(await p.locator('#sp-install-guide').isVisible());
    const href=await p.locator('link[rel=manifest][data-speechy-manifest]').getAttribute('href');
    assert(href.includes('/api/install-manifest?start='));
    const res=await regular.request.get(new URL(href,origin).href);
    assert.equal(res.status(),200);
    const manifest=await res.json();assert.equal(manifest.id,'/');assert.equal(manifest.display,'standalone');
    assert.deepEqual(publicActions,[]);
    const launch=new URL(manifest.start_url,origin).href;
    await regular.close();

    const standalone=await browser.newContext({...device,serviceWorkers:'block'});
    await installedPhone(standalone);
    const actions=[];
    await standalone.route('**/api/speechy',route=>{
      const action=route.request().postDataJSON().action;
      actions.push(action);
      return route.fulfill({json:action==='state'?signedStudent:{}});
    });
    const first=await standalone.newPage();
    const errors=[];
    first.on('pageerror',error=>errors.push(error.message));
    await first.goto(launch);
    const input=first.getByPlaceholder('Код от преподавателя');
    await input.waitFor({timeout:10000}).catch(async error=>{
      console.error(engine.name(),first.url(),actions,errors,(await first.locator('body').innerText()).slice(0,350));throw error;
    });
    assert.equal(await input.inputValue(),'TEST123');
    assert(first.url().includes('classroom'));
    assert.equal(actions.includes('class.join'),false);
    assert.equal(actions.includes('practice.start'),false,'Joining a class must not start an unrelated lesson.');
    await first.close();
    const second=await standalone.newPage();await second.goto(launch);
    await second.locator('.sp-dashboard-grid').waitFor();
    assert.equal(await second.getByPlaceholder('Код от преподавателя').count(),0);
    await second.waitForURL(u=>u.pathname==='/school');
    await standalone.close();
    console.log(engine.name()+': signed out browser → separate PWA storage → invitation → normal second launch');
  } finally {await browser.close();}
}
