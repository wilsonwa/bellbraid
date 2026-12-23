import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { launch, state, METHOD_INDEX } from './helpers.js';
import { METHODS, makeCourse, signCrossings } from '../../src/engine/index.js';

let app;
before(async () => { app = await launch(); });
after(async () => { await app.close(); });

/**
 * Looks at the screen: for every crossing in view, the pixel just off its centre must be
 * the colour of the ribbon the engine says is on top.
 */
async function checkPixels(page, methodName, rule) {
  const method = METHODS.find((m) => m.name === methodName);
  const signed = signCrossings(makeCourse(method.lead, method.stage), rule);
  const g = await page.evaluate(() => window.__bellbraid.geometry());
  const box = await page.locator('#ribbon').boundingBox();
  const colours = await page.evaluate((n) => Array.from({ length: n }, (_, i) => {
    const hex = getComputedStyle(document.documentElement).getPropertyValue(`--b${i + 1}`).trim();
    return [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16));
  }), method.stage);
  const points = [];
  for (const c of signed) {
    const x = (g.x[c.position - 1] + g.x[c.position]) / 2;
    const y = g.y0 + (c.change + 0.5) * g.step - g.camera;
    if (y < 14 || y > g.height - 14) continue;
    const dx = g.x[c.position] - g.x[c.position - 1];
    const over = c.sign > 0 ? c.left : c.right;
    const under = c.sign > 0 ? c.right : c.left;
    // Tangent of the over ribbon at its midpoint, then a step sideways past the sheen.
    const tx = 1.5 * (c.sign > 0 ? dx : -dx);
    const ty = 0.75 * g.step;
    const off = g.ribbon * 0.27;
    const length = Math.hypot(tx, ty);
    points.push({ x: box.x + x - (ty / length) * off, y: box.y + y + (tx / length) * off, over, under });
  }
  const shot = (await page.screenshot()).toString('base64');
  const seen = await page.evaluate(async ({ shot, points }) => {
    const image = new Image();
    image.src = `data:image/png;base64,${shot}`;
    await image.decode();
    const canvas = document.createElement('canvas');
    canvas.width = image.width;
    canvas.height = image.height;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(image, 0, 0);
    return points.map((p) => [...ctx.getImageData(Math.round(p.x), Math.round(p.y), 1, 1).data].slice(0, 3));
  }, { shot, points });
  const distance = (a, b) => Math.hypot(...a.map((v, i) => v - b[i]));
  seen.forEach((pixel, i) => {
    const nearest = colours.map((c, j) => [distance(pixel, c), j + 1]).sort((a, b) => a[0] - b[0])[0];
    assert.equal(nearest[1], points[i].over, `${methodName} ${rule}: crossing ${i} shows ${pixel}`);
    assert.ok(nearest[0] < 30, `${methodName} ${rule}: crossing ${i} colour is off (${pixel})`);
  });
  return points.length;
}

const settle = (page) => page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));

test('loads cleanly: no console errors, no outside requests, silent until asked', async () => {
  const { page, problems, external, context } = await app.open();
  const s = await state(page);
  assert.equal(s.method, 'Plain Hunt on Three');
  assert.equal(s.rule, 'woven');
  assert.equal(s.phase, 'idle');
  assert.equal(s.audio, 'none');
  assert.match(await page.locator('#intro').innerText(), /hair plait/);
  assert.deepEqual(problems, []);
  assert.deepEqual(external, []);
  await context.close();
});

test('drawn over and under match the engine, on screen', async () => {
  const { page, context, problems } = await app.open();
  for (const name of ['Plain Hunt on Three', 'Plain Bob Minimus', 'Cambridge Surprise Minor']) {
    await page.selectOption('#method', METHOD_INDEX[name]);
    for (const rule of ['woven', 'layered']) {
      await page.check(`input[value=${rule}]`);
      await settle(page);
      assert.ok((await checkPixels(page, name, rule)) >= 6);
      // The DOM agrees for every crossing, including those scrolled out of view.
      const method = METHODS.find((m) => m.name === name);
      const expected = signCrossings(makeCourse(method.lead, method.stage), rule)
        .map((c) => `${c.change}:${c.position}:${c.sign > 0 ? c.left : c.right}`);
      const drawn = await page.$$eval('#braid .crossing', (els) => els.map((e) => {
        const top = [...e.querySelectorAll('.ribbon')].at(-1).getAttribute('class').match(/b(\d)/)[1];
        if (top !== e.dataset.over) return 'wrong paint order';
        return `${e.dataset.change}:${e.dataset.position}:${e.dataset.over}`;
      }));
      assert.deepEqual(drawn, expected);
    }
  }
  assert.deepEqual(problems, []);
  await context.close();
});

test('ring, pause, resume, speed and method change leave no doubled or stuck strikes', async () => {
  const { page, context, problems } = await app.open();
  await page.selectOption('#method', METHOD_INDEX['Plain Bob Minimus']);
  await page.click('#ring');
  await page.waitForFunction(() => window.__bellbraid.state.scheduled.length >= 6);
  let s = await state(page);
  assert.equal(s.phase, 'playing');
  assert.equal(s.audio, 'running');
  await page.click('#ring');
  s = await state(page);
  assert.equal(s.phase, 'paused');
  const beat = s.beat;
  const count = s.scheduled.length;
  await page.waitForTimeout(700);
  s = await state(page);
  assert.equal(s.beat, beat, 'time stands still while paused');
  assert.equal(s.scheduled.length, count, 'nothing is scheduled while paused');

  await page.click('#ring');
  for (const speed of ['1.8', '0.5', '1.4']) {
    await page.waitForTimeout(500);
    await page.fill('#speed', speed);
  }
  await page.click('#ring');
  await page.click('#ring');
  await page.waitForTimeout(900);
  // Toggle rule mid-play: the sound carries on untouched.
  const before = (await state(page)).scheduled.length;
  await page.check('input[value=layered]');
  await page.waitForTimeout(600);
  s = await state(page);
  assert.equal(s.phase, 'playing');
  assert.ok(s.scheduled.length > before);
  // A strike may be re-scheduled only if it had been cancelled before it sounded,
  // so for each strike the times kept are strictly the last one; check spacing.
  const last = new Map(s.scheduled);
  const times = [...last.entries()].sort((a, b) => a[0] - b[0]);
  for (let i = 1; i < times.length; i++) {
    assert.ok(times[i][0] === times[i - 1][0] + 1, 'no strike skipped');
    assert.ok(times[i][1] - times[i - 1][1] > 0.1, 'no two strikes bunched together');
  }

  await page.selectOption('#method', METHOD_INDEX['Plain Hunt on Three']);
  await page.waitForTimeout(400);
  s = await state(page);
  assert.equal(s.phase, 'idle');
  assert.equal(s.voices, 0, 'no bell left ringing from the old method');
  assert.equal(s.scheduled.length, 0);
  assert.deepEqual(problems, []);
  await context.close();
});

test('a course rings to the end, once, and can be rung again', async () => {
  const { page, context } = await app.open();
  await page.fill('#speed', '1.8');
  await page.click('#ring');
  await page.waitForFunction(() => window.__bellbraid.state.phase === 'ended', null, { timeout: 15000 });
  const s = await state(page);
  assert.equal(s.scheduled.length, s.strikes);
  assert.equal(new Set(s.scheduled.map((x) => x[0])).size, s.strikes);
  assert.equal(await page.locator('#ring').innerText(), 'Ring again');
  await page.click('#ring');
  assert.equal((await state(page)).phase, 'playing');
  await context.close();
});

test('pull it apart: layered comes apart, woven stays tangled', async () => {
  const { page, context, problems } = await app.open();
  await page.click('#ring');
  await page.waitForFunction(() => window.__bellbraid.state.scheduled.length > 0);
  await page.click('#pull');
  await page.waitForFunction(() => window.__bellbraid.state.pull === 1);
  let s = await state(page);
  assert.equal(s.phase, 'paused');
  assert.match(await page.locator('#verdict').innerText(), /^Tangled\..*Borromean/);
  assert.ok((await page.locator('#braid .crossing').count()) === 6, 'the weave keeps its crossings');

  await page.check('input[value=layered]');
  await page.waitForFunction(() => window.__bellbraid.state.pull === 1);
  await settle(page);
  assert.match(await page.locator('#verdict').innerText(), /^Comes apart\./);
  // Every ribbon is now a straight upright line at its own position.
  const xs = await page.$$eval('#braid path.ribbon', (paths) => paths
    .filter((p) => p.getAttribute('d').includes('C'))
    .map((p) => { const box = p.getBBox(); return [box.width, box.x]; }));
  const g = await page.evaluate(() => window.__bellbraid.geometry());
  assert.equal(xs.length, 3);
  assert.ok(xs.every(([w]) => w < 0.5));
  assert.deepEqual(xs.map(([, x]) => Math.round(x)).sort((a, b) => a - b), g.x.map(Math.round));

  await page.click('#pull');
  await settle(page);
  assert.equal((await state(page)).pulled, false);
  assert.equal(await page.locator('#verdict').innerText(), '');
  assert.equal(await page.locator('#braid .crossing').count(), 6);
  assert.deepEqual(problems, []);
  await context.close();
});

test('everything works from the keyboard', async () => {
  const { page, context } = await app.open();
  const focused = () => page.evaluate(() => {
    const el = document.activeElement;
    return el.id || (el.name === 'rule' ? `rule-${el.value}` : el.tagName.toLowerCase());
  });
  const tabTo = async (target) => {
    for (let i = 0; i < 20; i++) {
      if ((await focused()) === target) return;
      await page.keyboard.press('Tab');
    }
    assert.fail(`could not Tab to ${target}`);
  };
  await tabTo('ring');
  const outline = await page.evaluate(() => getComputedStyle(document.activeElement).outlineStyle);
  assert.equal(outline, 'solid');
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => window.__bellbraid.state.phase === 'playing');
  await page.keyboard.press('Space');
  assert.equal((await state(page)).phase, 'paused');
  await tabTo('pull');
  await page.keyboard.press('Enter');
  await tabTo('rule-woven');
  await page.keyboard.press('ArrowRight');
  assert.equal((await state(page)).rule, 'layered');
  await tabTo('method');
  await page.keyboard.press('ArrowDown');
  assert.equal((await state(page)).method, 'Plain Hunt on Four');
  await tabTo('highlight');
  await page.keyboard.press('ArrowDown');
  assert.equal((await state(page)).highlight, 1);
  await tabTo('speed');
  await page.keyboard.press('ArrowRight');
  assert.equal((await state(page)).speed, 1.1);
  await tabTo('volume');
  await tabTo('summary');
  await context.close();
});

test('fits a 360 px screen without sideways scrolling', async () => {
  const { page, context, problems } = await app.open({ viewport: { width: 360, height: 740 }, hasTouch: true, isMobile: true });
  const overflow = () => page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  for (const index of ['0', '7']) {
    await page.selectOption('#method', index);
    await page.click('summary');
    await settle(page);
    assert.ok((await overflow()) <= 0);
    // Ribbons and row numbers stay inside the drawing.
    const spill = await page.evaluate(() => {
      const box = document.getElementById('ribbon').getBoundingClientRect();
      return [...document.querySelectorAll('#braid .badge, #labels text')]
        .filter((e) => { const r = e.getBoundingClientRect(); return r.left < box.left || r.right > box.right; }).length;
    });
    assert.equal(spill, 0);
  }
  await page.click('#pull');
  await settle(page);
  assert.ok((await overflow()) <= 0);
  // The answer is readable without scrolling.
  await page.evaluate(() => scrollTo(0, 0));
  const verdict = await page.locator('#verdict').boundingBox();
  assert.ok(verdict.height > 20 && verdict.y + verdict.height <= 740);
  assert.deepEqual(problems, []);
  await context.close();
});

test('without Web Audio the ribbons still run', async () => {
  const { page, context, problems, origin } = await app.open();
  await page.addInitScript(() => { delete window.AudioContext; delete window.webkitAudioContext; });
  await page.reload();
  await page.waitForFunction(() => window.__bellbraid);
  await page.click('#ring');
  await page.waitForFunction(() => window.__bellbraid.state.beat > 2);
  assert.equal((await state(page)).phase, 'playing');
  assert.ok(await page.locator('#audio-note').isVisible());
  assert.deepEqual(problems, []);
  await context.close();
});

test('reduced motion jumps straight to the answer', async () => {
  const { page, context } = await app.open({ reducedMotion: 'reduce' });
  await page.click('#pull');
  await settle(page);
  assert.equal((await state(page)).pull, 1);
  await context.close();
});

test('offline render of every method at top speed and full volume does not clip', async () => {
  const { page, context } = await app.open();
  const result = await page.evaluate(async () => {
    const { Bells } = await import('/src/audio.js');
    const { METHODS, makeCourse } = await import('/src/engine/index.js');
    const { strikeList } = await import('/src/timing.js');
    let peak = 0;
    let quietest = 1;
    for (const method of METHODS) {
      const strikes = strikeList(makeCourse(method.lead, method.stage).rows);
      const interval = 0.30 / 1.8;
      const seconds = strikes.at(-1).beat * interval + 5;
      const offline = new OfflineAudioContext(1, Math.ceil(44100 * seconds), 44100);
      const bells = new Bells(offline, 1);
      for (const s of strikes) bells.strike(s.bell, method.stage, s.beat * interval);
      const data = (await offline.startRendering()).getChannelData(0);
      let sum = 0;
      for (const v of data) { peak = Math.max(peak, Math.abs(v)); sum += v * v; }
      quietest = Math.min(quietest, Math.sqrt(sum / data.length));
    }
    return { peak, quietest };
  });
  console.log(`# offline render: peak ${result.peak.toFixed(3)}, lowest rms ${result.quietest.toFixed(3)}`);
  assert.ok(result.peak < 0.98, `peak ${result.peak}`);
  assert.ok(result.quietest > 0.05, `rms ${result.quietest}`);
  await context.close();
});
