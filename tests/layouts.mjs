import { createRequire } from 'node:module'; const { chromium } = createRequire(import.meta.url)('playwright');
import fs from 'node:fs'; import { serve } from './serve.mjs';
const out = process.argv[2] || '/tmp/shots/'; fs.mkdirSync(out, { recursive: true });
const srv = await serve(8126); const browser = await chromium.launch();
for (const [name, w, h] of [['small', 360, 640], ['land', 844, 390]]) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
  const page = await ctx.newPage(); const errs = []; page.on('pageerror', (e) => errs.push(e.message));
  await page.goto('http://localhost:8126/index.html'); await page.waitForTimeout(900);
  await page.screenshot({ path: `${out}L-${name}-menu.png` });
  await page.click('text=Nuova partita'); await page.fill('input[inputmode=numeric]', '4242'); await page.click('text=Inizia'); await page.waitForTimeout(900);
  await page.click('.nb:has-text("Costruisci")'); await page.waitForTimeout(200);
  await page.screenshot({ path: `${out}L-${name}-build.png` });
  console.log(name, errs.join(';') || 'ok');
  await ctx.close();
}
await browser.close(); srv.close();
