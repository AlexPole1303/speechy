import weights from './pronunciation-weights.json' with { type: 'json' };
import { acousticFeatures, wordTokens } from './pronunciation-features.js';
import { alignmentFeatures, compilePhones, referencePhones } from './pronunciation-phones.js';

export const pronunciationModelId = weights.id;
function predict(model, values) {
  const z = model.features.map((key, i) => Math.min(5, Math.max(-5, (values[key] - model.center[i]) / model.scale[i])));
  const vector = z.concat(z.map(x => .25 * x * x));
  if (model.waveScale) {
    const argument = model.phase.slice();
    for (let i = 0; i < z.length; i++) for (let h = 0; h < argument.length; h++) argument[h] += z[i] * model.frequency[i][h];
    for (const phase of argument) vector.push(.35 * Math.cos(phase));
  }
  const scores = model.offset.slice();
  for (let i = 0; i < vector.length; i++) for (let h = 0; h < scores.length; h++) scores[h] += vector[i] * model.weights[i][h];
  return scores;
}
export function createPronunciationAssessor(parameters) {
  const phones = compilePhones(parameters.phones);
  const unavailable = reason => ({ available: false, reason, modelVersion: parameters.id });
  return function scorePromptedReading(samples, options = {}) {
    const { sampleRate = 16000, reference } = options || {};
    if (typeof reference !== 'string' || reference.length > 450 || /\d/u.test(reference)) return unavailable('reference');
    const n = wordTokens(reference).length;
    if (n < parameters.rangeWords[0] || n > parameters.rangeWords[1]) return unavailable('reference');
    const acoustics = acousticFeatures(samples, reference, sampleRate);
    if (acoustics.reason) return unavailable(acoustics.reason);
    const additional = alignmentFeatures(acoustics.frames, referencePhones(reference), phones);
    const aligned = additional.phoneCoverage ? predict(parameters.aligned, { ...acoustics.features, ...additional }) : null;
    const primary = !aligned || parameters.targets.some(name => !parameters.usePhones[name]) ? predict(parameters.acoustic, acoustics.features) : null;
    const scores = {};
    for (const [i, name] of parameters.targets.entries()) {
      const output = aligned && parameters.usePhones[name] ? aligned[i] : primary[i];
      scores[name] = Math.max(0, Math.min(100, Math.round(10 * output)));
    }
    return { available: true, modelVersion: parameters.id, scores, observations: acoustics.observations,
      alignment: aligned ? 'dictionary' : 'acoustic_only' };
  };
}

/** A prompted 4–10 word reading receives the same acoustic estimate at every CEFR level. */
export const assessPronunciation = createPronunciationAssessor(weights);
