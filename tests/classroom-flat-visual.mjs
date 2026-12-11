// Before/after screenshots of the same fixture in full application builds. Calls never leave the browser.
import {installedContext} from './installed-phone.mjs';
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { chromium, webkit, devices } from 'playwright';
const base = new URL(process.argv[2] || 'http://127.0.0.1:4217').origin,
  stage = process.argv[3] || 'after';
const out = resolve(process.argv[4] || 'test-results/classroom-flat', stage);
await mkdir(out, { recursive: true });
const cls = { id: 'group', name: 'Английский B1', code: 'EXAMPLE', count: 3 },
  pupil = {
    id: 'anna',
    name: 'Анна Волкова',
    username: 'anna',
    level: 'A2',
    started: 2,
    assigned: 3,
    completed: 2,
    average: 85,
  };
const item = {
  id: 'question',
  type: 'choice',
  prompt: 'Which train stops at Bath?',
  options: ['The local train', 'The express train', 'Both trains'],
  answer: 'The local train',
  explanation: 'The express train only stops in larger cities.',
};
const lesson = {
  id: 'draft',
  title: 'At the railway station',
  level: 'B1',
  topic: 'Buying a train ticket',
  skill: 'reading',
  version: 1,
  items: [item],
  variants: { support: { title: 'Практика с опорой', level: 'A2', items: [item] } },
  blocks: [],
  source: 'The local train stops at Bath.',
};
const assignment = {
  id: 'task',
  title: 'At the railway station',
  level: 'B1',
  started: 2,
  assigned: 3,
  completed: 2,
  average: 85,
};
const submissions = [
  {
    id: 'one',
    studentId: pupil.id,
    studentName: pupil.name,
    title: lesson.title,
    score: 85,
    classId: cls.id,
    assignmentId: assignment.id,
    submittedAt: '2026-12-10',
  },
];
const recent = [
  { ...lesson, updatedAt: '2026-12-10' },
  { ...lesson, id: 'tea', title: 'Afternoon tea', updatedAt: '2026-12-09' },
];
function fixture(action, theme) {
  switch (action) {
    case 'state':
      return {
        user: {
          id: 'qa-design',
          name: 'Мария',
          username: 'maria',
          role: 'teacher',
          age: 30,
          level: 'B1',
          goal: 1,
          sound: false,
        },
        preferences: { theme, language: 'ru' },
        stats: {
          today: '2026-12-10',
          total: 3,
          days: [],
          completedToday: 0,
          streak: 1,
          xp: 30,
          skillRatings: {},
        },
        word: { id: 'train', term: 'train', meaning: 'поезд' },
        classes: [cls],
        assignments: [assignment],
        dictionary: [],
        favorites: [],
        recentLessons: recent,
        recentSubmissions: submissions,
      };
    case 'lesson.get':
      return { lesson };
    case 'lesson.source':
      return { sourceId: 'fixture-source' };
    case 'ai.extract':
      return {
        blocks: [
          { title: 'Train times', text: 'Meet me at the station.', box: { x: 0.1, y: 0.1, w: 0.8, h: 0.5 } },
        ],
      };
    case 'class.get':
      return { class: cls, students: [pupil], assignments: [assignment] };
    case 'class.members':
      return { students: [pupil] };
    case 'class.subgroups':
      return { subgroups: [] };
    case 'class.recent':
      return { recentLessons: recent, recentSubmissions: submissions };
    case 'report.class':
      return {
        filters: { assignments: [assignment], students: [pupil] },
        totals: {
          assigned: 3,
          started: 2,
          completed: 2,
          attempts: 3,
          average: 85,
          averageSeconds: 83,
          studentsStarted: 2,
          studentsCompleted: 2,
          distribution: [],
        },
        students: [pupil],
        assignments: [assignment],
        history: [],
        errors: [],
        exercises: [],
        patterns: { skills: [], topics: [] },
        trends: [],
      };
    default:
      return { ok: true };
  }
}
const profiles = [
  ['desktop-light', chromium, { viewport: { width: 1250, height: 840 } }, 'light'],
  ['phone-light', webkit, { ...devices['iPhone 15'], viewport: { width: 393, height: 852 } }, 'light'],
  ['desktop-dark', chromium, { viewport: { width: 1250, height: 840 } }, 'dark'],
  ['phone-dark', webkit, { ...devices['iPhone 15'], viewport: { width: 393, height: 852 } }, 'dark'],
];
const metrics = [];
for (const [profile, engine, settings, theme] of profiles.filter(
  (row) => !process.env.SPEECHY_VISUAL_PROFILE || row[0] === process.env.SPEECHY_VISUAL_PROFILE
)) {
  const browser = await engine.launch(engine === chromium ? { channel: 'chrome' } : {});
  try {
    const ctx = await installedContext(browser,{ ...settings, locale: 'ru-RU', serviceWorkers: 'block' }),
      p = await ctx.newPage();
    p.setDefaultTimeout(7500);
    const errors = [];
    p.on('pageerror', (e) => errors.push(String(e)));
    await p.route('**/api/speechy', (r) =>
      r.fulfill({ json: fixture(r.request().postDataJSON().action, theme) })
    );
    let visit = 0;
    async function open(hash, target) {
      await p.goto(base + '/?visual=' + ++visit + '#/' + hash);
      await p.locator(target).first().waitFor();
      await p.waitForFunction(() => !document.querySelector('[data-route-phase]'));
      await p.evaluate(() => document.fonts.ready);
    }
    async function capture(name, selectors, scroll) {
      if (scroll)
        await p
          .locator(scroll)
          .first()
          .evaluate((n) => n.scrollIntoView({ block: 'start', behavior: 'instant' }));
      await p.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
      const measures = await p.evaluate((selectors) => {
        const visiblyOutlined = (n) => {
          const s = getComputedStyle(n);
          return ['Top', 'Right', 'Bottom', 'Left'].some(
            (k) =>
              parseFloat(s['border' + k + 'Width']) > 0 &&
              s['border' + k + 'Style'] !== 'none' &&
              !['transparent', 'rgba(0, 0, 0, 0)'].includes(s['border' + k + 'Color'])
          );
        };
        const filled = (n) => {
          const color = getComputedStyle(n).backgroundColor;
          return color !== 'rgba(0, 0, 0, 0)' && color !== 'transparent';
        };
        const channels = (rgb) =>
            rgb
              .match(/[\d.]+/g)
              .slice(0, 3)
              .map(Number),
          lum = (a) =>
            a.reduce((acc, v, i) => {
              const s = v / 255;
              return (
                acc + [0.2126, 0.7152, 0.0722][i] * (s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4)
              );
            }, 0);
        function contrast(n) {
          let up = n;
          while (up && !filled(up)) up = up.parentElement;
          const bg = lum(up ? channels(getComputedStyle(up).backgroundColor) : [255, 255, 255]),
            fg = lum(channels(getComputedStyle(n).color));
          return +((Math.max(fg, bg) + 0.05) / (Math.min(fg, bg) + 0.05)).toFixed(2);
        }
        return {
          width: innerWidth,
          content: document.documentElement.scrollWidth,
          nodes: selectors.map((selector) => {
            const n = [...document.querySelectorAll(selector)].find((e) => e.getClientRects().length);
            return n
              ? {
                  selector,
                  outline: visiblyOutlined(n),
                  background: getComputedStyle(n).backgroundColor,
                  contrast: contrast(n),
                }
              : { selector, absent: true };
          }),
        };
      }, selectors);
      if (stage === 'after') {
        for (const probe of measures.nodes) {
          if (probe.absent) continue;
          assert.equal(probe.outline, false, name + ' retained a frame around ' + probe.selector);
          assert.ok(probe.contrast >= 4.5, name + ' contrast on ' + probe.selector + ': ' + probe.contrast);
          if (
            [
              '.cc-lesson-fields',
              '.cc-recipient',
              '.cc-adapt-panel',
              '.cc-submit-panel',
              '.cq-source',
              '.cq-review',
              '.cq-aside',
              '.hb-self',
            ].includes(probe.selector)
          )
            assert.ok(
              ['transparent', 'rgba(0, 0, 0, 0)'].includes(probe.background),
              name + ' double surface ' + probe.selector + ' ' + probe.background
            );
          if (['.cc-metric','.cr-insight'].includes(probe.selector))
            assert.ok(!['transparent','rgba(0, 0, 0, 0)'].includes(probe.background),name+' missing gray surface');
        }
      }
      assert.ok(measures.content <= measures.width, name + ' horizontal overflow');
      await p.screenshot({
        path: join(out, profile + '-' + name + '.png'),
        animations: 'disabled',
        scale: 'css',
      });
      metrics.push({ profile, name, ...measures });
    }
    await open('editor', '.tc-method-list a');
    await capture('methods', ['.tc-method-list a', '.tc-method-list h3', '.tc-method-list p']);
    if (stage === 'after' && profile.startsWith('phone')) {
      const geometry = [];
      for (const width of [393, 320]) {
        await p.setViewportSize({ width, height: 852 });
        await p.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
        const g = await p.evaluate(() => {
          const box = (s) => document.querySelector(s).getBoundingClientRect(),
            hero = box('.tc-method-hero'),
            title = box('.tc-method-hero h1'),
            owl = box('.tc-method-hero img'),
            row = box('.tc-method-list a');
          return {
            width: innerWidth,
            height: hero.height,
            titleRight: title.right,
            owlLeft: owl.left,
            alignment: Math.abs(title.y + title.height / 2 - (owl.y + owl.height / 2)),
            gap: row.top - hero.bottom,
            content: document.documentElement.scrollWidth,
          };
        });
        assert.ok(
          g.height >= 103 &&
            g.height <= 120 &&
            g.gap >= 16 &&
            g.gap <= 22 &&
            g.alignment <= 3 &&
            g.titleRight <= g.owlLeft &&
            g.content <= width,
          JSON.stringify(g)
        );
        geometry.push(g);
        if (width === 320)
          await p.screenshot({
            path: join(out, profile + '-methods-320.png'),
            animations: 'disabled',
            scale: 'css',
          });
      }
      await p.setViewportSize({ width: 393, height: 852 });
      await writeFile(join(out, profile + '-geometry.json'), JSON.stringify(geometry, null, 2));
    }
    if (process.env.SPEECHY_VISUAL_METHODS_ONLY) continue;
    if (stage === 'after' && profile.startsWith('phone')) {
      const manual = [];
      for (const reducedMotion of ['reduce', 'no-preference']) {
        await p.emulateMedia({ reducedMotion });
        await open('editor', '.tc-method-list');
        await p.locator('.tc-method-list a').filter({ hasText: 'Вручную' }).click();
        const skill = p.getByRole('combobox', { name: /Навык урока/ });
        const nextStep = p.getByRole('button', { name: 'К упражнениям', exact: true });
        await skill.waitFor();
        await p.waitForFunction(() => !document.querySelector('[data-route-phase]'));
        await p.evaluate(() => document.fonts.ready);
        for (const width of [393, 320]) {
          await p.setViewportSize({ width, height: 852 });
          await p
            .locator('.cc-lesson-meta')
            .getByRole('combobox', { name: /Уровень/ })
            .focus();
          await p.keyboard.press('Tab');
          await p.waitForFunction(
            () =>
              document.activeElement === document.querySelector('.cc-lesson-meta .cc-field:last-child select')
          );
          assert.ok(
            await skill.evaluate(
              (n) => n.matches(':focus-visible') && parseFloat(getComputedStyle(n).outlineWidth) >= 2
            )
          );
          const sizes = await p.evaluate(() => ({
            document: document.documentElement.scrollWidth,
            fields: [...document.querySelectorAll('.cc-lesson-meta .cc-form-grid > label')].map((n) => ({
              width: n.clientWidth,
              content: n.scrollWidth,
              row: n.getBoundingClientRect().top,
            })),
          }));
          assert.equal(sizes.document, width, `Manual material overflows at ${width} px (${reducedMotion})`);
          assert.ok(
            sizes.fields.every((field) => field.content <= field.width + 1),
            JSON.stringify(sizes)
          );
          if (reducedMotion === 'reduce') {
            await skill.scrollIntoViewIfNeeded();
            await p.screenshot({
              path: join(out, profile + '-manual-' + width + '.png'),
              animations: 'disabled',
              scale: 'css',
            });
          }
          await nextStep.scrollIntoViewIfNeeded();
          assert.equal(await p.evaluate(() => document.documentElement.scrollWidth), width);
          manual.push({ width, reducedMotion, ...sizes });
        }
        await nextStep.click();
        await p.locator('[data-editor-step="exercises"]').waitFor();
        await p.setViewportSize({ width: 393, height: 852 });
      }
      await writeFile(join(out, profile + '-manual-geometry.json'), JSON.stringify(manual, null, 2));
      await open('editor', '.tc-method-list');
    }
    await p.locator('.tc-method-list a').filter({ hasText: 'С нуля с ИИ' }).click();
    await p.locator('.tc-options').waitFor();
    await p.locator('[name=topic]').fill('Buying a train ticket');
    await capture('settings', [
      '.tc-generate-form',
      '.tc-options',
      '.tc-options input',
      '.tc-options .cc-field',
      '.tc-submit .cc-primary',
    ]);
    const vocabulary = p.locator('[name=vocabulary]');
    await vocabulary.fill(Array.from({ length: 21 }, (_, i) => 'word' + i).join(', '));
    await p.locator('.tc-submit button[type=submit]').click();
    const validation = p.getByRole('alert');
    await validation.waitFor();
    assert.match(await validation.innerText(), /20/);
    await vocabulary.fill('');
    await validation.waitFor({ state: 'hidden' });
    await p.locator('.cc-back').click();
    await p.locator('.tc-method-list').waitFor();
    await open('editor?id=draft&classId=group&step=publish', '.cc-submit-panel');
    await capture('publish', [
      '.cc-lesson-fields',
      '.cc-recipient',
      '.cc-adapt-panel',
      '.cc-adapt-panel h2',
      '.cc-segments [aria-pressed=true]',
    ]);
    await capture('recipients', ['.cc-recipient', '.cc-submit-panel'], '.cc-group-check');
    if (stage === 'after' && profile.startsWith('phone')) {
      const positions = [];
      for (const width of [393, 320]) {
        await p.setViewportSize({ width, height: 852 });
        const sizes = await p.locator('.cc-recipient-scopes button').evaluateAll((nodes) =>
          nodes.map((node) => {
            const { x, y, width, height } = node.getBoundingClientRect();
            return { x, y, width, height, fits: node.scrollWidth <= node.clientWidth };
          })
        );
        assert.equal(sizes.length, 3);
        assert.ok(
          sizes.every(
            (button) =>
              Math.abs(button.y - sizes[0].y) < 1 && button.width >= 44 && button.height >= 44 && button.fits
          ),
          JSON.stringify(sizes)
        );
        assert.ok(Math.max(...sizes.map((s) => s.width)) - Math.min(...sizes.map((s) => s.width)) < 1);
        positions.push({ width, sizes });
        if (width === 320)
          await p.screenshot({
            path: join(out, profile + '-recipients-320.png'),
            animations: 'disabled',
            scale: 'css',
          });
      }
      await p.setViewportSize({ width: 393, height: 852 });
      await writeFile(join(out, profile + '-recipient-geometry.json'), JSON.stringify(positions, null, 2));
    }
    await p.locator('.cc-recipient').getByRole('button', { name: 'Отдельным ученикам', exact: true }).click();
    await p.locator('.cc-member-checks input').check();
    assert.ok(await p.locator('.cc-member-checks input').isChecked());
    await open('editor?id=draft&step=preview&backStep=exercises', 'dialog[open]');
    await capture('preview', [
      'dialog[open]',
      '.cc-preview-heading',
      '.cc-option',
      '.cc-option span',
      '.cc-dialog-title h2',
    ]);
    await p.locator('dialog .cc-option input').first().check();
    assert.ok(await p.locator('dialog .cc-option input').first().isChecked());
    await p.locator('dialog .cc-dialog-title button').click();
    await p.locator('dialog[open]').waitFor({ state: 'hidden' });
    await open('editor?mode=photo&step=choose', '.cq-start');
    await capture('photo', ['.cq-source', '.cq-source button']);
    if (stage === 'after' && profile.startsWith('phone')) {
      const checks = [];
      for (const width of [393, 320]) {
        await p.setViewportSize({ width, height: 852 });
        const geometry = await p.evaluate(() => {
          const box = (s) => document.querySelector(s).getBoundingClientRect(),
            hero = box('.cq-choice-hero'),
            title = box('.cq-choice-hero h1'),
            owl = box('.cq-choice-hero img'),
            source = box('.cq-source .cc-photo-camera');
          return {
            width: innerWidth,
            height: hero.height,
            titleRight: title.right,
            owlLeft: owl.left,
            alignment: Math.abs(title.y + title.height / 2 - (owl.y + owl.height / 2)),
            gap: source.top - hero.bottom,
            content: document.documentElement.scrollWidth,
          };
        });
        assert.ok(
          geometry.height >= 103 &&
            geometry.height <= 120 &&
            geometry.gap >= 16 &&
            geometry.gap <= 22 &&
            geometry.alignment <= 3 &&
            geometry.titleRight <= geometry.owlLeft &&
            geometry.content <= width,
          JSON.stringify(geometry)
        );
        checks.push(geometry);
        if (width === 320)
          await p.screenshot({
            path: join(out, profile + '-photo-320.png'),
            animations: 'disabled',
            scale: 'css',
          });
      }
      await p.setViewportSize({ width: 393, height: 852 });
      await writeFile(join(out, profile + '-photo-geometry.json'), JSON.stringify(checks, null, 2));
    }
    await p.getByRole('button', { name: 'Вставить текст' }).click();
    await p.locator('.cq-transcript').waitFor();
    await capture('photo-review', ['.cq-review', '.cq-aside', '.cq-transcript']);
    await open('editor?mode=photo&step=choose', '.cq-start');
    const png = await p.evaluate(() => {
      const sheet = document.createElement('canvas');
      sheet.width = 300;
      sheet.height = 130;
      const drawing = sheet.getContext('2d');
      drawing.fillStyle = '#fff';
      drawing.fillRect(0, 0, sheet.width, sheet.height);
      drawing.fillStyle = '#17171b';
      drawing.font = '20px sans-serif';
      drawing.fillText('Meet me at the station.', 15, 55);
      return sheet.toDataURL('image/png').split(',')[1];
    });
    await p.getByLabel('Фото или PDF', { exact: true }).setInputFiles({
      name: 'fixture-sheet.png',
      mimeType: 'image/png',
      buffer: Buffer.from(png, 'base64'),
    });
    const extraction = p.waitForRequest(
      (req) => new URL(req.url()).pathname === '/api/speechy' && req.postDataJSON()?.action === 'ai.extract'
    );
    await p.getByRole('button', { name: 'Найти упражнения', exact: true }).click();
    const extractBody = (await extraction).postDataJSON();
    assert.match(extractBody.draftId ?? '', /^[\da-f-]{36}$/i, 'Photo OCR must identify its draft');
    assert.equal(extractBody.originalName, 'fixture-sheet.png');
    await p.getByRole('button', { name: 'Взять выбранные', exact: true }).click();
    assert.match(await p.locator('.cq-transcript').inputValue(), /Meet me at the station/);
    await p.waitForFunction(
      (draftId) =>
        Object.values(sessionStorage).some((value) => {
          try {
            const saved = JSON.parse(value);
            return (
              saved?.clientDraftId === draftId &&
              saved.blocks?.some((block) => block.sourceId === 'fixture-source')
            );
          } catch {
            return false;
          }
        }),
      extractBody.draftId
    );
    await open('reports/group', '.cc-metrics');
    await capture('reports', [
      '.cc-metrics',
      '.cc-metric',
      '.cr-metric-label',
      '.cr-insight',
    ]);
    await p.getByRole('link', { name: /Сдано работ/ }).click();
    await p.getByRole('heading', { name: 'Работы класса' }).waitFor();
    await open('home', '.tr-recent li');
    await capture(
      'recent',
      ['.tr-heading h2', '.tr-recent li', '.tr-recent li strong', '.tr-recent li small'],
      '.tr-recent'
    );
    await p.locator('.tr-recent li button').filter({ hasText: pupil.name }).click();
    await p.waitForURL(/reports/);
    await open('handbook', '.hb-intro');
    await capture('topics', [
      '.hb-row',
      '.hb-row h3',
      '.hb-row p',
      '.hb-search',
      '.hb-levels [aria-pressed=true]',
    ]);
    await p.locator('.hb-levels').getByRole('button', { name: 'A1', exact: true }).click();
    await p.locator('[data-hb-id="hb-a1-routine"]').click();
    await p.locator('.hb-reader').waitFor();
    await capture('topic', [
      '.hb-reader-heading h1',
      '.hb-outline',
      '.hb-examples',
      '.hb-primary',
      '.hb-icon-button',
    ]);
    await p.locator('.hb-answer-options button').first().click();
    await capture(
      'selfcheck',
      ['.hb-self', '.hb-answer-options button[aria-pressed=true]', '.hb-check'],
      '.hb-self'
    );
    await p.locator('.hb-check').click();
    await p.locator('.hb-response').waitFor();
    await p.locator('.hb-back').click();
    await p.locator('.hb-intro').waitFor();
    assert.equal(await p.locator('.hb-levels [aria-pressed=true]').innerText(), 'A1');
    await p.locator('.hb-search input').focus();
    await p.keyboard.press('Tab');
    const focus = await p.evaluate(() => {
      const n = document.activeElement;
      return (
        getComputedStyle(n).outlineStyle !== 'none' ||
        getComputedStyle(n.parentElement).outlineStyle !== 'none'
      );
    });
    assert.ok(focus, 'Keyboard focus not visible');
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
  }
}
if (!process.env.SPEECHY_VISUAL_METHODS_ONLY && !process.env.SPEECHY_VISUAL_PROFILE)
  await writeFile(join(out, 'measurements.json'), JSON.stringify(metrics, null, 2));
console.log('Verified', metrics.length, 'screenshots in', out);
