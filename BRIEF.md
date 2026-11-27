# BRIEF — LAKESIDE RESCUE (frozen 2026-11-27 ~18:40 WIB)

Bounty: Make the best flight game, slug best-flight-game-20261126-0057, $500 total / 50 paid.
Deadline final Sat 28 Nov 2026 07:57 WIB. R3 27 Nov 19:57 WIB will be missed; target final only.
Old entry fallback (untouched): Basalt Horizon, submission 01a21677, R2 #9936/13,681 score 547774 (CLI-verified; browser #4234 was a misread). R1 #2181/6258.

## Player promise
Within 30 seconds you are flying low over a turquoise alpine lake at dawn, racing through
the first glowing buoy gate, with a survivor waiting at a wooden dock — clear where and why.

## Core-loop contract
- Verb: fly a red-white seaplane low over the lake (throttle + pitch + bank).
- Objective: pass 6 buoy gates in order → pick up the survivor at the floating dock → return
  and make a smooth water landing in the marked lane.
- Pressure: 240 s timer + fuel that drains with throttle; mountains and hard water punish.
- Reward: time score + smooth-landing bonus, gate chimes, spray, HUD updates.
- Cost/retry: hard water contact or terrain hit costs hull (0 hull = crash, fail); fuel/time out
  = fail; R restarts instantly, no soft-lock.

## Genre + scope
3D arcade flight, ONE loop only. Cut list: no second/third mission, no combat, no weather
system, no multiplayer, no touch controls beyond mouse click-to-start (keyboard is the
judged input; mouse used for start/restart buttons).

## Controls
Keyboard: Shift/E throttle up, Ctrl/Q throttle down, W/S or Up/Down pitch, A/D or
Left/Right bank (banking turns the nose), C chase/cockpit camera, P pause, M mute,
R restart, Enter/click start. Mouse: click Start / Retry buttons. Input ≤100 ms in-page.

## Win / lose
Win: land in the lane after pickup, touchdown vertical speed ≥ −4 m/s and speed ≤ 38 m/s
→ score = gates + pickup + time bonus + smooth bonus. Lose: hull 0, fuel 0, timer 0.
Both shown on HUD + end screen with score and Retry.

## Tech choice
Vanilla JS + raw WebGL from scratch, no build step, no network, no library/engine.
Sim/render split; seeded RNG (mulberry32 + hash noise, no Math.random in gameplay/render);
fixed timestep 1/60, accumulator clamped 0.1 s; test hooks window.__world, window.__shotReady;
procedural WebAudio, AudioContext created at boot; deterministic shots ?shot=&seed=1 with
frozen sim time so composition is reproducible (pixel diff <1%).

## Art direction
One dawn-alpine palette: peach-blue sky, turquoise lake, white snow peaks, red-white hero
plane (large in chase frame), wooden dock, lighthouse, pine island, snowy cliffs.
Water spray on takeoff/landing, buoy glow, cloud streaks for speed feel.
HUD ≤20–25% viewport: big SPD/ALT/HDG, one-line objective banner, fuel + timer + hull.

## Level plan
Long lake along Z (z −1100 … +500), corridor |x| < 180. Landmarks in order:
start lane (z +380) → gate 1–3 down the lake → pine island (z −300) → gate 4–5 →
lighthouse point (z −800) → gate 6 → floating dock (z −980). Return lane = start lane.
Gates are sequential, each visible from the previous one. No dead ends.

## Performance budget
Target 60 FPS on full Chromium (channel chromium; never SwiftShader numbers).
Budget: ≤ 120 draw calls, ≤ 60k triangles, game/ ≤ 48 MiB, index.html ≤ 1 MiB.
Measured in QA step 7.

## Test plan
Smoke → deterministic shots → Playwright autopilot (real keyboard, own sim dt) proving
start → 6 gates → pickup → landing → score → first-use cold check → visual regression →
headless physics (gentle landing scores, hard arrival crashes) → profiling on full Chromium.

## Swaps (frozen brief — record here, never silent)
- 2026-11-27 ~20:15 WIB — OUT: turn rate 0.55, roll max 0.65, gate radius 20 m,
  hard-water threshold vspeed < −6 / speed > 48. IN: turn rate 0.8, roll max
  0.85, gate radius 24 m, hard-water threshold vspeed < −8 / speed > 55.
  REASON: autopilot run 2 telemetry — the bot orbited gate 6 at 51 m/s for
  170 s (turn radius ~119 m >> gate size); run 1 also failed to land. The
  game must be hittable at speed for a human too. Heading is now wrapped to
  [−PI, PI] in the sim.
- 2026-11-27 23:42 WIB — OUT: hero plane built from flat-shaded boxes/prisms
  (boxy fuselage, flat glass slab, flat blade-cross prop, lambert-only
  shading). IN: shaped seaplane — lathed fuselage with smooth normals
  (rounded nose, slimmer tail), tinted glass canopy bubble, tapered wings
  with dihedral + panel lines + nav lights, sleek lathed floats with
  diagonal struts, spinning blurred prop disc + spinner cone, Blinn-Phong
  specular in the shader. REASON: user critique 23:40 WIB — "Kurang
  realistis model 3d terlalu jadul". Render-only change (aircraft.js,
  render.js, gl.js); sim, HUD, controls, loop untouched. User order 23:42
  WIB: graphics + 3D model are the #1 priority in every game build (other
  components still pass, never dropped for visuals).
- 2026-11-27 23:56 WIB — OUT: "cockpit" camera above the wing looking over
  the nose (shot 4 read as a chase view of the nose from behind). IN: true
  first-person interior cockpit — pilot's head inside the canopy at local
  (0, 1.02, -0.5); dark panel with 6 round gauges (cream faces, red
  needles) + 2 lit screens, glareshield, canopy frame (A-pillars, top bar,
  thin centre mullion), yoke at bottom centre, red cowling + prop blur over
  the panel; exterior airframe NOT drawn in this view. Shot 4 is now the
  interior view; shots 1–3 framing unchanged; C still cycles chase/cockpit,
  chase still default. REASON: user order 23:55 WIB — "camera cockpit nya
  harus dalam pesawat". Render + camera only (aircraft.js, render.js,
  main.js wiring); world.js untouched. Also fixed in the same change: the
  mesh yaw/pitch signs in planeModel were mirrored (Ry(+h)/Rx(-pitch) made
  the mesh crab 2*heading off the travel direction and pitch nose-down on
  climb) — now Ry(-h)/Rx(+pitch); measured from the v2 cockpit shot where
  the centre mullion sat at 35% of frame width instead of 50%.
- 2026-11-28 00:24 WIB — OUT: plain cream-circle gauges with fixed painted
  needles; flat turquoise water slab; flat sky gradient + hard-edged box
  clouds; uniform grey-green mountain slopes and identical cone trees; hard
  shoreline line; flat lambert-only lighting. IN: real instruments — each
  gauge face is a canvas texture (ticks, numbers, red arcs, labels) and the
  needles are separate meshes driven by LIVE sim values (SPD/ALT/FUEL/RPM),
  attitude + heading are live canvas instruments, glass glint streaks over
  each gauge, MFD radar (live gate dots + sweep) and digits screen (SPD/ALT/
  fuel bar); water sun-glitter (deterministic wave shimmer from sim time) +
  fading wake trail behind the floats; warmer dawn sky with horizon haze,
  soft sun-glow disc, rounded ellipsoid clouds; terrain colour variation
  (fbm jitter, ragged snow line, wet-sand waterline band), per-tree size/
  colour variation, stronger distance haze, warm dawn key light. REASON:
  user 00:23 WIB — "Bukan hanya kokpit tetapi keseluruhan tampilan game
  menurut ku kurang" / "Kurang memuaskan". TECHNIQUE reference (studied,
  NOT copied): Cayley flight simulator js/cockpit.js (MIT, cloned to /tmp
  for reading only — face-on-texture + separate animated needle + glass
  cover pattern) and Aeronaut/astra-projects plane-game (Canvas 2D
  instrumentation) plus MSFS cockpit docs (gauges). All code written fresh
  in our own raw-WebGL style; no engine switch (no Three.js), no new deps.
  Render-only (gl.js, cockpit.js new, render.js, scenery.js, main.js
  wiring); world.js / sim / HUD / controls untouched. Two defects found by
  viewing the shots and fixed in the same pass: v1 water glitter was giant
  white blobs (amplitude too high, frequency too low) and the sun-glow disc
  was a huge flat moon (R 150) — glitter retuned (amp 0.12, power 90) and
  glow shrunk (R 85); clouds read grey until given emissive 0.45; the yoke
  hub cube blocked the attitude gauge and was removed, yoke lowered.
- 2026-11-28 00:40–01:05 WIB (Phase 2, P1) — OUT: no gate-pass feedback
  beyond a chime + toast; no landing splash; no shadow anywhere; dock
  26 m with a small yellow-box survivor and no lights (shot 2 the weakest);
  sun a flat pale disc (glow R 85, single colour); water glitter as
  oversized white splotch patches. IN: gate-pass burst — expanding gold
  torus + 8 gold shards for 1.25 s after the pass event (live play only,
  frozen shot events excluded); landing splash — flat expanding foam ring
  + 4 small puffs after splash/win/hit events (live play only); fake
  contact shadow — dark ellipse on the water under the plane, shrinking
  and fading with altitude (water + chase only, no shadow map); dock
  36 m, survivor bigger in bright orange with a raised waving arm, amber
  lamp heads on the front posts + red hut-roof beacon (emissive), dock
  shot reframed closer (plane z -925 → -948); sun glow radial gradient
  (bright core → sky-coloured rim, R 120); water glitter softened
  (shader power 90 → 120, strength 0.8 → 0.45). REASON: Phase 1 audit
  priority list P1 — event VFX, dock readability, contact shadow, sun/haze
  tuning. Render-only (render.js, scenery.js, gl.js shader constants,
  shots.js framing, main.js wiring); world.js / sim / HUD / controls
  untouched. Two defects found by viewing probe shots and fixed in the
  same pass: splash v1/v2 vertical spray boxes read as giant translucent
  glass slabs at the chase camera → v3 flat foam quads; burst ring scale
  1+0.9k filled the frame at close range → 1+0.55k. P2 (camera FOV punch,
  HUD VSI + compass tape) deferred — build window ended ~01:00 WIB.
