// main.js — boot + fixed-timestep loop for Lakeside Rescue.
// Sim (world.js) and render (render.js) are split: the sim owns every rule,
// the renderer only draws state. Test hooks: window.__world, window.__shotReady.
import { createWorld, stepWorld, resetWorld, DT } from './world.js';
import { createGL, makeMesh, meshFromFaces, box } from './gl.js';
import { createScene, renderFrame } from './render.js';
import * as scenery from './scenery.js';
import { buildPlaneMesh, buildPropMesh, buildSprayMesh, buildNoseMesh } from './aircraft.js';
import { buildCockpit } from './cockpit.js';
import { createHUD, updateHUD } from './hud.js';
import { createAudio } from './audio.js';
import { createInput } from './input.js';
import { applyShot, SHOTS } from './shots.js';

const params = new URLSearchParams(location.search);
const shotName = params.get('shot');
const seed = parseInt(params.get('seed') || '1', 10) || 1;
const shotMode = SHOTS.includes(shotName);

const canvas = document.getElementById('game');
const hud = createHUD(document);
const input = createInput();
const audio = createAudio(); // eager AudioContext at boot (L-08), resumed on gesture
const world = createWorld(seed);
window.__world = world;
window.__shotReady = false;
window.__renderStats = { calls: 0, tris: 0 };

let camera = 'chase';
let paused = false;
let throttle = 0;
let frames = 0;
let lastEventCount = 0;
let renderer = null;
let scene = null;

function buildRenderer() {
  // ?aa=0 disables MSAA (diagnostic hook: software renderers pay ~4x for it).
  const aa = params.get('aa') !== '0';
  renderer = createGL(canvas, aa);
  scene = createScene(renderer, {
    terrain: scenery.buildTerrainMesh,
    water: scenery.buildWaterMesh,
    sky: scenery.buildSkyMesh,
    sun: scenery.buildSunMesh,
    clouds: scenery.buildCloudMesh,
    gates: scenery.buildGateMesh,
    buoys: scenery.buildBuoyMesh,
    dock: scenery.buildDockMesh,
    dockLights: scenery.buildDockLightsMesh,
    lighthouse: scenery.buildLighthouseMesh,
    trees: scenery.buildTreeMesh,
    lane: scenery.buildLaneMesh,
    plane: buildPlaneMesh,
    prop: buildPropMesh,
    cockpit: buildCockpit,
    nose: buildNoseMesh,
    spray: buildSprayMesh,
    beacon: (r) => makeMesh(r, meshFromFaces(box(0, 0, 0, 3, 3, 3, [1.0, 0.75, 0.15]))),
    shadow: scenery.buildShadowMesh,
    burstRing: scenery.buildBurstRingMesh,
    shard: scenery.buildShardMesh,
  });
}

function resize() {
  const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
  canvas.width = Math.floor(window.innerWidth * dpr);
  canvas.height = Math.floor(window.innerHeight * dpr);
}
window.addEventListener('resize', resize);
resize();

canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); window.__contextLost = true; });
canvas.addEventListener('webglcontextrestored', () => {
  buildRenderer();
  window.__contextLost = false;
  window.__contextRestored = true;
});

try {
  buildRenderer();
} catch (err) {
  document.getElementById('fatal').textContent = 'WebGL failed: ' + err.message;
}

if (shotMode) {
  camera = applyShot(world, shotName);
  throttle = world.throttle;
}

function startGame() {
  audio.resume();
  resetWorld(world);
  throttle = 0.35;
  paused = false;
  lastEventCount = 0;
}

document.getElementById('btn-start').addEventListener('click', startGame);
document.getElementById('btn-retry').addEventListener('click', startGame);
document.getElementById('btn-start2').addEventListener('click', startGame);
window.addEventListener('keydown', (e) => {
  audio.resume();
  if (e.key === 'Enter' && world.phase === 'title') startGame();
  if ((e.key === 'r' || e.key === 'R') && world.phase !== 'title') startGame();
  if ((e.key === 'p' || e.key === 'P') && world.phase === 'flying') paused = !paused;
  if (e.key === 'c' || e.key === 'C') camera = camera === 'chase' ? 'cockpit' : 'chase';
  if (e.key === 'm' || e.key === 'M') audio.setMuted(!audio.muted);
});

let last = performance.now();
let acc = 0;
function frame(now) {
  requestAnimationFrame(frame);
  const dtReal = Math.min(0.1, (now - last) / 1000);
  last = now;
  frames++;

  if (!shotMode && world.phase === 'flying' && !paused) {
    // Throttle from held keys.
    if (input.throttleUp()) throttle = Math.min(1, throttle + dtReal * 0.7);
    if (input.throttleDown()) throttle = Math.max(0, throttle - dtReal * 0.7);
    const before = { pitch: world.pitch, throttle: world.throttle };
    input.markLatencyStart(before);
    acc += dtReal;
    let steps = 0;
    while (acc >= DT && steps < 5) {
      stepWorld(world, DT, { pitch: input.pitch(), bank: input.bank(), throttle });
      acc -= DT; steps++;
    }
    const lat = input.checkLatency(performance.now(), { pitch: world.pitch, throttle: world.throttle });
    if (lat !== null && world.latencyMs === 0) world.latencyMs = Math.round(lat);
    // Audio cues on new events.
    if (world.events.length > lastEventCount) {
      const ev = world.events[world.events.length - 1];
      if (ev.kind === 'gate' || ev.kind === 'pickup' || ev.kind === 'win') audio.chime();
      if (ev.kind === 'hit' || ev.kind === 'crash') audio.thud();
      lastEventCount = world.events.length;
    }
    audio.update(world);
  }

  if (!window.__contextLost && renderer) {
    const stats = renderFrame(renderer, scene, world, camera, world.time, canvas.width, canvas.height);
    window.__renderStats = stats;
  }
  // ?nohud=1 skips the DOM HUD (diagnostic hook for profiling the GL cost).
  if (params.get('nohud') !== '1') updateHUD(hud, world);
  if (shotMode && frames >= 60) window.__shotReady = true;
}
requestAnimationFrame(frame);
