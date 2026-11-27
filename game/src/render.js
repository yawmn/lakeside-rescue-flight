// render.js — camera + scene draw for Lakeside Rescue. Render is a pure
// function of world state + render time: no Math.random, shake is sin-based.
import { drawMesh } from './gl.js';
import {
  mat4Identity, mat4Mul, mat4Perspective, mat4LookAt, mat4Translate,
  mat4Scale, mat4RotateX, mat4RotateY, mat4RotateZ, clamp,
} from './vec.js';
import { GATES, nextTarget, terrainHeight } from './world.js';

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
    dockLights: builders.dockLights(r),
    lighthouse: builders.lighthouse(r),
    trees: builders.trees(r),
    lane: builders.lane(r),
    plane: builders.plane(r),
    prop: builders.prop(r),
    cockpit: builders.cockpit(r),
    nose: builders.nose(r),
    spray: builders.spray(r),
    beacon: builders.beacon(r),
    shadow: builders.shadow(r),
    burstRing: builders.burstRing(r),
    shard: builders.shard(r),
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
  gl.uniform1f(r.uTime, t); // sim time: drives water glitter, MFD sweep (frozen in shots)

  const fx = Math.sin(w.heading), fz = -Math.cos(w.heading);
  let up = [0, 1, 0];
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
    // BUGFIX 28 Nov: the eye + look direction + up MUST all rotate with the
    // plane (same order as planeModel: Ry(-h) . Rz(-roll) . Rx(pitch)).
    // The old code only yawed them, so on takeoff the panel (which DOES
    // pitch with the plane) swung up into the camera and the cockpit went
    // black. In level flight this framing is identical to the old one.
    const p = w.pitch, rl = w.roll, h = w.heading;
    const cp = Math.cos(p), sp = Math.sin(p), cr = Math.cos(rl), sr = Math.sin(rl);
    const ch = Math.cos(h), sh = Math.sin(h);
    // Eye offset: local (0, 1.02, -0.5) through Rx(p) -> Rz(-rl) -> Ry(-h).
    const ey1 = 1.02 * cp + 0.5 * sp, ez1 = 1.02 * sp - 0.5 * cp;
    const ex2 = ey1 * sr, ey2 = ey1 * cr;
    eye = [w.pos[0] + ex2 * ch - ez1 * sh + shx, w.pos[1] + ey2 + shy, w.pos[2] + ex2 * sh + ez1 * ch];
    // Forward: local (0, 0, -1) through the same rotation.
    const fwx = sp * sr * ch + cp * sh, fwy = sp * cr, fwz = sp * sr * sh - cp * ch;
    // Up: local (0, 1, 0) through the same rotation (horizon banks with the
    // plane, as a real pilot's head does).
    up = [cp * sr * ch - sp * sh, cp * cr, cp * sr * sh + sp * ch];
    // Look 60 m ahead, 0.62 m below the eye line (the old framing's panel strip).
    center = [eye[0] + fwx * 60 - up[0] * 0.62, eye[1] + fwy * 60 - up[1] * 0.62, eye[2] + fwz * 60 - up[2] * 0.62];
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
  // Clouds drift slowly with world time (frozen in shot mode). Emissive
  // 0.45 keeps the rounded volumes bright white — their visible faces point
  // away from the sun, so lambert alone leaves them grey.
  const cloudM = mat4Translate(((t * 1.5) % 240) - 120, 0, 0);
  drawMesh(r, scene.clouds, cloudM, 0.45);
  gl.uniform1f(r.uFogNear, 180); gl.uniform1f(r.uFogFar, 1100); // stronger haze: far peaks fade into the dawn sky

  drawMesh(r, scene.terrain, ident, 0);
  drawMesh(r, scene.water, ident, 0, 0, { glitter: 1 }); // sun glitter on the lake
  drawMesh(r, scene.lane, ident, 0.12);
  drawMesh(r, scene.buoys, ident, 0.1);
  drawMesh(r, scene.gates, ident, 0.35);
  drawMesh(r, scene.dock, ident, 0);
  drawMesh(r, scene.dockLights, ident, 0.9); // amber lamps + hut roof beacon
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
    // Interior: live gauges + MFDs (cockpit.js draws its own meshes).
    scene.cockpit.draw(r, w, t, planeModel(w, t));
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
      const py = 0.3 + k * 1.0 + Math.sin(t * 4 + i) * 0.2;
      const s = (0.3 + k * 0.55) * w.spray;
      let sm = mat4Translate(px, py, pz);
      sm = mat4Mul(sm, mat4Scale(s, s * 0.7, s));
      drawMesh(r, scene.spray, sm, 0, 0, { alpha: 0.65 });
    }
  }
  // Wake trail: a fading V of flattened white foam behind the floats while
  // the plane moves on the water. Deterministic (sin wobble from sim time).
  if (w.onWater && w.speed > 8) {
    const n = 8;
    for (let i = 0; i < n; i++) {
      const k = (i + 1) / n;
      const back = 4 + k * 22;
      const spread = 1.2 + k * 4.5;
      for (const sgn of [-1, 1]) {
        const px = w.pos[0] - fx * back + Math.cos(w.heading) * sgn * spread + Math.sin(t * 2 + i) * 0.3;
        const pz = w.pos[2] - fz * back - Math.sin(w.heading) * sgn * spread;
        let wm = mat4Translate(px, 0.3, pz);
        wm = mat4Mul(wm, mat4Scale(2.2 + k * 2.0, 0.12, 3.2));
        drawMesh(r, scene.spray, wm, 0.25, 0, { alpha: 0.4 * (1 - k) + 0.06 });
      }
    }
  }

  // Fake contact shadow: dark ellipse on the water under the plane, shrinking
  // and fading as altitude rises. Water only (terrainHeight < 1), chase only
  // — in cockpit view the plane sits behind/below the camera.
  if (camera !== 'cockpit' && (w.phase === 'flying' || w.phase === 'won')) {
    const alt = w.pos[1];
    if (alt < 45 && terrainHeight(w.pos[0], w.pos[2]) < 1) {
      const k = 1 - alt / 60;
      let shm = mat4Translate(w.pos[0], 0.3, w.pos[2]);
      shm = mat4Mul(shm, mat4Scale(6 * k + 2, 1, 9 * k + 3));
      drawMesh(r, scene.shadow, shm, 0, 0, { alpha: 0.34 * k });
    }
  }

  // Gate-pass burst: expanding gold ring + shards at the just-passed gate,
  // for 1.25 s after the pass event. Live play only — frozen shot events sit
  // at age 0 and are excluded, so shot compositions do not change.
  {
    let lastGate = null;
    for (let i = w.events.length - 1; i >= 0; i--) {
      if (w.events[i].kind === 'gate') { lastGate = w.events[i]; break; }
    }
    if (lastGate && w.gatesPassed > 0) {
      const age = t - lastGate.t;
      if (age > 0.05 && age < 1.3) {
        const k = age / 1.3;
        const g = GATES[w.gatesPassed - 1];
        let bm = mat4Translate(g.x, g.y, g.z);
        bm = mat4Mul(bm, mat4Scale(1 + 0.55 * k, 1 + 0.55 * k, 1));
        drawMesh(r, scene.burstRing, bm, 0.5, 0, { alpha: 0.9 * (1 - k) });
        for (let i = 0; i < 8; i++) {
          const a = i * 2.399 + 0.7;
          const rr = 4 + k * 18;
          const sm = mat4Translate(g.x + Math.cos(a) * rr, g.y + Math.sin(a) * rr * 0.7, g.z + Math.sin(a * 1.3) * 3);
          drawMesh(r, scene.shard, mat4Mul(sm, mat4Scale(0.6, 0.6, 0.6)), 0.4, 0, { alpha: 0.9 * (1 - k) });
        }
      }
    }
  }

  // Landing splash: white puffs expanding around the floats right after a
  // water touchdown / smooth landing / hard hit. Live play only (shot
  // events at age 0 are excluded).
  {
    let lastSplash = null;
    for (let i = w.events.length - 1; i >= 0; i--) {
      const kd = w.events[i].kind;
      if (kd === 'splash' || kd === 'win' || kd === 'hit') { lastSplash = w.events[i]; break; }
    }
    if (lastSplash) {
      const age = t - lastSplash.t;
      if (age > 0.05 && age < 1.5) {
        const k = age / 1.5;
        // Flat expanding foam on the water (wake-style quads): v2 used
        // vertical spray boxes, which read as translucent glass slabs.
        for (let i = 0; i < 8; i++) {
          const a = i * 0.785 + 0.4;
          const rr = 2 + k * 6;
          const px = w.pos[0] + Math.cos(a) * rr;
          const pz = w.pos[2] + Math.sin(a) * rr;
          const s = 1.5 + k * 2.5;
          let sm = mat4Translate(px, 0.3, pz);
          sm = mat4Mul(sm, mat4Scale(s, 0.12, s * 1.4));
          drawMesh(r, scene.spray, sm, 0.25, 0, { alpha: 0.55 * (1 - k) });
        }
        // A few small vertical puffs at the floats for the upward burst.
        for (let i = 0; i < 4; i++) {
          const a = i * 1.571 + 0.9;
          const rr = 1.5 + k * 2;
          const px = w.pos[0] + Math.cos(a) * rr;
          const pz = w.pos[2] + Math.sin(a) * rr;
          const py = 0.5 + k * 1.0;
          const s = 0.5 + k * 0.7;
          let sm = mat4Translate(px, py, pz);
          sm = mat4Mul(sm, mat4Scale(s, s * 0.7, s));
          drawMesh(r, scene.spray, sm, 0, 0, { alpha: 0.5 * (1 - k) });
        }
      }
    }
  }
  return { calls: r.calls, tris: r.tris };
}
