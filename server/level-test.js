import { randomInt } from 'node:crypto';
import { caseItems } from './curriculum-cases.js';
import { handbookChapters } from './handbook-content.js';
import { makeHandbookPractice } from './handbook-practice.js';

export const testLevels=['A1','A2','B1','B2','C1','C2'];
export const levelTestSize=10;
export const levelPassScore=8;
const pools=new Map();

function shuffled(items) {
  const result=items.slice();
  for(let i=result.length-1;i>0;i--) {
    const other=randomInt(i+1);
    [result[i],result[other]]=[result[other],result[i]];
  }
  return result;
}

export function makeLevelTest(level) {
  if(!testLevels.includes(level))return null;
  if(!pools.has(level)) {
    const topics=handbookChapters.filter(chapter=>chapter.level===level);
    const material=[...caseItems(level),...topics.flatMap(chapter=>makeHandbookPractice(chapter.id).items)];
    const formats=new Set(['choice','gap','order','listening','match']);
    const skills=['reading','listening','grammar','vocab','writing'];
    pools.set(level,skills.map(skill=>material.filter(item=>item.skill===skill&&formats.has(item.type))));
  }
  const items=shuffled(pools.get(level).flatMap(pool=>shuffled(pool).slice(0,2)));
  return {title:'Тест на уровень '+level,level,feedbackMode:'score',items};
}
