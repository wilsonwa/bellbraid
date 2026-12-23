// What actually reaches the speakers, watched at the Web Audio API rather than in app state.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { launch, state, METHOD_INDEX } from './helpers.js';
import { METHODS, makeCourse } from '../../src/engine/index.js';

let app;
before(async () => { app = await launch(); });
after(async () => { await app.close(); });

/** Record every buffer source started or stopped. `slowResume` holds the context back. */
function instrument({ slowResume }) {
  const log = (window.__audio = []);
  const proto = AudioBufferSourceNode.prototype;
  const { start, stop } = proto;
  proto.start = function (when = 0, ...rest) {
    this.record = { when, at: this.context.currentTime, buffer: this.buffer, stops: [] };
    log.push(this.record);
    return start.call(this, when, ...rest);
  };
  proto.stop = function (when) {
    this.record?.stops.push({ when: when ?? this.context.currentTime, at: this.context.currentTime });
    return stop.call(this, when);
  };
  const Real = window.AudioContext;
  window.AudioContext = class extends Real {
    constructor() {
      super();
      window.__context = this;
      if (slowResume) {
        this.held = true;
        super.suspend();
      }
    }
    get state() { return this.held ? 'suspended' : super.state; }
    resume() {
      if (!this.held) return super.resume();
      return new Promise((done) => setTimeout(() => {
        this.held = false;
        super.resume().then(done);
      }, slowResume));
    }
  };
}

async function openInstrumented(slowResume = 0) {
  const opened = await app.open();
  await opened.page.addInitScript(instrument, { slowResume });
  await opened.page.reload();
  await opened.page.waitForFunction(() => window.__bellbraid);
  return opened;
}

/**
 * The strikes that are really heard: started and not stopped before their time, in time
 * order, each named by the pitch found in its audio data.
 */
const heard = (page, stage) => page.evaluate(async (stage) => {
  const { strikeHz } = await import('/src/constants.js');
  const bellOf = new Map();
  const power = (data, rate, hz) => {
    const k = 2 * Math.cos((2 * Math.PI * hz) / rate);
    let a = 0;
    let b = 0;
    for (let i = 0; i < rate / 4; i++) [a, b] = [data[i] + k * a - b, a];
    return a * a + b * b - k * a * b;
  };
  const identify = (buffer) => {
    if (!bellOf.has(buffer)) {
      const data = buffer.getChannelData(0);
      const scores = Array.from({ length: stage }, (_, i) => power(data, buffer.sampleRate, 2 * strikeHz(i + 1, stage)));
      bellOf.set(buffer, scores.indexOf(Math.max(...scores)) + 1);
    }
    return bellOf.get(buffer);
  };
  return window.__audio
    .filter((r) => r.stops.every((s) => s.when > r.when + 0.005))
    .sort((a, b) => a.when - b.when)
    .map((r) => ({ bell: identify(r.buffer), when: r.when }));
}, stage);

const course = (name) => {
  const method = METHODS.find((m) => m.name === name);
  return { stage: method.stage, bells: makeCourse(method.lead, method.stage).rows.flat() };
};
const ended = (page) => page.waitForFunction(() => window.__bellbraid.state.phase === 'ended', null, { timeout: 40000 });
const busy = (page, ms) => page.evaluate((ms) => { const end = performance.now() + ms; while (performance.now() < end); }, ms);

function assertExactly(sounded, expected) {
  assert.deepEqual(sounded.map((s) => s.bell), expected, 'every strike once, in order');
  for (let i = 1; i < sounded.length; i++) {
    assert.ok(sounded[i].when - sounded[i - 1].when > 0.14, `strikes ${i - 1} and ${i} are bunched`);
  }
}

test('across pauses and speed changes each strike sounds exactly once', async () => {
  const { page, context, problems } = await openInstrumented();
  await page.selectOption('#method', '1'); // Plain Hunt on Four
  const { stage, bells } = course('Plain Hunt on Four');
  await page.click('#ring');
  for (const speed of ['1.6', '0.7', '1.2']) {
    await page.waitForTimeout(700);
    await page.fill('#speed', speed);
    await page.waitForTimeout(600);
    await page.click('#ring'); // pause
    await page.waitForTimeout(300);
    await page.click('#ring'); // resume
  }
  await ended(page);
  assertExactly(await heard(page, stage), bells);
  const cancelled = await page.evaluate(() => window.__audio.filter((r) => r.stops.some((s) => s.when <= r.when)).length);
  assert.ok(cancelled >= 3, `only ${cancelled} scheduled strikes were cancelled`);
  assert.deepEqual(problems, []);
  await context.close();
});

test('changing method stops every voice of the old one', async () => {
  const { page, context } = await openInstrumented();
  await page.selectOption('#method', METHOD_INDEX['Plain Bob Minimus']);
  await page.click('#ring');
  await page.waitForFunction(() => window.__audio.length >= 8);
  await page.selectOption('#method', METHOD_INDEX['Plain Hunt on Three']);
  const left = await page.evaluate(() => {
    const now = window.__context.currentTime;
    // A bell lasts five seconds, so all of these were still live at the change.
    return window.__audio.filter((r) => !r.stops.some((s) => s.when <= Math.max(r.when, now + 0.1))).length;
  });
  assert.equal(left, 0);
  const old = await page.evaluate(() => window.__audio.length);
  await page.click('#ring');
  await ended(page);
  const { stage, bells } = course('Plain Hunt on Three');
  await page.evaluate((n) => window.__audio.splice(0, n), old);
  assertExactly(await heard(page, stage), bells);
  await context.close();
});

test('a busy page does not drop strikes', async () => {
  const { page, context } = await openInstrumented();
  await page.fill('#speed', '1.8');
  await page.click('#ring');
  await page.waitForFunction(() => window.__audio.length > 0);
  for (let i = 0; i < 8; i++) {
    await busy(page, 330);
    await page.waitForTimeout(60);
  }
  await ended(page);
  const { stage, bells } = course('Plain Hunt on Three');
  assertExactly(await heard(page, stage), bells);
  await context.close();
});

test('sound that arrives late joins in on time', async () => {
  const { page, context, problems } = await openInstrumented(1500);
  await page.selectOption('#method', METHOD_INDEX['Plain Bob Minimus']);
  await page.waitForTimeout(3000); // let the page clock run well ahead of the audio clock
  await page.click('#ring');
  await page.waitForFunction(() => window.__audio.length >= 4, null, { timeout: 6000 });
  const starts = await page.evaluate(() => window.__audio.map((r) => r.when - r.at));
  assert.ok(starts.every((lead) => lead >= -0.05 && lead <= 0.5), `strikes scheduled ${starts} s ahead`);
  assert.equal(await page.locator('#audio-note').isVisible(), false);
  await context.close();
  assert.deepEqual(problems, []);
});

test('losing sound mid-ring keeps the ribbons moving, and it can come back', async () => {
  const { page, context } = await openInstrumented();
  await page.selectOption('#method', METHOD_INDEX['Cambridge Surprise Minor']);
  await page.click('#ring');
  await page.waitForFunction(() => window.__audio.length >= 4);
  await page.evaluate(() => window.__context.suspend());
  await page.locator('#audio-note').waitFor({ state: 'visible' });
  const beat = (await state(page)).beat;
  await page.waitForTimeout(900);
  assert.ok((await state(page)).beat > beat + 2, 'the picture keeps going');
  await page.evaluate(() => window.__context.resume());
  await page.locator('#audio-note').waitFor({ state: 'hidden' });
  const before = await page.evaluate(() => window.__audio.length);
  await page.waitForFunction((n) => window.__audio.length > n + 3, before);
  const leads = await page.evaluate((n) => window.__audio.slice(n).map((r) => r.when - r.at), before);
  assert.ok(leads.every((lead) => lead >= -0.05 && lead <= 0.5));
  await context.close();
});

test('a second press while audio is still starting is not swallowed', async () => {
  const { page, context } = await openInstrumented(1500);
  await page.click('#ring');
  assert.equal(await page.locator('#ring').innerText(), 'Pause');
  await page.click('#ring');
  assert.equal(await page.locator('#ring').innerText(), 'Ring');
  await page.waitForTimeout(1000);
  assert.equal((await state(page)).phase, 'idle');
  await context.close();
});

test('the rule is told to screen readers', async () => {
  const { page, context } = await app.open();
  const title = () => page.locator('#ribbon-title').textContent();
  assert.match(await title(), /Woven: over and under/);
  await page.check('input[value=layered]');
  assert.match(await title(), /Layered: lower number/);
  assert.match(await page.locator('#announce').textContent(), /^Layered.*come apart/);
  assert.equal(await page.locator('#speed').getAttribute('aria-valuetext'), '1 times normal speed');
  await context.close();
});
