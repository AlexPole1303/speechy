import fs from 'node:fs';
import { createInterface } from 'node:readline';
import { phoneFrameSize as width } from '../server/pronunciation-features.js';
import { referencePhones, inventory, emissions, compilePhones, alignPhones, alignmentFeatures } from '../server/pronunciation-phones.js';

const [file, partition, destination, summaries] = process.argv.slice(2);
const trainIds = new Set(JSON.parse(fs.readFileSync(partition, 'utf8')).train);
const rows = [];
for await (const line of createInterface({ input: fs.createReadStream(file), crlfDelay: Infinity })) {
  const row = JSON.parse(line);
  if (!row.frames) continue;
  const bytes = Buffer.from(row.frames, 'base64');
  rows.push({ id: row.id, frames: new Float32Array(bytes.buffer, bytes.byteOffset, bytes.length / 4), sequence: referencePhones(row.reference) });
}
const train = rows.filter(row => trainIds.has(row.id) && row.sequence);
const global = new Float64Array(width), globalSq = new Float64Array(width); let totalFrames = 0;
for (const row of train) {
  totalFrames += row.frames.length / width;
  for (let i = 0; i < row.frames.length; i++) { const d = i % width; global[d] += row.frames[i]; globalSq[d] += row.frames[i] ** 2; }
}
const globalMean = Array.from(global, x => x / totalFrames), globalVar = Array.from(globalSq, (x, i) => Math.max(.001, x / totalFrames - globalMean[i] ** 2));
function initialPath(row) {
  const n = row.frames.length / width, spoken = [];
  for (let i = 0; i < row.sequence.length; i++) if (row.sequence[i]) spoken.push(i);
  let speechCount = 0;
  for (let t = 0; t < n; t++) if (row.frames[t * width + 17] > -24) speechCount++;
  let position = 0;
  return Uint16Array.from({ length: n }, (_, t) => {
    const index = spoken[Math.min(spoken.length - 1, Math.floor(position * spoken.length / Math.max(1, speechCount)))];
    if (row.frames[t * width + 17] > -24) { position++; return index; }
    return row.sequence.lastIndexOf(0, index);
  });
}
let model, serialized;
for (let iter = 0; iter < 7; iter++) {
  const mixtures = iter < 3 ? 1 : 2, k = inventory.length * mixtures;
  const counts = new Float64Array(k), sum = new Float64Array(k * width), square = new Float64Array(k * width);
  for (const row of train) {
    const ll = model ? emissions(row.frames, model) : null;
    const path = model ? alignPhones(row.sequence, ll, row.frames) : initialPath(row);
    if (!path) continue;
    for (let t = 0; t < path.length; t++) {
      const phone = row.sequence[path[t]], offset = t * width;
      let mixture = mixtures === 2 && model.mixtures === 2 ? ll.winners[t * inventory.length + phone] : 0;
      if (iter === 3) mixture = Number(row.frames[offset] > model.means[phone * width]);
      const block = phone * mixtures + mixture; counts[block]++;
      for (let d = 0; d < width; d++) { const value = row.frames[offset + d]; sum[block * width + d] += value; square[block * width + d] += value * value; }
    }
  }
  const means = [], inverse = [], penalty = [];
  for (let b = 0; b < k; b++) {
    const n = counts[b], mean = [], inv = []; let cost = 0;
    for (let d = 0; d < width; d++) {
      const i = b * width + d, mu = (sum[i] + globalMean[d] * 4) / (n + 4);
      const v = Math.max(globalVar[d] * .10, (square[i] + (globalMean[d] ** 2 + globalVar[d]) * 4) / (n + 4) - mu * mu);
      mean.push(+mu.toFixed(7)); inv.push(+(1 / v).toFixed(7)); cost += Math.log(v);
    }
    if (mixtures === 2) cost -= 2 * Math.log((n + 1) / (counts[b - b % 2] + counts[b - b % 2 + 1] + 2));
    means.push(mean); inverse.push(inv); penalty.push(+cost.toFixed(7));
  }
  serialized = { mixtures, means, inverse, penalty }; model = compilePhones(serialized);
}
fs.writeFileSync(destination, JSON.stringify(serialized) + '\n');
const descriptor = fs.openSync(summaries, 'w');
for (const row of rows) fs.writeSync(descriptor, JSON.stringify({ id: row.id, ...alignmentFeatures(row.frames, row.sequence, model) }) + '\n');
fs.closeSync(descriptor);
console.log('Acoustic phone models learned from', train.length, 'transcribed training clips and', totalFrames, 'frames');
