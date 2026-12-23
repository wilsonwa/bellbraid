// Writes screenshots of the main states to the folder given (default test-results/).
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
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
  if (problems.length) console.error(problems);
  await context.close();
}
await app.close();
console.log(`Screenshots written to ${out}/`);
