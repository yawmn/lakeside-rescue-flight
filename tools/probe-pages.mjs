import http from 'node:http';
import { chromium } from 'playwright-core';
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
const EXE = process.env.CHROME || '/home/hatch/.cache/ms-playwright/chromium-1187/chrome-linux/chrome';
const browser = await chromium.launch({ executablePath: EXE, args: ['--no-sandbox', '--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });

async function probe(name, ctxOpts, doPlay) {
  const ctx = await browser.newContext(ctxOpts);
  const page = await ctx.newPage();
  const errors = [], failed = [], logs = [];
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); else if (m.type() === 'log') logs.push(m.text()); });
  page.on('pageerror', e => errors.push('PAGEERROR: ' + e.message));
  page.on('requestfailed', r => failed.push(r.url() + ' :: ' + (r.failure()?.errorText || '')));
  page.on('response', r => { if (r.status() >= 400) failed.push(r.url() + ' :: HTTP ' + r.status()); });
  await page.goto(URL, { waitUntil: 'networkidle', timeout: 30000 });
  await page.waitForTimeout(2500);
  const before = await page.evaluate(() => ({
    hasCanvas: !!document.querySelector('canvas'),
    canvasSize: (() => { const c = document.querySelector('canvas'); return c ? [c.width, c.height] : null; })(),
    world: !!window.__world,
    shotReady: !!window.__shotReady,
    bodyText: document.body.innerText.slice(0, 400),
    overlays: [...document.querySelectorAll('.overlay')].map(o => ({ visible: o.offsetParent !== null, text: o.innerText.slice(0,120) })),
  }));
  await page.screenshot({ path: `/tmp/probe-${name}-loaded.jpg`, quality: 80 });
  // try to start: click center / start button
  const btn = await page.$('button');
  let clicked = false;
  if (btn) { try {
    if (ctxOpts.hasTouch) { const b = await btn.boundingBox(); await page.touchscreen.tap(b.x + b.width/2, b.y + b.height/2); clicked = 'touch-tap-button'; }
    else { await btn.click({ timeout: 3000 }); clicked = 'button'; }
  } catch (e) { clicked = 'button-failed: ' + e.message; } }
  if (!clicked) { await page.mouse.click(640, 360); clicked = 'canvas-center'; await page.keyboard.press('Enter'); clicked += '+Enter'; }
  await page.waitForTimeout(3000);
  const after = await page.evaluate(() => ({
    world: !!window.__world,
    state: window.__world ? { mode: window.__world.mode, started: window.__world.started, paused: window.__world.paused } : null,
    shotReady: !!window.__shotReady,
  }));
  await page.screenshot({ path: `/tmp/probe-${name}-started.jpg`, quality: 80 });
  if (doPlay) {
    // hold throttle + pitch keys, see if plane moves
    await page.keyboard.down('Shift');
    await page.keyboard.down('KeyW');
    await page.waitForTimeout(4000);
    await page.keyboard.up('Shift'); await page.keyboard.up('KeyW');
    const played = await page.evaluate(() => window.__world ? { pos: window.__world.plane?.pos, speed: window.__world.plane?.speed, throttle: window.__world.plane?.throttle } : null);
    await page.screenshot({ path: `/tmp/probe-${name}-played.jpg`, quality: 80 });
    console.log(`=== ${name} PLAYED ===`, JSON.stringify(played));
  }
  console.log(`=== ${name} ===`);
  console.log('loaded:', JSON.stringify(before, null, 1));
  console.log('clicked:', clicked);
  console.log('after start:', JSON.stringify(after));
  console.log('console errors:', JSON.stringify(errors));
  console.log('failed requests:', JSON.stringify(failed));
  await ctx.close();
}

await probe('desktop', { viewport: { width: 1280, height: 720 } }, true);
await probe('mobile', { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }, false);
await browser.close();
server.close();
console.log('DONE');
