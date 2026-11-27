// scenery.js — builds every static mesh of the alpine lake from the seeded
// world: terrain, water, sky dome, clouds, sun, buoy gates, dock, lighthouse,
// pine trees, landing lane. All colours are vertex colours; one palette.
import { makeMesh, meshFromFaces, box } from './gl.js';
import { terrainHeight, GATES, DOCK, LANE } from './world.js';
import { mulberry32, fbm2 } from './rng.js';

function terrainColour(h, x, z) {
  // Seeded variation so slopes are not one flat tint: fbm jitter per band,
  // a ragged snow line (noise shifts the rock/snow boundary), and a darker
  // wet-sand band right at the waterline so the shore is not a hard line.
  const n = fbm2(x * 0.02 + 3, z * 0.02 + 9);
  const j = (a) => a + n * 0.045;
  if (h < 1.5) return [0.76, 0.70, 0.52]; // sand shore
  if (h < 2.6) return [0.58, 0.50, 0.36]; // wet sand at the waterline
  if (h < 22) return [j(0.32), j(0.48), j(0.28)]; // pine green, varied
  if (h < 48 + n * 9) return [j(0.45), j(0.42), j(0.38)]; // rock, ragged snow line
  return [0.96, 0.96, 0.98]; // snow
}

export function buildTerrainMesh(r) {
  const N = 120, x0 = -720, x1 = 720, z0 = -1450, z1 = 820; // BUGFIX 28 Nov: N 90 -> 120 — the coarse grid deviated up to 6.6 m from terrainHeight, so the plane could look inside a slope while the collision said it was clear.
  const positions = [], colours = [], normals = [], indices = [];
  const H = [];
  for (let j = 0; j <= N; j++) {
    H.push([]);
    for (let i = 0; i <= N; i++) {
      const x = x0 + (x1 - x0) * (i / N), z = z0 + (z1 - z0) * (j / N);
      H[j].push(terrainHeight(x, z));
    }
  }
  for (let j = 0; j <= N; j++) {
    for (let i = 0; i <= N; i++) {
      const x = x0 + (x1 - x0) * (i / N), z = z0 + (z1 - z0) * (j / N);
      const h = H[j][i];
      positions.push(x, h, z);
      const c = terrainColour(h, x, z);
      colours.push(c[0], c[1], c[2]);
      // Normal from height differences.
      const hx = H[j][Math.min(N, i + 1)] - H[j][Math.max(0, i - 1)];
      const hz = H[Math.min(N, j + 1)][i] - H[Math.max(0, j - 1)][i];
      const sx = (x1 - x0) / N, sz = (z1 - z0) / N;
      const nx = -hx / sx, nz = -hz / sz;
      const l = Math.sqrt(nx * nx + 1 + nz * nz);
      normals.push(nx / l, 1 / l, nz / l);
    }
  }
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const a = j * (N + 1) + i, b = a + 1, c = a + N + 1, d = c + 1;
    indices.push(a, c, b, b, c, d);
  }
  return makeMesh(r, { positions, colours, normals, indices });
}

export function buildWaterMesh(r) {
  // Big turquoise sheet with a seeded shimmer in vertex colour.
  const faces = [];
  const rng = mulberry32(7);
  const N = 24, x0 = -720, x1 = 720, z0 = -1450, z1 = 820;
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const xa = x0 + (x1 - x0) * (i / N), xb = x0 + (x1 - x0) * ((i + 1) / N);
    const za = z0 + (z1 - z0) * (j / N), zb = z0 + (z1 - z0) * ((j + 1) / N);
    const s = 0.03 * (rng() - 0.5);
    const col = [0.10 + s, 0.62 + s, 0.66 + s];
    const V = (x, z) => [x, 0.15, z, col[0], col[1], col[2]];
    faces.push({ normal: [0, 1, 0], verts: [V(xa, za), V(xb, za), V(xb, zb), V(xa, zb)] });
  }
  return makeMesh(r, meshFromFaces(faces));
}

export function buildSkyMesh(r) {
  // Hemisphere dome, peach at the horizon fading to dawn blue overhead.
  const faces = [];
  const R = 1500, rings = 5, segs = 20;
  const top = [0.45, 0.66, 0.90], hor = [0.99, 0.72, 0.52];
  for (let ri = 0; ri < rings; ri++) {
    const a0 = (ri / rings) * Math.PI * 0.5, a1 = ((ri + 1) / rings) * Math.PI * 0.5;
    for (let si = 0; si < segs; si++) {
      const t0 = (si / segs) * Math.PI * 2, t1 = ((si + 1) / segs) * Math.PI * 2;
      const pt = (a, t) => {
        const y = Math.sin(a), rr = Math.cos(a);
        return [Math.cos(t) * rr * R, y * R * 0.9 + 20, Math.sin(t) * rr * R];
      };
      const col = (a) => {
        // Steep gradient: dawn blue is reached well below the zenith so the
        // visible sky reads blue, not flat peach. A pale haze band hugs the
        // horizon so far peaks melt into the sky instead of ending in a line.
        const k = Math.min(1, (a / (Math.PI * 0.5)) * 2.1);
        let c = [hor[0] + (top[0] - hor[0]) * k, hor[1] + (top[1] - hor[1]) * k, hor[2] + (top[2] - hor[2]) * k];
        if (a < 0.16) {
          const haze = Math.min(1, (0.16 - a) / 0.16);
          const hz = [1.0, 0.88, 0.72];
          c = [c[0] + (hz[0] - c[0]) * haze * 0.6, c[1] + (hz[1] - c[1]) * haze * 0.6, c[2] + (hz[2] - c[2]) * haze * 0.6];
        }
        return c;
      };
      const v = (a, t) => { const p = pt(a, t), c = col(a); return [p[0], p[1], p[2], c[0], c[1], c[2]]; };
      faces.push({ normal: [0, -1, 0], verts: [v(a0, t0), v(a0, t1), v(a1, t1), v(a1, t0)] });
    }
  }
  return makeMesh(r, meshFromFaces(faces));
}

export function buildSunMesh(r) {
  // Round sun disc (triangle fan in the XY plane), pale gold, plus a larger
  // soft glow disc behind it so the dawn sun reads as a light source, not a
  // flat coin. The glow is a radial gradient (bright centre → sky-coloured
  // rim) so its edge melts into the dawn sky instead of ending in a hard
  // circle. The glow is drawn first (behind) with a lower emissive.
  const faces = [];
  const glow = (R, cc, cr) => {
    const N = 18;
    for (let i = 0; i < N; i++) {
      const a0 = (i / N) * Math.PI * 2, a1 = ((i + 1) / N) * Math.PI * 2;
      faces.push({
        normal: [0, 0, 1],
        verts: [
          [0, 0, -2, cc[0], cc[1], cc[2]],
          [Math.cos(a0) * R, Math.sin(a0) * R, -2, cr[0], cr[1], cr[2]],
          [Math.cos(a1) * R, Math.sin(a1) * R, -2, cr[0], cr[1], cr[2]],
        ],
      });
    }
  };
  glow(120, [1.0, 0.86, 0.58], [0.62, 0.45, 0.33]);
  const N = 18, R = 46;
  const c = [1.0, 0.88, 0.55];
  for (let i = 0; i < N; i++) {
    const a0 = (i / N) * Math.PI * 2, a1 = ((i + 1) / N) * Math.PI * 2;
    faces.push({
      normal: [0, 0, 1],
      verts: [
        [0, 0, 0, c[0], c[1], c[2]],
        [Math.cos(a0) * R, Math.sin(a0) * R, 0, c[0], c[1], c[2]],
        [Math.cos(a1) * R, Math.sin(a1) * R, 0, c[0], c[1], c[2]],
      ],
    });
  }
  return makeMesh(r, meshFromFaces(faces));
}

// Flattened ellipsoid (lat/long grid) — the soft rounded volume clouds are
// built from, instead of hard-edged boxes.
function ellipsoidFaces(cx, cy, cz, rx, ry, rz, col, rings = 6, segs = 10) {
  const faces = [];
  const pt = (ri, si) => {
    const a = (ri / rings) * Math.PI, t = (si / segs) * Math.PI * 2;
    const nx = Math.sin(a) * Math.cos(t), ny = Math.cos(a), nz = Math.sin(a) * Math.sin(t);
    return { p: [cx + nx * rx, cy + ny * ry, cz + nz * rz], n: [nx, ny, nz] };
  };
  const V = (q) => [q.p[0], q.p[1], q.p[2], col[0], col[1], col[2]];
  for (let ri = 0; ri < rings; ri++) {
    for (let si = 0; si < segs; si++) {
      const a = pt(ri, si), b = pt(ri + 1, si), c2 = pt(ri + 1, si + 1), d = pt(ri, si + 1);
      const n = [(a.n[0] + b.n[0] + c2.n[0] + d.n[0]) / 4, (a.n[1] + b.n[1] + c2.n[1] + d.n[1]) / 4, (a.n[2] + b.n[2] + c2.n[2] + d.n[2]) / 4];
      faces.push({ normal: n, verts: [V(a), V(b), V(c2), V(d)] });
    }
  }
  return faces;
}

export function buildCloudMesh(r) {
  const rng = mulberry32(21);
  const faces = [];
  for (let i = 0; i < 16; i++) {
    const x = -650 + rng() * 1300, y = 110 + rng() * 90, z = -1300 + rng() * 2000;
    const s = 30 + rng() * 55;
    // A cloud reads as 3 overlapping soft blobs: a wide flat base, a tall
    // centre puff, and a warm-lit underside — same positions/sizes as the
    // old boxes, so the composition does not move.
    faces.push(...ellipsoidFaces(x, y, z, s, s * 0.16, s * 0.5, [0.99, 0.97, 0.95]));
    faces.push(...ellipsoidFaces(x - s * 0.25, y + s * 0.10, z, s * 0.55, s * 0.16, s * 0.35, [1.0, 0.99, 0.97]));
    faces.push(...ellipsoidFaces(x + s * 0.3, y + s * 0.06, z, s * 0.45, s * 0.12, s * 0.3, [0.98, 0.93, 0.88]));
  }
  return makeMesh(r, meshFromFaces(faces));
}

// A glowing ring: a real torus tube (20 segments x 6 sides), gold, facing
// along Z (the flight direction), so it reads as a ring, not dotted cubes.
function ringFaces(g) {
  const faces = [];
  const R = 13, tube = 1.0, segs = 20, sides = 6;
  const gold = [1.0, 0.72, 0.15];
  const pt = (i, j) => {
    const a = (i / segs) * Math.PI * 2;
    const b = (j / sides) * Math.PI * 2;
    const radial = [Math.cos(a), Math.sin(a), 0];
    const p = [
      g.x + radial[0] * R + Math.cos(b) * tube * radial[0],
      g.y + radial[1] * R + Math.cos(b) * tube * radial[1],
      g.z + Math.sin(b) * tube,
    ];
    const n = [Math.cos(b) * radial[0], Math.cos(b) * radial[1], Math.sin(b)];
    return { p, n };
  };
  for (let i = 0; i < segs; i++) {
    for (let j = 0; j < sides; j++) {
      const a = pt(i, j), b = pt(i + 1, j), c = pt(i + 1, j + 1), d = pt(i, j + 1);
      const V = (q) => [q.p[0], q.p[1], q.p[2], gold[0], gold[1], gold[2]];
      // Flat-ish shading: use the quad's average normal.
      const n = [
        (a.n[0] + b.n[0] + c.n[0] + d.n[0]) / 4,
        (a.n[1] + b.n[1] + c.n[1] + d.n[1]) / 4,
        (a.n[2] + b.n[2] + c.n[2] + d.n[2]) / 4,
      ];
      faces.push({ normal: n, verts: [V(a), V(b), V(c), V(d)] });
    }
  }
  return faces;
}

export function buildGateMesh(r) {
  const faces = [];
  for (const g of GATES) faces.push(...ringFaces(g));
  return makeMesh(r, meshFromFaces(faces));
}

export function buildBuoyMesh(r) {
  const faces = [];
  for (const g of GATES) {
    faces.push(...box(g.x - 15, 1.2, g.z, 3, 2.4, 3, [1.0, 0.45, 0.10]));
    faces.push(...box(g.x + 15, 1.2, g.z, 3, 2.4, 3, [1.0, 0.45, 0.10]));
  }
  // Landing-lane marker buoys: orange/white pairs down both lane edges.
  for (let i = 0; i < 5; i++) {
    const z = LANE.zMin + 10 + i * ((LANE.zMax - LANE.zMin - 20) / 4);
    const c = i % 2 === 0 ? [1.0, 0.45, 0.10] : [0.98, 0.98, 0.96];
    faces.push(...box(-LANE.halfW, 1.0, z, 2.6, 2, 2.6, c));
    faces.push(...box(LANE.halfW, 1.0, z, 2.6, 2, 2.6, c));
  }
  return makeMesh(r, meshFromFaces(faces));
}

export function buildDockMesh(r) {
  const faces = [];
  // Bigger wooden floating dock + hut + survivor figure in a bright orange
  // jacket with a raised waving arm — shot 2 was the weakest because the
  // dock read as a small brown box; the deck is now 36 m wide, the
  // survivor is taller and orange, and two lamp posts mark the front edge.
  faces.push(...box(DOCK.x, 0.8, DOCK.z, 36, 1.2, 12, [0.55, 0.38, 0.22]));
  faces.push(...box(DOCK.x - 10, 3.2, DOCK.z - 2, 9, 4.5, 7, [0.62, 0.44, 0.26]));
  faces.push(...box(DOCK.x - 10, 6.2, DOCK.z - 2, 10.5, 1.0, 8.5, [0.85, 0.30, 0.25]));
  // Survivor: orange jacket, head, raised waving arm (axis-aligned boxes).
  faces.push(...box(DOCK.x + 8, 2.6, DOCK.z + 1, 2.2, 3.6, 2.0, [1.0, 0.45, 0.05])); // survivor body
  faces.push(...box(DOCK.x + 8, 5.0, DOCK.z + 1, 1.5, 1.5, 1.5, [0.95, 0.75, 0.60])); // head
  faces.push(...box(DOCK.x + 9.4, 5.8, DOCK.z + 1, 0.8, 3.0, 0.8, [1.0, 0.45, 0.05])); // raised arm
  // Dock posts (front edge carries the lamps, drawn emissive separately).
  for (const dx of [-16, 0, 16]) faces.push(...box(DOCK.x + dx, 2.5, DOCK.z + 5.5, 1, 5, 1, [0.45, 0.30, 0.18]));
  return makeMesh(r, meshFromFaces(faces));
}

// Dock lights: amber lamp heads on the two front posts + a red beacon on
// the hut roof. Drawn emissive (0.9) in render so they read at dawn.
export function buildDockLightsMesh(r) {
  const faces = [];
  const amber = [1.0, 0.72, 0.20];
  faces.push(...box(DOCK.x - 16, 5.5, DOCK.z + 5.5, 1.6, 1.0, 1.6, amber));
  faces.push(...box(DOCK.x + 16, 5.5, DOCK.z + 5.5, 1.6, 1.0, 1.6, amber));
  faces.push(...box(DOCK.x - 10, 7.3, DOCK.z - 2, 1.2, 1.0, 1.2, [1.0, 0.15, 0.10]));
  return makeMesh(r, meshFromFaces(faces));
}

// Flat dark ellipse (circle fan, radius 1 in XZ) — the fake contact shadow
// under the plane on the water. Scaled/faded per altitude in render.
export function buildShadowMesh(r) {
  const faces = [];
  const N = 20;
  const c = [0.02, 0.06, 0.10];
  for (let i = 0; i < N; i++) {
    const a0 = (i / N) * Math.PI * 2, a1 = ((i + 1) / N) * Math.PI * 2;
    faces.push({
      normal: [0, 1, 0],
      verts: [
        [0, 0, 0, c[0], c[1], c[2]],
        [Math.cos(a0), 0, Math.sin(a0), c[0], c[1], c[2]],
        [Math.cos(a1), 0, Math.sin(a1), c[0], c[1], c[2]],
      ],
    });
  }
  return makeMesh(r, meshFromFaces(faces));
}

// Single gold torus at the origin — the gate-pass burst ring, scaled up
// and faded in render. Same tube as the gate rings.
export function buildBurstRingMesh(r) {
  return makeMesh(r, meshFromFaces(ringFaces({ x: 0, y: 0, z: 0 })));
}

// Small gold shard — the gate-pass burst particles.
export function buildShardMesh(r) {
  return makeMesh(r, meshFromFaces(box(0, 0, 0, 1, 1, 1, [1.0, 0.78, 0.25])));
}

export function buildLighthouseMesh(r) {
  const faces = [];
  const x = 196, z = -800, base = terrainHeight(x, z);
  faces.push(...box(x, base + 9, z, 12, 18, 12, [0.95, 0.95, 0.94]));
  faces.push(...box(x, base + 14, z, 12.5, 4, 12.5, [0.85, 0.25, 0.20]));
  faces.push(...box(x, base + 20, z, 7, 5, 7, [0.25, 0.25, 0.28]));
  faces.push(...box(x, base + 23.5, z, 8, 1.5, 8, [0.85, 0.25, 0.20]));
  return makeMesh(r, meshFromFaces(faces));
}

export function buildTreeMesh(r) {
  const rng = mulberry32(99);
  const faces = [];
  function pine(x, z, s) {
    const h = terrainHeight(x, z);
    if (h < 1.5) return;
    // Seeded per-tree variation: trunk tone, foliage tone and cone width,
    // so the forest is not 90 identical clones.
    const tj = (rng() - 0.5) * 0.08;
    const gj = (rng() - 0.5) * 0.09;
    const trunk = [0.40 + tj, 0.28 + tj * 0.5, 0.16 + tj * 0.5];
    const green = [0.16 + gj, 0.38 + gj, 0.20 + gj * 0.5];
    faces.push(...box(x, h + 1.5 * s, z, 0.9 * s, 3 * s, 0.9 * s, trunk));
    const V = (px, py, pz) => [px, py, pz, green[0], green[1], green[2]];
    const apex = [x, h + 9 * s, z];
    const b1 = (2.7 + rng() * 1.1) * s, y1 = h + 3 * s;
    faces.push({ normal: [0, 0, 1], verts: [V(x - b1, y1, z + b1), V(x + b1, y1, z + b1), V(apex[0], apex[1], apex[2])] });
    faces.push({ normal: [0, 0, -1], verts: [V(x + b1, y1, z - b1), V(x - b1, y1, z - b1), V(apex[0], apex[1], apex[2])] });
    faces.push({ normal: [1, 0, 0], verts: [V(x + b1, y1, z - b1), V(x + b1, y1, z + b1), V(apex[0], apex[1], apex[2])] });
    faces.push({ normal: [-1, 0, 0], verts: [V(x - b1, y1, z + b1), V(x - b1, y1, z - b1), V(apex[0], apex[1], apex[2])] });
  }
  // Pine island cluster.
  for (let i = 0; i < 14; i++) {
    const a = rng() * Math.PI * 2, rr = 8 + rng() * 42;
    pine(-90 + Math.cos(a) * rr, -300 + Math.sin(a) * rr, 0.9 + rng() * 0.7);
  }
  // Shore forests on both banks.
  for (let i = 0; i < 90; i++) {
    const side = i % 2 === 0 ? 1 : -1;
    const x = side * (185 + rng() * 160);
    const z = -1100 + rng() * 1500;
    pine(x, z, 0.9 + rng() * 1.1);
  }
  return makeMesh(r, meshFromFaces(faces));
}

export function buildLaneMesh(r) {
  // Translucent-looking pale lane strip on the water (drawn as a flat quad).
  // BUGFIX 28 Nov: the old near-white cream read as a giant pale slab from
  // the low chase camera; softened to pale aqua so the water still reads.
  const faces = [];
  const V = (x, z, c) => [x, 0.35, z, c[0], c[1], c[2]];
  const c = [0.62, 0.82, 0.8];
  faces.push({
    normal: [0, 1, 0],
    verts: [V(-LANE.halfW, LANE.zMin, c), V(LANE.halfW, LANE.zMin, c), V(LANE.halfW, LANE.zMax, c), V(-LANE.halfW, LANE.zMax, c)],
  });
  return makeMesh(r, meshFromFaces(faces));
}
