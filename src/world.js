// world.js — the simulation for Lakeside Rescue. Pure logic, no DOM, no WebGL,
// importable from Node for headless physics tests. Fixed timestep 1/60 is
// applied by the caller; step() advances exactly dt.
import { clamp, angleDiff } from './vec.js';
import { fbm2 } from './rng.js';

export const DT = 1 / 60;
export const TIME_LIMIT = 240;
export const GATE_RADIUS = 24;

// Buoy gates down the lake, in order. y is the ring centre height.
export const GATES = [
  { x: 0, y: 14, z: 180 },
  { x: -60, y: 16, z: 0 },
  { x: 70, y: 15, z: -180 },
  { x: -40, y: 18, z: -420 },
  { x: 60, y: 16, z: -650 },
  { x: 0, y: 14, z: -850 },
];
export const DOCK = { x: 0, y: 0, z: -980 };
export const LANE = { x: 0, zMin: 300, zMax: 460, halfW: 25 };
export const START = { x: 0, y: 1, z: 380, heading: 0 };

// Terrain height: 0 inside the lake corridor, rising mountains outside it,
// plus a pine-island bump in the lake at (-90, -300).
export function terrainHeight(x, z) {
  const dx = Math.max(0, Math.abs(x) - 170);
  const dz = z < -1060 ? -1060 - z : z > 520 ? z - 520 : 0;
  const d = Math.sqrt(dx * dx + dz * dz);
  let h = 0;
  if (d > 0) {
    const t = Math.min(1, d / 240);
    h = Math.pow(t, 1.6) * (58 + 48 * fbm2(x * 0.008, z * 0.008)) + d * 0.03;
  }
  // Pine island bump.
  const ix = x + 90, iz = z + 300;
  const id = Math.sqrt(ix * ix + iz * iz);
  if (id < 70) h += 9 * (1 - id / 70) * (1 - id / 70);
  return h;
}

export function createWorld(seed = 1) {
  return {
    seed,
    phase: 'title', // title | flying | won | crashed | failed
    time: 0,
    timer: TIME_LIMIT,
    fuel: 100,
    hull: 100,
    score: 0,
    gatesPassed: 0,
    pickedUp: false,
    pos: [START.x, START.y, START.z],
    heading: START.heading,
    pitch: 0,
    roll: 0,
    speed: 0,
    throttle: 0,
    vspeed: 0,
    airborne: false,
    onWater: true,
    spray: 0,
    touchdownVspeed: 0,
    landedSmooth: false,
    endReason: '',
    events: [], // {t, kind, text}
    latencyMs: 0,
    frames: 0,
  };
}

function pushEvent(w, kind, text) {
  w.events.push({ t: w.time, kind, text });
  if (w.events.length > 40) w.events.shift();
}

export function nextTarget(w) {
  if (w.gatesPassed < GATES.length) return { kind: 'gate', ...GATES[w.gatesPassed], label: 'GATE ' + (w.gatesPassed + 1) + ' / 6' };
  if (!w.pickedUp) return { kind: 'dock', ...DOCK, label: 'PICKUP AT THE DOCK' };
  return { kind: 'lane', x: LANE.x, y: 2, z: (LANE.zMin + LANE.zMax) / 2, label: 'LAND IN THE MARKED LANE' };
}

export function objectiveText(w) {
  if (w.phase === 'won') return 'RESCUED — LANDED SAFE';
  if (w.phase === 'crashed') return 'CRASHED — PRESS R';
  if (w.phase === 'failed') return w.endReason + ' — PRESS R';
  if (w.phase === 'title') return 'PRESS ENTER TO FLY';
  return nextTarget(w).label;
}

export function resetWorld(w) {
  const fresh = createWorld(w.seed);
  Object.assign(w, fresh);
  w.phase = 'flying';
}

// One fixed step. input: { pitch: -1..1, bank: -1..1, throttle: 0..1 }
export function stepWorld(w, dt, input) {
  if (w.phase !== 'flying') return;
  w.time += dt;
  w.frames++;
  w.timer -= dt;
  w.throttle = clamp(input.throttle ?? 0, 0, 1);
  const throttle = w.throttle;

  // Fuel: full throttle drains in ~220 s, idle much slower.
  w.fuel -= dt * (0.22 + 0.38 * throttle);
  if (w.fuel <= 0) { w.fuel = 0; w.phase = 'failed'; w.endReason = 'OUT OF FUEL'; pushEvent(w, 'fail', 'Out of fuel'); return; }
  if (w.timer <= 0) { w.timer = 0; w.phase = 'failed'; w.endReason = 'TIME UP'; pushEvent(w, 'fail', 'Time up'); return; }

  const targetSpeed = 10 + throttle * 48;
  w.speed += (targetSpeed - w.speed) * Math.min(1, dt * 0.9);

  // Pitch / roll ease toward the commanded values. Tighter banking than
  // v1: a 0.82 rad/s max turn rate keeps the gates hittable at speed.
  const pitchTarget = clamp(input.pitch ?? 0, -1, 1) * 0.38;
  const rollTarget = clamp(input.bank ?? 0, -1, 1) * 0.85;
  w.pitch += clamp(pitchTarget - w.pitch, -dt * 1.8, dt * 1.8);
  w.roll += clamp(rollTarget - w.roll, -dt * 2.5, dt * 2.5);

  // Banking turns the nose. Turn authority scales with speed.
  const turnAuthority = clamp(w.speed / 30, 0.3, 1.2);
  w.heading += w.roll * 0.8 * turnAuthority * dt;
  // Keep heading wrapped so HUD and steering math stay in [-PI, PI].
  if (w.heading > Math.PI) w.heading -= Math.PI * 2;
  if (w.heading < -Math.PI) w.heading += Math.PI * 2;

  const sink = w.speed < 20 ? (20 - w.speed) * 0.35 : 0;
  w.vspeed = w.speed * Math.sin(w.pitch) - sink;

  const fx = Math.sin(w.heading), fz = -Math.cos(w.heading);
  w.pos[0] += fx * w.speed * dt;
  w.pos[2] += fz * w.speed * dt;

  if (w.airborne || w.pos[1] > 0.05) {
    w.airborne = true; w.onWater = false;
    w.pos[1] += w.vspeed * dt;
    w.spray = 0;
    if (w.pos[1] <= 0) {
      // Water contact — the landing judgement.
      w.pos[1] = 0;
      w.touchdownVspeed = w.vspeed;
      const inLane = w.pickedUp && Math.abs(w.pos[0] - LANE.x) <= LANE.halfW
        && w.pos[2] >= LANE.zMin && w.pos[2] <= LANE.zMax;
      const hard = w.vspeed < -8 || w.speed > 55;
      if (hard) {
        w.hull -= 45;
        w.speed *= 0.55;
        w.airborne = false; w.onWater = true;
        pushEvent(w, 'hit', 'Hard water hit — hull ' + Math.max(0, Math.round(w.hull)));
        if (w.hull <= 0) { w.hull = 0; w.phase = 'crashed'; w.endReason = 'HULL LOST'; pushEvent(w, 'crash', 'Hull lost on the water'); return; }
      } else if (inLane) {
        w.airborne = false; w.onWater = true;
        w.landedSmooth = w.touchdownVspeed >= -2.5;
        w.score += 300 + (w.landedSmooth ? 150 : 0) + Math.round(w.timer * 2);
        w.phase = 'won';
        pushEvent(w, 'win', 'Landed safe — score ' + w.score);
        return;
      } else {
        w.airborne = false; w.onWater = true;
        w.speed *= 0.8;
        pushEvent(w, 'splash', 'Water touchdown');
      }
    }
  } else {
    // On the water: taxi, spray, and lift off once fast with nose up.
    w.pos[1] = 0;
    w.onWater = true;
    w.spray = clamp((w.speed - 12) / 20, 0, 1);
    if (w.speed > 27 && w.pitch > 0.08) {
      w.airborne = true; w.onWater = false; w.pos[1] = 0.4;
      pushEvent(w, 'takeoff', 'Airborne');
    }
    // Gentle arrival in the lane while taxiing after pickup also counts.
    if (w.pickedUp && Math.abs(w.pos[0] - LANE.x) <= LANE.halfW
      && w.pos[2] >= LANE.zMin && w.pos[2] <= LANE.zMax && w.speed < 38) {
      w.landedSmooth = true;
      w.score += 300 + 150 + Math.round(w.timer * 2);
      w.phase = 'won';
      pushEvent(w, 'win', 'Landed safe — score ' + w.score);
      return;
    }
  }

  // Terrain collision (mountains / island / shore). The lake floor is at
  // height 0, so only real terrain (height > 2) can be hit. Margin +4 (was
  // +1.2): the visual mesh still deviates up to ~3.8 m from this function
  // even at N=120, so the plane must crash just BEFORE visual contact,
  // never after passing through the slope. BUGFIX 28 Nov.
  const ground = terrainHeight(w.pos[0], w.pos[2]);
  if (ground > 2 && w.pos[1] < ground + 4) {
    w.hull = 0; w.phase = 'crashed'; w.endReason = 'HIT TERRAIN';
    pushEvent(w, 'crash', 'Hit terrain at ' + Math.round(w.pos[1]) + ' m');
    return;
  }

  // Gate pass: within the ring, at ring height.
  if (w.gatesPassed < GATES.length) {
    const g = GATES[w.gatesPassed];
    const dx = w.pos[0] - g.x, dy = w.pos[1] - g.y, dz = w.pos[2] - g.z;
    if (dx * dx + dy * dy + dz * dz < GATE_RADIUS * GATE_RADIUS) {
      w.gatesPassed++;
      w.score += 100;
      pushEvent(w, 'gate', 'Gate ' + w.gatesPassed + ' / 6 — +100');
    }
  }

  // Dock pickup: all gates done, low and slow near the dock.
  if (w.gatesPassed >= GATES.length && !w.pickedUp) {
    const dx = w.pos[0] - DOCK.x, dz = w.pos[2] - DOCK.z;
    if (dx * dx + dz * dz < 30 * 30 && w.pos[1] < 22 && w.speed < 45) {
      w.pickedUp = true;
      w.score += 200;
      pushEvent(w, 'pickup', 'Survivor aboard — +200 — head home!');
    }
  }
}

export function headingDeg(w) {
  let d = (-w.heading * 180) / Math.PI;
  d = ((d % 360) + 360) % 360;
  return d;
}
export { angleDiff };
