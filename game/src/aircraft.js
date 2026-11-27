// aircraft.js — the hero seaplane, built from primitives in local space:
// forward = -Z, up = +Y, right = +X. Red fuselage, white wings with red tips,
// twin floats, spinning prop. One static mesh + one prop mesh.
import { makeMesh, meshFromFaces, box } from './gl.js';

const RED = [0.85, 0.16, 0.14];
const WHITE = [0.96, 0.95, 0.93];
const DARK = [0.22, 0.22, 0.25];
const GLASS = [0.45, 0.75, 0.85];

export function buildPlaneMesh(r) {
  const faces = [];
  // Fuselage: tapered nose via a wedge, main cabin box, tail cone.
  faces.push(...box(0, 0, 0.4, 2.0, 1.9, 5.6, RED));
  faces.push(...box(0, 0.25, 0.4, 2.05, 0.7, 5.0, WHITE)); // white cheatline
  // Nose wedge (tapers to the prop).
  const V = (x, y, z, c) => [x, y, z, c[0], c[1], c[2]];
  faces.push({ normal: [0, 1, 0], verts: [V(-0.9, 0.95, -2.4, RED), V(0.9, 0.95, -2.4, RED), V(0.55, 0.7, -3.4, RED), V(-0.55, 0.7, -3.4, RED)] });
  faces.push({ normal: [0, -1, 0], verts: [V(-0.9, -0.95, -2.4, RED), V(-0.55, -0.7, -3.4, RED), V(0.55, -0.7, -3.4, RED), V(0.9, -0.95, -2.4, RED)] });
  faces.push({ normal: [1, 0, 0], verts: [V(0.9, -0.95, -2.4, RED), V(0.55, -0.7, -3.4, RED), V(0.55, 0.7, -3.4, RED), V(0.9, 0.95, -2.4, RED)] });
  faces.push({ normal: [-1, 0, 0], verts: [V(-0.55, -0.7, -3.4, RED), V(-0.9, -0.95, -2.4, RED), V(-0.9, 0.95, -2.4, RED), V(-0.55, 0.7, -3.4, RED)] });
  // Tail cone.
  faces.push({ normal: [0, 1, 0], verts: [V(-0.9, 0.9, 3.2, RED), V(0.9, 0.9, 3.2, RED), V(0.35, 0.5, 5.2, RED), V(-0.35, 0.5, 5.2, RED)] });
  faces.push({ normal: [0, -1, 0], verts: [V(-0.9, -0.9, 3.2, RED), V(-0.35, -0.5, 5.2, RED), V(0.35, -0.5, 5.2, RED), V(0.9, -0.9, 3.2, RED)] });
  faces.push({ normal: [1, 0, 0], verts: [V(0.9, -0.9, 3.2, RED), V(0.35, -0.5, 5.2, RED), V(0.35, 0.5, 5.2, RED), V(0.9, 0.9, 3.2, RED)] });
  faces.push({ normal: [-1, 0, 0], verts: [V(-0.35, -0.5, 5.2, RED), V(-0.9, -0.9, 3.2, RED), V(-0.9, 0.9, 3.2, RED), V(-0.35, 0.5, 5.2, RED)] });
  // Cockpit glass + windscreen.
  faces.push(...box(0, 0.75, -1.2, 1.5, 0.8, 1.6, GLASS));
  faces.push(...box(0, 0.55, -2.2, 1.3, 0.5, 0.5, GLASS));
  // Main wing (high wing) + red tips.
  faces.push(...box(0, 1.05, 0.2, 11.5, 0.28, 1.9, WHITE));
  faces.push(...box(-5.9, 1.05, 0.2, 1.2, 0.3, 1.9, RED));
  faces.push(...box(5.9, 1.05, 0.2, 1.2, 0.3, 1.9, RED));
  // Wing struts.
  faces.push(...box(-1.6, 0.35, 0.2, 0.22, 1.1, 0.22, DARK));
  faces.push(...box(1.6, 0.35, 0.2, 0.22, 1.1, 0.22, DARK));
  // Tail: horizontal stabiliser + vertical fin.
  faces.push(...box(0, 0.55, 4.7, 4.2, 0.22, 1.1, WHITE));
  faces.push(...box(0, 1.35, 4.7, 0.22, 2.0, 1.4, RED));
  // Twin floats with struts.
  for (const sx of [-1.35, 1.35]) {
    faces.push(...box(sx, -1.55, 0.2, 0.85, 0.85, 5.4, WHITE));
    faces.push(...box(sx, -1.55, -2.6, 0.85, 0.7, 0.9, RED));
    faces.push(...box(sx, -1.05, 0.2, 0.2, 0.9, 0.2, DARK));
    faces.push(...box(sx, -1.05, 1.4, 0.2, 0.9, 0.2, DARK));
  }
  // Spinner.
  faces.push(...box(0, 0, -3.55, 0.7, 0.7, 0.5, DARK));
  return makeMesh(r, meshFromFaces(faces));
}

export function buildPropMesh(r) {
  const faces = [];
  faces.push(...box(0, 1.6, -3.7, 0.35, 3.2, 0.12, DARK));
  faces.push(...box(1.6, 0, -3.7, 3.2, 0.35, 0.12, DARK));
  return makeMesh(r, meshFromFaces(faces));
}

export function buildSprayMesh(r) {
  // One small white puff; drawn many times with different model matrices.
  const faces = box(0, 0, 0, 1.6, 1.0, 1.6, [0.97, 0.98, 1.0]);
  return makeMesh(r, meshFromFaces(faces));
}
