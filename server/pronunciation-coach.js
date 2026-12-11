import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { words } from './curriculum-words.js';

const source = 'CMUdict, справочный североамериканский вариант';
const levels = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'];
const functionWords = new Set(('a an the i me my you your he him his she her it its we our us they them their who which what this that ' +
  'these those am is are was were be been being have has had to too of at for in on from into as up out by and or but so if than ' +
  'can could will would should may might do does did').split(' '));
const phraseTargets = new Map([...words, {term:'possess', example:'They possess a large house in the countryside.'}]
  .map(word => [word.example.toLowerCase(), word.term]));
const spelling = {
  colour:'color', colours:'colors', coloured:'colored', neighbour:'neighbor', neighbours:'neighbors',
  behaviour:'behavior', favourite:'favorite', favourites:'favorites', flavour:'flavor', centre:'center',
  centres:'centers', metre:'meter', metres:'meters', theatre:'theater', travelling:'traveling', travelled:'traveled',
  programme:'program', programmes:'programs', realise:'realize', realised:'realized', organise:'organize',
  organised:'organized', organisation:'organization', practise:'practice', grey:'gray', catalogue:'catalog',
};
const contractions = {
  "can't":['cannot','can not'], "won't":['will not'], "shan't":['shall not'], "i'm":['i am'],
  "you're":['you are'], "we're":['we are'], "they're":['they are'], "i've":['i have'], "we've":['we have'],
  "you've":['you have'], "they've":['they have'], "i'll":['i will'], "you'll":['you will'], "we'll":['we will'],
  "she'll":['she will'], "he'll":['he will'], "they'll":['they will'], "i'd":['i would','i had'],
  "he'd":['he would','he had'], "she'd":['she would','she had'], "we'd":['we would','we had'],
  "you'd":['you would','you had'], "they'd":['they would','they had'], "he's":['he is','he has'],
  "she's":['she is','she has'], "it's":['it is','it has'], "that's":['that is','that has'],
  "there's":['there is','there has'], "let's":['let us'],
};
const homophones = [
  ['there','their',"they're"], ['your',"you're"], ['its',"it's"], ['to','too','two'], ['for','four'],
  ['our','hour'], ['here','hear'], ['know','no'], ['buy','bye','by'], ['one','won'], ['right','write'],
  ['therefore','therefor'], ['weather','whether'], ['week','weak'], ['piece','peace'], ['see','sea'],
];
const soundSpelling = new Map(homophones.flatMap(group => group.map(word => [word,group[0]])));
const vowels = {AA:'ɑ',AE:'æ',AH:'ʌ',AO:'ɔ',AW:'aʊ',AY:'aɪ',EH:'ɛ',ER:'ɝ',EY:'eɪ',IH:'ɪ',IY:'i',OW:'oʊ',OY:'ɔɪ',UH:'ʊ',UW:'u'};
const consonants = {B:'b',CH:'tʃ',D:'d',DH:'ð',F:'f',G:'ɡ',HH:'h',JH:'dʒ',K:'k',L:'l',M:'m',N:'n',NG:'ŋ',P:'p',R:'ɹ',S:'s',SH:'ʃ',T:'t',TH:'θ',V:'v',W:'w',Y:'j',Z:'z',ZH:'ʒ'};
const complexOnsets = new Set(('P_L P_R B_L B_R T_R T_W D_R D_W K_L K_R K_W G_L G_R G_W F_L F_R TH_R SH_R ' +
  'S_P S_T S_K S_F S_M S_N S_L S_W S_P_L S_P_R S_T_R S_K_L S_K_R S_K_W S_K_Y P_Y B_Y T_Y D_Y K_Y G_Y ' +
  'F_Y V_Y TH_Y M_Y N_Y L_Y HH_Y S_P_Y S_T_Y').split(' '));
const ambiguous = new Set(('read lead leads lives live tear tears bow bows row rows wind winds wound wounds bass minute minutes ' +
  'close closes use uses excuse excuses object objects present presents project projects record records produce refuse contract ' +
  'contracts content contents does dove polish invalid sewer desert deserts incense console conduct extract rebel suspect permit ' +
  'permits progress graduate separate associate perfect deliberate elaborate intimate moderate alternate frequent conflict learned ' +
  'blessed aged abstract compact compound entrance estimate estimates increase increases decrease decreases reading').split(' '));
const specificTips = {
  possess:'Сравните середину и конец слова. В середине у /z/ есть голос, в конце /s/ звучит без голоса.',
  thirsty:'Для /θ/ слегка подведите кончик языка к верхним зубам и пропустите воздух.',
  receipt:'Буква p здесь не звучит. Повторите последний слог /sit/ целиком.',
  enough:'В конце сочетание gh передаёт /f/. Произнесите enough отдельно, затем со следующим словом во фразе.',
  quiet:'После /aɪ/ слышен ещё один короткий слог. Скажите слово медленно, затем в привычном темпе.',
  straight:'Попробуйте соединить начальные /s/, /t/ и /ɹ/ одним движением.',
  choose:'Начало /tʃ/ произносится одним звуком. В конце слова слышен звонкий /z/.',
  shelf:'В конце соедините /l/ с /f/. Сначала скажите shelf отдельно, затем с соседним словом.',
  breakfast:'Выделите первый слог. Произнесите второй коротко и верните слово во фразу.',
  kitchen:'В середине слышен /tʃ/, как в начале chair. Скажите слово за два слога.',
  journey:'Начните с одного звука /dʒ/, как в начале jump.',
  advice:'Завершите слово звуком /s/. Сравните с глаголом advise, у которого в конце /z/.',
  worth:'Завершите слово одним /θ/. Для пробы подведите кончик языка к верхним зубам.',
  distinguish:'Попробуйте повторить конец /ɡwɪʃ/ одним отрезком, затем добавьте первые слоги.',
  postpone:'Сначала выделите второй слог, затем добавьте короткое начало слова.',
  permission:'Сочетание ss передаёт /ʃ/. Основное ударение приходится на второй слог.',
  although:'В середине есть звонкий /ð/. Для пробы включите голос, когда воздух проходит у верхних зубов.',
  constraint:'Соберите начало ударного слога из /s/, /t/ и /ɹ/. Произнесите последний /t/ рядом с предыдущим /n/.',
  discrepancy:'Отметьте голосом второй слог. Сначала произнесите слово отдельно, затем с соседним словом.',
  intrinsic:'Выделите второй слог и соедините конечные /s/ и /ɪk/.',
  premise:'Выделите первый слог и завершите второй звуком /s/.',
  caveat:'Слово удобно потренировать за три слога с ударением на первом.',
  nuance:'Попробуйте сохранить две гласные в двух слогах. Начало слова может звучать и с /j/.',
};
let rawDictionary;
const cachedPronunciations = new Map();

function variants(word) {
  if (cachedPronunciations.has(word)) return cachedPronunciations.get(word);
  rawDictionary ??= '\n' + gunzipSync(readFileSync(new URL('./pronunciation-cmudict.gz', import.meta.url))).toString('utf8');
  const found = [];
  let at = rawDictionary.indexOf('\n' + word + ' ');
  if (at >= 0) {
    do {
      const end = rawDictionary.indexOf('\n', at + 1);
      found.push(rawDictionary.slice(rawDictionary.indexOf(' ', at + 1) + 1, end).split('#')[0].trim().split(/\s+/));
      at = end;
    } while (at >= 0 && rawDictionary.startsWith('\n' + word + '(', at));
  }
  if (!found.length && Object.hasOwn(spelling,word) && spelling[word] !== word) found.push(...variants(spelling[word]));
  if (cachedPronunciations.size >= 3000) cachedPronunciations.clear();
  cachedPronunciations.set(word, found);
  return found;
}

function inContext(word, wordsInPhrase, index, builtInTarget) {
  const before = wordsInPhrase[index - 1] || '', after = wordsInPhrase[index + 1] || '';
  if (word === 'estimate' || word === 'estimates') {
    if (['i','we','they','you','to','can','could','will','would','should'].includes(before)) return variants(word).find(v => v.at(-1 - Number(word.endsWith('s'))) === 'T' && v.includes('EY2'));
    if (['an','the','original','rough','new','best','initial','revised','current','latest','our','my','your'].includes(before)) return variants(word).find(v => !v.includes('EY2'));
  }
  if (word === 'entrance' && (builtInTarget === word || ['the','an','main','front','side'].includes(before))) return variants(word)[0];
  if (word === 'reading' && (before === 'am' || before === 'was' || before === 'is' || before === 'are' || before === 'were' || after === 'a')) return variants(word)[0];
  if (word === 'live' && ['i','we','they','you','to'].includes(before)) return variants(word).find(v => v.includes('IH1'));
  if (word === 'read' && ['to','will','can','could','should','must','please'].includes(before)) return variants(word).find(v => v.includes('IY1'));
  if (word === 'read' && ['have','has','had','already','yesterday'].includes(before)) return variants(word).find(v => v.includes('EH1'));
  if (word === 'caveat' || word === 'caveats') return ['K','AE1','V','IY0','AE0','T',...(word.endsWith('s') ? ['S'] : [])];
  const modalBeforeNot = before === 'not' && ['do','does','did','must','will','would','can','could','should','might','may'].includes(wordsInPhrase[index-2]);
  if (/^overlook(s|ed|ing)?$/.test(word) && (builtInTarget === 'overlook' || modalBeforeNot || ['to','can','may','we','they'].includes(before))) {
    return variants(word)[0]?.map(phone => phone === 'OW1' ? 'OW2' : phone === 'UH2' ? 'UH1' : phone);
  }
  if (ambiguous.has(word) || /^overlook(s|ed|ing)?$/.test(word)) return undefined;
  const entries = variants(word);
  if (word === 'advice') return entries.find(v => v[0] === 'AH0') || entries[0];
  if (word === 'substantiate') return entries.find(v => v.includes('SH')) || entries[0];
  return entries[0];
}

function lexicalShape(phones) {
  if (!phones?.length) return null;
  const nuclei = [];
  const symbols = phones.map((phone,i) => {
    if (consonants[phone]) return consonants[phone];
    const type = phone.slice(0,-1), stress = Number(phone.at(-1));
    if (!vowels[type] || ![0,1,2].includes(stress)) return '';
    nuclei.push({index:i,stress});
    return stress === 0 && type === 'AH' ? 'ə' : stress === 0 && type === 'ER' ? 'ɚ' : vowels[type];
  });
  if (!nuclei.length || symbols.some(s => !s)) return null;
  if (nuclei.length > 1) {
    for (const [i,nucleus] of nuclei.entries()) {
      if (!nucleus.stress) continue;
      let start = 0;
      if (i > 0) {
        start = nucleus.index;
        const previous = nuclei[i - 1].index;
        if (start - 1 > previous && phones[start - 1] !== 'NG') start--;
        while (start - 1 > previous && complexOnsets.has(phones.slice(start - 1, nucleus.index).join('_'))) start--;
      }
      symbols[start] = (nucleus.stress === 1 ? 'ˈ' : 'ˌ') + symbols[start];
    }
  }
  const stressed = nuclei.findIndex(n => n.stress === 1);
  return {ipa:'/' + symbols.join('') + '/', syllables:nuclei.length, stressSyllable:nuclei.length > 1 && stressed >= 0 ? stressed + 1 : null};
}

function tokenise(text) {
  return typeof text === 'string' ? (text.slice(0, 1300).toLowerCase().replaceAll('’',"'").match(/[a-z]+(?:'[a-z]+)*/g) || []).slice(0,80) : [];
}
const audioSpelling = word => soundSpelling.get(word) || (Object.hasOwn(spelling,word) ? spelling[word] : word);
const equivalent = (a,b) => a === b || audioSpelling(a) === audioSpelling(b);
function expansions(token) {
  if (Object.hasOwn(contractions,token)) return contractions[token];
  if (token?.endsWith("n't")) return [token.slice(0,-3) + ' not'];
  return token === 'cannot' ? ['can not'] : [];
}

// Edit alignment is used only to choose which reference word to practise next.
// Equal-sounding spellings and contracted forms can represent the same speech.
function missingReference(expected, heard) {
  if (!heard.length) return new Set();
  const table = Array.from({length:expected.length + 1}, () => new Uint8Array(heard.length + 1));
  const back = Array.from({length:expected.length + 1}, () => []);
  for (let i=0; i<=expected.length; i++) {
    for (let j=0; j<=heard.length; j++) {
      if (!i && !j) continue;
      const a=expected[i-1], b=heard[j-1];
      const candidates = [];
      if (i && j) candidates.push([table[i-1][j-1] + Number(!equivalent(a,b)),1,1,equivalent(a,b)]);
      if (i && j>1 && expansions(a).includes(heard.slice(j-2,j).join(' '))) candidates.push([table[i-1][j-2],1,2,true]);
      if (i>1 && j && expansions(b).includes(expected.slice(i-2,i).join(' '))) candidates.push([table[i-2][j-1],2,1,true]);
      if (i && j && (expansions(a).includes(b) || expansions(b).includes(a))) candidates.push([table[i-1][j-1],1,1,true]);
      if (i) candidates.push([table[i-1][j]+1,1,0,false]);
      if (j) candidates.push([table[i][j-1]+1,0,1,false]);
      const best = candidates.reduce((x,y) => y[0] < x[0] ? y : x);
      table[i][j] = best[0];
      back[i][j] = best;
    }
  }
  const result = new Set();
  let i=expected.length, j=heard.length;
  while (i || j) {
    const [,di,dj,matched] = back[i][j];
    if (di && !matched) result.add(i-1);
    i-=di; j-=dj;
  }
  return result;
}

function wordTip(word, shape, phones) {
  if (Object.hasOwn(specificTips,word)) return specificTips[word];
  if (word.endsWith('ed') && ['D','T'].includes(phones.at(-1))) {
    const before = phones.at(-2);
    if (before === 'IH0' || before === 'AH0') return 'В этом варианте окончание -ed образует отдельный короткий слог. Произнесите его вместе с основой.';
    if (!/\d/.test(before)) return 'Завершите слово звуком /' + consonants[phones.at(-1)] + '/. Соедините его с предыдущим согласным.';
  }
  if (shape.stressSyllable) return 'Отметьте слог ' + shape.stressSyllable + ' из ' + shape.syllables + ' лёгким ударом пальца и произнесите слово в этом ритме.';
  if (phones.includes('TH')) return 'Подведите кончик языка к верхним зубам и попробуйте пропустить воздух для /θ/.';
  if (phones.includes('DH')) return 'Для /ð/ попробуйте пропускать воздух у верхних зубов с голосом.';
  if (phones.at(-1) === 'NG') return 'На конце слышен носовой /ŋ/. Попробуйте удержать его, подняв заднюю часть языка.';
  if (consonants[phones.at(-1)] && consonants[phones.at(-2)]) return 'Соберите конец слова /' + consonants[phones.at(-2)] + consonants[phones.at(-1)] + '/ одним движением.';
  if (shape.syllables === 1) return 'Произнесите «' + word + '» одним слогом. Затем повторите его вместе с соседним словом.';
  return 'Произнесите «' + word + '» по слогам, затем соедините их в одном слове.';
}

// Compare stress only on common teaching words with stable primary stress in both model accents.
// Homographs, variable regional stress and syllable reductions remain outside this check.
const stressAnchors=new Set(('banana bananas computer computers hotel hotels today tonight tomorrow together remember important expensive expensive invitation information conversation conversations education attention vacation adventure beautiful delicious direction directions decision decisions confusing amazing apartment apartments museum museums photography photographer ability activity activities biology develop development discovery discover behaviour behavior example examples event events successful succeed success understand understanding agree agreement explain explanation opportunity opportunities performance permission support avoid prepare preparation complete completion repeat return discuss discussion suggest suggestion').split(' '));
export function stableWordStress(word){
  if(!stressAnchors.has(word))return null;
  const shapes=variants(word).map(lexicalShape).filter(Boolean);
  const first=shapes[0];
  if(!first?.stressSyllable || shapes.some(v=>v.syllables!==first.syllables || v.stressSyllable!==first.stressSyllable))return null;
  return {syllable:first.stressSyllable,count:first.syllables,ipa:first.ipa};
}

function practiceTip(band, target, second, chunk, length) {
  if (!target) return 'Прослушайте образец и повторите одну короткую часть фразы.';
  if (length === 1) return 'Прослушайте «' + target + '», произнесите слово и сравните две записи.';
  if (band === 0) return 'Сначала скажите «' + target + '» отдельно, затем повторите всю фразу.';
  if (band === 1) return 'Повторите «' + chunk + '» одним коротким отрезком. Затем скажите предложение целиком.';
  if (band === 2) return 'Скажите «' + chunk + '» без паузы внутри и слегка выделите «' + target + '».';
  if (band === 3 || !second) return 'Сначала скажите «' + chunk + '» как обычное сообщение. Повторите, выделив голосом «' + target + '» как уточнение.';
  if (band === 4) return 'Прочитайте фразу дважды. Сначала уточните «' + target + '», затем «' + second + '», переместив смысловое ударение.';
  return 'Произнесите фразу как ответ на два неявных вопроса. В первой версии выделите «' + target + '», во второй — «' + second + '». Как меняется подразумеваемое уточнение?';
}

function broadlyMatches(expected, heard, missed) {
  if (!expected.length || !heard.length) return false;
  const spokenLength = xs => xs.reduce((sum,w) => sum + Math.max(1,...expansions(w).map(e => e.split(' ').length)),0);
  const ratio = spokenLength(heard) / spokenLength(expected);
  const content = expected.map((word,i) => functionWords.has(word) ? -1 : i).filter(i => i >= 0);
  const contentMatches = content.filter(i => !missed.has(i)).length;
  const coverage = (expected.length - missed.size) / expected.length;
  return ratio >= 0.6 && ratio <= 1.65 && coverage >= (expected.length < 3 ? 1 : 0.6) &&
    (!content.length || contentMatches / content.length >= 0.4);
}

export function pronunciationCoach({reference='', transcript='', level='A1', focusWords=[], focusWord=''} = {}) {
  const band = Math.max(0, levels.indexOf(level));
  const tokens = tokenise(reference);
  const heard = tokenise(transcript);
  const missed = missingReference(tokens,heard);
  const builtInTarget = phraseTargets.get(typeof reference === 'string' ? reference.trim().toLowerCase() : '');
  const targets = new Set([focusWord,...(Array.isArray(focusWords) ? focusWords.slice(0,8) : [])].flatMap(tokenise));
  const candidates = tokens.map((word,index) => {
    const phones = inContext(word,tokens,index,builtInTarget);
    const shape = lexicalShape(phones);
    if (!shape) return null;
    const root = builtInTarget?.replace(/e$/, '');
    const target = word === builtInTarget || (root?.length >= 4 && word.startsWith(root) && word.length - root.length <= 4);
    const score = (targets.has(word) ? 250 : 0) + (missed.has(index) ? 100 : 0) + (target ? 65 : 0) +
      (functionWords.has(word) ? -120 : 0) + Math.min(shape.syllables,5) * 2 + Math.min(word.length,12) / 10;
    return {word,index,score,...shape,tip:wordTip(word,shape,phones)};
  }).filter(Boolean).sort((a,b) => b.score-a.score || a.index-b.index);
  const unique = candidates.filter((row,i) => candidates.findIndex(c => c.word === row.word) === i);
  const first = unique[0];
  const second = unique.find(w => w !== first && !functionWords.has(w.word));
  const index = first?.index ?? 0;
  const maxCards = [1,2,2,2,3,3][band];
  const glossary = unique.filter(row => row === first || !functionWords.has(row.word)).slice(0,maxCards)
    .map(({word,ipa,syllables,stressSyllable,tip}) => ({word,ipa,syllables,stressSyllable,tip}));
  const chunk = tokens.slice(Math.max(0,index-1),index+2).join(' ');
  return {level:levels[band],source,glossary,referenceMatched:broadlyMatches(tokens,heard,missed),
    tip:practiceTip(band,first?.word || tokens[0],second?.word,chunk,tokens.length)};
}
