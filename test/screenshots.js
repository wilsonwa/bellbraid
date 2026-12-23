// Writes screenshots of the main states to the folder given (default test-results/).
import { execFileSync } from 'node:child_process';
import { mkdir } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { launch, METHOD_INDEX } from './browser/helpers.js';
import { LEVELS } from '../src/game/levels.js';
import { parseChange } from '../src/game/rules.js';

const out = process.argv[2] ?? 'test-results';
await mkdir(out, { recursive: true });
const app = await launch();
const sizes = {
  desktop: { viewport: { width: 1280, height: 800 } },
  phone: { viewport: { width: 360, height: 740 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true },
};
for (const [size, options] of Object.entries(sizes)) {
  const { page, context, problems } = await app.open(options);
  const shot = async (name, extra) => {
    await page.evaluate(() => scrollTo(0, 0));
    await page.screenshot({ path: join(out, `${size}-${name}.png`), ...extra });
  };
  const pulled = () => page.waitForFunction(() => window.__bellbraid.state.pull === 1);
  await page.waitForTimeout(200);
  await shot('opening');
  await shot('full-page', { fullPage: true });
  await page.click('#ring');
  await page.waitForTimeout(1900);
  await shot('mid-ring');
  await page.click('#ring');
  await page.waitForTimeout(150);
  await shot('paused');
  await page.click('#pull');
  await pulled();
  await page.waitForTimeout(100);
  await shot('pulled-woven');
  await page.check('input[value=layered]');
  await page.waitForTimeout(700);
  await shot('pulling-layered');
  await pulled();
  await page.waitForTimeout(100);
  await shot('pulled-layered');
  await page.click('#pull');
  await page.check('input[value=woven]');
  await page.selectOption('#method', METHOD_INDEX['Cambridge Surprise Minor']);
  await page.waitForTimeout(200);
  await shot('cambridge');
  await page.selectOption('#highlight', '2');
  await page.fill('#speed', '1.8');
  await page.click('#ring');
  await page.waitForTimeout(5000);
  await shot('cambridge-mid-ring-bell-2');
  await page.click('#pull');
  await pulled();
  await page.waitForTimeout(100);
  await shot('cambridge-pulled-woven');
  await page.check('input[value=layered]');
  await pulled();
  await page.waitForTimeout(100);
  await shot('cambridge-pulled-layered');
  await page.click('#pull');
  await page.check('input[value=woven]');
  await page.selectOption('#highlight', '0');
  await page.selectOption('#method', 'own');
  await page.selectOption('#bells', '5');
  await page.fill('#notation', '3.1.5.1.5');
  await shot('own', { fullPage: true });
  await page.fill('#notation', '3.1.5.1.x');
  await shot('own-problem', { fullPage: true });
  await page.locator('#notation').evaluate((e) => e.scrollIntoView({ block: 'center' }));
  await page.screenshot({ path: join(out, `${size}-own-editing.png`) });
  await page.selectOption('#method', 'calls');
  await page.click('#extent');
  await page.waitForTimeout(200);
  await shot('calls', { fullPage: true });
  await page.fill('#scrub', '400');
  await page.waitForTimeout(150);
  await shot('calls-scrubbed');
  await page.click('#pull');
  await pulled();
  await page.waitForTimeout(100);
  await shot('calls-pulled');
  if (size === 'desktop') {
    for (const [name, hash, highlight] of [
      ['card-minimus', '#method=plain-bob-minimus', 0],
      ['card-bell', '#method=cambridge-surprise-minor&bell=2', 2],
      ['card-extent', '#calls=ppppbbsppb', 0],
      ['card-plait', '#method=plain-hunt-on-three', 0],
    ]) {
      await page.evaluate((h) => { location.hash = h; }, hash);
      await page.waitForTimeout(150);
      const [download] = await Promise.all([page.waitForEvent('download'), page.click('#card')]);
      const file = join(out, `${name}.svg`);
      await download.saveAs(file);
      // As printed: one A4 sheet, turned into a picture if poppler is there.
      const card = await context.newPage();
      await card.goto(pathToFileURL(resolve(file)).href);
      const margin = { top: '10mm', right: '10mm', bottom: '10mm', left: '10mm' };
      await card.pdf({ path: join(out, `${name}.pdf`), format: 'A4', margin });
      try {
        execFileSync('pdftoppm', ['-r', '110', '-png', '-singlefile', join(out, `${name}.pdf`), join(out, name)]);
      } catch {
        console.log(`pdftoppm not available; see ${name}.pdf`);
      }
      await card.close();
    }
  }
  if (problems.length) console.error(problems);
  await context.close();
}
// The puzzles.
for (const [size, options] of Object.entries(sizes)) {
  const { page, context, problems } = await app.open(options);
  const shot = (name) => page.screenshot({ path: join(out, `${size}-play-${name}.png`) });
  const visit = async (id) => {
    await page.goto(`${app.origin}/play.html#level=${id}`);
    await page.reload();
    await page.waitForTimeout(250);
  };
  const choose = async (id, change) => {
    for (const { position, sign } of parseChange(change, LEVELS.find((l) => l.id === id).choose)) {
      for (let i = 0; i < (sign < 0 ? 2 : 1); i++) await page.click(`[data-gap="${position}"]`);
    }
  };
  const ring = async (id, changes) => {
    for (const change of changes) {
      await choose(id, change);
      await page.click('#ring');
    }
  };
  const answer = (id) => LEVELS.find((l) => l.id === id).facts.solution;
  const still = () => page.waitForTimeout(250);
  const solved = async () => {
    await page.click('#say'); // skip the playback
    // The main button moves on once the win has played out.
    await page.waitForSelector('#ring[aria-disabled=false]');
    await still();
  };

  await page.goto(`${app.origin}/play.html`);
  await shot('list');
  await visit('next-door');
  await shot('first-level');
  await choose('next-door', '1');
  await still();
  await shot('waiting-swap');
  await visit('slip-off');
  await shot('slip-off');
  await visit('the-plait');
  await ring('the-plait', answer('the-plait').slice(0, 3));
  await still();
  await shot('plait-half');
  await ring('the-plait', answer('the-plait').slice(3));
  await solved();
  await shot('plait-solved');
  await visit('keystone');
  await ring('keystone', answer('keystone'));
  await solved();
  await page.click('[data-take="2"]');
  await page.waitForTimeout(2000);
  await shot('keystone-without-2');
  await visit('queens');
  await choose('queens', answer('queens')[0]);
  await still();
  await shot('queens');
  await visit('all-for-one');
  await shot('all-for-one-start');
  await ring('all-for-one', answer('all-for-one'));
  await solved();
  await shot('all-for-one-solved');
  await visit('two-pins');
  await ring('two-pins', answer('two-pins').slice(0, 4));
  await still();
  await shot('two-pins');
  await visit('every-row');
  await ring('every-row', answer('every-row').slice(0, 20));
  await still();
  await shot('every-row');
  await ring('every-row', answer('every-row').slice(20));
  await solved();
  await shot('every-row-solved');
  await visit('hug');
  await ring('hug', ['1+', '1-']);
  await page.waitForTimeout(1700);
  await shot('home-not-solved');
  if (problems.length) console.error(problems);
  await context.close();
}
await app.close();
console.log(`Screenshots written to ${out}/`);
