// The downloaded card, printed. Uses pdfinfo and pdftotext (poppler), skipped without them.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { launch } from './helpers.js';

let poppler = true;
try {
  execFileSync('pdfinfo', ['-v'], { stdio: 'ignore' });
  execFileSync('pdftotext', ['-v'], { stdio: 'ignore' });
} catch {
  poppler = false;
}

test('cards print on one sheet of A4 or Letter with every column', { skip: !poppler && 'poppler not installed' }, async () => {
  const app = await launch();
  const folder = await mkdtemp(join(tmpdir(), 'bellbraid-'));
  try {
    const { page, context } = await app.open();
    const printer = await context.newPage();
    for (const [hash, changes] of [
      ['#method=cambridge-surprise-minor&bell=2', 120],
      ['#calls=ppppbbsppb', 720],
      ['#calls=pppbppsppbppppsbppsssppbpsbppbpppbppsspsppsbpppbppps', 960],
      ['#method=plain-hunt-on-three', 6],
    ]) {
      await page.evaluate((h) => { location.hash = h; }, hash);
      await page.waitForTimeout(100);
      const [download] = await Promise.all([page.waitForEvent('download'), page.click('#card')]);
      const svg = join(folder, 'card.svg');
      await download.saveAs(svg);
      const headings = [...(await readFile(svg, 'utf8')).matchAll(/>(Changes \d+–\d+)</g)].map((m) => m[1]);
      assert.ok(headings.at(-1).endsWith(`–${changes}`));
      await printer.goto(pathToFileURL(svg).href);
      for (const format of ['A4', 'Letter']) {
        const pdf = join(folder, 'card.pdf');
        const margin = { top: '10mm', right: '10mm', bottom: '10mm', left: '10mm' };
        await printer.pdf({ path: pdf, format, margin });
        assert.match(execFileSync('pdfinfo', [pdf], { encoding: 'utf8' }), /Pages:\s+1\n/, `${hash} on ${format}`);
        // Only text inside the sheet is extracted when cropped to it.
        const size = format === 'A4' ? [595, 842] : [612, 792];
        const printed = execFileSync('pdftotext', ['-x', '0', '-y', '0', '-W', `${size[0]}`, '-H', `${size[1]}`, pdf, '-'],
          { encoding: 'utf8' });
        for (const heading of headings) assert.ok(printed.includes(heading), `${hash} on ${format}: ${heading}`);
      }
    }
  } finally {
    await app.close();
    await rm(folder, { recursive: true, force: true });
  }
});
