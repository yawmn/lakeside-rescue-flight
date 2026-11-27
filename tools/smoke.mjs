// smoke.mjs — QA ladder step 1: serve game/, load it, collect console/page
// errors (zero allowed), assert canvas non-blank + varied, assert render
// calls > 0, force a WebGL context loss + restore and re-check.
import { chromium } from 'playwright-core';
import { spawn } from 'node:child_process';
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { join, extname } from 'node:path';

const ROOT = new URL('..', import.meta.url).pathname;
const GAME = join(ROOT, 'game');
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' };

const server = http.createServer(async (req, res) => {
  const p = join(GAME, req.url.split('?')[0].replace(/^\/+/, '') || 'index.html');
  try {
    const data = await readFile(p);
    res.writeHead(200, { 'Content-Type': MIME[extname(p)] || 'application/octet-stream' });
    res.end(data);
  } catch { res.writeHead(404); res.end('nf'); }
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const port = server.address().port;
const base = `http://127.0.0.1:${port}`;

let errors = [];
const EXE = '/home/hatch/.cache/ms-playwright/chromium_headless_shell-1187/chrome-linux/headless_shell';
const browser = await chromium.launch({ executablePath: EXE, args: ['--no-sandbox', '--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
page.on('console', (m) => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
page.on('requestfailed', (r) => errors.push('reqfail: ' + r.url()));

await page.goto(base + '/index.html', { waitUntil: 'load' });
await page.waitForTimeout(2500);
const stats = await page.evaluate(() => {
  const c = document.getElementById('game');
  const off = document.createElement('canvas');
  off.width = 64; off.height = 36;
  const ctx = off.getContext('2d');
  ctx.drawImage(c, 0, 0, 64, 36);
  const d = ctx.getImageData(0, 0, 64, 36).data;
  const seen = new Set(); let lum = 0, lum2 = 0, n = 0;
  for (let i = 0; i < d.length; i += 4) {
    seen.add(((d[i] >> 4) << 8) | ((d[i + 1] >> 4) << 4) | (d[i + 2] >> 4));
    const l = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
    lum += l; lum2 += l * l; n++;
  }
  const mean = lum / n;
  const variance = lum2 / n - mean * mean;
  return { distinct: seen.size, variance: Math.round(variance), calls: window.__renderStats?.calls, tris: window.__renderStats?.tris, world: !!window.__world };
});
console.log('canvas stats:', JSON.stringify(stats));

// Start the game and check it responds.
await page.click('#btn-start');
await page.waitForTimeout(3000);
const afterStart = await page.evaluate(() => ({
  phase: window.__world.phase, speed: +window.__world.speed.toFixed(1),
  alt: +window.__world.pos[1].toFixed(1), latencyMs: window.__world.latencyMs,
}));
console.log('after start:', JSON.stringify(afterStart));

// Context loss + restore.
await page.evaluate(() => {
  const gl = document.getElementById('game').getContext('webgl');
  window.__loseExt = gl.getExtension('WEBGL_lose_context');
  window.__loseExt.loseContext();
});
await page.waitForTimeout(500);
const lost = await page.evaluate(() => !!window.__contextLost);
await page.evaluate(() => {
  window.__loseExt.restoreContext();
});
await page.waitForTimeout(1500);
const restored = await page.evaluate(() => ({
  restored: !!window.__contextRestored, calls: window.__renderStats?.calls,
}));
console.log('context lost:', lost, 'restored:', JSON.stringify(restored));

await browser.close();
server.close();

let fail = 0;
if (errors.length) { fail++; console.log('FAIL errors:', errors.join(' | ')); }
if (stats.distinct < 20) { fail++; console.log('FAIL canvas blank-ish, distinct=' + stats.distinct); }
if (stats.variance < 50) { fail++; console.log('FAIL canvas low variance=' + stats.variance); }
if (!stats.calls || stats.calls < 5) { fail++; console.log('FAIL render calls=' + stats.calls); }
if (afterStart.phase !== 'flying') { fail++; console.log('FAIL phase after start=' + afterStart.phase); }
if (!lost) { fail++; console.log('FAIL context loss not observed'); }
if (!restored.restored || !restored.calls) { fail++; console.log('FAIL context restore'); }
console.log(fail === 0 ? 'SMOKE PASS' : `SMOKE FAIL (${fail})`);
process.exit(fail ? 1 : 0);
