import { chromium } from 'playwright-core';
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { join, extname } from 'node:path';
const EXE = '/home/hatch/.cache/ms-playwright/chromium-1187/chrome-linux/chrome';
const GAME = '/home/hatch/workspace/makefun-flight-game-20261126-rebuild/game';
const MIME = { '.html': 'text/html', '.js': 'text/javascript' };
const server = http.createServer(async (req, res) => {
  const p = join(GAME, req.url.split('?')[0].replace(/^\/+/, '') || 'index.html');
  try { const d = await readFile(p); res.writeHead(200, { 'Content-Type': MIME[extname(p)] || 'application/octet-stream' }); res.end(d); }
  catch { res.writeHead(404); res.end('nf'); }
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const base = 'http://127.0.0.1:' + server.address().port;
for (const q of ['', '?nohud=1', '?nohud=1&aa=0']) {
  const browser = await chromium.launch({ executablePath: EXE, args: ['--no-sandbox','--enable-unsafe-swiftshader'] });
  const page = await browser.newPage({ viewport: {width:1280,height:720} });
  await page.goto(base + '/index.html' + q, { waitUntil: 'load' });
  await page.waitForTimeout(1200);
  await page.keyboard.press('Enter');
  await page.keyboard.down('Shift'); await page.keyboard.down('w');
  const fps = await page.evaluate(() => new Promise((resolve) => {
    let n = 0; const t0 = performance.now();
    function tick() { n++; if (performance.now() - t0 < 8000) requestAnimationFrame(tick); else resolve(n / 8); }
    requestAnimationFrame(tick);
  }));
  console.log('q=' + (q || '(none)'), 'fps:', fps.toFixed(1));
  await browser.close();
}
server.close();
