import test from 'node:test'
import assert from 'node:assert/strict'
import { registerHooks } from 'node:module'
import { mkdir, writeFile } from 'node:fs/promises'
import { resolve, join } from 'node:path'
import { accents, voices } from '../server/voice.js'

const aiURL = new URL('../server/ai.js?voice-sample-test', import.meta.url).href
const dbURL = new URL('../server/db.js', import.meta.url).href
const store = { saved: {}, reads: 0, selections: 0, echoKey: true, cache: new Map() }
globalThis.__speechyVoiceSampleTest = store
const testDb =
  'data:text/javascript,' +
  encodeURIComponent(`
  export { clean, fail, digest } from ${JSON.stringify(dbURL)}
  export const consumeLimit=async()=>{}
  export async function transaction(fn) {
    const store=globalThis.__speechyVoiceSampleTest
    return fn(async(parts,...args)=>{
      const sql=parts.join('?')
      if(sql.startsWith('select voice,accent')) { store.selections++; return [store.saved] }
      if(sql.startsWith('select audio from speech_cache')) {
        store.reads++
        if(store.echoKey)return [{audio:Buffer.from(args[0])}]
        return store.cache.has(args[0])?[{audio:store.cache.get(args[0])}]:[]
      }
      if(sql.startsWith('insert into speech_cache')) {store.cache.set(args[0],args[1]);return [{audio:args[1]}]}
      throw Error('Unexpected sample test query')
    })
  }
`)
const hook = registerHooks({
  resolve(specifier, context, next) {
    if (specifier === './db.js' && context.parentURL === aiURL) return { url: testDb, shortCircuit: true }
    return next(specifier, context)
  },
})
const { speech } = await import(aiURL)
hook.deregister()
const text = 'Hello! Shall we practise English together?'
const learner = { id: 'sample-with-isolated-storage', level: 'B1' }

test('A settings preview uses exactly the named voice and accent, independently of pending preferences', async () => {
  const keys = new Set()
  for (const voice of voices)
    for (const accent of Object.keys(accents)) {
      store.saved = { voice: 'marin', accent: 'en-GB' }
      const before = store.selections
      const sample = await speech(learner, { text, voiceSample: { voice, accent } })
      assert.equal(store.selections, before)
      assert.equal(sample.voice, voice)
      assert.equal(sample.accent, accent)
      keys.add(sample.audio)
      store.saved = { voice, accent }
      const ordinary = await speech(learner, { text })
      assert.equal(ordinary.audio, sample.audio)
      assert.equal(ordinary.voice, undefined)
    }
  assert.equal(keys.size, voices.length * Object.keys(accents).length)
})
test('Unsupported or incomplete preview choices fail before reading or writing audio', async () => {
  const reads = store.reads
  for (const voiceSample of [
    null,
    {},
    { voice: 'unknown', accent: 'en-GB' },
    { voice: 'marin', accent: 'invalid' },
  ]) {
    await assert.rejects(speech(learner, { text, voiceSample }), (e) => e.status === 400)
  }
  assert.equal(store.reads, reads)
})

test(
  'Real selected samples round-trip through the Speechy speech service with isolated storage',
  { skip: process.env.SPEECHY_REAL_PREVIEW !== '1', timeout: 150000 },
  async () => {
    store.echoKey = false
    const dir = resolve(process.env.SPEECHY_PREVIEW_OUTPUT || 'test-results/control-motion/voice-samples')
    await mkdir(dir, { recursive: true })
    const result = []
    try {
      for (const choice of [
        { voice: 'cedar', accent: 'en-GB' },
        { voice: 'coral', accent: 'en-IE' },
      ]) {
        store.saved = { voice: 'ash', accent: 'en-US' }
        const sample = await speech(learner, { text, voiceSample: choice })
        assert.equal(sample.voice, choice.voice)
        assert.equal(sample.accent, choice.accent)
        assert.match(sample.audio, /^data:audio\/(wav|mpeg);base64,/)
        const bytes = Buffer.from(sample.audio.split(',')[1], 'base64')
        assert.ok(bytes.length > 4096)
        const again = await speech(learner, { text, voiceSample: choice })
        assert.equal(again.audio, sample.audio)
        const format = sample.audio.startsWith('data:audio/wav') ? 'wav' : 'mp3'
        const file = choice.voice + '-' + choice.accent + '.' + format
        await writeFile(join(dir, file), bytes)
        result.push({ ...choice, bytes: bytes.length, file, cachedReplayIdentical: true })
      }
      assert.equal(store.cache.size, 2)
      await writeFile(join(dir, 'report.json'), JSON.stringify(result, null, 2))
    } finally {
      store.echoKey = true
    }
  }
)
