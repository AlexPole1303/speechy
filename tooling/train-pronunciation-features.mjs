import { createInterface } from 'node:readline';
import { acousticFeatures } from '../server/pronunciation-features.js';

// One source of truth for both training and serving. No raw PCM is written by this worker.
for await (const line of createInterface({ input: process.stdin, crlfDelay: Infinity })) {
  const { id, pcm, reference } = JSON.parse(line);
  const bytes = Buffer.from(pcm, 'base64');
  const result = acousticFeatures(new Int16Array(bytes.buffer, bytes.byteOffset, bytes.length / 2), reference);
  if (result.frames) result.frames = Buffer.from(result.frames.buffer).toString('base64');
  process.stdout.write(JSON.stringify({ id, reference, ...result }) + '\n');
}
