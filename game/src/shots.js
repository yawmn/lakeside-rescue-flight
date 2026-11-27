// shots.js — deterministic screenshot presets for Lakeside Rescue.
// ?shot=gate|dock|landing|cockpit&seed=1 frames a settled scene and freezes
// the sim (frozen time), so re-running the driver reproduces the same
// composition. The cover (gate) is the lowest mid-action pass over the lake.
export const SHOTS = ['gate', 'dock', 'landing', 'cockpit'];

export function applyShot(world, name) {
  world.phase = 'flying';
  world.time = 42; // fixed render time: clouds, spray and prop are deterministic
  world.fuel = 78; world.hull = 92; world.timer = 187;
  world.airborne = true; world.onWater = false; world.spray = 0;
  world.events = [];
  if (name === 'gate') {
    world.pos = [6, 12, 300]; world.heading = 0.04; world.pitch = 0.02; world.roll = 0.08;
    world.speed = 45; world.throttle = 0.8; world.gatesPassed = 0; world.pickedUp = false;
    world.score = 0;
    world.events.push({ t: 42, kind: 'gate', text: 'Gate 1 / 6 ahead — fly through the ring!' });
    return 'chase';
  }
  if (name === 'dock') {
    // Closer than v1 (z -925 → -948): the bigger dock + survivor + lamps now
    // fill the frame instead of reading as a small brown box 55 m away.
    world.pos = [0, 6, -948]; world.heading = 0; world.pitch = -0.02; world.roll = 0;
    world.speed = 30; world.throttle = 0.5; world.gatesPassed = 6; world.pickedUp = false;
    world.score = 600;
    world.events.push({ t: 42, kind: 'pickup', text: 'All gates clear — slow down at the dock!' });
    return 'chase';
  }
  if (name === 'landing') {
    // Low over the water north of the lane, nose toward it (heading PI = +Z).
    // z=250 keeps gate 1 (z=180) behind the camera.
    world.pos = [0, 5, 250]; world.heading = Math.PI; world.pitch = -0.06; world.roll = 0;
    world.speed = 30; world.throttle = 0.35; world.gatesPassed = 6; world.pickedUp = true;
    world.score = 800; world.spray = 0;
    world.events.push({ t: 42, kind: 'win', text: 'Survivor aboard — land gently in the lane!' });
    return 'chase';
  }
  // cockpit
  world.pos = [-38, 17, 60]; world.heading = 0.08; world.pitch = 0.01; world.roll = -0.05;
  world.speed = 48; world.throttle = 0.85; world.gatesPassed = 2; world.pickedUp = false;
  world.score = 200;
  world.events.push({ t: 42, kind: 'gate', text: 'Gate 2 / 6 cleared — +100' });
  return 'cockpit';
}
