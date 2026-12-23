import test from 'node:test';
import assert from 'node:assert/strict';
import { launch } from './helpers.js';
import { LEVELS } from '../../src/game/levels.js';
import { parseChange } from '../../src/game/rules.js';

let app;
test.before(async () => { app = await launch(); });
test.after(() => app.close());

const PHONE = { viewport: { width: 360, height: 640 }, isMobile: true, hasTouch: true };
const level = (id) => LEVELS.find((l) => l.id === id);
const read = (page) => page.evaluate(() => window.__bellbraidPlay.state);
const message = (page) => page.locator('#msg-text').textContent();

/** Note every strike that is started and every one stopped before its time. */
function recordStrikes() {
  window.__strikes = [];
  const rates = new Map();
  const { start, stop } = AudioBufferSourceNode.prototype;
  AudioBufferSourceNode.prototype.start = function begin(when) {
    this.__entry = { when, buffer: this.buffer, cancelled: false };
    if (!rates.has(this.buffer)) {
      // The pitch of a rendered bell, from how often it crosses zero: enough to tell them apart.
      const data = this.buffer.getChannelData(0);
      let crossings = 0;
      for (let i = 1; i < this.context.sampleRate; i++) if (data[i - 1] < 0 !== data[i] < 0) crossings++;
      rates.set(this.buffer, crossings);
    }
    this.__entry.pitch = rates.get(this.buffer);
    window.__strikes.push(this.__entry);
    start.call(this, when);
  };
  AudioBufferSourceNode.prototype.stop = function end(when) {
    if (this.__entry && this.__entry.when > this.context.currentTime) this.__entry.cancelled = true;
    stop.call(this, when);
  };
}

async function open(options = {}, hash = '', init) {
  const session = await app.open(options);
  if (init) await session.context.addInitScript(init);
  await session.page.goto(`${app.origin}/play.html${hash}`);
  await session.page.waitForFunction(() => window.__bellbraidPlay);
  session.done = async () => {
    assert.deepEqual(session.problems, []);
    assert.deepEqual(session.external, []);
    await session.context.close();
  };
  return session;
}

const goTo = async (page, id) => {
  await page.evaluate((h) => { location.hash = h; }, `level=${id}`);
  await page.waitForFunction((l) => window.__bellbraidPlay.state.level === l, id);
};

/** Choose a change with taps on the gaps. */
async function tap(page, change, choose) {
  for (const { position, sign } of parseChange(change, choose)) {
    for (let i = 0; i < (sign < 0 ? 2 : 1); i++) await page.click(`[data-gap="${position}"]`);
  }
}

/** Where a bell sits once it has finished moving. */
async function bellCentre(page, bell) {
  await page.waitForFunction(() => !document.getAnimations().some((a) => a.effect.target.classList?.contains('bell')));
  const box = await page.locator(`.bell[data-bell="${bell}"]`).boundingBox();
  return { x: box.x + box.width / 2, y: box.y + box.height / 2, width: box.width };
}

/** Choose a change by dragging the ribbon that goes over across its neighbour. */
async function drag(page, change, choose) {
  for (const { position, sign } of parseChange(change, choose)) {
    const row = (await read(page)).rows.at(-1);
    const rightward = !choose || sign > 0;
    const bell = Number(row[rightward ? position - 1 : position]);
    const from = await bellCentre(page, bell);
    await page.mouse.move(from.x, from.y);
    await page.mouse.down();
    await page.mouse.move(from.x + (rightward ? 1 : -1) * from.width, from.y, { steps: 4 });
    await page.mouse.up();
  }
}

async function ring(page, change, choose, how = tap) {
  await how(page, change, choose);
  await page.click('#ring');
}

/** What is drawn on top at each crossing must be what the state says. */
async function checkDrawing(page) {
  const { drawn, state } = await page.evaluate(() => ({
    drawn: [...document.querySelectorAll('#braid .crossing')].map((g) => ({
      change: Number(g.dataset.change),
      position: Number(g.dataset.position),
      over: Number(g.dataset.over),
      // The ribbon painted last within the crossing, if anything is painted there.
      top: Number([...g.querySelectorAll('.ribbon')].at(-1)?.getAttribute('class').match(/\bb(\d)/)[1] ?? 0),
    })),
    state: window.__bellbraidPlay.state,
  }));
  const wanted = state.crossings.filter((c) => !state.gone || (c.left !== state.gone && c.right !== state.gone));
  assert.equal(drawn.length, wanted.length);
  for (const c of wanted) {
    const found = drawn.find((d) => d.change === c.change && d.position === c.position);
    assert.equal(found?.over, c.over, `change ${c.change} position ${c.position}`);
    if (found.top) assert.equal(found.top, c.over, `painted at change ${c.change}`);
  }
}

test('each page links to the other with relative addresses', async () => {
  const { page, done } = await open();
  await page.click('a[href="./"]');
  await page.waitForFunction(() => window.__bellbraid);
  await page.click('a[href="play.html"]');
  await page.waitForFunction(() => window.__bellbraidPlay);
  await done();
});

test('every level is solved through the controls from its stored answer', async () => {
  const { page, done } = await open({ reducedMotion: 'reduce' });
  await page.click('#begin');
  for (const [i, l] of LEVELS.entries()) {
    assert.equal((await read(page)).level, l.id);
    const how = ['slip-off', 'the-plait'].includes(l.id) ? drag : tap;
    for (const change of l.facts.solution) {
      assert.ok(!(await read(page)).won, l.id);
      await ring(page, change, l.choose, how);
      await checkDrawing(page);
    }
    assert.ok((await read(page)).won, l.id);
    assert.equal(await message(page), l.after);
    assert.equal((await read(page)).progress[l.id], 'fewest');
    if (i < LEVELS.length - 1) await page.click('#ring');
  }
  await page.click('#ring'); // "All levels"
  assert.equal(await page.locator('#chapters .mark', { hasText: 'fewest rows' }).count(), LEVELS.length);
  await done();
});

test('over and under are drawn as chosen, when waiting and all through a pull', async () => {
  for (const [id, changes] of [['six-loose', level('six-loose').facts.solution], ['the-plait', level('the-plait').facts.solution],
    ['four-heights', level('four-heights').facts.solution]]) {
    const { page, done } = await open({}, `#level=${id}`);
    for (const change of changes.slice(0, -1)) await ring(page, change, true);
    await tap(page, changes.at(-1), true);
    assert.ok((await page.locator('#braid .waiting .crossing').count()) > 0);
    await checkDrawing(page);
    await page.click('#ring');
    await page.click('#say'); // skip the playback
    let samples = 0;
    let midway = 0;
    for (;;) {
      await checkDrawing(page);
      const { pull } = await read(page);
      if (pull > 0.05 && pull < 0.95) midway++;
      samples++;
      if (pull === 1 || samples > 40) break;
      await page.waitForTimeout(70);
    }
    assert.ok(midway > 2, `${id}: pull was watched`);
    assert.equal((await read(page)).straighten, id !== 'the-plait');
    await done();
  }
});

test('each refusal says why and changes nothing', async () => {
  const { page, done } = await open({}, '#level=no-row-twice');
  const refused = async (words) => {
    const before = (await read(page)).rows;
    await page.click('#ring');
    assert.match(await message(page), words);
    assert.deepEqual((await read(page)).rows, before);
  };
  await refused(/Choose a swap first/);
  await ring(page, '1', false);
  await ring(page, '2', false);
  await tap(page, '2', false);
  await refused(/213 has been rung already/);
  await page.reload();
  await ring(page, '1', false);
  await ring(page, '1', false);
  await tap(page, '2', false);
  await refused(/ringing ends here/);
  await goTo(page, 'queens');
  await ring(page, '1', false);
  await ring(page, '1', false);
  await tap(page, '1', false);
  await refused(/this level allows 2/);
  // Two swaps cannot share a bell: choosing one clears the gap next to it.
  await goTo(page, 'queens');
  await tap(page, '1', false);
  await tap(page, '2', false);
  assert.equal((await read(page)).staged, '2');
  await done();
});

test('home but not solved names what is missing, and the game carries on', async () => {
  const { page, done } = await open({}, '#level=hug');
  await ring(page, '1+', true);
  await ring(page, '1-', true);
  assert.match(await message(page), /Home, and the ribbons come apart\. Not solved: they need to stay tangled/);
  assert.equal((await read(page)).phase, 'tug');
  await page.click('#undo');
  assert.equal((await read(page)).phase, 'play');
  assert.equal((await read(page)).pull, 0);
  await ring(page, '1+', true);
  await page.click('#say'); // skip the playback
  assert.equal(await message(page), level('hug').after);
  await done();
});

test('a longer answer is solved, without the last line or the fewest-rows mark', async () => {
  const { page, done } = await open({ reducedMotion: 'reduce' }, '#level=next-door');
  for (const change of ['1', '1', '1', '2']) await ring(page, change, false);
  assert.ok((await read(page)).won);
  assert.equal(await message(page), 'Solved. It can be done in 2 rows.');
  assert.equal((await read(page)).progress['next-door'], 'solved');
  await done();
});

test('hints follow the stored answer, and offer the way back after leaving it', async () => {
  const { page, done } = await open({}, '#level=last-on-first-off');
  await page.click('#hint');
  assert.equal(await message(page), level('last-on-first-off').hint);
  assert.equal((await read(page)).staged, '');
  await page.click('#hint');
  assert.equal((await read(page)).staged, '1-');
  await page.click('#ring');
  await ring(page, '1+', true);
  await page.click('#hint');
  assert.match(await message(page), /left the stored answer.*after your row 1/);
  assert.equal((await read(page)).changes.length, 5);
  await page.click('#msg-act');
  assert.equal((await read(page)).changes.length, 4);
  await page.click('#hint');
  assert.equal((await read(page)).staged, '2+');
  await done();
});

test('a ribbon can be taken away and comes back', async () => {
  const { page, done } = await open({}, '#level=keystone');
  assert.ok(await page.locator('#take').isHidden());
  for (const change of level('keystone').facts.solution) await ring(page, change, true);
  await page.click('[data-take="2"]');
  assert.match(await message(page), /ribbon 2 away: the others come apart/);
  assert.equal((await read(page)).gone, 2);
  await page.waitForFunction(() => window.__bellbraidPlay.state.pull === 1);
  await checkDrawing(page);
  await page.click('[data-take="1"]');
  assert.match(await message(page), /ribbon 1 away: the others are still tangled/);
  await page.waitForFunction(() => window.__bellbraidPlay.state.gone === 0, null, { timeout: 8000 });
  await done();
});

test('undo goes back to the start and no further', async () => {
  const { page, done } = await open({}, '#level=four-short-cut');
  assert.ok(await page.locator('#undo').isDisabled());
  await ring(page, '1+', true);
  await page.click('#undo');
  await page.locator('[data-gap="1"]').focus();
  await page.keyboard.press('Backspace');
  assert.equal((await read(page)).changes.length, 5);
  await done();
});

test('a whole level by keyboard alone, with focus staying put', async () => {
  const { page, done } = await open({ reducedMotion: 'reduce' }, '#level=four-short-cut');
  const press = async (...keys) => { for (const k of keys) await page.keyboard.press(k); };
  await press('ArrowRight'); // first gap
  await press('Space', 'Space'); // 1-
  await press('ArrowRight', 'ArrowRight', 'Space'); // 3+
  await press('Enter');
  assert.equal((await read(page)).changes.at(-1), '1-3+');
  assert.equal(await page.evaluate(() => document.activeElement.dataset.gap), '3');
  await press('ArrowLeft', 'Space', 'Enter'); // 2+
  await press('ArrowLeft', 'Space'); // 1+
  await press('ArrowRight', 'ArrowRight', 'Space', 'Space', 'Enter'); // 3-
  assert.ok((await read(page)).won);
  assert.equal(await message(page), level('four-short-cut').after);
  // Enter on another button does that button's job.
  await page.locator('#undo').focus();
  await press('Enter');
  assert.equal((await read(page)).changes.length, 7);
  await done();
});

test('touch: a drag stages a swap with the moved ribbon over; short or cancelled drags do not', async () => {
  const { page, context, done } = await open(PHONE, '#level=hug');
  const touch = await context.newCDPSession(page);
  const send = (type, x, y) => touch.send('Input.dispatchTouchEvent', { type, touchPoints: x === undefined ? [] : [{ x, y }] });
  const swipe = async (bell, share, end = 'touchEnd') => {
    const from = await bellCentre(page, bell);
    await send('touchStart', from.x, from.y);
    for (let i = 1; i <= 4; i++) await send('touchMove', from.x + (share * from.width * i) / 4, from.y);
    await send(end);
  };
  await swipe(1, 0.25);
  assert.equal((await read(page)).staged, '');
  await swipe(1, 1, 'touchCancel');
  assert.equal((await read(page)).staged, '');
  await swipe(2, -1);
  assert.equal((await read(page)).staged, '1-');
  assert.equal((await read(page)).changes.length, 0, 'only Ring rings');
  assert.equal(await page.evaluate(() => scrollX + scrollY), 0);
  await done();
});

test('each rung row sounds every bell once in order, and a quick change leaves none behind', async () => {
  const { page, done } = await open({}, '#level=queens', recordStrikes);
  const strikes = () => page.evaluate(() => window.__strikes.map(({ when, pitch, cancelled }) => ({ when, pitch, cancelled })));
  await ring(page, '1', false);
  await page.waitForTimeout(1400);
  let heard = await strikes();
  assert.equal(heard.length, 6);
  assert.ok(heard.every((s) => !s.cancelled));
  // Row 213456: the second-highest, then the highest, then downwards.
  const p = heard.map((s) => s.pitch);
  assert.ok(p[1] > p[0] && p[0] > p[2] && p[2] > p[3] && p[3] > p[4] && p[4] > p[5], p.join(' '));
  for (let i = 1; i < 6; i++) assert.ok(Math.abs(heard[i].when - heard[i - 1].when - 0.17) < 0.001);
  await ring(page, '1', false); // the last of two rows
  await page.click('#undo');
  heard = (await strikes()).slice(6);
  assert.ok(heard.length >= 6 && heard.filter((s) => !s.cancelled).length <= 3, 'strikes not yet due are cancelled');
  await page.click('#sound');
  const before = (await strikes()).length;
  await ring(page, '1', false);
  assert.equal((await strikes()).length, before);
  await done();
});

test('the game plays without audio', async () => {
  const { page, done } = await open({ reducedMotion: 'reduce' }, '#level=next-door', () => {
    window.AudioContext = class { constructor() { throw new Error('refused'); } };
  });
  for (const change of ['1', '2']) await ring(page, change, false);
  assert.ok((await read(page)).won);
  await done();
});

test('progress survives a reload; spoiled and refused storage are ignored', async () => {
  const solve = async (page) => { for (const change of ['1', '2']) await ring(page, change, false); };
  const first = await open({ reducedMotion: 'reduce' }, '#level=next-door');
  await solve(first.page);
  await first.page.reload();
  assert.equal((await read(first.page)).progress['next-door'], 'fewest');
  await first.page.evaluate(() => localStorage.setItem('bellbraid.play.v1', '{"next-door":"<b>","toString":"solved"'));
  await first.page.reload();
  assert.deepEqual((await read(first.page)).progress, {});
  await first.done();
  const second = await open({ reducedMotion: 'reduce' }, '#level=next-door', () => {
    Object.defineProperty(window, 'localStorage', { get() { throw new Error('refused'); } });
  });
  await solve(second.page);
  assert.ok((await read(second.page)).won);
  await second.done();
});

test('links open their level; an unknown one opens the list with a message', async () => {
  const good = await open({}, '#level=the-plait');
  assert.equal((await read(good.page)).level, 'the-plait');
  await good.done();
  for (const hash of ['#level=no-such', '#level=<img src=x>', '#nonsense']) {
    const bad = await open({}, hash);
    assert.equal((await read(bad.page)).level, null);
    assert.match(await bad.page.locator('#list-note').textContent(), /could not be found/);
    await bad.done();
  }
});

test('on a small phone nothing scrolls, nothing overlaps and targets are big enough', async () => {
  const { page, done } = await open({ ...PHONE, reducedMotion: 'reduce' }, '#level=next-door');
  const check = async (what) => {
    const found = await page.evaluate(() => {
      const box = (e) => e.getBoundingClientRect();
      const seen = [...document.querySelectorAll('#game button, .bell')].filter((e) => e.offsetParent);
      const bad = [];
      for (const [i, a] of seen.entries()) {
        const r = box(a);
        if (r.width < 43.5 || r.height < 43.5) bad.push(`small ${a.id || a.textContent} ${r.width}x${r.height}`);
        if (r.left < -0.5 || r.right > innerWidth + 0.5 || r.bottom > innerHeight + 0.5) bad.push(`outside ${a.id || a.textContent}`);
        for (const b of seen.slice(i + 1)) {
          const s = box(b);
          if (r.left < s.right - 0.5 && s.left < r.right - 0.5 && r.top < s.bottom - 0.5 && s.top < r.bottom - 0.5) {
            bad.push(`overlap ${a.id || a.textContent} ${b.id || b.textContent}`);
          }
        }
      }
      // The blocks of the page, one under the other.
      const blocks = [...document.querySelectorAll('#game > *')].filter((e) => e.offsetParent).map(box);
      blocks.forEach((r, i) => { if (i && r.top < blocks[i - 1].bottom - 0.5) bad.push(`block ${i} overlaps`); });
      const scroll = [document.documentElement.scrollHeight - innerHeight, document.documentElement.scrollWidth - innerWidth];
      return { bad, scroll, loom: box(document.querySelector('#loom')).height };
    });
    assert.deepEqual(found.bad, [], what);
    assert.deepEqual(found.scroll, [0, 0], what);
    assert.ok(found.loom >= 90, `${what}: ribbons have ${found.loom} px`);
  };
  for (const l of LEVELS) {
    await goTo(page, l.id);
    await check(`${l.id} at the start`);
    for (const change of l.facts.solution) await ring(page, change, l.choose);
    await check(`${l.id} solved`);
  }
  await done();
});

test('reduced motion: the pull is instant and nothing shakes', async () => {
  const { page, done } = await open({ reducedMotion: 'reduce' }, '#level=hug');
  await page.click('#ring');
  assert.equal(await page.locator('.bell span').first().evaluate((e) => getComputedStyle(e).animationName), 'none');
  await ring(page, '1+', true);
  await ring(page, '1-', true);
  await page.waitForFunction(() => window.__bellbraidPlay.state.pull === 1, null, { timeout: 500 });
  await done();
});

test('a second press after the winning change skips the replay and stays on the level', async () => {
  for (const [id, motion] of [['next-door', 'no-preference'], ['hug', 'no-preference'], ['hug', 'reduce']]) {
    const { page, done } = await open({ reducedMotion: motion }, `#level=${id}`);
    const { solution, par } = level(id).facts;
    for (const change of solution.slice(0, -1)) await ring(page, change, level(id).choose);
    await tap(page, solution.at(-1), level(id).choose);
    const box = await page.locator('#ring').boundingBox();
    const press = () => page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
    await press();
    assert.equal(await page.evaluate(() => document.activeElement.id), 'ring', 'focus moves to the main button');
    await press();
    await press();
    assert.equal((await read(page)).level, id);
    assert.equal((await read(page)).changes.length, par);
    assert.equal(await message(page), level(id).after);
    await page.click('#ring'); // waits until the button moves on
    assert.notEqual((await read(page)).level, id);
    await done();
  }
});

test('the first chapter has no tug and says nothing about coming apart', async () => {
  const { page, done } = await open({}, '#level=two-at-once');
  for (const change of ['1', '1']) await ring(page, change, false);
  assert.equal(await message(page), 'Home. Not solved: the row is not 4321 yet.');
  await goTo(page, 'no-row-twice');
  for (const change of level('no-row-twice').facts.solution) await ring(page, change, false);
  await page.click('#say');
  await page.waitForTimeout(300);
  const state = await read(page);
  assert.deepEqual([state.pull, state.phase], [0, 'play']);
  await done();
});

test('on The plait a ribbon can be taken away, and the solved view comes back', async () => {
  const { page, done } = await open({}, '#level=the-plait');
  assert.match(await message(page), /not linked, if the left ribbon goes over as often/);
  for (const change of level('the-plait').facts.solution) await ring(page, change, true);
  await page.click('#say');
  await page.click('[data-take="1"]');
  assert.match(await message(page), /ribbon 1 away: the others come apart/);
  await page.click('#say'); // any press puts it back
  assert.equal((await read(page)).gone, 0);
  assert.equal(await message(page), level('the-plait').after);
  await page.waitForFunction(() => window.__bellbraidPlay.state.pull === 1);
  await done();
});

test('focus lands on the main button after going back to the stored path', async () => {
  const { page, done } = await open({}, '#level=hug');
  await page.click('#hint');
  assert.equal(await page.locator('#hint').textContent(), 'Next change');
  await ring(page, '2+', true);
  await page.click('#hint');
  await page.click('#msg-act');
  assert.equal(await page.evaluate(() => document.activeElement.id), 'ring');
  await done();
});

test('another tab\'s progress is kept, and a finished set is closed', async () => {
  const { page, done } = await open({ reducedMotion: 'reduce' }, '#level=next-door');
  const others = Object.fromEntries(LEVELS.slice(1).map((l) => [l.id, 'solved']));
  await page.evaluate((marks) => localStorage.setItem('bellbraid.play.v1', JSON.stringify(marks)), others);
  for (const change of ['1', '2']) await ring(page, change, false);
  const stored = await page.evaluate(() => JSON.parse(localStorage.getItem('bellbraid.play.v1')));
  assert.equal(Object.keys(stored).length, LEVELS.length);
  await page.click('#to-list');
  assert.ok(await page.locator('#begin').isHidden());
  assert.match(await page.locator('#list-note').textContent(), /All 18 solved/);
  await goTo(page, 'all-for-one');
  for (const change of level('all-for-one').facts.solution) await ring(page, change, true);
  await page.click('#ring');
  assert.match(await page.locator('#list-note').textContent(), /All 18 solved/);
  await done();
});

test('a click alone is enough to wake the sound', async () => {
  const { page, done } = await open({}, '#level=next-door');
  await page.evaluate(() => document.querySelector('#ring').click()); // no pointer or key event
  assert.notEqual((await read(page)).audio, 'none');
  await done();
});

test('at 360 px the puzzle link and the hint button each take one line', async () => {
  const { page, done } = await open(PHONE, '#level=the-plait');
  await page.click('#hint');
  assert.ok((await page.locator('#hint').evaluate((e) => e.scrollWidth - e.clientWidth)) <= 0);
  assert.ok((await page.locator('#hint').boundingBox()).height <= 49);
  await page.goto(app.origin);
  assert.ok((await page.locator('.crosslink a').boundingBox()).height < 45);
  await done();
});
