// first-use.mjs — QA step 4: cold-player check. A fresh player with no
// knowledge of the game must: see the title, start with one key/click,
// understand the objective, get a visible response to the first input,
// and be airborne heading for gate 1 within 30 s. Must-hold conditions.
import { chromium } from 'playwright-core';
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { join, extname } from 'node:path';

const EXE = '/home/hatch/.cache/ms-playwright/chromium_headless_shell-1187/chrome-linux/headless_shell';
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
const browser = await chromium.launch({ executablePath: EXE, args: ['--no-sandbox', '--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });

const results = [];
function must(name, cond, extra = '') { results.push([name, !!cond, extra]); console.log((cond ? 'PASS  ' : 'FAIL  ') + name + (extra ? ' — ' + extra : '')); }

await page.goto(base + '/index.html', { waitUntil: 'load' });
await page.waitForTimeout(2000);
must('title overlay visible on load', await page.isVisible('#overlay-title'));
must('objective banner reads before start', (await page.textContent('#hud-objective')).includes('PRESS ENTER'));
must('start hint visible', (await page.textContent('#hud-hint')).includes('Shift'));

// Start with Enter (cold player, no click).
await page.keyboard.press('Enter');
await page.waitForTimeout(800);
const started = await page.evaluate(() => window.__world.phase);
must('Enter starts the game', started === 'flying', 'phase=' + started);
must('objective names gate 1 after start', (await page.textContent('#hud-objective')).includes('GATE 1'));

// First input: hold Shift, watch speed/throttle respond in-page.
const t0 = Date.now();
await page.keyboard.down('Shift');
let responded = null;
for (let i = 0; i < 40; i++) {
  const s = await page.evaluate(() => ({ thr: window.__world.throttle, spd: window.__world.speed, lat: window.__world.latencyMs }));
  if (s.thr > 0.4) { responded = { ms: Date.now() - t0, lat: s.lat, spd: s.spd }; break; }
  await new Promise((r) => setTimeout(r, 50));
}
await page.keyboard.up('Shift');
must('first throttle input responds', !!responded, responded ? JSON.stringify(responded) : 'no response in 2s');
must('in-page input latency <= 100ms', responded && responded.lat > 0 && responded.lat <= 100, responded ? 'latencyMs=' + responded.lat : 'n/a');

// Fly: hold Shift + gentle nose-up, check airborne + closing on gate 1 in 30 s.
await page.keyboard.down('Shift');
await page.keyboard.down('w');
const start = await page.evaluate(() => ({ z: window.__world.pos[2], d: Math.hypot(window.__world.pos[0] - 0, window.__world.pos[2] - 180) }));
let airborneAt = null, closedAt = null;
for (let i = 0; i < 30; i++) {
  const s = await page.evaluate(() => ({ air: window.__world.airborne, y: window.__world.pos[1], spd: window.__world.speed, d: Math.hypot(window.__world.pos[0] - 0, window.__world.pos[2] - 180), phase: window.__world.phase }));
  if (s.air && s.y > 2 && !airborneAt) airborneAt = i;
  if (s.d < start.d - 50 && !closedAt) closedAt = i;
  if (airborneAt !== null && closedAt !== null) break;
  await new Promise((r) => setTimeout(r, 1000));
}
await page.keyboard.up('Shift');
await page.keyboard.up('w');
must('airborne within 30 s of start', airborneAt !== null, airborneAt === null ? 'never airborne' : 'airborne at ~' + airborneAt + 's');
must('closing on gate 1 within 30 s', closedAt !== null, closedAt === null ? 'distance never shrank 50m' : 'closing at ~' + closedAt + 's');

// Pause, camera, mute, restart all work without errors.
await page.keyboard.press('p');
await page.waitForTimeout(300);
const pausedY = await page.evaluate(() => window.__world.pos[1]);
await page.waitForTimeout(600);
const pausedY2 = await page.evaluate(() => window.__world.pos[1]);
must('P pauses the sim', pausedY === pausedY2, `y ${pausedY} -> ${pausedY2}`);
await page.keyboard.press('p');
await page.keyboard.press('c');
await page.waitForTimeout(300);
await page.keyboard.press('m');
await page.keyboard.press('r');
await page.waitForTimeout(500);
const afterR = await page.evaluate(() => ({ phase: window.__world.phase, gates: window.__world.gatesPassed }));
must('R restarts the mission', afterR.phase === 'flying' && afterR.gates === 0, JSON.stringify(afterR));
must('zero console/page errors throughout', errors.length === 0, errors.join(' | '));

await browser.close();
server.close();
const fails = results.filter((r) => !r[1]).length;
console.log(fails === 0 ? 'FIRST-USE PASS' : `FIRST-USE FAIL (${fails})`);
process.exit(fails ? 1 : 0);
