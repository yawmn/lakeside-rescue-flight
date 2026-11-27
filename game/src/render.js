// render.js — camera + scene draw for Lakeside Rescue. Render is a pure
// function of world state + render time: no Math.random, shake is sin-based.
import { drawMesh } from './gl.js';
import {
  mat4Identity, mat4Mul, mat4Perspective, mat4LookAt, mat4Translate,
  mat4Scale, mat4RotateX, mat4RotateY, mat4RotateZ, clamp,
} from './vec.js';
import { GATES, nextTarget } from './world.js';

export function createScene(r, builders) {
  return {
    terrain: builders.terrain(r),
    water: builders.water(r),
    sky: builders.sky(r),
    sun: builders.sun(r),
    clouds: builders.clouds(r),
    gates: builders.gates(r),
    buoys: builders.buoys(r),
    dock: builders.dock(r),
    lighthouse: builders.lighthouse(r),
    trees: builders.trees(r),
    lane: builders.lane(r),
    plane: builders.plane(r),
    prop: builders.prop(r),
    cockpit: builders.cockpit(r),
    nose: builders.nose(r),
    spray: builders.spray(r),
    beacon: builders.beacon(r),
  };
}

function planeModel(w, t) {
  const shake = w.airborne ? Math.sin(t * 31) * 0.02 * clamp(w.speed / 50, 0, 1) : 0;
  let m = mat4Translate(w.pos[0], w.pos[1] + shake, w.pos[2]);
  // Orientation signs (measured 28 Nov 00:07 WIB, v2 cockpit shot): the
  // camera/sim forward is (sin h, -cos h) and W = nose up, so the nose
  // (-Z local) needs Ry(-h) and Rx(+pitch). The old Ry(+h)/Rx(-pitch)
  // mirrored the mesh: it crabbed 2*heading off the travel direction
  // (invisible at heading ~0, but it shifted the whole interior ~10% of
  // frame width left in the cockpit shot at heading 0.08). Roll sign was
  // already correct (Rz(-roll): right wing down on a right bank).
  m = mat4Mul(m, mat4RotateY(-w.heading));
  m = mat4Mul(m, mat4RotateZ(-w.roll));
  m = mat4Mul(m, mat4RotateX(w.pitch));
  return m;
}

export function renderFrame(r, scene, w, camera, t, width, height) {
  const gl = r.gl;
  r.calls = 0; r.tris = 0;
  gl.viewport(0, 0, width, height);
  gl.clearColor(0.62, 0.74, 0.87, 1);
  gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
  gl.enable(gl.DEPTH_TEST);
  gl.uniform3f(r.uSunDir, 0.45, 0.55, -0.6);
  gl.uniform3f(r.uFogCol, 0.94, 0.78, 0.66);

  const proj = mat4Perspective((62 * Math.PI) / 180, width / height, 0.5, 4000);
  gl.uniformMatrix4fv(r.uProj, false, new Float32Array(proj));

  const fx = Math.sin(w.heading), fz = -Math.cos(w.heading);
  const up = [0, 1, 0];
  let eye, center;
  const shakeAmp = w.airborne ? 0.12 : 0;
  const shx = Math.sin(t * 27) * shakeAmp, shy = Math.sin(t * 23 + 1.3) * shakeAmp;
  if (camera === 'cockpit') {
    // True interior: pilot's head INSIDE the aircraft at local (0, 1.02,
    // -0.5) — inside the canopy bubble (top ~1.08 at z -0.5, frame top bar
    // at 1.5), low enough that the panel's visible strip starts at y ~0.54
    // (both gauge rows read) and high enough that the cowling top (~2.7 deg
    // down) never hides the ring ahead (~2 deg down). Looking forward over
    // the panel. (First version used eye 1.12: only gauge rims peeked.)
    eye = [w.pos[0] + fx * 0.5 + shx, w.pos[1] + 1.02 + shy, w.pos[2] + fz * 0.5];
    center = [w.pos[0] + fx * 60, w.pos[1] + 0.4 + w.pitch * 30, w.pos[2] + fz * 60];
  } else {
    // Chase: big plane in frame, low over the lake.
    eye = [w.pos[0] - fx * 13 + shx, w.pos[1] + 4.6 + shy, w.pos[2] - fz * 13];
    center = [w.pos[0] + fx * 22, w.pos[1] + 1.2, w.pos[2] + fz * 22];
  }
  const view = mat4LookAt(eye, center, up);
  gl.uniformMatrix4fv(r.uView, false, new Float32Array(view));
  gl.uniform3f(r.uCamPos, eye[0], eye[1], eye[2]);

  const ident = mat4Identity();
  // Sky dome: far fog so its gradient survives.
  gl.uniform1f(r.uFogNear, 900); gl.uniform1f(r.uFogFar, 2600);
  drawMesh(r, scene.sky, ident, 0.25);
  // Sun disc, placed relative to the camera so it stays in the dawn sky.
  const sunPos = [eye[0] + 500, eye[1] + 260, eye[2] - 900];
  let sunM = mat4Translate(sunPos[0], sunPos[1], sunPos[2]);
  sunM = mat4Mul(sunM, mat4RotateY(Math.atan2(eye[0] - sunPos[0], eye[2] - sunPos[2])));
  drawMesh(r, scene.sun, sunM, 1.0);
  // Clouds drift slowly with world time (frozen in shot mode).
  const cloudM = mat4Translate(((t * 1.5) % 240) - 120, 0, 0);
  drawMesh(r, scene.clouds, cloudM, 0.15);
  gl.uniform1f(r.uFogNear, 220); gl.uniform1f(r.uFogFar, 1300);

  drawMesh(r, scene.terrain, ident, 0);
  drawMesh(r, scene.water, ident, 0);
  drawMesh(r, scene.lane, ident, 0.12);
  drawMesh(r, scene.buoys, ident, 0.1);
  drawMesh(r, scene.gates, ident, 0.35);
  drawMesh(r, scene.dock, ident, 0);
  drawMesh(r, scene.lighthouse, ident, 0);
  drawMesh(r, scene.trees, ident, 0);

  // Beacon bobbing above the next target (gate / dock / lane).
  if (w.phase === 'flying') {
    const tgt = nextTarget(w);
    const bob = Math.sin(t * 2.2) * 1.5;
    let bm = mat4Translate(tgt.x, (tgt.y || 2) + 20 + bob, tgt.z);
    bm = mat4Mul(bm, mat4Scale(0.55, 0.55, 0.55));
    drawMesh(r, scene.beacon, bm, 0.8);
  }

  // Hero plane. In cockpit view the exterior airframe is NOT drawn whole —
  // the camera sits inside it, so the fuselage/canopy would clip through
  // the view. Only the nose/cowling ahead (over the panel) + the prop disc
  // + the interior cockpit (panel, gauges, screens, frame, yoke) are drawn.
  if (camera === 'cockpit') {
    // Prop disc, scaled 0.75: at 0.45 the disc hid entirely behind the
    // cowling from the low interior eye, at 0.6 only a 3% sliver showed;
    // at 0.75 its top arc reads as a spinning blur over the cowling.
    // (Chase view keeps full scale.)
    let pm = planeModel(w, t);
    pm = mat4Mul(pm, mat4Translate(0, 0, -3.7));
    pm = mat4Mul(pm, mat4RotateZ(t * (6 + w.throttle * 30)));
    pm = mat4Mul(pm, mat4Scale(0.75, 0.75, 1));
    pm = mat4Mul(pm, mat4Translate(0, 0, 3.7));
    drawMesh(r, scene.prop, pm, 0, 0.25);
    // Nose + spinner: the cowling over the panel.
    drawMesh(r, scene.nose, planeModel(w, t), 0, 0.55);
    // Interior: emissive 0.4 lifts the cream gauge faces and lit screens
    // (their normals face away from the sun, so lambert alone leaves them
    // at 0.55x); the dark panel stays dark.
    drawMesh(r, scene.cockpit, planeModel(w, t), 0.4, 0);
  } else {
    drawMesh(r, scene.plane, planeModel(w, t), 0, 0.55);
    // Spinning prop.
    let pm = planeModel(w, t);
    pm = mat4Mul(pm, mat4Translate(0, 0, -3.7));
    pm = mat4Mul(pm, mat4RotateZ(t * (6 + w.throttle * 30)));
    pm = mat4Mul(pm, mat4Translate(0, 0, 3.7));
    drawMesh(r, scene.prop, pm, 0, 0.25);
  }

  // Water spray puffs behind the floats — only while on the water (taxi /
  // takeoff), small and white; the chase camera sits in the spray otherwise.
  if (w.onWater && w.spray > 0.05) {
    const n = 10;
    for (let i = 0; i < n; i++) {
      const k = i / n;
      const back = 3 + k * 8 + Math.sin(t * 5 + i * 1.7) * 0.5;
      const side = Math.sin(i * 2.399 + t * 3) * (1.2 + k * 1.8);
      const px = w.pos[0] - fx * back + Math.cos(w.heading) * side;
      const pz = w.pos[2] - fz * back - Math.sin(w.heading) * side;
      const py = 0.5 + k * 1.6 + Math.sin(t * 4 + i) * 0.25;
      const s = (0.5 + k * 1.0) * w.spray;
      let sm = mat4Translate(px, py, pz);
      sm = mat4Mul(sm, mat4Scale(s, s * 0.7, s));
      drawMesh(r, scene.spray, sm, 0);
    }
  }
  return { calls: r.calls, tris: r.tris };
}
