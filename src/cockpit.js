// cockpit.js — true first-person cockpit for Lakeside Rescue.
// Technique (studied, not copied): MSFS/Cayley pattern — gauge face detail
// (ticks, numbers, red arcs, labels) lives on a canvas texture, the needle
// is always a separate mesh animated by live sim values, glass is a separate
// translucent layer, MFD screens are live canvas textures. All drawing code
// here is original; the renderer is raw WebGL (no engine, no deps).
// Plane-local coordinates (forward = -Z, up = +Y); drawn with planeModel()
// so the panel banks with the plane. Pilot eye at local (0, 1.02, -0.5).
import { makeMesh, makeTexMesh, meshFromFaces, box, drawMesh, drawTexMesh, createTexture, updateTexture } from './gl.js';
import { mat4Mul, mat4Translate, mat4RotateZ, clamp } from './vec.js';
import { GATES, DOCK, headingDeg } from './world.js';

const PANEL = [0.13, 0.13, 0.16];
const PANEL_DARK = [0.09, 0.09, 0.11];
const SCREW = [0.45, 0.45, 0.48];
const NEEDLE_COL = [0.72, 0.10, 0.10];
const FONT = 'bold 22px system-ui, sans-serif';

// ---- small geometry helpers (own code) ------------------------------------
function mergeData(parts) {
  const positions = [], colours = [], normals = [], indices = [], uvs = [];
  let base = 0;
  for (const p of parts) {
    positions.push(...p.positions);
    colours.push(...p.colours);
    normals.push(...p.normals);
    if (p.uvs) uvs.push(...p.uvs);
    for (const ix of p.indices) indices.push(ix + base);
    base += p.positions.length / 3;
  }
  return { positions, colours, normals, indices, uvs: uvs.length ? uvs : undefined };
}

function discData(cx, cy, cz, r, color, seg = 20) {
  const positions = [], colours = [], normals = [], indices = [];
  positions.push(cx, cy, cz); colours.push(...color); normals.push(0, 0, 1);
  for (let i = 0; i <= seg; i++) {
    const a = (i / seg) * Math.PI * 2;
    positions.push(cx + Math.cos(a) * r, cy + Math.sin(a) * r, cz);
    colours.push(...color); normals.push(0, 0, 1);
  }
  for (let i = 1; i <= seg; i++) indices.push(0, i, i + 1);
  return { positions, colours, normals, indices };
}

// Flat disc with UVs for a canvas texture (centre 0.5,0.5; rim on the circle).
function discTexData(cx, cy, cz, r, seg = 28) {
  const positions = [], colours = [], normals = [], uvs = [], indices = [];
  positions.push(cx, cy, cz); colours.push(1, 1, 1); normals.push(0, 0, 1); uvs.push(0.5, 0.5);
  for (let i = 0; i <= seg; i++) {
    const a = (i / seg) * Math.PI * 2;
    positions.push(cx + Math.cos(a) * r, cy + Math.sin(a) * r, cz);
    colours.push(1, 1, 1); normals.push(0, 0, 1);
    uvs.push(0.5 + 0.5 * Math.cos(a), 0.5 + 0.5 * Math.sin(a));
  }
  for (let i = 1; i <= seg; i++) indices.push(0, i, i + 1);
  return { positions, colours, normals, uvs, indices };
}

// Textured quad facing +Z, centred at (cx, cy, cz), size w x h.
function quadTexData(cx, cy, cz, w, h) {
  const x0 = cx - w / 2, x1 = cx + w / 2, y0 = cy - h / 2, y1 = cy + h / 2;
  return {
    positions: [x0, y0, cz, x1, y0, cz, x1, y1, cz, x0, y1, cz],
    colours: [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1],
    normals: [0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1],
    uvs: [0, 0, 1, 0, 1, 1, 0, 1],
    indices: [0, 1, 2, 0, 2, 3],
  };
}

// Box beam between two points, square cross-section of width w.
function beamData(p0, p1, w, col) {
  const dx = p1[0] - p0[0], dy = p1[1] - p0[1], dz = p1[2] - p0[2];
  const len = Math.hypot(dx, dy, dz) || 1;
  const d = [dx / len, dy / len, dz / len];
  let u = [0, 0, 1];
  let ux = u[1] * d[2] - u[2] * d[1], uy = u[2] * d[0] - u[0] * d[2], uz = u[0] * d[1] - u[1] * d[0];
  const ul = Math.hypot(ux, uy, uz) || 1;
  ux /= ul; uy /= ul; uz /= ul;
  const vx = d[1] * uz - d[2] * uy, vy = d[2] * ux - d[0] * uz, vz = d[0] * uy - d[1] * ux;
  const h = w / 2;
  const c = (s1, s2, t) => [p0[0] + d[0] * len * t + ux * s1 * h + vx * s2 * h,
    p0[1] + d[1] * len * t + uy * s1 * h + vy * s2 * h,
    p0[2] + d[2] * len * t + uz * s1 * h + vz * s2 * h];
  const faces = [];
  const V = (p) => [p[0], p[1], p[2], col[0], col[1], col[2]];
  const corners = (t) => [c(-1, -1, t), c(1, -1, t), c(1, 1, t), c(-1, 1, t)];
  const a = corners(0), b = corners(1);
  const norms = [[ux, uy, uz], [vx, vy, vz], [-ux, -uy, -uz], [-vx, -vy, -vz]];
  for (let s = 0; s < 4; s++) {
    const i0 = s, i1 = (s + 1) % 4;
    faces.push({ normal: norms[s], verts: [V(a[i0]), V(b[i0]), V(b[i1]), V(a[i1])] });
  }
  faces.push({ normal: [-d[0], -d[1], -d[2]], verts: [V(a[3]), V(a[2]), V(a[1]), V(a[0])] });
  faces.push({ normal: d, verts: [V(b[0]), V(b[1]), V(b[2]), V(b[3])] });
  return meshFromFaces(faces);
}

// ---- canvas gauge faces ----------------------------------------------------
// Angle convention: 0 deg = 12 o'clock, clockwise positive, sweep -135..135.
const S = 256, C = S / 2;
function polar(r, deg) {
  const a = (deg * Math.PI) / 180;
  return [C + r * Math.sin(a), C - r * Math.cos(a)];
}
function tick(x, deg, r0, r1, w, col = '#1c1c1e') {
  const [x0, y0] = polar(r0, deg), [x1, y1] = polar(r1, deg);
  x.strokeStyle = col; x.lineWidth = w; x.lineCap = 'butt';
  x.beginPath(); x.moveTo(x0, y0); x.lineTo(x1, y1); x.stroke();
}
function faceLabel(x, txt, deg, r, size, col = '#1c1c1e') {
  const [px, py] = polar(r, deg);
  x.fillStyle = col; x.font = `bold ${size}px system-ui, sans-serif`;
  x.textAlign = 'center'; x.textBaseline = 'middle';
  x.fillText(txt, px, py + 1);
}
function arcSeg(x, a0, a1, r, w, col) {
  x.strokeStyle = col; x.lineWidth = w; x.lineCap = 'butt';
  x.beginPath(); x.arc(C, C, r, (a0 - 90) * Math.PI / 180, (a1 - 90) * Math.PI / 180); x.stroke();
}
function makeFaceCanvas() {
  const cv = document.createElement('canvas');
  cv.width = S; cv.height = S;
  return cv;
}
function paintFaceBase(x) {
  x.clearRect(0, 0, S, S);
  // Dark rim + cream face with a soft radial falloff.
  x.fillStyle = '#17171a'; x.beginPath(); x.arc(C, C, C, 0, 7); x.fill();
  const g = x.createRadialGradient(C, C * 0.78, 8, C, C, C - 6);
  g.addColorStop(0, '#f6f1e2'); g.addColorStop(0.8, '#ece5d0'); g.addColorStop(1, '#d8d0b8');
  x.fillStyle = g; x.beginPath(); x.arc(C, C, C - 6, 0, 7); x.fill();
  x.strokeStyle = 'rgba(0,0,0,0.25)'; x.lineWidth = 2;
  x.beginPath(); x.arc(C, C, C - 7, 0, 7); x.stroke();
}
const angOf = (v, min, max) => -135 + 270 * clamp((v - min) / (max - min), 0, 1);
function paintDial(def) {
  const cv = makeFaceCanvas();
  const x = cv.getContext('2d');
  paintFaceBase(x);
  const { min, max, major, labelEvery, redFrom, redTo, green, label, unit, fmt } = def;
  if (green) arcSeg(x, angOf(green[0], min, max), angOf(green[1], min, max), 106, 9, '#2a7a3a');
  if (redFrom !== undefined) arcSeg(x, angOf(redFrom, min, max), 135, 106, 9, '#c02020');
  if (redTo !== undefined) arcSeg(x, -135, angOf(redTo, min, max), 106, 9, '#c02020');
  for (let v = min; v <= max + 0.001; v += major / 2) {
    const isMajor = Math.abs(v / major - Math.round(v / major)) < 0.001;
    tick(x, angOf(v, min, max), isMajor ? 96 : 104, 114, isMajor ? 3 : 1.5);
  }
  for (let v = min; v <= max + 0.001; v += labelEvery) {
    faceLabel(x, fmt ? fmt(v) : String(v), angOf(v, min, max), 80, 21);
  }
  x.fillStyle = '#1c1c1e'; x.font = 'bold 13px system-ui, sans-serif';
  x.textAlign = 'center'; x.textBaseline = 'middle';
  x.fillText(label, C, C + 42);
  if (unit) { x.font = '11px system-ui, sans-serif'; x.fillText(unit, C, C + 60); }
  return cv;
}

// ---- live canvases: attitude, heading, MFDs --------------------------------
function paintAttitude(x, pitch, roll) {
  x.clearRect(0, 0, S, S);
  x.fillStyle = '#17171a'; x.beginPath(); x.arc(C, C, C, 0, 7); x.fill();
  x.save();
  x.beginPath(); x.arc(C, C, 112, 0, 7); x.clip();
  x.translate(C, C); x.rotate(-roll);
  const py = clamp(pitch * 57.2958, -30, 30) * 2.7;
  x.fillStyle = '#3f86cf'; x.fillRect(-200, -300 + py, 400, 300);
  x.fillStyle = '#7b5530'; x.fillRect(-200, py, 400, 300);
  x.strokeStyle = '#f4f4f0'; x.lineWidth = 2.5;
  x.beginPath(); x.moveTo(-200, py); x.lineTo(200, py); x.stroke();
  x.lineWidth = 1.8; x.fillStyle = '#f4f4f0';
  x.font = '500 12px system-ui, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
  for (let d = -30; d <= 30; d += 5) {
    if (d === 0) continue;
    const y = py - d * 2.7, w = d % 10 === 0 ? 26 : 13;
    x.beginPath(); x.moveTo(-w, y); x.lineTo(w, y); x.stroke();
    if (d % 10 === 0) { x.fillText(String(Math.abs(d)), -w - 11, y); x.fillText(String(Math.abs(d)), w + 11, y); }
  }
  x.restore();
  // Fixed miniature aeroplane + sky pointer.
  x.fillStyle = '#f39a1e';
  x.beginPath(); x.moveTo(C, C - 88); x.lineTo(C - 7, C - 74); x.lineTo(C + 7, C - 74); x.closePath(); x.fill();
  x.strokeStyle = '#f39a1e'; x.lineWidth = 5; x.lineCap = 'round';
  x.beginPath(); x.moveTo(C - 62, C); x.lineTo(C - 24, C); x.lineTo(C - 24, C + 9);
  x.moveTo(C + 62, C); x.lineTo(C + 24, C); x.lineTo(C + 24, C + 9); x.stroke();
  x.fillStyle = '#f39a1e'; x.beginPath(); x.arc(C, C, 4, 0, 7); x.fill();
}

function paintHeading(x, heading) {
  x.clearRect(0, 0, S, S);
  paintFaceBase(x);
  x.save(); x.translate(C, C); x.rotate(-heading); x.translate(-C, -C);
  for (let d = 0; d < 360; d += 5) tick(x, d, d % 10 ? 101 : 94, 112, d % 10 ? 1.5 : 2.4);
  const names = { 0: 'N', 90: 'E', 180: 'S', 270: 'W' };
  for (let d = 0; d < 360; d += 30) {
    const [px, py] = polar(76, d);
    x.save(); x.translate(px, py); x.rotate((d * Math.PI) / 180);
    x.fillStyle = '#1c1c1e'; x.font = `bold ${names[d] ? 23 : 19}px system-ui, sans-serif`;
    x.textAlign = 'center'; x.textBaseline = 'middle';
    x.fillText(names[d] || String(d / 10), 0, 1); x.restore();
  }
  x.restore();
  x.fillStyle = '#c02020';
  x.beginPath(); x.moveTo(C, C - 96); x.lineTo(C - 6, C - 116); x.lineTo(C + 6, C - 116); x.closePath(); x.fill();
  x.strokeStyle = '#f39a1e'; x.lineWidth = 3.5; x.lineCap = 'round';
  x.beginPath(); x.moveTo(C, C - 40); x.lineTo(C, C + 34);
  x.moveTo(C - 30, C - 6); x.lineTo(C + 30, C - 6); x.stroke();
}

function paintRadar(x, w, t) {
  const W = 288, H = 200, cx = W / 2, cy = H / 2 + 8;
  x.fillStyle = '#052028'; x.fillRect(0, 0, W, H);
  x.strokeStyle = '#1e5a66'; x.lineWidth = 1.5;
  for (const rr of [32, 58, 84]) { x.beginPath(); x.arc(cx, cy, rr, 0, 7); x.stroke(); }
  x.beginPath(); x.moveTo(cx, cy - 88); x.lineTo(cx, cy + 88); x.stroke();
  x.beginPath(); x.moveTo(cx - 88, cy); x.lineTo(cx + 88, cy); x.stroke();
  // Sweep line (angle from sim time — deterministic in shots).
  const sa = t * 0.9;
  const grad = x.createLinearGradient(cx, cy, cx + Math.cos(sa) * 88, cy + Math.sin(sa) * 88);
  grad.addColorStop(0, 'rgba(80,220,180,0.7)'); grad.addColorStop(1, 'rgba(80,220,180,0)');
  x.strokeStyle = grad; x.lineWidth = 2;
  x.beginPath(); x.moveTo(cx, cy); x.lineTo(cx + Math.cos(sa) * 88, cy + Math.sin(sa) * 88); x.stroke();
  // Targets: remaining gates as gold dots, dock cyan once gates are done.
  const sh = w.heading, shF = Math.sin(sh), chF = Math.cos(sh);
  const plot = (gx, gz, col) => {
    const dx = gx - w.pos[0], dz = gz - w.pos[2];
    const fwd = dx * shF - dz * chF, right = dx * chF + dz * shF;
    const px = cx + right * 0.34, py = cy - fwd * 0.34;
    if (Math.abs(px - cx) > 92 || Math.abs(py - cy) > 92) return;
    x.fillStyle = col; x.beginPath(); x.arc(px, py, 4.5, 0, 7); x.fill();
    x.strokeStyle = '#e8f4f0'; x.lineWidth = 1; x.beginPath(); x.arc(px, py, 7.5, 0, 7); x.stroke();
  };
  for (let i = w.gatesPassed; i < GATES.length; i++) plot(GATES[i].x, GATES[i].z, '#f0b020');
  if (w.gatesPassed >= GATES.length) plot(DOCK.x, DOCK.z, '#35d0e0');
  // Own plane triangle, nose up.
  x.fillStyle = '#ffffff';
  x.beginPath(); x.moveTo(cx, cy - 8); x.lineTo(cx - 6, cy + 7); x.lineTo(cx + 6, cy + 7); x.closePath(); x.fill();
  x.fillStyle = '#4fd8b0'; x.font = 'bold 13px system-ui, sans-serif'; x.textAlign = 'left'; x.textBaseline = 'middle';
  x.fillText('RDR', 8, 12);
  x.textAlign = 'right'; x.fillText('5 NM', W - 8, 12);
}

function paintDigits(x, w) {
  const W = 288, H = 200;
  x.fillStyle = '#160f04'; x.fillRect(0, 0, W, H);
  x.textAlign = 'left'; x.textBaseline = 'middle';
  x.fillStyle = '#ffb020'; x.font = 'bold 40px ui-monospace, monospace';
  x.fillText('SPD ' + Math.round(w.speed * 3.6), 14, 42);
  x.fillStyle = '#ffd070'; x.font = 'bold 30px ui-monospace, monospace';
  x.fillText('ALT ' + Math.max(0, Math.round(w.pos[1])) + ' M', 14, 92);
  x.fillStyle = '#ffb020'; x.font = 'bold 20px ui-monospace, monospace';
  x.fillText('GATE ' + (w.gatesPassed + 1) + '/6   ' + Math.round(headingDeg(w)) + '°', 14, 132);
  // Fuel bar.
  x.fillStyle = '#3a2c10'; x.fillRect(14, 158, W - 28, 16);
  x.fillStyle = w.fuel > 25 ? '#7fd07f' : '#e04030';
  x.fillRect(14, 158, (W - 28) * clamp(w.fuel / 100, 0, 1), 16);
  x.fillStyle = '#ffb020'; x.font = 'bold 13px system-ui, sans-serif';
  x.fillText('FUEL ' + Math.round(w.fuel) + '%', 14, 190);
}

// ---- build -----------------------------------------------------------------
// Gauge slots: [key, x, y, faceDef | 'live']. Top row y 0.72, bottom 0.55.
const SLOTS = [
  { key: 'spd', x: -0.6, y: 0.72, def: { min: 0, max: 220, major: 20, labelEvery: 40, redFrom: 180, label: 'SPD', unit: 'KM/H' } },
  { key: 'att', x: 0, y: 0.72, live: 'att' },
  { key: 'alt', x: 0.6, y: 0.72, def: { min: 0, max: 200, major: 20, labelEvery: 50, label: 'ALT', unit: 'M' } },
  { key: 'hdg', x: -0.6, y: 0.55, live: 'hdg' },
  { key: 'fuel', x: 0, y: 0.55, def: { min: 0, max: 100, major: 10, labelEvery: 25, redTo: 25, label: 'FUEL', unit: '%' } },
  { key: 'rpm', x: 0.6, y: 0.55, def: { min: 0, max: 2700, major: 300, labelEvery: 500, redFrom: 2400, label: 'RPM', unit: '×100', fmt: (v) => String(v / 100) } },
];

export function buildCockpit(r) {
  const faces = [];
  // Instrument panel slab (dark) + glareshield lip on top + corner screws.
  faces.push(...box(0, 0.42, -1.32, 2.1, 0.85, 0.08, PANEL));
  faces.push(...box(0, 0.88, -1.4, 2.1, 0.09, 0.28, PANEL_DARK));
  for (const [sx, sy] of [[-1.0, 0.03], [1.0, 0.03], [-1.0, 0.81], [1.0, 0.81]]) {
    faces.push(...box(sx, sy, -1.27, 0.05, 0.05, 0.02, SCREW));
  }
  // Yoke: column + crossbar + two vertical grips, kept LOW (bar y 0.58) so
  // it never covers the attitude gauge (centre y 0.72). No hub cube — the
  // first version's grey block sat right in front of the attitude gauge.
  faces.push(...box(0, 0.44, -1.12, 0.09, 0.3, 0.09, PANEL_DARK));
  faces.push(...box(0, 0.58, -1.14, 0.64, 0.08, 0.08, PANEL_DARK));
  faces.push(...box(-0.28, 0.66, -1.14, 0.07, 0.16, 0.07, PANEL_DARK));
  faces.push(...box(0.28, 0.66, -1.14, 0.07, 0.16, 0.07, PANEL_DARK));
  // Canopy frame: A-pillars, top crossbar, thin centre mullion (0.07).
  const beams = [
    beamData([-1.02, 0.85, -1.38], [-0.78, 1.5, -1.52], 0.09, PANEL_DARK),
    beamData([1.02, 0.85, -1.38], [0.78, 1.5, -1.52], 0.09, PANEL_DARK),
    beamData([-0.78, 1.5, -1.52], [0.78, 1.5, -1.52], 0.09, PANEL_DARK),
    beamData([0, 0.86, -1.42], [0, 1.5, -1.5], 0.07, PANEL_DARK),
  ];
  const staticParts = [meshFromFaces(faces), ...beams];
  // Gauge rims + hubs (static); faces + needles are separate below.
  for (const s of SLOTS) {
    staticParts.push(discData(s.x, s.y, -1.245, 0.13, PANEL_DARK));
    staticParts.push(discData(s.x, s.y, -1.218, 0.02, PANEL_DARK));
  }
  const staticMesh = makeMesh(r, mergeData(staticParts));

  // Gauge faces: static dials get a canvas texture; ATT/HDG are live canvases.
  const gauges = [];
  for (const s of SLOTS) {
    let cv, ctx;
    if (s.live === 'att') { cv = makeFaceCanvas(); ctx = cv.getContext('2d'); paintAttitude(ctx, 0, 0); }
    else if (s.live === 'hdg') { cv = makeFaceCanvas(); ctx = cv.getContext('2d'); paintHeading(ctx, 0); }
    else { cv = paintDial(s.def); ctx = cv.getContext('2d'); }
    const tex = createTexture(r, cv);
    const mesh = makeTexMesh(r, discTexData(s.x, s.y, -1.235, 0.11));
    gauges.push({ ...s, cv, ctx, tex, mesh });
  }

  // Needles: one tapered quad geometry, re-used per gauge with live angles.
  const needleData = {
    positions: [-0.012, -0.02, 0, 0.012, -0.02, 0, 0.006, 0.095, 0, -0.006, 0.095, 0],
    colours: [...NEEDLE_COL, ...NEEDLE_COL, ...NEEDLE_COL, ...NEEDLE_COL],
    normals: [0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1],
    indices: [0, 1, 2, 0, 2, 3],
  };
  const needleMesh = makeMesh(r, needleData);
  const needleValue = (key, w) => {
    if (key === 'spd') return [w.speed * 3.6, 0, 220];
    if (key === 'alt') return [Math.max(0, w.pos[1]), 0, 200];
    if (key === 'fuel') return [w.fuel, 0, 100];
    if (key === 'rpm') return [w.throttle * 2700, 0, 2700];
    return null;
  };

  // Glass glints: thin diagonal white streaks over each gauge face.
  const glintFaces = [];
  for (const s of SLOTS) {
    const gx = s.x, gy = s.y, z = -1.212, hw = 0.055, ww = 0.012;
    const V = (x, y) => [x, y, z, 1, 1, 1];
    glintFaces.push({ normal: [0, 0, 1], verts: [
      V(gx - hw - ww, gy + hw - ww), V(gx + hw - ww, gy - hw - ww),
      V(gx + hw + ww, gy - hw + ww), V(gx - hw + ww, gy + hw + ww)] });
  }
  const glintMesh = makeMesh(r, meshFromFaces(glintFaces));

  // MFD screens: radar (left, teal) + digits (right, amber), live canvases.
  const mfdCv = [];
  for (let i = 0; i < 2; i++) {
    const cv = document.createElement('canvas');
    cv.width = 288; cv.height = 200;
    mfdCv.push({ cv, ctx: cv.getContext('2d'), tex: null });
  }
  mfdCv[0].tex = createTexture(r, mfdCv[0].cv);
  mfdCv[1].tex = createTexture(r, mfdCv[1].cv);
  const mfdMeshes = [
    makeTexMesh(r, quadTexData(-0.86, 0.72, -1.24, 0.26, 0.18)),
    makeTexMesh(r, quadTexData(0.86, 0.72, -1.24, 0.26, 0.18)),
  ];

  return {
    draw(r, w, t, model) {
      drawMesh(r, staticMesh, model, 0.25, 0);
      for (const g of gauges) {
        if (g.live === 'att') { paintAttitude(g.ctx, w.pitch, w.roll); updateTexture(r, g.tex, g.cv); }
        if (g.live === 'hdg') { paintHeading(g.ctx, w.heading); updateTexture(r, g.tex, g.cv); }
        drawTexMesh(r, g.mesh, g.tex, model, 0.45, 0);
      }
      // Live needles: separate meshes, angle from live sim values.
      for (const g of gauges) {
        const nv = needleValue(g.key, w);
        if (!nv) continue;
        const ang = (-135 + 270 * clamp((nv[0] - nv[1]) / (nv[2] - nv[1]), 0, 1)) * Math.PI / 180;
        let m = mat4Mul(model, mat4Translate(g.x, g.y, -1.222));
        m = mat4Mul(m, mat4RotateZ(-ang));
        drawMesh(r, needleMesh, m, 0.15, 0);
      }
      // MFDs redrawn live from sim state (deterministic: w + frozen t).
      paintRadar(mfdCv[0].ctx, w, t);
      updateTexture(r, mfdCv[0].tex, mfdCv[0].cv);
      paintDigits(mfdCv[1].ctx, w);
      updateTexture(r, mfdCv[1].tex, mfdCv[1].cv);
      drawTexMesh(r, mfdMeshes[0], mfdCv[0].tex, model, 0.55, 0);
      drawTexMesh(r, mfdMeshes[1], mfdCv[1].tex, model, 0.55, 0);
      // Glass glints last, translucent.
      drawMesh(r, glintMesh, model, 0.6, 0.4, { alpha: 0.28 });
    },
  };
}
