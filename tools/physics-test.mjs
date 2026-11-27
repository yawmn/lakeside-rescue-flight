// physics-test.mjs — headless sim test (no browser). Imports world.js directly.
// Asserts: takeoff works, a gate pass registers, a gentle water landing after
// pickup WINS, a hard arrival costs hull, terrain contact crashes.
import { createWorld, stepWorld, resetWorld, GATES, DOCK, LANE, DT } from '../game/src/world.js';

let pass = 0, fail = 0;
function check(name, cond, extra = '') {
  if (cond) { pass++; console.log('PASS  ' + name); }
  else { fail++; console.log('FAIL  ' + name + ' ' + extra); }
}
function run(w, input, seconds) {
  const n = Math.round(seconds / DT);
  for (let i = 0; i < n && w.phase === 'flying'; i++) stepWorld(w, DT, input);
}

// 1. Takeoff: full throttle + nose up from the water.
{
  const w = createWorld(1); resetWorld(w);
  run(w, { pitch: 1, bank: 0, throttle: 0.9 }, 12);
  check('takeoff becomes airborne', w.airborne && w.pos[1] > 2, 'air=' + w.airborne + ' alt=' + w.pos[1].toFixed(1) + ' spd=' + w.speed.toFixed(1));
}

// 2. Gate pass registers when flown through the ring.
{
  const w = createWorld(1); resetWorld(w);
  w.airborne = true; w.pos = [GATES[0].x, GATES[0].y, GATES[0].z + 30]; w.speed = 40; w.heading = 0;
  run(w, { pitch: 0, bank: 0, throttle: 0.7 }, 2);
  check('gate 1 passes', w.gatesPassed === 1, 'gates=' + w.gatesPassed);
}

// 3. Gentle water landing after pickup WINS.
{
  const w = createWorld(1); resetWorld(w);
  w.airborne = true; w.pickedUp = true; w.gatesPassed = 6;
  w.pos = [0, 3, 180]; w.heading = Math.PI; w.speed = 26; w.pitch = -0.05;
  run(w, { pitch: -0.15, bank: 0, throttle: 0.3 }, 30);
  check('gentle landing wins', w.phase === 'won', 'phase=' + w.phase + ' score=' + w.score + ' vspeed=' + w.touchdownVspeed.toFixed(2));
  check('gentle landing score > 300', w.score > 300, 'score=' + w.score);
}

// 4. Hard arrival costs hull (steep fast dive into the lane).
{
  const w = createWorld(1); resetWorld(w);
  w.airborne = true; w.pickedUp = true; w.gatesPassed = 6;
  w.pos = [0, 40, 520]; w.heading = 0; w.speed = 55; w.pitch = -0.38;
  run(w, { pitch: -1, bank: 0, throttle: 1 }, 10);
  check('hard arrival costs hull or crashes', w.hull < 100 || w.phase === 'crashed', 'hull=' + w.hull + ' phase=' + w.phase);
}

// 5. Terrain contact crashes.
{
  const w = createWorld(1); resetWorld(w);
  w.airborne = true; w.pos = [420, 10, 0]; w.speed = 40;
  run(w, { pitch: 0, bank: 0, throttle: 0.7 }, 3);
  check('terrain hit crashes', w.phase === 'crashed', 'phase=' + w.phase);
}

// 6. Fuel runs out eventually at full throttle (no free lunch).
{
  const w = createWorld(1); resetWorld(w);
  w.airborne = true; w.pos = [0, 60, 0]; w.speed = 40;
  run(w, { pitch: 0, bank: 0, throttle: 1 }, 400);
  check('fuel exhaustion fails', w.phase === 'failed' || w.phase === 'crashed', 'phase=' + w.phase + ' fuel=' + w.fuel.toFixed(1));
}

console.log(`\nphysics: ${pass} PASS / ${fail} FAIL`);
process.exit(fail ? 1 : 0);
