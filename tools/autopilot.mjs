// autopilot.mjs — QA step 3: Playwright bot playtest. Drives the REAL game
// with the REAL keyboard (Shift/Ctrl throttle, W/S pitch, A/D bank) from
// window.__world state, steering toward the next target each tick. Proves the
// loop: start → 6 gates → pickup → landing → score. No analytic shortcut:
// steering is proportional control on live state, re-evaluated every tick.
// Usage: node tools/autopilot.mjs [port] — serves game/ itself.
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
page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
page.on('console', (m) => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
await page.goto(base + '/index.html', { waitUntil: 'load' });
await page.waitForTimeout(1500);
await page.click('#btn-start');

const held = new Set();
async function setKey(key, down) {
  if (down && !held.has(key)) { held.add(key); await page.keyboard.down(key); }
  if (!down && held.has(key)) { held.delete(key); await page.keyboard.up(key); }
}

const t0 = Date.now();
let firstGateAt = null, pickupAt = null, lastGates = 0, softlockWindows = 0, lastProgressAt = Date.now();
let frames0 = 0, result = null, lastLogAt = 0, lastDistAt = Date.now(), anchorX = 0, anchorZ = 380;
const BUDGET_MS = parseInt(process.env.AP_BUDGET_MS || '260000', 10); // raised for slow software rendering (SwiftShader) after terrain N=120
while (Date.now() - t0 < BUDGET_MS) {
  const w = await page.evaluate(() => {
    const s = window.__world;
    return { phase: s.phase, x: s.pos[0], y: s.pos[1], z: s.pos[2], heading: s.heading, speed: s.speed, throttle: s.throttle, gates: s.gatesPassed, picked: s.pickedUp, score: s.score, fuel: s.fuel, timer: s.timer, air: s.airborne, frames: s.frames, latencyMs: s.latencyMs };
  });
  if (w.phase !== 'flying') { result = w; break; }
  if (w.gates > lastGates) { lastGates = w.gates; if (w.gates === 1) firstGateAt = (Date.now() - t0) / 1000; }
  if (w.picked && !pickupAt) { pickupAt = (Date.now() - t0) / 1000; }
  frames0 = w.frames;

  // Target: next gate, then dock, then lane centre.
  const GATES = [[0, 14, 180], [-60, 16, 0], [70, 15, -180], [-40, 18, -420], [60, 16, -650], [0, 14, -850]];
  let tx, ty, tz, mode;
  if (w.gates < 6) { [tx, ty, tz] = GATES[w.gates]; mode = 'gate'; }
  else if (!w.picked) { tx = 0; ty = 6; tz = -980; mode = 'dock'; }
  else { tx = 0; ty = 3; tz = 380; mode = 'lane'; }
  const dx = tx - w.x, dz = tz - w.z;
  const dist = Math.hypot(dx, dz);
  // Soft-lock = the plane stays within 15 m of one spot for 30 s (truly
  // stuck). Earlier distance-to-target counters fired false positives: a
  // near-miss on a gate (best 24–28 m, just outside the 24 m sphere) plus a
  // wide turn-around takes >30 s to beat, while the plane is manoeuvring
  // and always recovers — runs 7/8 both won after exactly that pattern.
  const moved = Math.hypot(w.x - anchorX, w.z - anchorZ);
  if (moved > 15) { anchorX = w.x; anchorZ = w.z; lastDistAt = Date.now(); }
  else if (Date.now() - lastDistAt > 30000) { softlockWindows++; console.log(`SOFTLOCK-WINDOW t=${((Date.now() - t0) / 1000).toFixed(0)}s mode=${mode} pos=(${w.x.toFixed(0)},${w.y.toFixed(1)},${w.z.toFixed(0)}) spd=${w.speed.toFixed(1)}`); lastDistAt = Date.now(); anchorX = w.x; anchorZ = w.z; }
  if (Date.now() - lastLogAt > 10000) {
    lastLogAt = Date.now();
    console.log(`t=${((Date.now() - t0) / 1000).toFixed(0)}s mode=${mode} pos=(${w.x.toFixed(0)},${w.y.toFixed(1)},${w.z.toFixed(0)}) hdg=${w.heading.toFixed(2)} spd=${w.speed.toFixed(1)} thr=${w.throttle.toFixed(2)} air=${w.air} dist=${dist.toFixed(0)} fuel=${w.fuel.toFixed(0)} timer=${w.timer.toFixed(0)}`);
  }
  const desiredHeading = Math.atan2(dx, -dz);
  let dh = desiredHeading - w.heading;
  while (dh > Math.PI) dh -= 2 * Math.PI;
  while (dh < -Math.PI) dh += 2 * Math.PI;
  // Desired altitude: gate height when far, blend down near dock/lane.
  let targetAlt = ty;
  if (mode === 'lane') targetAlt = dist < 80 ? 0 : Math.max(2, Math.min(25, dist * 0.06));
  if (mode === 'dock') targetAlt = Math.max(4, Math.min(18, dist * 0.04));
  const altErr = targetAlt - w.y;
  const pitchCmd = Math.max(-0.7, Math.min(0.7, altErr * 0.08 + (w.air ? 0 : 0.4)));
  // Gentler bank when close to the target: full gain makes the plane
  // oscillate around the lane centre instead of settling onto it.
  const bankGain = dist < 100 ? 1.2 : 2.2;
  const bankCmd = Math.max(-1, Math.min(1, dh * bankGain));
  // Throttle: fast when far, slow near a target so the turn radius shrinks
  // and the gate/lane stays hittable (run 2 orbited gate 6 at 51 m/s).
  let thrTarget = 0.85;
  if (!w.air) thrTarget = 0.9;
  if (mode === 'gate' && dist < 250) thrTarget = 0.55;
  if (mode === 'gate' && dist < 120) thrTarget = 0.45;
  if (mode === 'dock' && dist < 200) thrTarget = 0.45;
  if (mode === 'dock' && dist < 80) thrTarget = 0.35;
  if (mode === 'lane' && dist < 400) thrTarget = 0.45;
  if (mode === 'lane' && dist < 150) thrTarget = 0.3;
  if (mode === 'lane' && dist < 60) thrTarget = 0.25;
  await setKey('Shift', w.throttle < thrTarget - 0.03);
  await setKey('Control', w.throttle > thrTarget + 0.03);
  await setKey('w', pitchCmd > 0.05);
  await setKey('s', pitchCmd < -0.05);
  await setKey('d', bankCmd > 0.15);
  await setKey('a', bankCmd < -0.15);
  await new Promise((r) => setTimeout(r, 110));
}
for (const k of [...held]) await page.keyboard.up(k);
const final = result || await page.evaluate(() => {
  const s = window.__world;
  return { phase: s.phase, gates: s.gatesPassed, picked: s.pickedUp, score: s.score, fuel: +s.fuel.toFixed(1), timer: +s.timer.toFixed(1), frames: s.frames, latencyMs: s.latencyMs };
});
console.log(JSON.stringify({
  elapsedSec: +((Date.now() - t0) / 1000).toFixed(1),
  firstGateAt, pickupAt, softlockWindows, errors,
  framesAdvanced: final.frames, ...final,
}, null, 1));
await browser.close();
server.close();
process.exit(final.phase === 'won' ? 0 : 1);
