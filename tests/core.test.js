import test from 'node:test';
import assert from 'node:assert/strict';
import {dayInZone,streakForDays} from '../server/db.js';
import {makePractice,gradeAnswer,levels,wordForDay} from '../server/curriculum.js';
import {readUpload} from '../server/media.js';

test('Streak boundaries use the learner’s day, including leap day and yesterday',()=>{
 assert.equal(dayInZone('Europe/Moscow',new Date('2026-12-08T22:30:00Z')),'2026-12-09');assert.equal(dayInZone('America/Los_Angeles',new Date('2026-12-08T22:30:00Z')),'2026-12-08');
 assert.equal(streakForDays(['2024-02-28','2024-02-29'],'2024-03-01'),2);assert.equal(streakForDays(['2024-02-28'],'2024-03-01'),0);assert.equal(streakForDays(['2026-12-08','2026-12-09'],'2026-12-09'),2);
});
test('Six levels and eight practice modes return usable, markable items',()=>{
 const kinds=['daily','listening','reading','grammar','writing','puzzle','vocab','review'];for(const level of levels)for(const kind of kinds){const {items}=makePractice(kind,level,{date:'2026-12-09',history:[]});assert.ok(items.length>0,`${level} ${kind}`);assert.equal(new Set(items.map(x=>x.id)).size,items.length);for(const item of items){assert.ok(item.prompt);if(!['composition','conversation'].includes(item.type))assert.equal(gradeAnswer(item,item.answer),true,`${item.id}: ${item.answer}`);}}
});
test('Word rotation and answer conventions',()=>{
 for(const level of levels){const a=wordForDay(level,'2026-12-09');assert.equal(a.level,level);assert.notEqual(a.id,wordForDay(level,'2026-12-10').id)}
 assert.equal(gradeAnswer({type:'gap',answer:'has worked',alternatives:['has been working']},'  HAS BEEN WORKING '),true);
 assert.equal(gradeAnswer({type:'gap',answer:'would',alternatives:[]},'will'),false);
});
test('Unsupported/corrupt classroom uploads are rejected',()=>{assert.throws(()=>readUpload('data:image/png;base64,ZW1wdHkgZmlsZQ==','image'));assert.throws(()=>readUpload('data:text/html;base64,PGgxPkhlbGxvPC9oMT4=','audio'))});
