import { createInterface } from 'node:readline';
import fs from 'node:fs';
import { assessPronunciation, createPronunciationAssessor } from '../server/pronunciation-model.js';
const score = process.argv[2] ? createPronunciationAssessor(JSON.parse(fs.readFileSync(process.argv[2],'utf8'))) : assessPronunciation;
for await (const line of createInterface({ input: process.stdin, crlfDelay: Infinity })) {
  const {reference, pcm} = JSON.parse(line), bytes = Buffer.from(pcm, 'base64');
  const sample = new Int16Array(bytes.buffer, bytes.byteOffset, bytes.length / 2);
  process.stdout.write(JSON.stringify(score(sample, { sampleRate: 16000, reference })) + '\n');
}
