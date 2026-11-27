// shoot.mjs — QA step 2: deterministic screenshots. Serves game/, loads each
// ?shot=<scene>&seed=1 at 1280x720, waits for __shotReady, saves JPEG q80 to
// screenshots/ (1-gate.jpg cover, 2-dock.jpg, 3-landing.jpg, 4-cockpit.jpg).
// Also writes a second run to /tmp for the determinism comparison.
import { chromium } from 'playwright-core';
import http from 'node:http';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { join, extname } from 'node:path';

const ROOT = new URL('..', import.meta.url).pathname;
const GAME = join(ROOT, 'game');
const OUT = join(ROOT, 'screenshots');
const MIME = { '.html': 'text/html', '.js': 'text/javascript' };
const SHOTS = [['1-gate', 'gate'], ['2-dock', 'dock'], ['3-landing', 'landing'], ['4-cockpit', 'cockpit']];
const secondRun = process.argv.includes('--second');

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
const outDir = secondRun ? '/tmp/lakeside-shots2' : OUT;
await mkdir(outDir, { recursive: true });
for (const [file, shot] of SHOTS) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(`${base}/index.html?shot=${shot}&seed=1`, { waitUntil: 'load' });
  await page.waitForFunction(() => window.__shotReady, null, { timeout: 60000 }); // SwiftShader ~4 FPS: 60 frames can take >15 s (cockpit shot hit the old 15 s cap at 27 Nov 00:00 WIB with zero errors)
  await page.waitForTimeout(300);
  await page.screenshot({ path: join(outDir, file + '.jpg'), type: 'jpeg', quality: 80 });
  const stats = await page.evaluate(() => ({ calls: window.__renderStats.calls, tris: window.__renderStats.tris }));
  console.log(file, shot, 'errors=' + errors.length, 'calls=' + stats.calls, 'tris=' + stats.tris, errors.join(' | '));
  await page.close();
}
await browser.close();
server.close();
console.log('shots written to ' + outDir);
