// profile.mjs — QA step 7: profiling on FULL Chromium (not headless shell /
// SwiftShader). Flies the game for 12 s and measures in-page FPS, draw
// calls and triangles from window.__renderStats.
import { chromium } from 'playwright-core';
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { join, extname } from 'node:path';

const EXE = '/home/hatch/.cache/ms-playwright/chromium-1187/chrome-linux/chrome';
const ROOT = new URL('..', import.meta.url).pathname;
const GAME = join(ROOT, 'game');
const MIME = { '.html': 'text/html', '.js': 'text/javascript' };
const server = http.createServer(async (req, res) => {
  const p = join(GAME, req.url.split('?')[0].replace(/^\/+/, '') || 'index.html');
  try { const d = await readFile(p); res.writeHead(200, { 'Content-Type': MIME[extname(p)] || 'application/octet-stream' }); res.end(d); }
  catch { res.writeHead(404); res.end('nf'); }
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const base = `http://127.0.0.1:${server.address().port}`;
const browser = await chromium.launch({ executablePath: EXE, args: ['--no-sandbox', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
await page.goto(base + '/index.html', { waitUntil: 'load' });
await page.waitForTimeout(1500);
await page.click('#btn-start');
await page.keyboard.down('Shift');
await page.keyboard.down('w');
// Count rAF ticks in-page for 12 s.
const fps = await page.evaluate(() => new Promise((resolve) => {
  let n = 0; const t0 = performance.now();
  function tick() { n++; if (performance.now() - t0 < 12000) requestAnimationFrame(tick); else resolve(n / 12); }
  requestAnimationFrame(tick);
}));
await page.keyboard.up('Shift');
await page.keyboard.up('w');
const stats = await page.evaluate(() => ({ ...window.__renderStats, phase: window.__world.phase, alt: +window.__world.pos[1].toFixed(1), speed: +window.__world.speed.toFixed(1) }));
console.log(JSON.stringify({ fps: +fps.toFixed(1), ...stats, errors }, null, 1));
await browser.close();
server.close();
const ok = fps >= 30 && stats.calls <= 120 && stats.tris <= 60000 && errors.length === 0;
console.log(ok ? 'PROFILE PASS' : 'PROFILE FAIL');
process.exit(ok ? 0 : 1);
