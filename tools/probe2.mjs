import { chromium } from 'playwright-core';
import http from 'node:http';
import { readFile as _rf } from 'node:fs/promises';
import { join as _join, extname as _ext } from 'node:path';
const ROOT = '/tmp/lakeside-pages';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' };
const server = http.createServer(async (req, res) => {
  const f = _join(ROOT, req.url.split('?')[0].replace(/^\/+/, '') || 'index.html');
  try { const d = await _rf(f); res.writeHead(200, { 'Content-Type': MIME[_ext(f)] || 'application/octet-stream' }); res.end(d); }
  catch { res.writeHead(404); res.end('nf'); }
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const URL = `http://127.0.0.1:${server.address().port}/`;
const EXE = '/home/hatch/.cache/ms-playwright/chromium_headless_shell-1187/chrome-linux/headless_shell';
const browser = await chromium.launch({ executablePath: EXE, args: ['--no-sandbox', '--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
const page = await ctx.newPage();
const bad = [];
page.on('response', r => { if (r.status() >= 400) bad.push(r.url() + ' HTTP ' + r.status()); });
page.on('console', m => { if (m.type() === 'error') bad.push('CONSOLE: ' + m.text()); });
page.on('pageerror', e => bad.push('PAGEERROR: ' + e.message));
await page.goto(URL, { waitUntil: 'networkidle', timeout: 30000 });
await page.waitForTimeout(1500);
const st = () => page.evaluate(() => { const w = window.__world; return w ? { phase: w.phase, pos: w.pos.map(v => +v.toFixed(1)), speed: +w.speed.toFixed(1), thr: +w.throttle.toFixed(2), pitch: +w.pitch.toFixed(2), roll: +w.roll.toFixed(2), alt: +w.pos[1].toFixed(1), air: w.airborne, water: w.onWater, hull: w.hull, fuel: +w.fuel.toFixed(0), events: w.events.slice(-3).map(e => e.kind + ':' + e.text) } : null; });

// 1. Start with Enter
await page.keyboard.press('Enter');
await page.waitForTimeout(500);
console.log('AFTER ENTER:', JSON.stringify(await st()));

// 2. Taxi on water, full throttle 6s (no pitch) -> white boxes?
await page.keyboard.down('Shift');
await page.waitForTimeout(6000);
console.log('TAXI 6s:', JSON.stringify(await st()));
await page.screenshot({ path: '/tmp/p2-taxi.jpg', quality: 80 });

// 3. Cockpit + takeoff: press C, hold W 8s
await page.keyboard.press('KeyC');
await page.keyboard.down('KeyW');
for (let i = 1; i <= 4; i++) {
  await page.waitForTimeout(2000);
  console.log(`TAKEOFF t+${i * 2}s:`, JSON.stringify(await st()));
  await page.screenshot({ path: `/tmp/p2-cockpit-${i}.jpg`, quality: 80 });
}
await page.keyboard.up('KeyW');
await page.keyboard.up('Shift');

// 4. Back to chase, turn east toward mountains, level flight low
await page.keyboard.press('KeyC');
await page.keyboard.down('Shift');
await page.keyboard.down('KeyD'); // bank right -> heading increases -> east
await page.waitForTimeout(4000);
await page.keyboard.up('KeyD');
console.log('TURNED:', JSON.stringify(await st()));
// hold slight pitch down to stay low, fly east 25s
await page.keyboard.down('KeyS');
for (let i = 1; i <= 5; i++) {
  await page.waitForTimeout(5000);
  const s = await st();
  console.log(`MTN t+${i * 5}s:`, JSON.stringify(s));
  await page.screenshot({ path: `/tmp/p2-mtn-${i}.jpg`, quality: 80 });
  if (s.phase !== 'flying') break;
}
await page.keyboard.up('KeyS');
await page.keyboard.up('Shift');
console.log('BAD REQUESTS/ERRORS:', JSON.stringify(bad));
await browser.close();
server.close();
console.log('DONE');
