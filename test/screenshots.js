// Writes screenshots of the main states to the folder given (default test-results/).
import { execFileSync } from 'node:child_process';
import { mkdir } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { launch, METHOD_INDEX } from './browser/helpers.js';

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
await app.close();
console.log(`Screenshots written to ${out}/`);
