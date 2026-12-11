import {canonicalKind} from './practice-kinds.js';
import {writingGoal, writingInstruction} from './writing-briefs.js';
import { lessons } from './curriculum-lessons.js';
import { textAdjustedDifficulty } from './model-readability.js';
import { words } from './curriculum-words.js';
import { baseRatings, variantFamilies, variantById, variantBankCounts } from './curriculum-variants.js';
import { curriculumThemes } from './curriculum-themes.js';
import { caseItems } from './curriculum-cases.js';
import { extraCaseItems } from './curriculum-case-extensions.js';
import { topicWordItems } from './curriculum-theme-words.js';

export { words, curriculumThemes };
export const levels = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'];

const titles = {
  daily: 'Урок дня', listening: 'Аудирование', reading: 'Чтение', writing: 'Письмо',
  grammar: 'Грамматика', puzzle: 'Конструктор фраз', vocab: 'Словарная практика',
  review: 'Повторение', conversation: 'Разговорная практика',
};
const gapInstructions = {
  A1: ['Впишите нужную форму глагола walk.', 'Впишите предлог перед днём недели.'],
  A2: ['Впишите сравнительную степень прилагательного small.', 'Впишите нужную форму глагола take.'],
  B1: ['Впишите нужную форму глагола ring.', 'Поставьте build в пассивный залог. Впишите обе части формы.'],
  B2: ['Впишите нужную форму глагола replace.', 'Впишите нужную форму глагола open.'],
  C1: ['Выразите формальное условие без if. Впишите одно слово.', 'Используйте глагол check для несостоявшегося действия в прошлом.'],
  C2: ['Восстановите инверсию после Little. Используйте the author и глагол suspect.', 'Восстановите устойчивую уступительную конструкцию.'],
};


const compositions = {
  A1: [
    ['Любимое занятие', 'Скажите, чем вы любите заниматься после школы.', 'Можно начать с I like… или My friend likes…'],
    ['Выходной день', 'Напишите другу, куда вы пойдёте в выходной.', 'Пригодятся on Saturday, in the morning и then.'],
    ['Любимая комната', 'Скажите, где в комнате стоит стол.', 'Попробуйте There is…, There are… и next to.'],
  ],
  A2: [
    ['Поездка на выходных', 'Скажите другу, куда вы ездили в выходные.', 'Для событий используйте Past Simple. Свяжите их словами first и then.'],
    ['Приглашение', 'Предложите знакомому время для пикника.', 'Можно использовать Would you like to…? и We can…'],
    ['Новый район', 'Подскажите гостю, как пройти к парку.', 'Пригодятся There is…, turn left и because.'],
  ],
  B1: [
    ['Изменение планов', 'Предложите другу новый день для прогулки.', 'Используйте because для причины и How about…? для предложения.'],
    ['Совет новичку', 'Дайте новичку один совет о хобби.', 'Попробуйте You could…, It helps to… и because.'],
    ['Небольшое открытие', 'Скажите, что удивило вас в музее.', 'Свяжите первую реакцию и последующее впечатление словами at first и in the end.'],
  ],
  B2: [
    ['Рабочая библиотека', 'Предложите библиотеке один способ совместить тишину и работу в группах.', 'Выражения whereas, one drawback и on balance помогут выстроить аргумент.'],
    ['Новый маршрут', 'Назовите условие, при котором продление маршрута окупится.', 'Можно использовать provided that и one way to measure this would be…'],
    ['Изменение расписания', 'Предложите компромисс по поводу занятий клуба в выходные.', 'Попробуйте while, one concern и a possible compromise.'],
  ],
  C1: [
    ['Вывод из опроса', 'Предложите одно альтернативное объяснение роста положительных отзывов.', 'Ограничьте силу вывода с may reflect или the figures alone cannot establish.'],
    ['Спорный перевод', 'Предложите переводчику способ передать игру слов.', 'Отделите уступку от основного тезиса с while или admittedly.'],
    ['Оценка пилотного проекта', 'Сформулируйте осторожный вывод о росте посещаемости бесплатного музея.', 'Пригодятся suggests, subject to и it remains to be seen whether.'],
  ],
  C2: [
    ['Молчание архива', 'Оспорьте вывод, что отсутствие упоминания доказывает намеренное умолчание.', 'Передайте границу между absence, omission и concealment без категорических формулировок.'],
    ['Редакторская оговорка', 'Предложите более точное определение вместо «окончательная биография».', 'Уточните, что именно меняется с новым определением, сохранив достоинство исходного тезиса.'],
    ['Обещание и двусмысленность', 'Объясните, при каком условии открытый финал нарушил бы обещание автора.', 'Разведите ожидание читателя и обещание, действительно созданное текстом.'],
  ],
};

function hash(value) {
  let result = 2166136261;
  for (const char of String(value)) result = Math.imul(result ^ char.charCodeAt(0), 16777619);
  return result >>> 0;
}

function randomSource(seed) {
  let value = hash(seed);
  return () => {
    value += 0x6d2b79f5;
    let mixed = Math.imul(value ^ (value >>> 15), 1 | value);
    mixed ^= mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed);
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffled(values, random) {
  const result = [...values];
  for (let index = result.length - 1; index > 0; index--) {
    const swap = Math.floor(random() * (index + 1));
    [result[index], result[swap]] = [result[swap], result[index]];
  }
  return result;
}

function validLevel(value) {
  const level = String(value || '').toUpperCase();
  return levels.includes(level) ? level : 'A1';
}

function dayString(value) {
  if (value instanceof Date && Number.isFinite(value.getTime())) return value.toISOString().slice(0, 10);
  if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}/.test(value)) {
    const day = value.slice(0, 10);
    if (Number.isFinite(Date.parse(day))) return day;
  }
  return new Date().toISOString().slice(0, 10);
}

export function wordForDay(level, date) {
  const safeLevel = validLevel(level);
  const deck = shuffled(words.filter(entry => entry.level === safeLevel), randomSource('word-calendar-' + safeLevel));
  const day = Math.floor(Date.parse(dayString(date)) / 86400000);
  return deck[((day % deck.length) + deck.length) % deck.length];
}

function unpack(marked) {
  const options = marked.map(text => text.replace(/^\*/, ''));
  const correct = marked.filter(text => text.startsWith('*')).map(text => text.slice(1));
  return {options, correct};
}

function passageItem(level, area, row, index) {
  const [text, prompt, marked, explanation] = row;
  const {options, correct} = unpack(marked);
  const listening = area === 'listening';
  return {
    id: level + '-' + area + '-' + (index + 1),
    type: listening ? 'listening' : correct.length > 1 ? 'multi' : 'choice',
    prompt, ...(listening ? {audioText: text} : {context: text}), options,
    answer: correct.length > 1 ? JSON.stringify(correct) : correct[0], explanation,
  };
}

function wordItems(word, index, deck) {
  const peers = shuffled(deck.filter(entry => entry.id !== word.id), randomSource(word.id)).slice(0, 3);
  const id = word.level + '-vocab-' + (index + 1);
  const explanation = word.term + ' — ' + word.meaning + '. ' + word.example + ' — ' + word.translation;
  const termPattern = new RegExp('\\b' + word.term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\b', 'i');
  const source = [word.example, word.phrase].find(line => termPattern.test(line));
  return [
    {id: id + '-meaning', type: 'choice', prompt: 'Что означает «' + word.term + '» в этом контексте?',
      context: word.example, options: [word, ...peers].map(entry => entry.meaning), answer: word.meaning, explanation},
    {id: id + '-use', type: 'gap', prompt: 'Впишите английское слово со значением «' + word.meaning + '».',
      ...(source ? {context: source.replace(termPattern, '___')} : {}), hint: 'Первая буква — ' + word.term[0] + '.',
      answer: word.term, explanation},
  ];
}

const poolCache = new Map();
function poolFor(level) {
  if (poolCache.has(level)) return poolCache.get(level);
  const content = lessons[level];
  const deck = words.filter(entry => entry.level === level);
  const perWord = new Map(deck.map((entry, index) => [entry.id, wordItems(entry, index, deck)]));
  const matchDeck = shuffled(deck, randomSource('match-' + level));
  const matches = [];
  for (let offset = 0; offset < matchDeck.length; offset += 4) {
    const pairs = matchDeck.slice(offset, offset + 4).map(word => [word.term, word.meaning]);
    matches.push({id: level + '-match-' + (offset / 4 + 1), type: 'match', prompt: 'Подберите перевод для каждого слова.',
      pairs, answer: JSON.stringify(pairs.map(pair => pair[1])), explanation: pairs.map(pair => pair.join(' — ')).join('. ') + '.'});
  }
  const pool = {
    reading: content.reading.map((row, i) => passageItem(level, 'reading', row, i)),
    listening: content.listening.map((row, i) => passageItem(level, 'listening', row, i)),
    grammar: content.grammar.map(([context, marked, explanation], i) => {
      const {options, correct} = unpack(marked);
      const gap = i % 3 === 2;
      return {id: level + '-grammar-' + (i + 1), type: gap ? 'gap' : 'choice',
        prompt: gap ? gapInstructions[level][Math.floor(i / 3)] : 'Выберите правильное продолжение.',
        context, ...(!gap ? {options} : {}), answer: correct[0], explanation};
    }),
    writing: content.writing.map(([context, prompt, answer, alternatives, explanation], i) => ({
      id: level + '-writing-' + (i + 1), type: 'gap', prompt, context, answer, alternatives, explanation,
    })),
    composition: compositions[level].map(([theme, goal, hint], i) => ({
      id: level + '-composition-' + (i + 1), type: 'composition', prompt: writingInstruction(level),
      topic: theme, context: goal, hint, answer: '', explanation: '',
    })),
    puzzle: content.tiles.map(([chunks, meaning, extras, alternatives = []], i) => {
      const pieces = chunks.split('|');
      const answer = pieces.join(' ');
      return {id: level + '-puzzle-' + (i + 1), type: extras.length ? 'bank' : 'order',
        prompt: extras.length ? 'Соберите фразу. В наборе есть лишние фрагменты.' : 'Расставьте фрагменты в правильном порядке.',
        context: meaning, options: [...pieces, ...extras], answer, alternatives, explanation: answer + '.'};
    }),
    vocab: [...perWord.values()].flat().concat(matches),
  };
  for (const item of [...caseItems(level), ...extraCaseItems(level), ...topicWordItems(level)]) pool[item.group].push(item);
  for (const [group, items] of Object.entries(pool)) {
    items.forEach((item, index) => {
      if (item.type === 'composition') item.writingGoal = writingGoal(level);
      item.skill = group === 'composition' ? 'writing' : group;
      const authoredRating = Math.max(200, Math.min(1200, baseRatings[level] + [-56,-20,12,38,64][index % 5]));
      item.difficulty = textAdjustedDifficulty(item,item.skill,authoredRating);
      item.rating = item.difficulty;
    });
  }
  const value = {pool, perWord, byId: new Map(Object.values(pool).flat().map(item => [item.id, item]))};
  poolCache.set(level, value);
  return value;
}

function currentHistory(history) {
  const latest = new Map();
  if (!Array.isArray(history)) return latest;
  const tagged = history.map((entry, index) => ({entry, index, time: Date.parse(entry?.createdAt || entry?.answeredAt || entry?.at || '')}));
  // When the store includes timestamps it may send either oldest-first or newest-first.
  if (tagged.length && tagged.every(row => Number.isFinite(row.time))) tagged.sort((a, b) => a.time - b.time || a.index - b.index);
  for (const [position, {entry}] of tagged.entries()) {
    if (entry?.itemId && typeof entry.correct === 'boolean') latest.set(String(entry.itemId), {correct: entry.correct, position});
  }
  return latest;
}

function lookupWord(value, level) {
  const key = String(typeof value === 'object' && value ? value.id || value.term || '' : value || '').toLowerCase();
  return words.find(entry => entry.level === level && (entry.id === key || entry.term.toLowerCase() === key));
}

function prepare(item, random) {
  const result = {...item};
  if (item.options) {
    result.options = shuffled(item.options, random);
    // A sequencing question should never present the completed sentence as its initial row.
    if (['order', 'bank'].includes(item.type) && result.options.join(' ') === item.answer && result.options.length > 1) {
      result.options.push(result.options.shift());
    }
  }
  if (item.pairs) {
    result.pairs = shuffled(item.pairs, random).map(pair => [...pair]);
    result.answer = JSON.stringify(result.pairs.map(pair => pair[1]));
  }
  return result;
}

export function curriculumItem(id) {
  if (typeof id !== 'string') return null;
  if (id.startsWith('v1.')) return variantById(id);
  const level = id.split('-')[0];
  return levels.includes(level) ? poolFor(level).byId.get(id) || null : null;
}

export function curriculumBankStats() {
  const generated = variantBankCounts();
  return Object.fromEntries(levels.map(level => {
    const manual = Object.fromEntries(Object.entries(poolFor(level).pool).map(([skill, items]) => [skill, items.length]));
    return [level, {manual, generated:generated[level]}];
  }));
}

// Streaming audit/export, separate from the bounded per-lesson sampling path.
export function* curriculumEntries(level) {
  if(!levels.includes(level)) return;
  for(const rows of Object.values(poolFor(level).pool)) yield* rows;
  for(const family of variantFamilies(level)) for(let i=0;i<family.count;i++) yield family.at(i);
}

export function makePractice(kind, requestedLevel, options = {}) {
  const level = validLevel(requestedLevel);
  const area = (Object.hasOwn(titles,canonicalKind(kind)) ? canonicalKind(kind) : 'daily');
  if (area === 'conversation') {
    const topic = String(options.topic || 'A first conversation').trim().slice(0, 500);
    return {title: titles.conversation, items: [{id: level + '-talk-' + hash(topic), type: 'conversation',
      prompt: 'Обсудите тему на английском. Отправьте не меньше двух реплик.', topic, answer: '__conversation__',
      explanation: 'Разговор завершён.', skill:'conversation', difficulty:baseRatings[level],rating:baseRatings[level]}]};
  }
  const date = dayString(options.date);
  const theme = curriculumThemes.some(t=>t.id===options.theme) ? options.theme : '';
  const requestedLength = [5,10,15].includes(Number(options.length)) ? Number(options.length) : null;
  const length = requestedLength || (area==='daily'?6:['review','vocab'].includes(area)?5:4);
  const random = randomSource([date, level, area, Number(options.step) || 0, theme, length].join('/'));
  const {pool, perWord} = poolFor(level);
  const seen = currentHistory(options.history);
  const relevant = item => item && (!theme || item.theme===theme);
  const recent = new Set((Array.isArray(options.recentIds) ? options.recentIds : []).filter(id=>typeof id==='string'));
  const errors = [...seen].filter(([, info]) => !info.correct).map(([id]) => curriculumItem(id)).filter(relevant);
  const chosen = [];
  const used = new Set();
  const familyCounts = new Map();
  const termsUsed = new Set();
  const savedWords = Array.isArray(options.savedWords) ? options.savedWords : [];
  const saved = new Set(savedWords.flatMap(value => perWord.get(lookupWord(value, level)?.id) || []).map(item => item.id));
  const focus = lookupWord(options.word, level);

  function rating(skill) {
    const reported = options.skillRatings?.[skill];
    return Number.isFinite(reported) ? Math.min(baseRatings[level]+195, Math.max(baseRatings[level]-195, reported)) : baseRatings[level];
  }
  function availableLevels(skill) {
    const index=levels.indexOf(level), delta=rating(skill)-baseRatings[level], result=[level];
    if(index>0 && (delta < -30 || random()<0.09)) result.push(levels[index-1]);
    if(index<levels.length-1 && (delta > 30 || random()<0.09)) result.push(levels[index+1]);
    return result;
  }
  function take(list, count, favourSaved = false, explicitReview = false) {
    for(let n=0;n<count;n++) {
      let candidates=list.filter(item=>relevant(item) && !used.has(item.id));
      if(!candidates.length) return;
      if(!explicitReview) {
        const fresh=candidates.filter(item=>!recent.has(item.id));
        if(fresh.length) candidates=fresh;
      }
      const draw=random();
      const shift=draw<0.20?-48:draw>0.81?52:0;
      const ranked=candidates.map(item=>{
        const previous=seen.get(item.id);
        const family=item.id.startsWith('v1.')?item.id.split('.')[2]:null;
        const distance=Math.abs(item.difficulty-(rating(item.skill)+shift));
        const repeat=previous?.correct ? 520+180*previous.position/Math.max(1,seen.size) : 0;
        const repeatedTerm=item.termId && termsUsed.has(item.termId)?100:0;
        const familyCost=Math.min(4,familyCounts.get(family)||0)*65;
        const score=distance + repeat + repeatedTerm + familyCost - (favourSaved && saved.has(item.id)?90:0) + random()*65;
        return {item,score,family};
      });
      ranked.sort((a,b)=>a.score-b.score);
      const best=ranked[0];
      chosen.push(best.item);used.add(best.item.id);
      if(best.family)familyCounts.set(best.family,(familyCounts.get(best.family)||0)+1);
      if(best.item.termId)termsUsed.add(best.item.termId);
    }
  }
  function takeSection(group,count) {
    const skill=group==='composition'?'writing':group;
    const suitable=item=>item.skill===skill && (group==='composition' ? item.type==='composition' : item.type!=='composition');
    let manualUsed=false;
    for(let n=0;n<count;n++) {
      const nearby=availableLevels(skill);
      const manual=nearby.flatMap(l=>poolFor(l).pool[group] || []).filter(relevant);
      if(n===0) {
        const mistakes=errors.filter(item=>suitable(item)&&!used.has(item.id));
        if(mistakes.length) {
          take(mistakes,1,false,true);
          manualUsed=!chosen.at(-1)?.id.startsWith('v1.');
          continue;
        }
      }
      const mixed=count>1 ? ((n+(Number(options.step)||0))%3!==0 && (n!==count-1 || manualUsed)) : random()<0.66;
      const families=nearby.flatMap(l=>variantFamilies(l).filter(family=>family.group===group && (!theme || family.theme===theme)));
      const freshManual=manual.filter(x=>!used.has(x.id)&&!recent.has(x.id));
      if((mixed || !freshManual.length) && families.length) {
        // Generate a fresh sample from each family. Previously missed coordinates are restored independently above.
        const sample=shuffled(families,random).slice(0,12);
        const candidates=sample.flatMap(family=>Array.from({length:5},()=>family.at(Math.floor(random()*family.count))));
        const fresh=candidates.filter(x=>!used.has(x.id)&&!recent.has(x.id));
        if(fresh.length) take(fresh,1);
        else if(freshManual.length) {take(freshManual,1);manualUsed=true;}
        else {
          // A narrow topic can be heavily used. Scan its real coordinates for
          // a fresh item before revisiting old ones or shortening the series.
          const fallback=[];
          for(const family of shuffled(families,random)) {
            const start=Math.floor(random()*family.count);
            for(let off=0;off<family.count && fallback.length<8;off++) {
              const item=family.at((start+off)%family.count);
              if(!used.has(item.id)&&!recent.has(item.id)) fallback.push(item);
            }
            if(fallback.length) break;
          }
          take(fallback.length ? fallback : [...candidates,...manual],1);
        }
      } else {
        take(manual,1,skill==='vocab');
        manualUsed=true;
      }
    }
  }

  if (area === 'daily') {
    const sections=['grammar','listening','reading','vocab','puzzle','writing'];
    for(let i=0;i<length;i++) takeSection(sections[i%sections.length],1);
  } else if (area === 'review') {
    take(errors,Math.min(length,Math.max(3,Math.ceil(length/2))),false,true);
    take(pool.vocab.filter(item => saved.has(item.id)), Math.min(3, length - chosen.length), true);
    const familiar = [...seen.keys()].map(curriculumItem).filter(relevant);
    take(familiar, length - chosen.length);
    if(chosen.length<length && theme) {
      const sections=['grammar','reading','listening','puzzle','vocab'];
      for(let i=0;chosen.length<length && i<length+5;i++) takeSection(sections[i%sections.length],1);
    }
    if (chosen.length < length) take(pool.vocab, length - chosen.length, true);
  } else if (area === 'vocab') {
    if (focus && !theme) take(perWord.get(focus.id), 2);
    const available=pool.vocab.filter(relevant);
    for(const type of ['match','choice','gap']) {
      const byType=available.filter(item=>item.type===type&&!recent.has(item.id));
      if(byType.length) take(byType,1,true);
    }
    take(available.filter(item=>!recent.has(item.id)),length-chosen.length,true);
    if(theme && chosen.length<length) {
      const position=levels.indexOf(level);
      const adjacent=[levels[position-1],levels[position+1]].filter(Boolean).flatMap(l=>poolFor(l).pool.vocab);
      take(adjacent.filter(item=>relevant(item)&&!recent.has(item.id)),length-chosen.length,true);
    }
    take(available, length - chosen.length, true);
  } else if (area === 'writing') {
    takeSection('composition',1);
    takeSection('writing',length-chosen.length);
  } else {
    takeSection(area,length);
  }
  const retried=chosen.some(item=>seen.get(item.id)?.correct===false);
  const average=chosen.reduce((sum,item)=>sum+item.difficulty,0)/Math.max(1,chosen.length);
  const adaptation=retried?'review':average>baseRatings[level]+65?'challenge':average<baseRatings[level]-65?'foundation':'main';
  return {title: titles[area], items: chosen.map(item => prepare(item, random)),adaptation};
}

export { gradeAnswer } from './grading.js';
