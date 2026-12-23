import { createRequire } from 'node:module';
import { serve } from '../server.js';

// createRequire so that a globally installed Playwright is found through NODE_PATH.
export const { chromium } = createRequire(import.meta.url)('playwright');

export async function launch() {
  const server = await serve();
  const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
  const origin = `http://127.0.0.1:${server.address().port}`;
  const open = async (options = {}) => {
    const context = await browser.newContext({ viewport: { width: 1280, height: 800 }, ...options });
    const page = await context.newPage();
    const problems = [];
    const external = [];
    page.on('console', (m) => ['error', 'warning'].includes(m.type()) && problems.push(m.text()));
    page.on('pageerror', (e) => problems.push(String(e)));
    page.on('request', (r) => !r.url().startsWith(origin) && !r.url().startsWith('data:') && external.push(r.url()));
    await page.goto(origin);
    await page.waitForFunction(() => window.__bellbraid);
    return { page, context, problems, external };
  };
  const close = async () => { await browser.close(); server.close(); };
  return { open, close, origin };
}

export const state = (page) => page.evaluate(() => window.__bellbraid.state);
export const METHOD_INDEX = { 'Plain Hunt on Three': '0', 'Plain Bob Minimus': '2', 'Cambridge Surprise Minor': '7' };
