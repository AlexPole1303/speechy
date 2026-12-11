import test from 'node:test';
import assert from 'node:assert/strict';
import { assessPronunciation, pronunciationModelId } from '../server/pronunciation-model.js';

const reference = 'Can we meet after class today?';
// A deterministic signal for exercising the PCM transport. The expert corpus supplies every training label.
function varyingSignal() {
  const duration = 3, rate = 16000, out = new Float32Array(rate * duration);
  let phase = 0;
  for (let i = 0; i < out.length; i++) {
    const t = i / rate, envelope = Math.max(0, Math.sin(Math.PI * 3.8 * (t - .2))) ** .6;
    phase += 2 * Math.PI * (150 + 28 * Math.sin(t * 3) + 10 * Math.cos(t * 17)) / rate;
    const formant = .35 * Math.sin(phase) + .16 * Math.sin(3 * phase) + .07 * Math.cos(7 * phase + t * 11);
    out[i] = t > .15 && t < 2.85 ? envelope * formant : 0;
  }
  return out;
}

test('rejects silence, clipped signals, invalid PCM and references outside the measured phrase length', () => {
  const sample = new Float32Array(16000);
  assert.equal(assessPronunciation(sample, { reference }).reason, 'low_signal');
  assert.equal(assessPronunciation(sample.fill(1), { reference }).reason, 'clipped');
  assert.equal(assessPronunciation(new Uint8Array(16000), { reference }).reason, 'unsupported_audio');
  assert.equal(assessPronunciation(new Float32Array(3200), { reference }).reason, 'too_short');
  assert.equal(assessPronunciation(new Float32Array(16000 * 31), { reference }).reason, 'too_long');
  assert.equal(assessPronunciation(sample, { reference, sampleRate: 44100 }).reason, 'unsupported_audio');
  assert.equal(assessPronunciation(sample, { reference: 'Good morning' }).reason, 'reference');
  assert.equal(assessPronunciation(sample, { reference: 'I can call you at 8' }).reason, 'reference');
  assert.equal(assessPronunciation(sample, null).reason, 'reference');
  const sine = Float32Array.from(sample, (_, i) => .3 * Math.sin(2 * Math.PI * 180 * i / 16000));
  const result = assessPronunciation(sine, { reference });
  assert.equal(result.reason, 'no_speech'); assert.equal(result.available, false); assert.equal(result.scores, undefined);
});

test('same normalized sound has bounded reproducible scores with either PCM representation and any CEFR level', () => {
  const source = varyingSignal();
  const integer = Int16Array.from(source, x => Math.round(x * 32767));
  const decoded = Float32Array.from(integer, x => x / 32768);
  const result = assessPronunciation(integer, { reference, level: 'A1' });
  assert.equal(result.available, true); assert.equal(result.modelVersion, pronunciationModelId); assert.equal(result.alignment, 'dictionary');
  assert.equal(result.modelVersion, 'speechy-pronunciation-adult-en-v2');
  assert.deepEqual(result, assessPronunciation(decoded, { reference, level: 'C2' }));
  for (const trait of ['fluency', 'accuracy', 'prosody']) assert.ok(Number.isInteger(result.scores[trait]) && result.scores[trait] >= 0 && result.scores[trait] <= 100);
  assert.ok(result.observations.speechSeconds > 0 && result.observations.wordsPerMinute > 0);
  assert.deepEqual(Object.keys(result.scores).sort(), ['accuracy', 'fluency', 'prosody']);
});

test('an out-of-dictionary word takes the separately trained acoustic path', () => {
  const result = assessPronunciation(varyingSignal(), { reference: 'Can we meet after quazzek today?' });
  assert.equal(result.available, true); assert.equal(result.alignment, 'acoustic_only');
  assert.ok(Number.isFinite(result.scores.fluency));
});
