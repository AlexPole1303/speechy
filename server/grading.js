function sameOrder(left, right) {
  return left.length === right.length && left.every((value, i) => value === right[i]);
}

function asList(value) {
  if (Array.isArray(value)) return value;
  if (typeof value !== 'string') return [];
  try {
    const parsed = JSON.parse(value);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

const contractions = {
  "i'm": 'i am', "you're": 'you are', "we're": 'we are', "they're": 'they are',
  "i've": 'i have', "you've": 'you have', "we've": 'we have', "they've": 'they have',
  "i'll": 'i will', "you'll": 'you will', "he'll": 'he will', "she'll": 'she will', "we'll": 'we will', "they'll": 'they will',
  "isn't": 'is not', "aren't": 'are not', "wasn't": 'was not', "weren't": 'were not',
  "don't": 'do not', "doesn't": 'does not', "didn't": 'did not', "haven't": 'have not',
  "hasn't": 'has not', "hadn't": 'had not', "won't": 'will not', "wouldn't": 'would not',
  "couldn't": 'could not', "shouldn't": 'should not', "mustn't": 'must not', "can't": 'cannot',
};

const spellingPairs = Object.fromEntries('colour:color colours:colors favourite:favorite favourites:favorites centre:center centres:centers theatre:theater theatres:theaters flavour:flavor favourite:favorite honour:honor behaviour:behavior organise:organize organised:organized organisation:organization realise:realize realised:realized travelling:traveling travelled:traveled cancelled:canceled neighbour:neighbor neighbours:neighbors grey:gray catalogue:catalog dialogue:dialogue'.split(' ').map(pair=>pair.split(':')));
function normalise(value, item, expand = false) {
  let text = String(value ?? '').normalize('NFKC').trim().replace(/[‘’ʼ]/g, "'").replace(/[‐‑]/g, '-');
  if (!item.caseSensitive) text = text.toLowerCase();
  if(item.spellingVariants && expand)text=text.replace(/[a-z]+/gi,word=>{
    const equivalent=spellingPairs[word.toLowerCase()];return !equivalent?word:word===word.toUpperCase()?equivalent.toUpperCase():word[0]===word[0].toUpperCase()?equivalent[0].toUpperCase()+equivalent.slice(1):equivalent;
  });
  if (item.ignorePunctuation !== false) {
    text = text.replace(/[^\p{L}\p{M}\p{N}\s'-]/gu, ' ').replace(/(^|\s)['-]+|['-]+(?=\s|$)/g, ' ');
    if (expand && item.expandContractions!==false && !item.caseSensitive) text = text.replace(/[a-z]+('[a-z]+)+/g, match => contractions[match] || match);
  }
  return text.replace(/\s+/gu, ' ').trim();
}

function oneTypo(left, right) {
  if (Math.min(left.length, right.length) < 5 || Math.abs(left.length - right.length) > 1 ||
      left.split(' ').length !== right.split(' ').length) return false;
  let pos = 0;
  while (pos < left.length && pos < right.length && left[pos] === right[pos]) pos++;
  if (left.length === right.length) {
    if (left.slice(pos + 1) === right.slice(pos + 1)) return true;
    return pos + 1 < left.length && left[pos] === right[pos + 1] && left[pos + 1] === right[pos] &&
      left.slice(pos + 2) === right.slice(pos + 2);
  }
  return left.length > right.length ? left.slice(pos + 1) === right.slice(pos) : left.slice(pos) === right.slice(pos + 1);
}

export function gradeAnswer(item, answer) {
  if (!item || answer == null) return false;
  if (item.type === 'conversation') return answer === '__conversation__';
  if (item.type === 'multi' || item.type === 'match') {
    const expected = item.type === 'match' && Array.isArray(item.pairs) ? item.pairs.map(pair => pair[1]) : asList(item.answer);
    const actual = asList(answer);
    if (!expected.length || expected.length !== actual.length || actual.some(value => typeof value !== 'string')) return false;
    const canonical = values => {
      const clean = values.map(value => normalise(value, item));
      return item.type === 'multi' ? clean.sort() : clean;
    };
    return sameOrder(canonical(expected), canonical(actual));
  }
  const textItem = !['choice', 'multi', 'match'].includes(item.type) && !(item.type === 'listening' && item.options?.length);
  let value = answer;
  if (['bank', 'order'].includes(item.type) && (Array.isArray(answer) || String(answer).trim().startsWith('['))) {
    const tokens = asList(answer);
    if (tokens.length) value = tokens.join(' ');
  }
  const actual = normalise(value, item, textItem);
  if (!actual) return false;
  const accepted = [item.answer, ...(Array.isArray(item.alternatives) ? item.alternatives : [])];
  return accepted.filter(entry => typeof entry === 'string').some(entry => {
    const expected = normalise(entry, item, textItem);
    return actual === expected || (textItem && item.allowTypos === true && oneTypo(actual, expected));
  });
}
