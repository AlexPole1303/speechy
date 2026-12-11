import {installedContext} from './installed-phone.mjs';
import assert from 'node:assert/strict'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { resolve, join } from 'node:path'
import { chromium, webkit, devices } from 'playwright'

const origin = new URL(process.argv[2] || 'http://127.0.0.1:4217').origin
const output = resolve(process.argv[3] || 'test-results/control-motion')
await mkdir(output, { recursive: true })

const voiceRows = [
  ['marin', 'Мягкий и выразительный', 'Soft and expressive'],
  ['cedar', 'Низкий и тёплый', 'Low and warm'],
  ['coral', 'Высокий и звонкий', 'High and bright'],
  ['sage', 'Лёгкий и светлый', 'Light and airy'],
  ['ash', 'Низкий и чёткий', 'Low and clear'],
]
const accents = ['en-GB', 'en-US', 'en-AU', 'en-IE']
const sampleAccents = ['en-US', 'en-GB', 'en-IE', 'en-AU', 'en-US']
const recordings = new Map()
if (process.env.CONTROL_REAL_VOICES_DIR) {
  const dir = resolve(process.env.CONTROL_REAL_VOICES_DIR)
  for (const sample of JSON.parse(await readFile(join(dir, 'report.json'), 'utf8'))) {
    const bytes = await readFile(join(dir, sample.file))
    const type = sample.file.endsWith('.wav') ? 'wav' : 'mpeg'
    recordings.set(
      sample.voice + '/' + sample.accent,
      'data:audio/' + type + ';base64,' + bytes.toString('base64')
    )
  }
}
function waveFor(voice, accent) {
  const recorded = recordings.get(voice + '/' + accent)
  if (recorded) return recorded
  const frequency = 210 + voiceRows.findIndex(([id]) => id === voice) * 57 + accents.indexOf(accent) * 9
  const rate = 8000,
    samples = rate,
    data = Buffer.alloc(44 + samples * 2)
  data.write('RIFF')
  data.writeUInt32LE(data.length - 8, 4)
  data.write('WAVEfmt ', 8)
  data.writeUInt32LE(16, 16)
  data.writeUInt16LE(1, 20)
  data.writeUInt16LE(1, 22)
  data.writeUInt32LE(rate, 24)
  data.writeUInt32LE(rate * 2, 28)
  data.writeUInt16LE(2, 32)
  data.writeUInt16LE(16, 34)
  data.write('data', 36)
  data.writeUInt32LE(samples * 2, 40)
  for (let i = 0; i < samples; i++)
    data.writeInt16LE(Math.round(1000 * Math.sin((2 * Math.PI * frequency * i) / rate)), 44 + i * 2)
  return 'data:audio/wav;base64,' + data.toString('base64')
}
function fixture(theme) {
  const account = {
    id: 'test-controls',
    role: null,
    username: 'control-test',
    name: 'Ира',
    age: null,
    level: 'A1',
    goal: 1,
    sound: false,
    timezone: 'Europe/Moscow',
  }
  const preferences = {
    theme,
    language: 'ru',
    reminders: false,
    reminderTime: '19:00',
    weekdays: [1, 3, 5],
    voice: 'marin',
  }
  const requests = []
  let gate = null
  let sampleFailure = false
  return {
    requests,
    failSample() {
      sampleFailure = true
    },
    hold(fail = false) {
      let release
      const wait = new Promise((done) => {
        release = done
      })
      gate = { wait, fail }
      return release
    },
    async route(route) {
      const body = route.request().postDataJSON()
      if (body.action === 'state')
        return route.fulfill({
          json: {
            user: account,
            preferences,
            stats: {
              streak: 0,
              days: [],
              completedToday: 0,
              total: 0,
              accuracy: 0,
              skills: {},
              skillRatings: {},
              xp: 0,
            },
            word: { id: 'ticket', term: 'ticket', meaning: 'билет' },
            wordCount: 0,
            dictionary: [],
            favorites: [],
            assignments: [],
            classes: [],
          },
        })
      requests.push(body)
      if (body.action === 'speech') {
        if (sampleFailure) {
          sampleFailure = false
          return route.fulfill({ status: 503, json: { error: 'Образец временно недоступен' } })
        }
        const { voice, accent } = body.voiceSample || {}
        assert.ok(voiceRows.some(([id]) => id === voice) && accents.includes(accent))
        return route.fulfill({ json: { voice, accent, audio: waveFor(voice, accent), playbackRate: 1 } })
      }
      if (body.action === 'onboarding') Object.assign(account, body)
      if (body.action === 'preferences.save' || body.action === 'profile') {
        if (gate) {
          const pending = gate
          gate = null
          await pending.wait
          if (pending.fail)
            return route.fulfill({ status: 503, json: { error: 'Временная ошибка проверки' } })
        }
        const { action, ...values } = body
        Object.assign(action === 'profile' ? account : preferences, values)
      }
      return route.fulfill({ json: { ok: true } })
    },
  }
}

async function frame(page) {
  await page.evaluate(
    () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))
  )
}
async function settled(page) {
  await page.waitForFunction(() => {
    const rail = document.querySelector('.student-range:not([hidden]) .student-range-rail')
    const carrier = document.querySelector('.student-range:not([hidden]) .student-range-carriage')
    if (!rail || !carrier) return false
    const actual = new DOMMatrixReadOnly(getComputedStyle(carrier).transform).m41
    return Math.abs(actual - rail.clientWidth * Number(rail.style.getPropertyValue('--student-value'))) < 1
  })
}
async function point(slider, fraction) {
  return slider.evaluate((node, pos) => {
    const rail = node.parentElement.querySelector('.student-range-rail').getBoundingClientRect()
    const hit = node.getBoundingClientRect()
    return { x: rail.left + pos * rail.width, y: hit.top + hit.height / 2 }
  }, fraction)
}
async function getMovement(page) {
  return page.evaluate(async () => {
    const indicator = document.querySelector('.student-range-carriage')
    const thumb = document.querySelector('.student-range-rail')
    const values = []
    const start = performance.now()
    for (let i = 0; i < 36; i++) {
      await new Promise((resolve) => requestAnimationFrame(resolve))
      values.push({
        t: performance.now() - start,
        x: new DOMMatrixReadOnly(getComputedStyle(indicator).transform).m41,
      })
      if (values.at(-1).t > 290) break
    }
    const width = thumb.clientWidth
    const intervals = values
      .slice(1)
      .map((v, i) => v.t - values[i].t)
      .sort((a, b) => a - b)
    return {
      steps: new Set(values.map((v) => Math.round(v.x))).size,
      first: values[0].x / width,
      last: values.at(-1).x / width,
      sampleWindowMs: Math.round(values.at(-1).t),
      frameP95Ms: +intervals[Math.floor(intervals.length * 0.95)].toFixed(1),
      cssTransitionMs: Math.round(parseFloat(getComputedStyle(indicator).transitionDuration) * 1000),
    }
  })
}
async function touch(session, type, x, y) {
  const points = type === 'touchEnd' || type === 'touchCancel' ? [] : [{ x, y }]
  await session.send('Input.dispatchTouchEvent', { type, touchPoints: points })
}
async function run(profile, engine, device, reducedMotion) {
  const browser = await engine.launch(engine === chromium ? { channel: 'chrome' } : {})
  try {
    const ctx = await installedContext(browser,{
      ...devices[device],
      viewport: { width: 393, height: 620 },
      reducedMotion,
      locale: 'ru-RU',
      serviceWorkers: 'block',
    })
    const p = await ctx.newPage(),
      data = fixture(reducedMotion === 'reduce' ? 'dark' : 'light'),
      errors = []
    p.setDefaultTimeout(7500)
    p.on('pageerror', (error) => errors.push(String(error)))
    await p.addInitScript(() => {
      window.samplePlayers = []
      window.deviceVoiceAttempts = 0
      const play = HTMLMediaElement.prototype.play
      HTMLMediaElement.prototype.play = function (...args) {
        if (this.src.startsWith('data:audio/') && this.src.length > 500) window.samplePlayers.push(this)
        return play.apply(this, args)
      }
      if (window.speechSynthesis) {
        const say = window.speechSynthesis.speak.bind(speechSynthesis)
        window.speechSynthesis.speak = (utterance) => {
          window.deviceVoiceAttempts++
          return say(utterance)
        }
      }
    })
    await ctx.route('**/api/speechy', (r) => data.route(r))
    const cdp = engine === chromium ? await ctx.newCDPSession(p) : null
    await p.goto(origin + '/#/onboarding')
    await p.locator('.sp-role').first().click()
    const next = p.locator('.sp-wizard-main>.sp-dark-button')
    await next.click()
    const slider = p.getByRole('slider')
    await slider.waitFor()
    await p.evaluate(() => document.fonts.ready)
    assert.equal(await slider.inputValue(), '14')
    assert.match(await slider.getAttribute('aria-valuetext'), /14/)
    await slider.press('Home')
    assert.equal(await slider.inputValue(), '1')
    assert.ok(await p.getByRole('button', { name: 'Уменьшить возраст' }).isDisabled())
    await settled(p)
    const samples = getMovement(p)
    await slider.press('End')
    const motion = await samples
    assert.equal(await slider.inputValue(), '120')
    assert.ok(await p.getByRole('button', { name: 'Увеличить возраст' }).isDisabled())
    if (reducedMotion === 'reduce') assert.ok(motion.steps <= 2, JSON.stringify(motion))
    else assert.ok(motion.steps >= 3 && motion.last > 0.98, JSON.stringify(motion))
    await p.getByRole('button', { name: 'Уменьшить возраст' }).click()
    assert.equal(await slider.inputValue(), '119')
    await slider.press('Home')
    await slider.press('ArrowRight')
    assert.equal(await slider.inputValue(), '2')
    const tap = await point(slider, 0.65)
    await p.touchscreen.tap(tap.x, tap.y)
    assert.ok(Math.abs(Number(await slider.inputValue()) - (1 + 0.65 * 119)) < 2)
    const age = Number(await slider.inputValue())
    await next.click()
    await p
      .getByRole('radio', { name: /Учусь в школе/ })
      .first()
      .check()
    await slider.waitFor()
    await slider.scrollIntoViewIfNeeded()
    const gradeEnd = await point(slider, 1)
    await p.touchscreen.tap(gradeEnd.x, gradeEnd.y)
    assert.equal(await slider.inputValue(), '11')
    assert.ok(await p.getByRole('button', { name: 'Увеличить класс' }).isDisabled())
    for (let i = 0; i < 4; i++) await slider.press('ArrowLeft')
    await p.getByRole('button', { name: 'Увеличить класс' }).click()
    assert.equal(await slider.inputValue(), '8')
    await slider.evaluate((n) => {
      window.gradeNode = n
    })
    await p.getByRole('radio', { name: /Не учусь в школе/ }).check()
    await p.getByRole('radio', { name: /^Учусь в школе/ }).check()
    assert.ok(await slider.evaluate((n) => window.gradeNode === n))
    assert.equal(await slider.inputValue(), '8')

    let scroll = null
    if (cdp) {
      await p.setViewportSize({ width: 393, height: 390 })
      await slider.evaluate((n) => n.scrollIntoView({ block: 'center', behavior: 'instant' }))
      const position = await point(slider, 0.3)
      const before = await p.evaluate(() => ({
        y: scrollY,
        max: document.documentElement.scrollHeight - innerHeight,
      }))
      const travel = before.y > 65 ? 75 : -75
      await touch(cdp, 'touchStart', position.x, position.y)
      for (let i = 1; i <= 9; i++) await touch(cdp, 'touchMove', position.x, position.y + (i * travel) / 9)
      await touch(cdp, 'touchEnd')
      await p.waitForFunction((y) => Math.abs(scrollY - y) > 10, before.y)
      assert.equal(await slider.inputValue(), '8', 'Vertical scroll changed grade')
      scroll = Math.abs(Math.round((await p.evaluate(() => scrollY)) - before.y))
      await p.setViewportSize({ width: 393, height: 620 })
    }
    await next.click()
    assert.match(await slider.getAttribute('aria-valuetext'), /A1/)
    await slider.scrollIntoViewIfNeeded()
    const start = await point(slider, 0),
      end = await point(slider, 1)
    await p.evaluate(() => {
      const rail = document.querySelector('.student-range-rail')
      const original = rail.getBoundingClientRect.bind(rail)
      window.rangeReads = 0
      window.originalSlider = document.querySelector('input[type=range]')
      rail.getBoundingClientRect = (...args) => {
        window.rangeReads++
        return original(...args)
      }
    })
    const physical = [0.1, 0.24, 0.39, 0.45, 0.52, 0.56]
    if (cdp) await touch(cdp, 'touchStart', start.x, start.y)
    else {
      await p.mouse.move(start.x, start.y)
      await p.mouse.down()
    }
    const drag = []
    for (const ratio of physical) {
      const x = start.x + (end.x - start.x) * ratio
      if (cdp) await touch(cdp, 'touchMove', x, start.y)
      else await p.mouse.move(x, start.y)
      const reading = await p.evaluate(() => {
        const n = document.querySelector('input[type=range]'),
          rail = document.querySelector('.student-range-rail'),
          carrier = document.querySelector('.student-range-carriage')
        return {
          position: new DOMMatrixReadOnly(getComputedStyle(carrier).transform).m41,
          continuous: rail.hasAttribute('data-tracking'),
          transition: parseFloat(getComputedStyle(carrier).transitionDuration),
          same: n === window.originalSlider,
          semantic: Number(n.value),
        }
      })
      const expected = x - start.x
      assert.ok(
        reading.continuous &&
          reading.same &&
          reading.transition === 0 &&
          Math.abs(reading.position - expected) < 2,
        JSON.stringify({ ratio, expected, reading })
      )
      drag.push(Math.abs(reading.position - expected))
    }
    assert.equal(await p.evaluate(() => window.rangeReads), 1, 'A live drag should read its geometry once')
    if (cdp) await touch(cdp, 'touchEnd')
    else await p.mouse.up()
    await settled(p)
    assert.equal(await slider.inputValue(), '4')
    assert.match(await slider.getAttribute('aria-valuetext'), /B2/)
    assert.equal(await p.locator('.student-range-value strong').innerText(), 'B2')
    if (cdp) {
      const mid = await point(slider, 0.6),
        low = await point(slider, 0.15)
      await touch(cdp, 'touchStart', mid.x, mid.y)
      await touch(cdp, 'touchMove', low.x, low.y)
      await touch(cdp, 'touchCancel')
      await frame(p)
      assert.equal(await slider.inputValue(), '4', 'Cancelled drag was committed')
      assert.equal(await p.locator('[data-tracking]').count(), 0)
    }
    await slider.focus()
    await slider.press('ArrowLeft')
    assert.equal(await slider.inputValue(), '3')
    assert.ok(
      await slider.evaluate(
        (n) => n.matches(':focus-visible') && parseFloat(getComputedStyle(n.parentElement).outlineWidth) >= 2
      )
    )
    await p.screenshot({ path: join(output, profile + '-level.png'), scale: 'css', animations: 'disabled' })
    if (cdp) {
      await p.emulateMedia({ forcedColors: 'active' })
      assert.equal(await slider.evaluate((n) => getComputedStyle(n).opacity), '1')
      assert.equal(
        await p.locator('.student-range-paint').evaluate((n) => getComputedStyle(n).display),
        'none'
      )
      await slider.press('ArrowRight')
      await slider.press('ArrowLeft')
      assert.equal(await slider.inputValue(), '3')
      await p.emulateMedia({ forcedColors: 'none' })
    }
    await next.click()
    await p.getByRole('button', { name: 'Готово' }).click()
    await p.waitForURL(/home/)
    const submitted = data.requests.find((r) => r.action === 'onboarding')
    assert.deepEqual([submitted.age, submitted.schoolGrade, submitted.level], [age, 8, 'B1'])

    await p.goto(origin + '/#/training')
    const length = p.locator('.sl-length')
    await length.getByRole('button', { name: '15' }).click()
    assert.equal(await length.getByRole('button', { name: '15' }).getAttribute('aria-pressed'), 'true')
    const segmentDuration = await length.evaluate((n) =>
      parseFloat(getComputedStyle(n, '::before').transitionDuration)
    )
    assert.equal(segmentDuration > 0, reducedMotion !== 'reduce')
    await length.getByRole('button', { name: '5', exact: true }).focus()
    await p.keyboard.press('Space')
    assert.equal(
      await length.getByRole('button', { name: '5', exact: true }).getAttribute('aria-pressed'),
      'true'
    )
    await p.locator('.sl-start').click()
    await p.waitForURL(/length=5/)
    await p.goto(origin + '/#/settings')
    await p.getByRole('button', { name: 'Звук и голоса' }).click()
    const audio = p.getByRole('switch')
    const release = data.hold()
    await audio.check()
    assert.ok(await audio.isChecked())
    assert.equal(await audio.isDisabled(), false)
    await audio.uncheck()
    assert.equal(await audio.isChecked(), false)
    release()
    await p.getByRole('status').filter({ hasText: 'Сохранено' }).waitFor()
    assert.deepEqual(
      data.requests.filter((r) => r.action === 'profile').map((r) => r.sound),
      [true, false]
    )
    const voiceList = p.locator('.pref-choices'),
      sampleButton = p.getByRole('button', { name: 'Послушать пример', exact: true })
    assert.deepEqual(
      await voiceList.locator('button').allTextContents(),
      voiceRows.map((row) => row[1])
    )
    const previewKeys = []
    for (const [i, [voice, label]] of voiceRows.entries()) {
      const accent = sampleAccents[i]
      const waiting = i === 1 ? data.hold() : null
      await voiceList.getByRole('button', { name: label }).click()
      await p.locator('.pref-accent select').selectOption(accent)
      await sampleButton.click()
      const expected = waveFor(voice, accent)
      await p.waitForFunction(
        (src) =>
          window.samplePlayers.some(
            (n) => n.src === src && !n.paused && n.readyState >= 2 && n.duration > 0.5
          ),
        expected
      )
      const sent = data.requests.filter((r) => r.action === 'speech').at(-1)
      assert.deepEqual(sent.voiceSample, { voice, accent })
      previewKeys.push(voice + '/' + accent)
      if (waiting) waiting()
      if (i === 2) {
        await voiceList.getByRole('button', { name: voiceRows[3][1] }).click()
        await p.waitForFunction(
          (src) => window.samplePlayers.filter((n) => n.src === src).every((n) => n.paused),
          expected
        )
      } else await p.getByRole('button', { name: 'Остановить образец', exact: true }).click()
      await sampleButton.waitFor()
    }
    await p.screenshot({ path: join(output, profile + '-voices.png'), scale: 'css', animations: 'disabled' })
    data.failSample()
    await sampleButton.click()
    await p.getByRole('alert').waitFor()
    assert.equal(await p.evaluate(() => window.deviceVoiceAttempts), 0)
    await p.goto(origin + '/#/reminders')
    const reminder = p.getByRole('switch')
    const rollback = data.hold(true)
    await reminder.check()
    assert.ok(await reminder.isChecked())
    rollback()
    await p.getByRole('alert').waitFor()
    assert.equal(await reminder.isChecked(), false)
    await reminder.focus()
    await p.keyboard.press('Space')
    await p.getByRole('status').filter({ hasText: 'Сохранено' }).waitFor()
    assert.ok(await reminder.isChecked())
    const acrossNavigation = data.hold()
    await reminder.uncheck()
    await p.evaluate(() => {
      location.hash = '#/settings'
    })
    await p.getByRole('button', { name: 'Звук и голоса' }).waitFor()
    await p.evaluate(() => {
      location.hash = '#/reminders'
    })
    await reminder.waitFor()
    assert.equal(await reminder.isChecked(), false, 'A pending preference survived the settings route change')
    await reminder.check()
    acrossNavigation()
    await p.getByRole('status').filter({ hasText: 'Сохранено' }).waitFor()
    assert.ok(await reminder.isChecked())
    if (reducedMotion === 'reduce') {
      await p.goto(origin + '/#/settings')
      await p.getByRole('button', { name: 'Язык интерфейса' }).click()
      await p.getByRole('button', { name: 'English' }).click()
      await p.waitForFunction(() => document.documentElement.lang === 'en')
      await p.goto(origin + '/#/settings')
      await p.getByRole('button', { name: 'Sound and voices' }).click()
      assert.deepEqual(
        await p.locator('.pref-choices button').allTextContents(),
        voiceRows.map((row) => row[2])
      )
      await p.screenshot({
        path: join(output, profile + '-voices-en.png'),
        scale: 'css',
        animations: 'disabled',
      })
    }
    assert.deepEqual(errors, [])
    return {
      profile,
      engine: engine.name(),
      reducedMotion,
      theme: reducedMotion === 'reduce' ? 'dark' : 'light',
      discrete: motion,
      dragSamples: drag.length,
      maxTrackingErrorPx: +Math.max(...drag).toFixed(2),
      railMeasurementsPerDrag: 1,
      verticalScrollPx: scroll,
      segmentDurationSeconds: segmentDuration,
      saved: { age, grade: 8, level: 'B1' },
      queuedSound: [true, false],
      previewKeys,
      decodedServiceRecordings: previewKeys.filter((key) => recordings.has(key)),
      englishLabels: reducedMotion === 'reduce',
      strictPreview: true,
      rollback: true,
    }
  } finally {
    await browser.close()
  }
}
const reports = []
for (const [prefix, engine, device] of [
  ['chrome', chromium, 'Pixel 7'],
  ['webkit', webkit, 'iPhone 13'],
]) {
  for (const motion of ['no-preference', 'reduce']) {
    const id = prefix + '-' + (motion === 'reduce' ? 'reduced' : 'motion')
    if (process.env.CONTROL_PROFILE && process.env.CONTROL_PROFILE !== id) continue
    reports.push(await run(id, engine, device, motion))
    await writeFile(join(output, id + '.json'), JSON.stringify(reports.at(-1), null, 2))
    console.log(JSON.stringify(reports.at(-1)))
  }
}
if (!process.env.CONTROL_PROFILE)
  await writeFile(join(output, 'measurements.json'), JSON.stringify(reports, null, 2))
