import { chromium } from 'playwright-core';
import http from 'node:http';
import { readFile as _rf } from 'node:fs/promises';
import { join as _join, extname as _ext } from 'node:path';
const ROOT = '/tmp/lakeside-pages/game';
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
const bad = [];
// 1. Desktop: button click via el.click() + taxi
{
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  const page = await ctx.newPage();
  page.on('console', m => { if (m.type() === 'error') bad.push('D CONSOLE: ' + m.text()); });
  page.on('pageerror', e => bad.push('D PAGEERROR: ' + e.message));
  page.on('response', r => { if (r.status() >= 400) bad.push('D ' + r.url() + ' HTTP ' + r.status()); });
  await page.goto(URL, { waitUntil: 'networkidle', timeout: 30000 });
  await page.waitForTimeout(1500);
  const btnPhase = await page.evaluate(() => { document.getElementById('btn-start').click(); return window.__world.phase; });
  await page.waitForTimeout(500);
  console.log('BUTTON el.click() phase immediately:', btnPhase, '-> after 500ms:', await page.evaluate(() => window.__world.phase));
  // real mouse click on the button (fresh load)
  await page.goto(URL, { waitUntil: 'networkidle' });
  await page.waitForTimeout(1500);
  try { await page.click('#btn-start', { timeout: 5000 }); console.log('PLAYWRIGHT mouse click: dispatched ok'); }
  catch (e) { console.log('PLAYWRIGHT mouse click FAILED:', e.message.split('\n')[0]); }
  await page.waitForTimeout(500);
  console.log('after mouse click phase:', await page.evaluate(() => window.__world.phase));
  // taxi
  await page.keyboard.down('Shift');
  await page.waitForTimeout(6000);
  await page.screenshot({ path: '/tmp/p3-taxi.jpg', quality: 80 });
  console.log('taxi state:', await page.evaluate(() => { const w = window.__world; return { speed: +w.speed.toFixed(1), spray: +w.spray.toFixed(2) }; }));
  await page.keyboard.up('Shift');
  await ctx.close();
}
// 2. Mobile 390x844: title + HUD + tap start
{
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  const page = await ctx.newPage();
  page.on('console', m => { if (m.type() === 'error') bad.push('M CONSOLE: ' + m.text()); });
  page.on('pageerror', e => bad.push('M PAGEERROR: ' + e.message));
  await page.goto(URL, { waitUntil: 'networkidle', timeout: 30000 });
  await page.waitForTimeout(2000);
  await page.screenshot({ path: '/tmp/p3-mobile-title.jpg', quality: 80 });
  const b = await (await page.$('#btn-start')).boundingBox();
  await page.touchscreen.tap(b.x + b.width / 2, b.y + b.height / 2);
  await page.waitForTimeout(2500);
  console.log('mobile after tap phase:', await page.evaluate(() => window.__world.phase), 'speed:', await page.evaluate(() => +window.__world.speed.toFixed(1)));
  await page.screenshot({ path: '/tmp/p3-mobile-play.jpg', quality: 80 });
  await ctx.close();
}
console.log('BAD:', JSON.stringify(bad));
await browser.close();
server.close();
console.log('DONE');
