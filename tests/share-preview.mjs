import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';

const site=new URL(process.argv[2]).origin;
const canonical='https://speechy-campus.vercel.app/school';
const title='Speechy — онлайн-школа английского';
const agents=['TelegramBot (like TwitterBot)','WhatsApp/2.0','Twitterbot/1.0'];
const paths=['/school','/','/school?join=EXAMPLE'];
const reports=[];
for(const [i,agent] of agents.entries()){
  const headers={'User-Agent':agent};
  const page=await fetch(site+paths[i],{headers,redirect:'manual'});
  assert.equal(page.status,200,paths[i]);
  assert.match(page.headers.get('content-type'),/^text\/html/);
  const html=await page.text();
  const head=html.split('</head>')[0];
  const tags=Object.fromEntries([...head.matchAll(/<meta\b[^>]+>/gi)].map(([tag])=>{
    const attrs=Object.fromEntries([...tag.matchAll(/([\w:-]+)=["']([^"']*)["']/g)].map(([,k,v])=>[k,v]));
    return [attrs.property||attrs.name,attrs.content];
  }));
  assert.equal(tags['og:title'],title);
  assert.equal(tags.description,tags['og:description']);assert.equal(tags['twitter:description'],tags.description);
  assert.match(tags.description,/Ученики проходят уроки по уровню/);
  assert.equal(tags['og:url'],canonical);assert.equal(tags['twitter:card'],'summary_large_image');
  const cover=new URL(tags['og:image']);
  assert.equal(cover.origin,new URL(canonical).origin);assert.match(cover.pathname,/^\/social\/speechy-[a-f0-9]{10}\.jpg$/);
  assert.equal(tags['twitter:image'],cover.href);assert.equal(tags['og:image:secure_url'],cover.href);
  assert.equal(tags['og:image:width'],'1200');assert.equal(tags['og:image:height'],'675');
  assert.equal(tags['og:image:type'],'image/jpeg');assert(tags['og:image:alt']);
  assert(head.includes('rel="image_src"'));assert(head.includes('rel="canonical"'));
  const image=await fetch(site+cover.pathname,{headers,redirect:'manual'});
  assert.equal(image.status,200);assert.equal(image.headers.get('content-type').split(';')[0],'image/jpeg');
  const actual=Buffer.from(await image.arrayBuffer());
  assert.equal(actual.readUInt16BE(0),0xffd8);
  assert(actual.equals(await readFile(new URL('../public'+cover.pathname,import.meta.url))));
  reports.push({agent:agent.split(' ')[0],path:paths[i],bytes:actual.length});
}
const robots=await fetch(site+'/robots.txt');
assert.equal(robots.status,200);assert.match(await robots.text(),/Disallow: \/api\//);
console.log(JSON.stringify({canonical,reports}));
