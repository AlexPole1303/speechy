import { createHash } from 'node:crypto';
import { words } from './curriculum-words.js';
import { speakingPhrases } from './phrase-bank.js';

const bands = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'];
const possess = {id:'b1-possess',level:'B1',term:'possess',meaning:'обладать',example:'They possess a large house in the countryside.',translation:'Они владеют большим домом за городом.'};
const deck = [...new Map([...words, ...speakingPhrases, possess].map(word => [word.level+':'+word.term, word])).values()];
const hash = text => createHash('sha256').update(text).digest().readUInt32BE();
const rank = (items,key) => [...items].sort((a,b)=>hash(key+a.id)-hash(key+b.id));
function phrases(word, seed) {
  const prefix = 'phrase.' + word.id;
  const difficulty = (bands.indexOf(word.level)+1)*200;
  const wordsInPhrase=word.example.replace(/[.!?]+$/, '').split(/\s+/);
  const otherMeanings = rank(deck.filter(w=>w.id!==word.id && w.level===word.level),seed).map(w=>w.meaning);
  const distractors=word.id===possess.id?['терять','искать','создавать']:[...new Set(otherMeanings.filter(m=>m!==word.meaning))].slice(0,3);
  return {
    order:{id:prefix+'.order',type:'order',skill:'puzzle',difficulty,prompt:'Расставьте слова в правильном порядке',context:word.translation,options:wordsInPhrase,answer:word.example,explanation:word.translation},
    pronunciation:{id:prefix+'.speak',type:'pronunciation',skill:'pronunciation',difficulty,focusWord:word.term,prompt:'Произнесите фразу',audioText:word.example,answer:word.example,explanation:'Сверьте услышанные слова с образцом.'},
    translation:{id:prefix+'.translate',type:'choice',skill:'vocab',difficulty,presentation:'translation',audioText:word.term,prompt:'Выберите правильный перевод',options:[word.meaning,...distractors],answer:word.meaning,explanation:word.example+' '+word.translation},
  };
}
export function phrasePractice(kind,level,{day,step=0,ratings={},history=[],recentIds=[],length=5,base=[]}={}) {
  const levelIndex=Math.max(0,bands.indexOf(level)), skill=kind==='pronunciation'?'pronunciation':'vocab';
  const relative=(ratings[skill]||((levelIndex+1)*200))-(levelIndex+1)*200;
  const preferred=bands[Math.max(0,Math.min(5,levelIndex+(relative>105?1:relative< -105?-1:0)))];
  const seed=[kind,day,level].join('.');
  const inRange=w=>{const n=w.example.split(/\s+/).length;return n>=4&&n<=10&&!/\d/.test(w.example);};
  const pool=rank(deck.filter(w=>w.level===preferred&&(kind==='translation'||inRange(w))),seed);
  const answered=new Set(recentIds.concat(history.slice(-50).filter(a=>a.correct).map(a=>a.itemId)));
  const rotated=pool.map((_,i)=>pool[(step*4+i)%pool.length]);
  const recentKey=w=>'phrase.'+w.id+(kind==='translation'?'.translate':'.speak');
  const chosen=rotated.sort((a,b)=>Number(answered.has(recentKey(a)))-Number(answered.has(recentKey(b))));
  if(kind==='daily') {
    const group=phrases(chosen[0],seed);
    const skills=['reading','listening','writing','grammar'];
    const tail=skills[hash(seed)%skills.length];
    const first=base.find(i=>i.skill==='grammar' && (tail!=='grammar' || i.type!=='composition'))||base[0];
    const last=base.find(i=>i.skill===tail && i.id!==first?.id)||base.find(i=>i.skill==='listening' && i.id!==first?.id);
    return {title:'Урок дня',items:[first,group.order,group.pronunciation,group.translation,last].filter(Boolean)};
  }
  return {title:kind==='pronunciation'?'Произношение':'Перевод',items:chosen.slice(0,length).map(w=>phrases(w,seed)[kind])};
}
