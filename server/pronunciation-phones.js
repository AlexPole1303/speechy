import { gunzipSync } from 'node:zlib';
import { readFileSync } from 'node:fs';
import { average, quantile, phoneFrameSize as width, wordTokens } from './pronunciation-features.js';

export const inventory = 'SIL AA AE AH AO AW AY B CH D DH EH ER EY F G HH IH IY JH K L M N NG OW OY P R S SH T TH UH UW V W Y Z ZH'.split(' ');
const phoneIds = new Map(inventory.map((p, i) => [p, i]));
const vowels = new Set('AA AE AH AO AW AY EH ER EY IH IY OW OY UH UW'.split(' '));
let dictionary;
const canonical = new Map();
function pronunciation(word) {
  if (canonical.has(word)) return canonical.get(word);
  dictionary ??= '\n' + gunzipSync(readFileSync(new URL('./pronunciation-cmudict.gz', import.meta.url))).toString('utf8');
  const start = dictionary.indexOf('\n' + word + ' ');
  let value = null;
  if (start >= 0) {
    const end = dictionary.indexOf('\n', start + 1);
    value = dictionary.slice(start + word.length + 2, end < 0 ? undefined : end).split('#', 1)[0].trim().replace(/[012](?=\s|$)/g, '');
  }
  if (canonical.size >= 3000) canonical.clear();
  canonical.set(word, value);
  return value;
}
export function referencePhones(text) {
  const sequence = [0];
  for (const word of wordTokens(text)) {
    const value = pronunciation(word);
    if (!value) return null;
    for (const phone of value.split(' ')) {
      const id = phoneIds.get(phone);
      if (id === undefined) return null;
      sequence.push(id);
    }
    sequence.push(0); // Optional silence at word boundaries.
  }
  return sequence;
}
export function compilePhones(model) {
  return { ...model, means: Float64Array.from(model.means.flat()), inverse: Float64Array.from(model.inverse.flat()), penalty: Float64Array.from(model.penalty) };
}
export function emissions(frames, model) {
  const n = frames.length / width, count = inventory.length, mix = model.mixtures;
  const scores = new Float32Array(n * count), winners = new Uint8Array(n * count), maximum = new Float32Array(n);
  for (let t = 0; t < n; t++) {
    const from = t * width; let top = -Infinity;
    for (let p = 0; p < count; p++) {
      let best = -Infinity, bestM = 0;
      for (let m = 0; m < mix; m++) {
        const block = p * mix + m, off = block * width;
        let distance = model.penalty[block];
        for (let d = 0; d < width; d++) { const delta = frames[from + d] - model.means[off + d]; distance += delta * delta * model.inverse[off + d]; }
        const score = -.5 * distance / width;
        if (score > best) { best = score; bestM = m; }
      }
      scores[t * count + p] = best; winners[t * count + p] = bestM;
      if (p && best > top) top = best;
    }
    maximum[t] = top;
  }
  return { scores, winners, maximum };
}
// Left-to-right forced alignment. Interior silence states may be skipped. This is
// evaluated conditioned on a known reference and cannot transcribe arbitrary speech.
export function alignPhones(sequence, likelihoods, frames) {
  const n = frames.length / width, states = sequence.length, count = inventory.length;
  if (n < sequence.filter(Boolean).length) return null;
  let previous = new Float64Array(states).fill(-Infinity), next = new Float64Array(states);
  const back = new Uint8Array(n * states);
  previous[0] = 0; previous[1] = -.12;
  for (let t = 0; t < n; t++) {
    next.fill(-Infinity);
    for (let j = 0; j < states; j++) {
      let value = previous[j] - .07, step = 0;
      if (j && previous[j - 1] - .12 > value) { value = previous[j - 1] - .12; step = 1; }
      if (j > 1 && sequence[j - 1] === 0 && previous[j - 2] - .14 > value) { value = previous[j - 2] - .14; step = 2; }
      if (t === 0 && j > 1) continue;
      const p = sequence[j]; next[j] = value + likelihoods.scores[t * count + p]; back[t * states + j] = step;
    }
    [previous, next] = [next, previous];
  }
  let state = previous[states - 1] > previous[states - 2] ? states - 1 : states - 2;
  if (!Number.isFinite(previous[state])) return null;
  const path = new Uint16Array(n);
  for (let t = n - 1; t >= 0; t--) { path[t] = state; state -= back[t * states + state]; }
  return path;
}
const aggregateNames = ['phoneCoverage', 'phoneMeanMargin', 'phoneLowMargin', 'phoneMedianMargin', 'phoneMatch', 'phoneVowelMargin', 'phoneOtherMargin', 'phoneVowelShare', 'phoneDurationSpread', 'phoneShortShare', 'phoneRate', 'phoneDistance'];
export function alignmentFeatures(frames, sequence, model) {
  const empty = Object.fromEntries(aggregateNames.map(name => [name, 0]));
  if (!sequence) return empty;
  const ll = emissions(frames, model), path = alignPhones(sequence, ll, frames);
  if (!path) return empty;
  const count = inventory.length, stateMargins = sequence.map(() => []), duration = [], margin = [], vowelMargin = [], otherMargin = [];
  let bestFrames = 0, speechFrames = 0, referenceLikelihood = 0, vowelFrames = 0;
  for (let t = 0; t < path.length; t++) {
    const s = path[t], p = sequence[s]; if (!p) continue;
    const value = ll.scores[t * count + p], difference = value - ll.maximum[t];
    stateMargins[s].push(difference); referenceLikelihood += value; speechFrames++;
    if (vowels.has(inventory[p])) vowelFrames++;
    if (difference > -.05) bestFrames++;
  }
  for (let s = 0; s < sequence.length; s++) {
    if (!sequence[s] || !stateMargins[s].length) continue;
    const value = average(stateMargins[s]); duration.push(stateMargins[s].length); margin.push(value);
    (vowels.has(inventory[sequence[s]]) ? vowelMargin : otherMargin).push(value);
  }
  if (!margin.length) return empty;
  const ordered = margin.slice().sort((a, b) => a - b), meanDuration = average(duration);
  return { phoneCoverage: 1, phoneMeanMargin: average(margin), phoneLowMargin: quantile(ordered, .15), phoneMedianMargin: quantile(ordered, .5),
    phoneMatch: bestFrames / speechFrames, phoneVowelMargin: average(vowelMargin), phoneOtherMargin: average(otherMargin), phoneVowelShare: vowelFrames / speechFrames,
    phoneDurationSpread: Math.sqrt(average(duration.map(t => (t - meanDuration) ** 2))) / meanDuration, phoneShortShare: duration.filter(t => t === 1).length / duration.length,
    phoneRate: duration.length / (path.length * .02), phoneDistance: referenceLikelihood / speechFrames };
}
