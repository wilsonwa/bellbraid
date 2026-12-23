// Own notation, calls, share links and the printed card.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { launch, state } from './helpers.js';

let app;
before(async () => { app = await launch(); });
after(async () => { await app.close(); });

const settle = (page) => page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
const text = (page, id) => page.locator(`#${id}`).textContent();
const open = async (hash, options) => {
  const opened = await app.open(options);
  if (hash) {
    await opened.page.goto(`${app.origin}/${hash}`);
    await opened.page.reload();
    await opened.page.waitForFunction(() => window.__bellbraid);
  }
  return opened;
};

test('typing notation shows the ribbon once valid and keeps the last good one', async () => {
  const { page, context, problems } = await open();
  await page.selectOption('#method', 'own');
  assert.equal(await page.inputValue('#notation'), '3.1');
  await page.selectOption('#bells', '4');
  // "3.1" on four bells is nonsense: say why, keep the plait.
  assert.match(await text(page, 'notation-problem'), /Change 1 \("3"\)/);
  assert.equal(await page.getAttribute('#notation', 'aria-invalid'), 'true');
  assert.equal(await page.locator('#highlight option').count(), 4, 'still three bells');

  await page.fill('#notation', '');
  await page.locator('#notation').pressSequentially('x.14.x.12');
  let s = await state(page);
  assert.equal(s.method, 'Your own pattern on 4 bells');
  assert.equal(s.changes, 12);
  assert.equal(await text(page, 'notation-problem'), '');
  assert.match(await text(page, 'own-truth'), /No row is rung twice/);
  assert.equal(await page.inputValue('#notation'), 'x.14.x.12', 'the field is left as typed');

  // One closing dot only means "still typing".
  await page.locator('#notation').pressSequentially('.');
  s = await state(page);
  assert.equal(s.changes, 12);
  assert.equal(await text(page, 'notation-problem'), '');
  assert.equal(await page.inputValue('#notation'), 'x.14.x.12.');
  assert.match(new URL(page.url()).hash, /own=x\.14\.x\.12$/);
  await page.locator('#notation').pressSequentially('.');
  assert.match(await text(page, 'notation-problem'), /nothing between/);
  await page.fill('#notation', '');
  assert.match(await text(page, 'notation-problem'), /for example x\.14 for 4 bells/);

  await page.fill('#notation', '34');
  assert.match(await text(page, 'own-truth'), /No row is rung twice/);
  await page.fill('#notation', '34.34.34.14');
  assert.match(await text(page, 'own-truth'), /fine braid/);

  await page.fill('#notation', '<img src=x onerror=alert(1)>');
  assert.match(await text(page, 'notation-problem'), /Put a dot|not a place/);
  assert.equal(await page.locator('img').count(), 0);
  assert.deepEqual(problems, []);
  await context.close();
});

test('an undetermined answer is said plainly, and the pull claims neither outcome', async () => {
  // None of the offered rules is known to produce this, so force the matrix check.
  const context = await (await app.open()).context.browser().newContext();
  const page = await context.newPage();
  await page.route('**/src/engine/braid.js', async (route) => {
    const response = await route.fetch();
    const body = (await response.text()).replace(
      'export function burauIsIdentity(course, rule) {', '$& return true;');
    await route.fulfill({ response, body });
  });
  await page.goto(app.origin);
  await page.waitForFunction(() => window.__bellbraid);
  await page.click('#pull');
  await page.waitForFunction(() => window.__bellbraid.state.pulled && window.__bellbraid.state.pull > 0.2);
  await page.waitForFunction(() => window.__bellbraid.state.pull === 0);
  assert.equal((await state(page)).verdict, 'undetermined');
  assert.match(await page.locator('#verdict').innerText(), /^Cannot tell\..*does not show that the ribbons come apart/);
  assert.equal(await page.locator('#braid .crossing').count(), 6);
  await context.close();
});

test('calls: each lead can be changed, and the preset rings all 720 rows smoothly', async () => {
  const { page, context, problems } = await open();
  await page.selectOption('#method', 'calls');
  assert.equal((await state(page)).changes, 60);
  await page.click('#lead-list button');
  assert.match(await page.getAttribute('#lead-list button', 'aria-label'), /Lead 1: bob/);
  assert.equal(await page.evaluate(() => document.activeElement.textContent), 'b', 'focus stays put');
  await page.click('#lead-list button');
  await page.click('#lead-list button');
  assert.equal(await page.locator('#lead-list button').textContent(), 'p');
  await page.click('#add-lead');
  assert.equal(await page.locator('#lead-list button').count(), 2);
  await page.click('#remove-lead');
  assert.ok(await page.locator('#remove-lead').isDisabled());

  await page.click('#extent');
  const s = await state(page);
  assert.equal(s.changes, 720);
  assert.equal(s.verdict, 'tangled');
  assert.match(await text(page, 'calls-summary'), /rung 6 times.*720 changes.*Every one of the 720/);
  await settle(page);
  const drawn = () => page.evaluate(() => ({
    crossings: document.querySelectorAll('#braid .crossing').length,
    rows: [...document.querySelectorAll('#labels .rowlabel')].map((e) => Number(e.dataset.row)),
  }));
  const start = await drawn();
  assert.ok(start.crossings > 6 && start.crossings < 100, `${start.crossings} crossings drawn`);
  assert.equal(start.rows[0], 0);
  assert.deepEqual(problems, []);
  await context.close();
});

test('a long course is redrawn as it scrolls, with what is in view always present', async () => {
  const { context, page, problems } = await app.open();
  await page.clock.install();
  await page.addInitScript(() => { delete window.AudioContext; delete window.webkitAudioContext; });
  await page.goto(`${app.origin}/#calls=ppppbbsppb`);
  await page.reload();
  await page.waitForFunction(() => window.__bellbraid);
  await page.click('#ring');
  const check = () => page.evaluate(() => {
    const g = window.__bellbraid.geometry();
    const visible = [];
    for (let k = 0; k <= g.changes; k++) {
      const y = g.y0 + k * g.step - g.camera;
      if (y >= 0 && y <= g.height) visible.push(k);
    }
    const labels = new Set([...document.querySelectorAll('#labels .rowlabel')].map((e) => Number(e.dataset.row)));
    const changes = new Set([...document.querySelectorAll('#braid .crossing')].map((e) => Number(e.dataset.change)));
    return {
      first: visible[0], count: labels.size,
      missing: visible.filter((k) => !labels.has(k) || (k < g.changes && !changes.has(k))),
    };
  });
  let furthest = 0;
  for (let i = 0; i < 8; i++) {
    await page.clock.runFor(20000);
    const seen = await check();
    assert.deepEqual(seen.missing, []);
    assert.ok(seen.count < 80, `${seen.count} rows drawn`);
    assert.ok(seen.first > furthest);
    furthest = seen.first;
  }
  await page.click('#pull');
  await page.clock.runFor(2000);
  assert.ok((await page.locator('#braid .crossing').count()) < 120);
  assert.deepEqual(problems, []);
  await context.close();
});

test('the address holds the pattern, rule and bell, and brings them back', async () => {
  const { page, context, problems } = await open();
  assert.equal(new URL(page.url()).hash, '', 'nothing added until the visitor changes something');
  await page.selectOption('#method', 'own');
  await page.selectOption('#bells', '4');
  await page.fill('#notation', 'x.14.x.12');
  await page.check('input[value=layered]');
  await page.selectOption('#highlight', '3');
  const { hash } = new URL(page.url());
  assert.equal(hash, '#bells=4&own=x.14.x.12&rule=layered&bell=3');

  const second = await open(hash);
  const s = await state(second.page);
  assert.deepEqual([s.method, s.rule, s.highlight, s.changes], ['Your own pattern on 4 bells', 'layered', 3, 12]);
  assert.equal(await second.page.inputValue('#notation'), 'x.14.x.12');
  assert.equal(await second.page.inputValue('#highlight'), '3');
  assert.ok(await second.page.isChecked('input[value=layered]'));

  // A new link pasted into the same tab.
  await second.page.evaluate(() => { location.hash = '#calls=b'; });
  await second.page.waitForFunction(() => window.__bellbraid.state.method === 'Plain Bob Minor with calls');
  assert.equal((await state(second.page)).rule, 'woven');
  assert.deepEqual(problems.concat(second.problems), []);
  await second.context.close();
  await context.close();
});

test('a bad link falls back to the opening state with a short message', async () => {
  const bad = [
    '#method=<script>alert(1)</script>', '#bells=8&own=x.18', '#bells=4&own=%', `#calls=${'p'.repeat(5000)}`,
    '#bells=4&own=%3Cimg%20src%3Dx%20onerror%3Dalert(1)%3E', '#method=plain-hunt-on-three&bell=6',
  ];
  for (const hash of bad) {
    const { page, context, problems } = await open(hash);
    const s = await state(page);
    assert.deepEqual([s.method, s.rule, s.highlight], ['Plain Hunt on Three', 'woven', 0], hash);
    assert.match(await text(page, 'link-note'), /could not be read/);
    assert.equal(await page.locator('img, main script').count(), 0);
    assert.deepEqual(problems, []);
    await context.close();
  }
});

test('copy link, with a box to copy from when the clipboard is refused', async () => {
  const { page, context } = await open();
  await page.evaluate(() => { navigator.clipboard.writeText = () => Promise.reject(new Error('no')); });
  await page.click('#copy-link');
  await page.locator('#link-field').waitFor({ state: 'visible' });
  assert.equal(await page.inputValue('#link-field'), `${app.origin}/#method=plain-hunt-on-three`);
  await context.close();
});

test('the card downloads as well-formed standalone SVG with correct over and under', async () => {
  const { page, context, problems, external } = await open();
  for (const [hash, crossings] of [['#method=plain-bob-minimus&bell=2', null], ['#calls=ppppbbsppb', null], ['#bells=3&own=3.1&rule=layered', 6]]) {
    await page.evaluate((h) => { location.hash = h; }, hash);
    await settle(page);
    const [download] = await Promise.all([page.waitForEvent('download'), page.click('#card')]);
    assert.match(download.suggestedFilename(), /^bellbraid-[a-z-]+\.svg$/);
    const svg = await readFile(await download.path(), 'utf8');
    const parsed = await page.evaluate((source) => {
      const doc = new DOMParser().parseFromString(source, 'image/svg+xml');
      const overs = [...doc.querySelectorAll('.crossing')].map((c) => [c.dataset.over, c.lastElementChild.dataset.bell]);
      return { errors: doc.getElementsByTagName('parsererror').length, root: doc.documentElement.localName, overs };
    }, svg);
    assert.equal(parsed.errors, 0);
    assert.equal(parsed.root, 'svg');
    assert.ok(parsed.overs.length > 0 && parsed.overs.every(([a, b]) => a === b));
    if (crossings) assert.equal(parsed.overs.length, crossings);
  }
  assert.deepEqual(problems, []);
  assert.deepEqual(external, []);
  await context.close();
});

test('the editors work from the keyboard and fit a 360 px screen', async () => {
  const { page, context, problems } = await open('#calls=ppppbbsppb', { viewport: { width: 360, height: 740 }, isMobile: true, hasTouch: true });
  const overflow = () => page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  assert.ok((await overflow()) <= 0);
  await page.focus('#lead-list button');
  await page.keyboard.press('Enter');
  assert.equal((await state(page)).method, 'Plain Bob Minor with calls');
  assert.equal(await page.locator('#lead-list button').first().textContent(), 'b');
  await page.selectOption('#method', 'own');
  await page.fill('#notation', 'x.1');
  assert.ok((await overflow()) <= 0);
  // The ribbons stay in sight while typing further down the page.
  await page.evaluate(() => document.getElementById('notation').scrollIntoView({ block: 'start' }));
  const stage = await page.locator('.stage').boundingBox();
  const field = await page.locator('#notation').boundingBox();
  assert.ok(stage.y >= -1 && stage.y < 5, `stage at ${stage.y}`);
  assert.ok(field.y >= stage.y + stage.height, 'the field is not hidden behind the ribbons');
  assert.deepEqual(problems, []);
  await context.close();
});

test('a long course can be moved through by hand, and rung from there', async () => {
  const { page, context, problems } = await open('#calls=ppppbbsppb');
  assert.equal(await text(page, 'place'), 'Row 0 of 720, lead 1 of 60');
  await page.fill('#scrub', '400');
  await settle(page);
  let s = await state(page);
  assert.equal(s.phase, 'paused');
  assert.equal(await text(page, 'place'), 'Row 400 of 720, lead 34 of 60');
  assert.equal(await page.locator('#labels .rowlabel[data-row="400"]').count(), 1);
  assert.equal(await page.locator('#lead-list [aria-current]').getAttribute('data-lead'), '3');

  await page.focus('#scrub');
  await page.keyboard.press('ArrowRight');
  await settle(page);
  assert.match(await text(page, 'place'), /^Row 401 /);
  await page.hover('#ribbon');
  await page.mouse.wheel(0, 600);
  await page.waitForFunction(() => parseInt(document.getElementById('place').textContent.slice(4), 10) > 402);
  const row = parseInt((await text(page, 'place')).slice(4), 10);

  await page.click('#ring');
  await page.waitForFunction(() => window.__bellbraid.state.scheduled.length >= 6);
  s = await state(page);
  assert.equal(s.scheduled[0][0], row * 6, 'the first strike is the first bell of that row');
  await page.fill('#scrub', '0');
  s = await state(page);
  assert.deepEqual([s.phase, s.beat], ['idle', -0.5]);
  assert.deepEqual(problems, []);
  await context.close();
});

test('short courses have no row slider', async () => {
  const { page, context } = await open();
  assert.equal(await page.locator('#scrubber').isVisible(), false);
  await context.close();
});

test('the bad-link message goes once something is changed', async () => {
  const { page, context } = await open('#nonsense');
  assert.match(await text(page, 'link-note'), /could not be read/);
  await page.check('input[value=layered]');
  assert.equal(await text(page, 'link-note'), '');
  await context.close();
});

test('leads: partial blocks are shown, the whole list is visible, and focus is kept', async () => {
  const { page, context } = await open('#calls=ppppp');
  await page.focus('#add-lead');
  await page.keyboard.press('Enter');
  assert.equal((await state(page)).changes, 60);
  assert.match(await text(page, 'calls-summary'), /until rounds comes back after 5 leads: 5 leads, 60 changes/);
  assert.match(await page.locator('#lead-list button').nth(5).getAttribute('aria-label'), /not reached/);

  await page.evaluate(() => { location.hash = `#calls=${'p'.repeat(59)}`; });
  await page.waitForFunction(() => document.querySelectorAll('#lead-list button').length === 59);
  assert.ok(await page.locator('#lead-list').evaluate((e) => e.scrollHeight <= e.clientHeight + 1));
  await page.focus('#add-lead');
  await page.keyboard.press('Enter');
  assert.equal(await page.evaluate(() => document.activeElement.id), 'remove-lead');
  await page.evaluate(() => { location.hash = '#calls=pp'; });
  await page.waitForFunction(() => document.querySelectorAll('#lead-list button').length === 2);
  await page.focus('#remove-lead');
  await page.keyboard.press('Enter');
  assert.equal(await page.evaluate(() => document.activeElement.id), 'add-lead');
  await context.close();
});
