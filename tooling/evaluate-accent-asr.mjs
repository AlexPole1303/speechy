// Use a private cache created by prepare-accent-check.py. The optional cloud
// run calls the same model and preprocessing as the product, without a prompt.
import { createHash } from 'node:crypto';
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

const [cachePath, engine = 'cached', python, localModel] = process.argv.slice(2);
if (!cachePath || !['cloud', 'cached', 'whisper'].includes(engine)) {
  throw new Error('Usage: node [--env-file=.env.local] tooling/evaluate-accent-asr.mjs CACHE cloud|cached|whisper [PYTHON LOCAL_MODEL]');
}
const cache = path.resolve(cachePath);
const cloudModel = process.env.OPENAI_TRANSCRIBE_MODEL || 'gpt-transcribe';
const model = engine === 'whisper' ? 'faster-whisper-base.en-3d3d5dee-int8-beam5' : 'cloud-' + cloudModel;
const stableId = value => createHash('sha256').update(value).digest('hex');
const resultsDir = path.join(cache, 'recognition-' + stableId(model + '/language=en/v1').slice(0, 20));
await mkdir(resultsDir, { mode: 0o700, recursive: true });
const rows = JSON.parse(await readFile(path.join(cache, 'manifest.json'), 'utf8'));

function tokens(text) {
  return String(text).normalize('NFKC').toLowerCase().replaceAll('’', "'")
    .match(/[a-z0-9]+(?:'[a-z0-9]+)*/g) || [];
}

function editDistance(reference, hypothesis) {
  let prev = hypothesis.map((_, i) => i + 1);
  prev.unshift(0);
  for (const [i, word] of reference.entries()) {
    const next = [i + 1];
    for (const [j, heard] of hypothesis.entries()) {
      next.push(Math.min(prev[j] + Number(word !== heard), prev[j + 1] + 1, next[j] + 1));
    }
    prev = next;
  }
  return prev[hypothesis.length];
}

const local = String.raw`
import json, sys
from faster_whisper import WhisperModel
import soundfile as sf
model = WhisperModel(sys.argv[1], device='cpu', compute_type='int8', cpu_threads=4)
for path in json.load(sys.stdin):
    audio, rate = sf.read(path, dtype='float32')
    if rate != 16000 or audio.ndim != 1: raise ValueError('Expected mono 16 kHz PCM')
    segments, _ = model.transcribe(audio, language='en', beam_size=5, temperature=0,
                                   vad_filter=False, condition_on_previous_text=False)
    print(json.dumps(' '.join(s.text.strip() for s in segments)), flush=True)
`;
const pending = [];
for (const row of rows) {
  if (!/^[a-f0-9]{64}$/.test(row.hash)) throw new Error('Invalid local manifest');
  row.file = path.join(resultsDir, row.hash + '.json');
  try {
    row.transcript = JSON.parse(await readFile(row.file, 'utf8'));
    if (typeof row.transcript !== 'string') throw new Error('Damaged transcription cache');
  } catch (e) {
    if (e.code !== 'ENOENT') throw e;
    pending.push(row);
  }
}
if (engine === 'cached' && pending.length) throw new Error('The cache is incomplete');
async function save(row, value) {
  row.transcript = value;
  await writeFile(row.file + '.tmp', JSON.stringify(value), { mode: 0o600 });
  await rename(row.file + '.tmp', row.file);
}
if (engine === 'whisper' && pending.length) {
  if (!python || !localModel) throw new Error('Supply the Python executable and pinned local model directory');
  const proc = spawnSync(python, ['-c', local, localModel], {
    input: JSON.stringify(pending.map(r => path.join(cache, r.hash + '.wav'))),
    timeout: 600_000, encoding: 'utf8',
  });
  if (proc.status !== 0) throw new Error(proc.stderr || proc.error?.message);
  const lines = proc.stdout.trimEnd().split('\n');
  if (lines.length !== pending.length) throw new Error('Incomplete local ASR output');
  for (const [i, row] of pending.entries()) await save(row, JSON.parse(lines[i]));
}
if (engine === 'cloud' && pending.length) {
  const { transcribe } = await import('../server/ai.js');
  for (const row of pending) {
    const wav = await readFile(path.join(cache, row.hash + '.wav'));
    if (stableId(wav) !== row.hash) throw new Error('Local audio SHA changed');
    let transcript;
    try { transcript = await transcribe('data:audio/wav;base64,' + wav.toString('base64')); }
    catch (e) {
      if (e.status === 422 && /разобрать речь/.test(e.message)) transcript = '';
      else throw e;
    }
    await save(row, transcript);
  }
}
const groups = {};
const totals = { clips: 0, words: 0, edits: 0, exact: 0, seconds: 0 };
for (const row of rows) {
  const bucket = groups[row.group] ||= { ...Object.fromEntries(Object.keys(totals).map(k => [k, 0])) };
  const reference = tokens(row.reference);
  const edits = editDistance(reference, tokens(row.transcript));
  for (const group of [bucket, totals]) {
    group.clips += 1; group.words += reference.length; group.edits += edits;
    group.exact += Number(edits === 0); group.seconds += row.seconds;
  }
}
for (const group of [totals, ...Object.values(groups)]) {
  group.wer = Number((group.edits / group.words).toFixed(4));
  group.seconds = Number(group.seconds.toFixed(2));
}
console.log(JSON.stringify({model, cacheHits:rows.length - pending.length, decoded:pending.length, groups, totals}, null, 2));
