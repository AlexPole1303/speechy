// Match the exact lexical key used by the shared catalog. A component of a
// compound is never evidence for the meaning of the whole printed expression.
const norm = value => String(value || '').normalize('NFC').trim().toLowerCase().replaceAll('ё','е').replaceAll('’',"'");
const russianGloss = value => typeof value === 'string' && value.trim().length <= 95 && /[а-яё]/iu.test(value) &&
  !/[\n\r[\]<>]/u.test(value);

function dictionarySenses(rows) {
  const grouped = new Map();
  for (const row of rows) {
    const senses = grouped.get(row.norm) || [];
    for (const sense of Array.isArray(row.senses) ? row.senses : []) {
      const translations = [...new Set((sense.translations || []).filter(russianGloss).map(t=>t.trim()))].slice(0,5);
      if (!translations.length || !sense.gloss || senses.some(s=>s.definition===sense.gloss)) continue;
      senses.push({definition:String(sense.gloss).slice(0,140),translations});
    }
    if (!senses.length && russianGloss(row.meaning) && !/[,;]/u.test(row.meaning))
      senses.push({definition:'',translations:[row.meaning.trim()]});
    grouped.set(row.norm,senses);
  }
  return grouped;
}

export async function resolveVocabularyGlosses({source,level,plan}, lookup, clarify) {
  const terms=plan.sourceTerms||[], rows=await lookup([...new Set(terms.map(norm))]);
  const sensesByTerm=dictionarySenses(rows), meanings=[], requests=[];
  for(const [index,term] of terms.entries()){
    const senses=sensesByTerm.get(norm(term))||[];
    if(senses.length===1){meanings.push({term,gloss:senses[0].translations[0],origin:'dictionary'});continue;}
    requests.push({number:index+1,term,senses:senses.slice(0,8)});
  }
  let title='';
  if(requests.length && clarify){
    let response;
    try {response=await clarify({source,level,requests});}
    catch(error){if(error.status!==422)throw error;}
    title=String(response?.title||'').trim().slice(0,100);
    for(const entry of requests){
      const matches=Array.isArray(response?.meanings)?response.meanings.filter(r=>r.number===entry.number):[];
      if(matches.length!==1||!russianGloss(matches[0].gloss))continue;
      const chosen=matches[0];
      if(entry.senses.length){
        const dictionaryGloss=entry.senses[chosen.sense-1]?.translations.find(t=>norm(t)===norm(chosen.gloss));
        if(dictionaryGloss)meanings.push({term:entry.term,gloss:dictionaryGloss,origin:'dictionary'});
      }else if(chosen.sense===0)meanings.push({term:entry.term,gloss:chosen.gloss.trim(),origin:'generated'});
    }
  }
  return {title,meanings,counts:{terms:terms.length,dictionary:meanings.filter(m=>m.origin==='dictionary').length,
    generated:meanings.filter(m=>m.origin==='generated').length,unresolved:terms.length-meanings.length}};
}

export function sourceListEntries(source) {
  // OCR can retain the printed bullets while losing all of the line breaks.
  // A hyphen inside an expression and a decimal price both belong to that expression.
  return source.split(/\r?\n+|[•●▪‣◦]|\s[~*·]\s/u)
    .map(part => part.replace(/^\s*(?:[-*~–—]\s+|\d{1,2}[.)]\s+)/u, '').trim())
    .filter(Boolean);
}

function choices(answer, terms, position) {
  const neighbours = terms.filter(term => term !== answer);
  const firstWord = answer.toLowerCase().split(' ')[0];
  neighbours.sort((left, right) => Number(right.toLowerCase().startsWith(firstWord + ' ')) -
    Number(left.toLowerCase().startsWith(firstWord + ' ')));
  const options = neighbours.slice(0, 2);
  options.splice(position, 0, answer);
  return options;
}

function matchTerms(source, entries) {
  for (let i = 0; i + 2 < entries.length; i++) {
    const three = entries.slice(i, i + 3);
    const start = source.indexOf(three[0].term);
    const end = source.indexOf(three[2].term, start + three[0].term.length);
    if (start < 0 || end < 0) continue;
    const quote = source.slice(start, end + three[2].term.length);
    if (quote.length > 300 || !quote.includes(three[1].term) || quote.includes('[неразборчиво]')) continue;
    return {type:'match', sourceQuote:quote, prompt:'Соотнесите три английских названия с их переводом.',
      pairs:three.map(({term, gloss}) => ({left:term, right:gloss})),
      hint:'Сначала сопоставьте знакомые выражения, затем проверьте оставшуюся пару.',
      explanation:three.map(({term, gloss}) => term + ' — ' + gloss).join('. ') + '.'};
  }
}

function listeningCard(term, terms, gloss) {
  return {type:'listening', sourceQuote:term, prompt:'Какое выражение из списка произносит диктор?',
    audioText:'Listen to the next expression: ' + term.toLowerCase() + '.',
    options:choices(term, terms, 2), answer:term, hint:'Дослушайте выражение целиком.',
    explanation:'В записи звучит «' + term + '»' + (gloss ? ' — «' + gloss + '».' : '.')};
}

export function vocabularyCards(source, plan, meanings = []) {
  const cards = new Array(plan.formats.length);
  if (plan.kind !== 'vocabulary' || !['A1','A2'].includes(plan.level)) return {cards,complete:false};
  const glossary = new Map(meanings.map(entry => [norm(entry.term), entry.gloss]));
  const entries = [], used = new Set();
  for (const term of plan.sourceTerms) {
    const gloss = glossary.get(norm(term));
    if (!gloss || used.has(norm(gloss))) continue;
    used.add(norm(gloss));entries.push({term, gloss, words:term.split(/\s+/)});
  }
  if (entries.length < 3) {
    const raw = [...new Set(plan.sourceTerms)].filter(term => /^[a-z][a-z’' -]+$/i.test(term));
    if (raw.length >= 3) cards[3] = listeningCard(raw[1], raw);
    return {cards,complete:false};
  }
  const terms = entries.map(entry => entry.term);
  const phrases = entries.filter(entry => entry.words.length >= 2);
  const ordering = [...phrases].sort((a,b) => b.words.length - a.words.length)[0] || entries.at(-1);
  const gap = phrases.find(entry => entry !== ordering && phrases.some(other =>
    other !== entry && other !== ordering && other.words[0].toLowerCase() === entry.words[0].toLowerCase())) ||
    phrases.find(entry => entry !== ordering) || entries.find(entry => entry !== ordering);
  const listening = entries.find(entry => gap && entry !== gap && entry !== ordering && entry.words[0].toLowerCase() === gap.words[0].toLowerCase()) ||
    entries.find(entry => entry !== gap && entry !== ordering);
  const other = entries.filter(entry => entry !== gap && entry !== listening && entry !== ordering);
  const first = other.find(entry => entry.words.length > 1) || other[0] || entries[0];
  const last = other.find(entry => entry !== first && entry.words.length > 1) ||
    entries.find(entry => entry !== first && entry !== listening);
  cards[0] = {type:'choice', sourceQuote:first.term, prompt:'Какое английское выражение означает «' + first.gloss + '»?',
    options:choices(first.term, terms, 1), answer:first.term, hint:'Сопоставьте смысл русского и английского выражения.',
    explanation:'«' + first.term + '» означает «' + first.gloss + '».'};
  cards[1] = matchTerms(source, entries);
  if (gap) {
    const missing = gap.words.at(-1), beginning = gap.words.slice(0, -1).join(' ');
    cards[2] = {type:'gap', sourceQuote:gap.term, prompt:beginning ?
      'Впишите последнее английское слово в выражении «' + gap.gloss + '».' :
      'Впишите английское слово из списка со значением «' + gap.gloss + '».',
      context:beginning ? beginning + ' ___.' : 'The word is ___.', answer:missing,
      hint:'Первая буква пропущенного слова — ' + missing[0].toLowerCase() + '.',
      explanation:'В списке указано «' + gap.term + '» — «' + gap.gloss + '».'};
  }
  if (listening) cards[3] = listeningCard(listening.term, terms, listening.gloss);
  const standalone = ordering.words.length === 1;
  const orderWords = standalone ? ['Please','spell',ordering.term.toLowerCase()+'.'] : ordering.words;
  const [head,...tail] = orderWords;
  cards[4] = {type:'order', sourceQuote:ordering.term, prompt:standalone ?
    'Попросите по буквам произнести английское слово со значением «' + ordering.gloss + '». Начните с Please.' :
    'Соберите английское выражение «' + ordering.gloss + '» из слов.',
    options:[...tail,head], answer:orderWords.join(' '),
    hint:standalone ? 'После вежливого обращения поставьте глагол.' : 'Вспомните порядок слов в английском выражении.',
    explanation:standalone ? 'Вежливая просьба — «' + orderWords.join(' ') + '».' : 'В материале выражение записано как «' + ordering.term + '».'};
  cards[5] = {type:'choice', sourceQuote:last.term,
    prompt:'Объясните однокласснику значение «' + last.term + '». Какой перевод подходит?',
    options:choices(last.gloss, entries.map(entry=>entry.gloss), 0), answer:last.gloss,
    hint:'Проверьте, передаёт ли перевод значение всего выражения.',
    explanation:'«' + last.term + '» означает «' + last.gloss + '».'};
  return {cards,complete:entries.length>=plan.sourceTerms.length*.7 &&
    plan.formats.every((_,i)=>Boolean(cards[i]))};
}
