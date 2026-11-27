// aircraft.js — the hero seaplane, rebuilt (render polish 27 Nov 23:42 WIB).
// User critique: the old boxy model read as flat and "jadul". This version is
// a shaped seaplane: lathed fuselage with smooth normals (rounded nose,
// slimmer tail), tinted glass canopy bubble, tapered wings with dihedral,
// panel seams, nav lights, sleek lathed floats, and a spinning blurred prop
// disc + spinner cone. Forward = -Z, up = +Y, right = +X. One static mesh
// (plane) + one prop mesh. Deterministic: fixed segment counts, no Math.random.
import { makeMesh, meshFromFaces, box } from './gl.js';

const RED = [0.85, 0.16, 0.14];
const WHITE = [0.96, 0.95, 0.93];
const DARK = [0.16, 0.16, 0.19];
const GLASS = [0.2, 0.36, 0.48];
const NAV_RED = [1.0, 0.12, 0.1];
const NAV_GREEN = [0.1, 0.95, 0.25];
const DISC = [0.66, 0.69, 0.73];
const STREAK = [0.52, 0.55, 0.6];

// ---- mesh helpers -------------------------------------------------------

function mergeData(parts) {
  const positions = [], colours = [], normals = [], indices = [];
  let base = 0;
  for (const p of parts) {
    positions.push(...p.positions);
    colours.push(...p.colours);
    normals.push(...p.normals);
    for (const i of p.indices) indices.push(i + base);
    base += p.positions.length / 3;
  }
  return { positions, colours, normals, indices };
}

// Lathe an elliptical profile around the Z axis. stations: [{z, rx, ry}].
// Smooth normals from the profile slope (analytic cross product of the two
// surface tangents), so the fuselage reads as rounded metal, not faceted.
function latheData(stations, segments, color, cx = 0, cy = 0) {
  const positions = [], colours = [], normals = [], indices = [];
  const n = stations.length;
  const slope = (i) => {
    const a = stations[Math.max(0, i - 1)], b = stations[Math.min(n - 1, i + 1)];
    const dz = (b.z - a.z) || 1;
    return [(b.rx - a.rx) / dz, (b.ry - a.ry) / dz];
  };
  for (let i = 0; i < n; i++) {
    const s = stations[i];
    const [drx, dry] = slope(i);
    for (let j = 0; j <= segments; j++) {
      const th = (j / segments) * Math.PI * 2;
      const c = Math.cos(th), sn = Math.sin(th);
      positions.push(cx + s.rx * c, cy + s.ry * sn, s.z);
      colours.push(color[0], color[1], color[2]);
      // T_theta = (-rx*sin, ry*cos, 0); T_z = (drx*cos, dry*sin, 1);
      // n = normalize(T_theta x T_z) points outward.
      const tx = -s.rx * sn, ty = s.ry * c, tz = 0;
      const ux = drx * c, uy = dry * sn, uz = 1;
      let nx = ty * uz - tz * uy, ny = tz * ux - tx * uz, nz = tx * uy - ty * ux;
      const len = Math.hypot(nx, ny, nz) || 1;
      normals.push(nx / len, ny / len, nz / len);
    }
  }
  const ring = segments + 1;
  for (let i = 0; i < n - 1; i++) {
    for (let j = 0; j < segments; j++) {
      const a = i * ring + j, b = a + 1, c2 = (i + 1) * ring + j, d = c2 + 1;
      indices.push(a, c2, b, b, c2, d);
    }
  }
  return { positions, colours, normals, indices };
}

// Interpolate a radius from a station list at z.
function radiusAt(stations, z, key) {
  if (z <= stations[0].z) return stations[0][key];
  for (let i = 0; i < stations.length - 1; i++) {
    const a = stations[i], b = stations[i + 1];
    if (z >= a.z && z <= b.z) {
      const k = (z - a.z) / ((b.z - a.z) || 1);
      return a[key] + (b[key] - a[key]) * k;
    }
  }
  return stations[stations.length - 1][key];
}

// Tapered wing slab with dihedral, built from quad strips. span is full
// width, chord tapers root -> tip, y rises with |x| (dihedral).
function wingFaces(cx, cy, cz, span, rootChord, tipChord, thick, dihedral, col) {
  const faces = [];
  const xs = [-span / 2, -span / 4, 0, span / 4, span / 2];
  const chordAt = (x) => rootChord + (tipChord - rootChord) * (Math.abs(x) / (span / 2));
  const yAt = (x) => cy + dihedral * (Math.abs(x) / (span / 2));
  const V = (x, y, z) => [x, y, z, col[0], col[1], col[2]];
  for (let i = 0; i < xs.length - 1; i++) {
    const x0 = xs[i], x1 = xs[i + 1];
    const c0 = chordAt(x0), c1 = chordAt(x1);
    const y0 = yAt(x0), y1 = yAt(x1);
    const t = thick / 2;
    // Top.
    faces.push({ normal: [0, 1, 0], verts: [
      V(cx + x0, y0 + t, cz - c0 / 2), V(cx + x1, y1 + t, cz - c1 / 2),
      V(cx + x1, y1 + t, cz + c1 / 2), V(cx + x0, y0 + t, cz + c0 / 2)] });
    // Bottom.
    faces.push({ normal: [0, -1, 0], verts: [
      V(cx + x1, y1 - t, cz - c1 / 2), V(cx + x0, y0 - t, cz - c0 / 2),
      V(cx + x0, y0 - t, cz + c0 / 2), V(cx + x1, y1 - t, cz + c1 / 2)] });
    // Leading edge.
    faces.push({ normal: [0, 0, -1], verts: [
      V(cx + x0, y0 - t, cz - c0 / 2), V(cx + x1, y1 - t, cz - c1 / 2),
      V(cx + x1, y1 + t, cz - c1 / 2), V(cx + x0, y0 + t, cz - c0 / 2)] });
    // Trailing edge.
    faces.push({ normal: [0, 0, 1], verts: [
      V(cx + x1, y1 - t, cz + c1 / 2), V(cx + x0, y0 - t, cz + c0 / 2),
      V(cx + x0, y0 + t, cz + c0 / 2), V(cx + x1, y1 + t, cz + c1 / 2)] });
  }
  // Tip caps.
  const ct = tipChord, yt = yAt(span / 2), tt = thick / 2;
  faces.push({ normal: [1, 0, 0], verts: [
    V(cx + span / 2, yt - tt, cz - ct / 2), V(cx + span / 2, yt - tt, cz + ct / 2),
    V(cx + span / 2, yt + tt, cz + ct / 2), V(cx + span / 2, yt + tt, cz - ct / 2)] });
  faces.push({ normal: [-1, 0, 0], verts: [
    V(cx - span / 2, yt - tt, cz + ct / 2), V(cx - span / 2, yt - tt, cz - ct / 2),
    V(cx - span / 2, yt + tt, cz - ct / 2), V(cx - span / 2, yt + tt, cz + ct / 2)] });
  return faces;
}

// Thin beam between two points (diagonal strut), square cross-section.
function beamFaces(p0, p1, w, col) {
  const d = [p1[0] - p0[0], p1[1] - p0[1], p1[2] - p0[2]];
  const len = Math.hypot(d[0], d[1], d[2]) || 1;
  const u = [d[0] / len, d[1] / len, d[2] / len];
  let ref = Math.abs(u[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
  let a = [u[1] * ref[2] - u[2] * ref[1], u[2] * ref[0] - u[0] * ref[2], u[0] * ref[1] - u[1] * ref[0]];
  const al = Math.hypot(a[0], a[1], a[2]) || 1;
  a = [a[0] / al * w / 2, a[1] / al * w / 2, a[2] / al * w / 2];
  const b = [u[1] * a[2] - u[2] * a[1], u[2] * a[0] - u[0] * a[2], u[0] * a[1] - u[1] * a[0]];
  const bl = Math.hypot(b[0], b[1], b[2]) || 1;
  const bb = [b[0] / bl * w / 2, b[1] / bl * w / 2, b[2] / bl * w / 2];
  // corners: 0:(s0,-a,-b) 1:(s0,-a,+b) 2:(s0,+a,-b) 3:(s0,+a,+b)
  //          4:(s1,-a,-b) 5:(s1,-a,+b) 6:(s1,+a,-b) 7:(s1,+a,+b)
  const c = [];
  for (const s of [0, len]) {
    for (const sa of [-1, 1]) {
      for (const sb of [-1, 1]) {
        c.push([
          p0[0] + u[0] * s + a[0] * sa + bb[0] * sb,
          p0[1] + u[1] * s + a[1] * sa + bb[1] * sb,
          p0[2] + u[2] * s + a[2] * sa + bb[2] * sb,
        ]);
      }
    }
  }
  const V = (p) => [p[0], p[1], p[2], col[0], col[1], col[2]];
  const side = (i0, i1, i2, i3, nor) => ({ normal: nor, verts: [V(c[i0]), V(c[i1]), V(c[i2]), V(c[i3])] });
  const na = [a[0] * 2 / w, a[1] * 2 / w, a[2] * 2 / w];
  const nb = [bb[0] * 2 / w, bb[1] * 2 / w, bb[2] * 2 / w];
  return [
    side(0, 4, 5, 1, [-nb[0], -nb[1], -nb[2]]),
    side(2, 3, 7, 6, nb),
    side(0, 2, 6, 4, [-na[0], -na[1], -na[2]]),
    side(1, 5, 7, 3, na),
  ];
}

// ---- fuselage profile ---------------------------------------------------
const FUSE = [
  { z: -3.7, rx: 0.08, ry: 0.08 },
  { z: -3.4, rx: 0.55, ry: 0.62 },
  { z: -2.8, rx: 0.85, ry: 0.88 },
  { z: -2.0, rx: 0.98, ry: 0.95 },
  { z: -0.5, rx: 1.0, ry: 0.95 },
  { z: 1.0, rx: 0.95, ry: 0.9 },
  { z: 2.5, rx: 0.8, ry: 0.78 },
  { z: 3.6, rx: 0.6, ry: 0.6 },
  { z: 4.6, rx: 0.38, ry: 0.42 },
  { z: 5.2, rx: 0.1, ry: 0.12 },
];

export function buildPlaneMesh(r) {
  const parts = [];
  // Shaped fuselage (lathed, smooth normals).
  parts.push(latheData(FUSE, 20, RED));
  // White cheatline: thin strips following the fuselage sides.
  const stripeFaces = [];
  const V = (x, y, z, c) => [x, y, z, c[0], c[1], c[2]];
  const zs = [-2.6, -1.5, -0.5, 0.5, 1.5, 2.4];
  for (const sgn of [-1, 1]) {
    for (let i = 0; i < zs.length - 1; i++) {
      const z0 = zs[i], z1 = zs[i + 1];
      const r0 = radiusAt(FUSE, z0, 'rx') + 0.02, r1 = radiusAt(FUSE, z1, 'rx') + 0.02;
      stripeFaces.push({ normal: [sgn, 0, 0], verts: [
        V(sgn * r0, 0.28, z0, WHITE), V(sgn * r1, 0.28, z1, WHITE),
        V(sgn * r1, 0.62, z1, WHITE), V(sgn * r0, 0.62, z0, WHITE)] });
    }
  }
  parts.push(meshFromFaces(stripeFaces));
  // Panel seam rings (thin dark lathe bands around the fuselage).
  for (const z of [-0.8, 2.6]) {
    const rx = radiusAt(FUSE, z, 'rx'), ry = radiusAt(FUSE, z, 'ry');
    parts.push(latheData(
      [{ z: z - 0.045, rx: rx + 0.015, ry: ry + 0.015 }, { z: z + 0.045, rx: rx + 0.015, ry: ry + 0.015 }],
      20, DARK));
  }
  // Canopy: tinted glass bubble (lathed half-ellipsoid, smooth normals).
  parts.push(latheData([
    { z: -2.15, rx: 0.08, ry: 0.08 },
    { z: -1.95, rx: 0.5, ry: 0.36 },
    { z: -1.5, rx: 0.68, ry: 0.46 },
    { z: -1.0, rx: 0.68, ry: 0.46 },
    { z: -0.5, rx: 0.5, ry: 0.36 },
    { z: -0.28, rx: 0.08, ry: 0.08 },
  ], 16, GLASS, 0, 0.72));
  // Main wing (tapered, dihedral) + red tips.
  const faces = [];
  faces.push(...wingFaces(0, 1.05, 0.2, 11.5, 1.9, 1.2, 0.26, 0.35, WHITE));
  for (const sgn of [-1, 1]) {
    const cx = sgn * 5.35;
    const yTip = 1.05 + 0.35 * (5.35 / 5.75);
    faces.push(...wingFaces(cx, yTip, 0.2, 1.0, 1.32, 1.2, 0.28, 0.03, RED));
    // Wingtip nav light.
    faces.push(...box(sgn * 5.82, yTip, 0.2, 0.22, 0.22, 0.22, sgn < 0 ? NAV_RED : NAV_GREEN));
    // Aileron + flap separation lines on the wing top.
    const yA = 1.05 + 0.35 * (2.6 / 5.75) + 0.14;
    const yF = 1.05 + 0.35 * (1.4 / 5.75) + 0.14;
    faces.push(...box(sgn * 2.6, yA, 0.62, 0.07, 0.03, 0.7, DARK));
    faces.push(...box(sgn * 1.4, yF, 0.62, 0.07, 0.03, 0.7, DARK));
  }
  // Wing struts (fuselage -> wing).
  faces.push(...box(-1.6, 0.35, 0.2, 0.18, 1.1, 0.18, DARK));
  faces.push(...box(1.6, 0.35, 0.2, 0.18, 1.1, 0.18, DARK));
  // Tail: tapered horizontal stabiliser + swept vertical fin.
  faces.push(...wingFaces(0, 0.55, 4.7, 4.2, 1.1, 0.65, 0.16, 0.1, WHITE));
  faces.push({ normal: [1, 0, 0], verts: [
    V(0.09, 0.5, 3.9, RED), V(0.09, 0.5, 5.2, RED),
    V(0.09, 2.3, 5.05, RED), V(0.09, 2.3, 4.5, RED)] });
  faces.push({ normal: [-1, 0, 0], verts: [
    V(-0.09, 0.5, 5.2, RED), V(-0.09, 0.5, 3.9, RED),
    V(-0.09, 2.3, 4.5, RED), V(-0.09, 2.3, 5.05, RED)] });
  faces.push({ normal: [0, 0, -1], verts: [
    V(-0.09, 0.5, 3.9, RED), V(0.09, 0.5, 3.9, RED),
    V(0.09, 2.3, 4.5, RED), V(-0.09, 2.3, 4.5, RED)] });
  // Spinner cone (red, lathed).
  parts.push(latheData([
    { z: -3.98, rx: 0.03, ry: 0.03 },
    { z: -3.8, rx: 0.28, ry: 0.28 },
    { z: -3.55, rx: 0.4, ry: 0.4 },
    { z: -3.4, rx: 0.38, ry: 0.38 },
  ], 14, RED));
  // Twin floats: sleek lathed hulls (pointed nose, tapered tail) + red nose band.
  for (const sx of [-1.35, 1.35]) {
    parts.push(latheData([
      { z: -2.9, rx: 0.04, ry: 0.05 },
      { z: -2.5, rx: 0.3, ry: 0.32 },
      { z: -1.8, rx: 0.42, ry: 0.44 },
      { z: 0.0, rx: 0.43, ry: 0.45 },
      { z: 1.8, rx: 0.4, ry: 0.42 },
      { z: 2.6, rx: 0.28, ry: 0.3 },
      { z: 3.0, rx: 0.05, ry: 0.06 },
    ], 14, WHITE, sx, -1.55));
    parts.push(latheData([
      { z: -2.92, rx: 0.055, ry: 0.065 },
      { z: -2.5, rx: 0.315, ry: 0.335 },
      { z: -2.25, rx: 0.36, ry: 0.38 },
    ], 14, RED, sx, -1.55));
    // Float struts: vertical + diagonal to the fuselage.
    faces.push(...box(sx, -1.05, 0.2, 0.16, 0.9, 0.16, DARK));
    faces.push(...box(sx, -1.05, 1.4, 0.16, 0.9, 0.16, DARK));
    faces.push(...beamFaces([sx, -1.15, 1.2], [sx * 0.7, -0.35, 0.9], 0.16, DARK));
  }
  parts.push(meshFromFaces(faces));
  return makeMesh(r, mergeData(parts));
}

export function buildPropMesh(r) {
  // Blurred spinning disc: pale fan + radial streaks that rotate with it,
  // so the prop reads as a spinning blur instead of a flat blade cross.
  const positions = [], colours = [], normals = [], indices = [];
  const zDisc = -3.75, zStreak = -3.71, R = 1.55;
  positions.push(0, 0, zDisc);
  colours.push(DISC[0], DISC[1], DISC[2]);
  normals.push(0, 0, -1);
  const SEG = 40;
  for (let i = 0; i <= SEG; i++) {
    const a = (i / SEG) * Math.PI * 2;
    positions.push(Math.cos(a) * R, Math.sin(a) * R, zDisc);
    colours.push(DISC[0], DISC[1], DISC[2]);
    normals.push(0, 0, -1);
  }
  for (let i = 1; i <= SEG; i++) indices.push(0, i, i + 1);
  // Radial streaks (6 blades, thin dark quads on the disc face).
  const streakFaces = [];
  for (let k = 0; k < 6; k++) {
    const a = (k / 6) * Math.PI * 2 + 0.26;
    const dx = Math.cos(a), dy = Math.sin(a);
    const px = -dy, py = dx; // perpendicular, half-width 0.14
    const v = (sx, sy) => [sx, sy, zStreak, STREAK[0], STREAK[1], STREAK[2]];
    streakFaces.push({ normal: [0, 0, -1], verts: [
      v(dx * 0.3 + px * 0.1, dy * 0.3 + py * 0.1),
      v(dx * 1.45 + px * 0.1, dy * 1.45 + py * 0.1),
      v(dx * 1.45 - px * 0.1, dy * 1.45 - py * 0.1),
      v(dx * 0.3 - px * 0.1, dy * 0.3 - py * 0.1)] });
  }
  const streakData = meshFromFaces(streakFaces);
  const merged = mergeData([
    { positions, colours, normals, indices },
    streakData,
  ]);
  return makeMesh(r, merged);
}

export function buildSprayMesh(r) {
  // One small white puff; drawn many times with different model matrices.
  const faces = box(0, 0, 0, 1.6, 1.0, 1.6, [0.97, 0.98, 1.0]);
  return makeMesh(r, meshFromFaces(faces));
}

// ---- cockpit interior -----------------------------------------------------
// True first-person cockpit (user order 27 Nov 23:55 WIB: "camera cockpit
// harus dalam pesawat"). Plane-local coordinates (forward = -Z, up = +Y),
// drawn with planeModel() so the panel banks with the plane. The pilot eye
// sits at local (0, 1.02, -0.5) — see render.js cockpit camera. The panel
// top (y 0.85 at z -1.3) sits ~13 deg below the eye, so it fills the bottom
// ~40% of the frame; the cowling top (y 0.95 at z -2.0) sits ~2.7 deg down,
// so the ring ahead stays visible above the cowling and panel.
const PANEL = [0.13, 0.13, 0.16];
const PANEL_DARK = [0.09, 0.09, 0.11];
const FACE = [0.93, 0.9, 0.82];
const NEEDLE = [0.7, 0.1, 0.1];
const SCREEN_TEAL = [0.1, 0.85, 0.65];
const SCREEN_AMBER = [0.95, 0.7, 0.15];
const SCREEN_LINE = [0.9, 0.95, 0.95];

// Flat disc facing +Z (toward the pilot). No face culling in this renderer,
// so a single winding is enough.
function discData(cx, cy, cz, r, color, seg = 20) {
  const positions = [], colours = [], normals = [], indices = [];
  positions.push(cx, cy, cz);
  colours.push(color[0], color[1], color[2]);
  normals.push(0, 0, 1);
  for (let i = 0; i <= seg; i++) {
    const a = (i / seg) * Math.PI * 2;
    positions.push(cx + Math.cos(a) * r, cy + Math.sin(a) * r, cz);
    colours.push(color[0], color[1], color[2]);
    normals.push(0, 0, 1);
  }
  for (let i = 1; i <= seg; i++) indices.push(0, i, i + 1);
  return { positions, colours, normals, indices };
}

export function buildCockpitMesh(r) {
  const parts = [];
  const faces = [];
  // Instrument panel slab (dark) + glareshield lip on top.
  faces.push(...box(0, 0.42, -1.32, 2.1, 0.85, 0.08, PANEL));
  faces.push(...box(0, 0.88, -1.4, 2.1, 0.09, 0.28, PANEL_DARK));
  // Yoke: column + handle bar at bottom centre, in front of the panel.
  faces.push(...box(0, 0.55, -1.12, 0.09, 0.5, 0.09, PANEL_DARK));
  faces.push(...box(0, 0.8, -1.14, 0.64, 0.08, 0.08, PANEL_DARK));
  // Two small lit screens at the panel's top corners (same row as the
  // top gauges, so they stay in frame).
  faces.push(...box(-0.9, 0.72, -1.24, 0.26, 0.18, 0.02, SCREEN_TEAL));
  faces.push(...box(0.9, 0.72, -1.24, 0.26, 0.18, 0.02, SCREEN_AMBER));
  faces.push(...box(-0.9, 0.76, -1.225, 0.18, 0.025, 0.01, SCREEN_LINE));
  faces.push(...box(0.9, 0.68, -1.225, 0.18, 0.025, 0.01, SCREEN_LINE));
  // Canopy frame: A-pillars slanting in from the panel corners, top
  // crossbar, thin centre mullion (0.07 wide — never hides the ring).
  // Top bar at y 1.5 (first version 1.35 squeezed the windscreen band).
  faces.push(...beamFaces([-1.02, 0.85, -1.38], [-0.78, 1.5, -1.52], 0.09, PANEL_DARK));
  faces.push(...beamFaces([1.02, 0.85, -1.38], [0.78, 1.5, -1.52], 0.09, PANEL_DARK));
  faces.push(...beamFaces([-0.78, 1.5, -1.52], [0.78, 1.5, -1.52], 0.09, PANEL_DARK));
  faces.push(...beamFaces([0, 0.86, -1.42], [0, 1.5, -1.5], 0.07, PANEL_DARK));
  parts.push(meshFromFaces(faces));
  // Two rows of 3 gauges + 2 lit screens. Only the top row is fully in
  // frame (the panel plane's visible strip starts at y ~0.54 from this
  // eye); the bottom row's tops peek at the frame bottom, like a real
  // panel extending below the shot — the first version put both rows at
  // y 0.62/0.30 and only gauge rims peeked. Needles fixed, deterministic.
  const angles = [35, 120, 210, 80, 165, 300]; // degrees, row-major
  const gaugeFaces = [];
  let gi = 0;
  for (const gy of [0.72, 0.55]) {
    for (const gx of [-0.6, 0, 0.6]) {
      parts.push(discData(gx, gy, -1.245, 0.13, PANEL_DARK));
      parts.push(discData(gx, gy, -1.235, 0.11, FACE));
      const th = (angles[gi] * Math.PI) / 180;
      const dx = Math.cos(th), dy = Math.sin(th);
      const px = -dy, py = dx;
      const v = (sx, sy) => [gx + sx, gy + sy, -1.225, NEEDLE[0], NEEDLE[1], NEEDLE[2]];
      gaugeFaces.push({ normal: [0, 0, 1], verts: [
        v(-dx * 0.025 + px * 0.012, -dy * 0.025 + py * 0.012),
        v(dx * 0.09 + px * 0.012, dy * 0.09 + py * 0.012),
        v(dx * 0.09 - px * 0.012, dy * 0.09 - py * 0.012),
        v(-dx * 0.025 - px * 0.012, -dy * 0.025 - py * 0.012)] });
      parts.push(discData(gx, gy, -1.22, 0.025, PANEL_DARK));
      gi++;
    }
  }
  parts.push(meshFromFaces(gaugeFaces));
  return makeMesh(r, mergeData(parts));
}

export function buildNoseMesh(r) {
  // Front fuselage section only (z -3.7 .. -1.6): the cowling the pilot sees
  // over the panel. The rest of the airframe is NOT drawn in the cockpit
  // view — it would clip through the camera. White cheatline + spinner cone
  // included so the nose reads as the same plane.
  const parts = [];
  parts.push(latheData([
    { z: -3.7, rx: 0.08, ry: 0.08 },
    { z: -3.4, rx: 0.55, ry: 0.62 },
    { z: -2.8, rx: 0.85, ry: 0.88 },
    { z: -2.0, rx: 0.98, ry: 0.95 },
    { z: -1.6, rx: 0.99, ry: 0.95 },
  ], 20, RED));
  const stripeFaces = [];
  const V = (x, y, z, c) => [x, y, z, c[0], c[1], c[2]];
  for (const sgn of [-1, 1]) {
    const r0 = radiusAt(FUSE, -2.6, 'rx') + 0.02, r1 = radiusAt(FUSE, -1.5, 'rx') + 0.02;
    stripeFaces.push({ normal: [sgn, 0, 0], verts: [
      V(sgn * r0, 0.28, -2.6, WHITE), V(sgn * r1, 0.28, -1.5, WHITE),
      V(sgn * r1, 0.62, -1.5, WHITE), V(sgn * r0, 0.62, -2.6, WHITE)] });
  }
  parts.push(meshFromFaces(stripeFaces));
  parts.push(latheData([
    { z: -3.98, rx: 0.03, ry: 0.03 },
    { z: -3.8, rx: 0.28, ry: 0.28 },
    { z: -3.55, rx: 0.4, ry: 0.4 },
    { z: -3.4, rx: 0.38, ry: 0.38 },
  ], 14, RED));
  return makeMesh(r, mergeData(parts));
}
