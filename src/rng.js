// rng.js — seeded randomness for Lakeside Rescue. No Math.random anywhere in
// gameplay or render code; every random value derives from a seed so the same
// seed builds the same world, the same shots, the same physics.
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Deterministic 2D value noise from integer coordinates (hash-based, seed-free
// but fixed constants — the world shape is a function of position only).
function hash2(ix, iz) {
  let h = (ix * 374761393 + iz * 668265263) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return (((h ^ (h >>> 16)) >>> 0) / 4294967296) * 2 - 1;
}
function smooth(t) { return t * t * (3 - 2 * t); }
export function valueNoise2(x, z) {
  const ix = Math.floor(x), iz = Math.floor(z);
  const fx = x - ix, fz = z - iz;
  const a = hash2(ix, iz), b = hash2(ix + 1, iz);
  const c = hash2(ix, iz + 1), d = hash2(ix + 1, iz + 1);
  const u = smooth(fx), v = smooth(fz);
  return (a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v);
}
export function fbm2(x, z) {
  return valueNoise2(x, z) * 0.55
    + valueNoise2(x * 2.13 + 7.7, z * 2.13 + 3.1) * 0.30
    + valueNoise2(x * 4.31 + 13.5, z * 4.31 + 9.2) * 0.15;
}
