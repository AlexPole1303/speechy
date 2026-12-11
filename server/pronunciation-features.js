// The training driver and the deployed scorer share this PCM front end.
const RATE = 16000, FRAME = 400, HOP = 160, FFT = 512, MELS = 24, CEPSTRA = 12;
export const phoneFrameSize = 18;
const taper = Float64Array.from({ length: FRAME }, (_, i) => .54 - .46 * Math.cos(2 * Math.PI * i / (FRAME - 1)));
const reverse = Uint16Array.from({ length: FFT }, (_, i) => Number.parseInt(i.toString(2).padStart(9, '0').split('').reverse().join(''), 2));
const cosine = Float64Array.from({ length: FFT / 2 }, (_, i) => Math.cos(-2 * Math.PI * i / FFT));
const sine = Float64Array.from({ length: FFT / 2 }, (_, i) => Math.sin(-2 * Math.PI * i / FFT));
const frequency = mel => 700 * (Math.exp(mel / 1127) - 1);
const loMel = 1127 * Math.log1p(70 / 700), hiMel = 1127 * Math.log1p(7600 / 700);
const edges = Array.from({ length: MELS + 2 }, (_, i) => frequency(loMel + (hiMel - loMel) * i / (MELS + 1)));
const filters = Array.from({ length: MELS }, (_, m) => {
  const bins = [];
  for (let k = 1; k <= FFT / 2; k++) {
    const hz = k * RATE / FFT;
    const weight = Math.min((hz - edges[m]) / (edges[m + 1] - edges[m]), (edges[m + 2] - hz) / (edges[m + 2] - edges[m + 1]));
    if (weight > 0) bins.push([k, weight]);
  }
  return bins;
});
const dct = Array.from({ length: CEPSTRA }, (_, i) => Array.from({ length: MELS }, (_, j) => Math.sqrt(2 / MELS) * Math.cos(Math.PI / MELS * (j + .5) * (i + 1))));
export const wordTokens = text => typeof text === 'string' ? text.toLowerCase().replace(/’/g, "'").match(/[a-z]+(?:'[a-z]+)*/g) || [] : [];
export const average = values => values.reduce((sum, x) => sum + x, 0) / Math.max(1, values.length);
export function quantile(sorted, q) {
  if (!sorted.length) return 0;
  const pos = (sorted.length - 1) * q, lo = Math.floor(pos);
  return sorted[lo] + (pos - lo) * (sorted[Math.min(lo + 1, sorted.length - 1)] - sorted[lo]);
}
const ordered = values => Array.from(values).sort((a, b) => a - b);
const deviation = values => {
  const center = average(values);
  return Math.sqrt(average(values.map(x => (x - center) ** 2)));
};
function powerSpectrum(real, imag, power) {
  for (let len = 2; len <= FFT; len *= 2) {
    const half = len / 2, stride = FFT / len;
    for (let start = 0; start < FFT; start += len) for (let j = 0; j < half; j++) {
      const a = start + j, b = a + half, k = j * stride;
      const x = real[b] * cosine[k] - imag[b] * sine[k], y = real[b] * sine[k] + imag[b] * cosine[k];
      real[b] = real[a] - x; imag[b] = imag[a] - y; real[a] += x; imag[a] += y;
    }
  }
  for (let k = 0; k < power.length; k++) power[k] = real[k] ** 2 + imag[k] ** 2;
}
// Autocorrelation at 4 kHz after a four-sample moving average. Only relative pitch movement is used.
function pitchAt(pcm, start) {
  const size = 140, down = new Float64Array(size), n = pcm.length;
  start = Math.max(0, Math.min(start - 80, n - size * 4));
  for (let i = 0; i < size; i++) { const k = start + i * 4; down[i] = (pcm[k] + pcm[k + 1] + pcm[k + 2] + pcm[k + 3]) / 4; }
  let best = 0, bestLag = 0;
  for (let lag = 10; lag <= 59; lag++) {
    let xy = 0, xx = 0, yy = 0;
    for (let k = lag; k < size; k++) { const a = down[k], b = down[k - lag]; xy += a * b; xx += a * a; yy += b * b; }
    const strength = xy / Math.sqrt(Math.max(1e-16, xx * yy)) - .0015 * lag;
    if (strength > best) { best = strength; bestLag = lag; }
  }
  return [best, best > .5 ? Math.log2(4000 / bestLag) : 0];
}
function runs(mask, match) {
  const lengths = []; let length = 0;
  for (const active of mask) { if (active === match) { length++; } else if (length) { lengths.push(length); length = 0; } }
  if (length) lengths.push(length);
  return lengths;
}
export function acousticFeatures(input, reference, sampleRate = RATE) {
  if (sampleRate !== RATE || (!(input instanceof Float32Array) && !(input instanceof Int16Array))) return { reason: 'unsupported_audio' };
  if (input.length < RATE * .55) return { reason: 'too_short' };
  if (input.length > RATE * 30) return { reason: 'too_long' };
  const tokens = wordTokens(reference);
  if (!tokens.length || tokens.length > 40 || typeof reference !== 'string' || reference.length > 450 || /[^\p{Script=Latin}\p{M}\p{Z}\p{P}\p{N}\s]/u.test(reference)) return { reason: 'reference' };
  const pcm = new Float32Array(input.length), scale = input instanceof Int16Array ? 1 / 32768 : 1;
  let mean = 0, clip = 0, peak = 0;
  for (let i = 0; i < input.length; i++) {
    const x = input[i] * scale;
    if (!Number.isFinite(x) || Math.abs(x) > 1.05) return { reason: 'unsupported_audio' };
    pcm[i] = x; mean += x; clip += Number(Math.abs(x) >= .995); peak = Math.max(peak, Math.abs(x));
  }
  if (clip / pcm.length > .04) return { reason: 'clipped' };
  if (peak < .0025) return { reason: 'low_signal' };
  mean /= pcm.length;
  for (let i = 0; i < pcm.length; i++) pcm[i] -= mean;
  const n = Math.floor((pcm.length - FRAME) / HOP) + 1, energy = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    let sum = 0; const start = i * HOP;
    for (let j = 0; j < FRAME; j++) sum += pcm[start + j] ** 2;
    energy[i] = 10 * Math.log10(sum / FRAME + 1e-12);
  }
  const sortedDb = ordered(energy), floor = quantile(sortedDb, .1), loud = quantile(sortedDb, .94);
  if (loud < -58) return { reason: 'low_signal' };
  if (loud - floor < 4) return { reason: 'no_speech' };
  const threshold = Math.max(loud - 32, Math.min(loud - 13, floor + 9));
  const mask = Array.from(energy, value => value > threshold);
  const first = mask.indexOf(true), last = mask.lastIndexOf(true);
  if (first < 0 || last - first < 26) return { reason: 'no_speech' };
  const activity = mask.slice(first, last + 1), active = activity.filter(Boolean).length;
  if (active < 22) return { reason: 'no_speech' };
  const span = (last - first + 1) * .01, activeSeconds = active * .01;
  const gaps = runs(activity, false).filter(x => x >= 10), gapLength = gaps.reduce((sum, x) => sum + x, 0);
  const pauseRatio = gapLength / activity.length, wordsPerMinute = 60 * tokens.length / span;
  const real = new Float64Array(FFT), imag = new Float64Array(FFT), power = new Float64Array(FFT / 2 + 1);
  const rows = [], voiced = [], pitch = [], strengths = [], flatness = [], flux = [], levels = [], activeIndexes = [];
  let prevMel = null;
  for (let i = Math.max(0, first - 2); i <= Math.min(n - 1, last + 2); i += 2) {
    const offset = i * HOP;
    real.fill(0); imag.fill(0);
    for (let j = 0; j < FRAME; j++) { const pos = offset + j; real[reverse[j]] = (pcm[pos] - .96 * (pcm[pos - 1] || 0)) * taper[j]; }
    powerSpectrum(real, imag, power);
    const mel = filters.map(bins => { let sum = 0; for (const [k, w] of bins) sum += power[k] * w; return Math.log(Math.max(1e-9, sum)); });
    const cep = dct.map(weights => { let value = 0; for (let k = 0; k < MELS; k++) value += weights[k] * mel[k]; return value; });
    rows.push(cep); voiced.push(mask[i]); levels.push(energy[i] - loud);
    if (mask[i]) {
      activeIndexes.push(rows.length - 1);
      const [strength, hz] = pitchAt(pcm, offset); strengths.push(strength);
      if (hz) pitch.push(hz);
      let sum = 0, logSum = 0;
      for (let k = 2; k < 225; k++) { sum += power[k]; logSum += Math.log(power[k] + 1e-14); }
      flatness.push(Math.exp(logSum / 223) / (sum / 223 + 1e-14));
      if (prevMel) flux.push(Math.sqrt(average(mel.map((v, j) => (v - prevMel[j]) ** 2))));
    }
    prevMel = mel;
  }
  if (pitch.length < 3 || pitch.length < strengths.length * .06 || average(flatness) > .40) return { reason: 'no_speech' };
  const orderedPitch = ordered(pitch), sortedLevel = ordered(levels.filter((_, i) => voiced[i]));
  // Stationary periodic test tones have neither a speech envelope nor changing spectral shape.
  if (deviation(levels.filter((_, i) => voiced[i])) < .75 && average(flux) < .24) return { reason: 'no_speech' };
  let nuclei = 0, previousPeak = -10;
  for (let i = 3; i < levels.length - 3; i++) {
    if (voiced[i] && i - previousPeak >= 4 && levels[i] >= levels[i - 1] && levels[i] > levels[i + 1] && levels[i] - Math.min(levels[i - 3], levels[i + 3]) > 2.5) { previousPeak = i; nuclei++; }
  }
  const features = {
    referenceWords: tokens.length, referenceLetters: tokens.join('').length, duration: span, secondsPerWord: span / tokens.length,
    secondsPerLetter: span / tokens.join('').length, activeSecondsPerWord: activeSeconds / tokens.length,
    pauseRatio, gapsPerWord: gaps.length / tokens.length, longestGap: Math.max(0, ...gaps) * .01,
    voicedFraction: active / activity.length, nucleiPerSecond: nuclei / span, nucleiPerWord: nuclei / tokens.length,
    pitchCoverage: pitch.length / Math.max(1, strengths.length), pitchRange: quantile(orderedPitch, .9) - quantile(orderedPitch, .1),
    pitchMovement: average(pitch.slice(1).map((v, i) => Math.min(1, Math.abs(v - pitch[i])))),
    periodicityMean: average(strengths), periodicitySpread: deviation(strengths), spectrumFlatness: average(flatness),
    spectrumMovement: average(flux), spectrumMovementSpread: deviation(flux), energyRange: quantile(sortedLevel, .9) - quantile(sortedLevel, .1),
    energyDeviation: deviation(sortedLevel), energyStep: average(activeIndexes.slice(1).map(i => Math.abs(levels[i] - levels[Math.max(i - 1, 0)])))
  };
  const center = Array.from({ length: CEPSTRA }, (_, k) => average(activeIndexes.map(i => rows[i][k])));
  const frames = new Float32Array(rows.length * phoneFrameSize);
  for (let k = 0; k < CEPSTRA; k++) {
    const values = activeIndexes.map(i => rows[i][k]), movement = activeIndexes.map(i => Math.abs(rows[Math.min(i + 1, rows.length - 1)][k] - rows[Math.max(i - 1, 0)][k]));
    features['cepSpread' + k] = deviation(values); features['cepChange' + k] = average(movement);
  }
  for (let i = 0; i < rows.length; i++) {
    const off = i * phoneFrameSize;
    for (let k = 0; k < CEPSTRA; k++) frames[off + k] = rows[i][k] - center[k];
    for (let k = 0; k < 5; k++) frames[off + 12 + k] = .5 * (rows[Math.min(i + 1, rows.length - 1)][k] - rows[Math.max(i - 1, 0)][k]);
    frames[off + 17] = Math.max(-55, levels[i]);
  }
  return { features, frames, observations: { speechSeconds: +span.toFixed(2), pauseRatio: +pauseRatio.toFixed(3), wordsPerMinute: Math.round(wordsPerMinute) } };
}
