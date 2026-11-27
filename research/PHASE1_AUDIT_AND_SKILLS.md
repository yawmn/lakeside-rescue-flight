# PHASE 1 — AUDIT + SKILL EVALUATION (28 Nov 00:29–00:45 WIB)
Coordinator report. Read-only phase; NO game files touched, NO submit.
Baseline: HEAD 6633df1 (cockpit interior). The visual-pass agent (5ea526a5)
is mid-flight on the same repo — working tree shows uncommitted edits in
aircraft.js / gl.js / main.js / render.js / scenery.js / QA_LOG.md, new
game/src/cockpit.js, and re-shot screenshots. Screenshots viewed in this
audit are therefore MID-CHANGE, not the frozen HEAD state; findings below
hold for both unless noted.

## 1. PROJECT AUDIT — Lakeside Rescue

Stack: vanilla JS + raw WebGL, no build step, no deps, no network.
13 game files, ~73.7 KB at HEAD 6633df1. One shader (lambert + fog +
Blinn-Phong specular), vertex colours only, no textures. Sim/render split,
seeded RNG (mulberry32 + fbm2), no Math.random in gameplay/render, fixed
1/60 timestep, window.__world + window.__shotReady hooks, procedural
WebAudio (engine sawtooth + wind noise + chime/thud), AudioContext at boot.
Loop: 6 buoy gates in order → dock pickup → smooth water landing in the
marked lane; 240 s timer + fuel + hull; R instant restart.

### Genuinely strong (measured)
- Sim is provable: headless physics 7/7; autopilot (real keyboard, own
  sim dt) WON runs 4–9 (129.4–133.6 s, scores 1567–1575) + run 10 after
  polish (WON, 1423) + run 11 after cockpit (WON, 1573). First-use 12/12.
  In-page latency 1–12 ms (budget 100 ms). 0 console/page errors everywhere.
- Determinism: second-run pixel diff 0.000% on all 4 shots; main.ts two
  runs byte-identical dossier (sha256 1e1d951f… at HEAD 6633df1).
- Gate (skill §9): 13 PASS + #11 PASS-with-caveat (see below).
- Kit check on v3 bundle: ok: true, failed: []; authorship 90.6%
  (2422/2673, 0 pasted). Thinking_priced + thinking_revised PASS.
- Loop clarity + thumbnail readability: big red-white plane, gold torus
  rings, marked lane, one-line objective banner, HUD ≤25% viewport.
  Beats CALDERA WIND / Walrus / COMET PULSE 64 on ring/runway read and
  loop clarity (HEAD_TO_HEAD.md, screenshot-based, no win claimed).

### Weak — specific and measurable (from viewing all 4 shots)
- Shot 1 (cover): water glitter (visual-pass in progress) = oversized
  white blobs, not sparkle; clouds = flat grey box slabs; mountains =
  smooth featureless grey-green slopes; sun = huge flat pale disc
  (~15% of frame height, no glow); trees = identical cones; wing reads
  as a flat slab from behind; prop disc = grey circle.
- Shot 2 (dock): WEAKEST shot. Dock reads as a small brown box on
  stilts; mountains behind = flat grey wall; almost no depth.
- Shot 3 (landing): lane reads clearly (good), but the water is flat
  solid turquoise with no texture here and the scene is empty.
- Shot 4 (cockpit): interior exists (panel + 6 gauges + frame + yoke)
  but gauges are plain cream circles + red needles with NO numbers /
  ticks / labels (gauge upgrade in progress); panel is flat black;
  centre mullion is very thick/black; amber screen is cut off at the
  right frame edge; HUD chips sit on top of the canopy frame.
- No shadows anywhere (single lambert sun, no shadow map, no contact
  shadow); no tone mapping; materials = flat vertex colours + one
  specular term; zero textures in the whole game.
- VFX: only spray puffs (10 quads on water) + gate chime + toast. No
  wake, no gate-pass burst, no landing splash, no engine trail, no
  damage smoke.
- Audio: functional but thin (sawtooth engine, noise wind, chime,
  thud). No landing/water audio, no UI sounds, no ambience bed.
- Gameplay depth: ONE loop only. No mission variety, no wind/weather,
  no difficulty curve, no second aircraft. CALDERA WIND has 4 missions;
  Walrus has ATC dialogue; both beat us on criterion-2 depth.
- HUD: readable but stat-card style (dark pills + bars). No artificial
  horizon, no VSI, no compass tape; cockpit gauge needles are fixed
  angles at HEAD (not driven by sim state — being fixed now).
- Cameras: 2 only (chase + cockpit), fixed chase offset, no FOV punch
  on throttle, no dynamic framing, no fly-by/orbit/landing camera.
- Mobile: no touch controls; no 390×844 responsive check run yet.
- Performance headroom: 14 draw calls / ~23k tris vs budget 120 / 60k.
  There is room to add authored detail without blowing the budget.

### Known gaps (carried, not new)
- Gate #11: hardware FPS is UNMEASURABLE in this VM (no GPU;
  SwiftShader 7.3 FPS at 1280×720 is a software-rasterizer number and
  must NEVER be reported as game FPS). PASS on measurable budget
  components only.
- Kit level 50 vs site level 60 note; kit NOT re-downloaded (user has
  not answered). L-09 usage-row lag: re-bundle in a later turn.
- No title screen (shot 4 of COMET PULSE is one; ours has none — a
  shot slot trade, not a free win).

### Visual-scorecard self-score (threejs-aaa-graphics-builder, 0–3)
Art direction 2 · Hero 1–2 · Obstacles/gates 2 · Rewards 1–2 ·
World 1 · Materials 1 · Lighting 1 · VFX 1 · UI/HUD 2 · Performance
evidence 2. Average ≈ 1.5 — BELOW the premium bar (every category ≥2,
average ≥2.3). Honest read: this is a strong playable prototype with a
readable loop, not yet a premium/professional 3D game. The visual-pass
agent is currently working on World / Materials / Lighting / Hero.

### Missing vs a professional 3D flight game
Shadows + tone mapping; textured materials (panel lines, wear, trim);
layered world (foreground/midground/background, varied vegetation,
rocks, shoreline); event VFX (wake, splash, gate burst, smoke);
live instruments; camera feel (FOV punch, lag, shake); mission
variety / narrative texture; touch controls; a title/briefing screen.

## 2. SKILL REPO EVALUATION

### A. majidmanzarpour/threejs-game-skills — EXISTS, MIT, real content
- Cloned to /tmp/skill-eval/threejs-game-skills (depth 1). 10 skills:
  director, gameplay-systems, aaa-graphics-builder, aaa-vfx-builder,
  game-ui-designer, debug-profiler, qa-release, 3d-generator,
  image-generator, audio-generator. README + AGENTS.md + package.json
  read; aaa-graphics SKILL.md + visual-scorecard.md + authoring-
  recipes.md + gameplay-systems SKILL.md read.
- Install method: `npx skills add majidmanzarpour/threejs-game-skills
  --skill '*' -a codex|claude-code|antigravity` or ./install.sh with
  those targets. There is NO Muse target. install.sh was NOT run
  (execution-risk notice on the clone; and no applicable target).
  Nothing was installed; evaluation is from reading only.
- Directly applicable (technique level): visual scorecard (10
  categories + calibration anchors + automatic failures — used for
  the self-score above); authoring recipes (silhouette first, lathe/
  extrude hero hull, glass dome, decals/trim/panel lines, state cues,
  "a box with two cylinders and a glow is a placeholder, not a
  hero"); gameplay-systems (design brief + core-loop contract + game
  feel: hitstop, trauma shake, FOV punch); VFX builder (event-driven
  particles, anticipation → impact → aftermath); UI designer (genre
  HUD, safe areas); QA-release (canvas inspector with measured pixel
  metrics + render-budget rows — our smoke/shoot tools already do a
  local version of this).
- Conflicts with our stack: default stack is TypeScript + Vite +
  Three.js + npm + Rapier/cannon-es. Our stack is vanilla JS + raw
  WebGL, no build step, no dependencies, seeded determinism,
  Playwright QA on our own hooks. Adopting the pack's stack = engine
  switch.
- Paid parts REJECTED per free-only rule (L-06): 3d-generator (Tripo
  API), image-generator (Gemini image API), audio-generator
  (ElevenLabs). The skills themselves state they work without keys
  with procedural fallback — the patterns may be borrowed, never the
  dependency.
- Verdict: DO NOT INSTALL as a package (no Muse target; wrong stack;
  paid generators). ADOPT AS REFERENCE: scorecard + authoring recipes
  + game-feel + VFX/UI/QA patterns, translated into raw WebGL by hand.
  Saved as notes in this file + research/threejs-game-skills-notes.md.

### B. agi-oracle/web-game-development-skills — DOES NOT EXIST
- `git clone` → "Repository not found" (fatal). browser.open of the
  GitHub URL → HTTP 404. Verified twice, two independent paths.
- Our own makefun-game-dev skill L-04 recorded it on 27 Nov 2026 as
  "SEBAGIAN COCOK" (partially suitable) from a 5-repo audit. That
  finding CANNOT be re-verified: the repo is gone (deleted, renamed,
  or made private). The local audit file
  ~/workspace/audit-game-skills-repos.md still exists but contains no
  agi-oracle section by name. Treat the 27 Nov verdict as STALE; do
  not rely on it, do not install from it, do not cite it as current.
- Verdict: not adoptable — it is not there.

### C. mengto/game-development-skills — DOES NOT EXIST
- `git clone` → "Repository not found" (fatal). browser.open →
  HTTP 404. Verified twice, two independent paths.
- Nothing to evaluate. Its contents must not be invented or assumed.
- Verdict: not adoptable — it is not there.

## 3. COMPATIBILITY VERDICT — engine switch?
- Adopting Three.js (or any engine) mid-bounty is NOT feasible before
  the ~01:57 WIB ideal-submit window: it is a full rewrite (13 files,
  sim, renderer, shots, autopilot, determinism hooks) + full re-QA,
  with ~1.5 h left; kit authorship would collapse on imported code;
  the deterministic shot pipeline would need rebuilding. NO.
- Technique transfer IS feasible and is the right call: scorecard
  scoring, authored-geometry recipes, game-feel (FOV punch, shake,
  gate-pass burst), event VFX (wake/splash/smoke as seeded quads),
  HUD patterns, canvas-metric QA. All of these fit raw WebGL with no
  new dependency and no sim change.
- ~/workspace/custom-skills/makefun-game-dev/SKILL.md was NOT
  overwritten. A clearly-marked local amendment is proposed instead:
  research/threejs-game-skills-notes.md (technique transfer list) +
  a LESSONS.md L-11 entry drafted at close-out (repo 404s + scorecard
  self-score + engine-switch verdict), to be applied by the parent
  with the user's report, not silently.

## 4. PRIORITY LIST FOR PHASE 2 (judge impact per hour left)
Ranked; P0 is already in flight with agent 5ea526a5. Phase 2 starts
ONLY from the HEAD the parent forwards — do not touch game files
before that.

- P0 — IN FLIGHT (visual-pass agent): cockpit gauge upgrade
  (canvas-texture faces + live needles + glass) + overall visual pass
  (water glitter + wake, sky haze + soft clouds, terrain variation +
  shoreline, dawn lighting). Fallback HEAD 6633df1.
- P1 — Execute if time allows (~30–40 min): (a) wake trail + gate-pass
  burst + landing splash (event VFX, seeded quads, no sim change);
  (b) dock readability — bigger dock, visible survivor figure, dock
  lights, so shot 2 stops being the weakest; (c) contact shadow —
  cheap dark ellipse under the plane on water (fake, no shadow map);
  (d) sun glow disc + haze tuning (only if the visual-pass agent did
  not already land it — check its HEAD first, do not duplicate).
- P2 — Execute only if P1 is clean and ≥45 min remain: (e) chase
  camera feel — FOV punch with throttle + subtle lag/tilt, sin-based
  (determinism-safe); (f) HUD: VSI + compass tape in the existing DOM
  HUD (values from frozen sim state, so shots stay deterministic);
  (g) mobile viewport check 390×844 + touch-start (tap to start
  already exists via click; verify, do not build full touch sticks).
- P3 — DEFER (no time, or wrong trade): mission variety / second
  loop, weather/wind, full touch controls, shadow mapping, title
  screen (costs a shot slot), Three.js migration, any paid asset API,
  any competitor copying.
- Hard rules for Phase 2: keep every working feature (autopilot must
  still WIN, all 4 shots determinism <1%, 0 console errors); no
  decorative effect that does not improve the play experience; stay
  inside the render budget (≤120 calls / ≤60k tris — measure after
  every change); split work across subagents by file, no overlaps.

## 5. PHASE 1 CLOSE-OUT
- Phase 1 done. Phase 2 is BLOCKED on the visual-pass HEAD from the
  parent. When it arrives: verify it (git log, re-shoot eyeball, kit
  check state), then execute P1 → P2 in that order, then Phase 3 QA
  ladder, then Phase 4 close-out.
- NO SUBMISSION made. Nothing was installed, no skill files were
  overwritten, no game files were touched.
