// mobile-check.mjs — QA: responsive check at 390x844 (phone portrait).
// Loads the game, verifies the canvas fills the viewport, no horizontal
// overflow, and tap-to-start (click on #btn-start) enters the flying phase.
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
const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
await page.goto(`${base}/index.html`, { waitUntil: 'load' });
await page.waitForTimeout(1500);
const before = await page.evaluate(() => ({
  canvas: [document.getElementById('game').width, document.getElementById('game').height],
  scrollW: document.documentElement.scrollWidth, innerW: window.innerWidth,
  phase: window.__world.phase,
  startBtnVisible: !!document.getElementById('btn-start') && document.getElementById('btn-start').offsetParent !== null,
}));
await page.click('#btn-start');
await page.waitForTimeout(1200);
const after = await page.evaluate(() => ({ phase: window.__world.phase, speed: +window.__world.speed.toFixed(1) }));
console.log('before', JSON.stringify(before));
console.log('after tap start', JSON.stringify(after), 'errors=' + errors.length, errors.join(' | '));
await browser.close();
server.close();
