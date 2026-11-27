// probe-vfx.mjs — QA probe for the event VFX (gate burst, landing splash,
// contact shadow). Live play only: shots freeze events at age 0, so the
// burst/splash never show there. Drives window.__world directly, screenshots
// the canvas while the effect is mid-flight. One-off diagnostic, not part
// of the shipped game.
import { chromium } from 'playwright-core';
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { join, extname } from 'node:path';

const ROOT = new URL('..', import.meta.url).pathname;
const GAME = join(ROOT, 'game');
const MIME = { '.html': 'text/html', '.js': 'text/javascript' };
const server = http.createServer(async (req, res) => {
  const p = join(GAME, req.url.split('?')[0].replace(/^\/+/, '') || 'index.html');
  try {
    const data = await readFile(p);
    res.writeHead(200, { 'Content-Type': MIME[extname(p)] || 'application/octet-stream' });
    res.end(data);
  } catch { res.writeHead(404); res.end('nf'); }
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const base = `http://127.0.0.1:${server.address().port}`;
const EXE = '/home/hatch/.cache/ms-playwright/chromium_headless_shell-1187/chrome-linux/headless_shell';
const browser = await chromium.launch({ executablePath: EXE, args: ['--no-sandbox', '--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
await page.goto(`${base}/index.html`, { waitUntil: 'load' });
await page.waitForTimeout(1200);

// Burst: plane 25 m before gate 1, gate event 0.6 s ago, gatesPassed 1.
await page.evaluate(() => {
  const w = window.__world;
  w.phase = 'flying'; w.pos = [0, 14, 205]; w.heading = 0; w.pitch = 0; w.roll = 0;
  w.speed = 45; w.throttle = 0.8; w.airborne = true; w.onWater = false;
  w.gatesPassed = 1;
  w.events.push({ t: w.time - 0.6, kind: 'gate', text: 'Gate 1 / 6 — +100' });
});
await page.waitForTimeout(350);
await page.screenshot({ path: '/tmp/vfx-burst.jpg', type: 'jpeg', quality: 80 });
console.log('burst shot', JSON.stringify(await page.evaluate(() => window.__renderStats)), 'errors=' + errors.length);

// Splash: plane on the water, splash event 0.6 s ago.
await page.evaluate(() => {
  const w = window.__world;
  w.pos = [0, 0, 300]; w.heading = 0; w.speed = 25; w.throttle = 0.4;
  w.airborne = false; w.onWater = true; w.spray = 0.6;
  w.events.push({ t: w.time - 0.6, kind: 'splash', text: 'Water touchdown' });
});
await page.waitForTimeout(350);
await page.screenshot({ path: '/tmp/vfx-splash.jpg', type: 'jpeg', quality: 80 });
console.log('splash shot', JSON.stringify(await page.evaluate(() => window.__renderStats)), 'errors=' + errors.length);
await browser.close();
server.close();
console.log('probe done, errors: ' + errors.join(' | '));
