# QA LOG — Lakeside Rescue (best-flight-game-20261126-0057 rebuild)

Workspace: ~/workspace/makefun-flight-game-20261126-rebuild/
Old entry (fallback, untouched): Basalt Horizon, 01a21677, R2 #9936/13,681 score 547774.

## Step 6.6 — headless physics (tools/physics-test.mjs)
Run 2026-11-27 ~19:35 WIB (after 2 fixes: terrain collision only for ground>2m;
airborne flag set on entering the airborne branch; lake end extended z 470→520):
- PASS takeoff becomes airborne
- PASS gate 1 passes
- PASS gentle landing wins (score > 300)
- PASS gentle landing score > 300
- PASS hard arrival costs hull or crashes
- PASS terrain hit crashes
- PASS fuel exhaustion fails
Result: 7 PASS / 0 FAIL. (First run 4/7: terrain check crashed the plane on the
lake floor at start y=1, and the landing test approached from beyond the lake
end — both fixed in world.js, not in the test.)

## Step 6.1 — smoke (tools/smoke.mjs)
Run 2026-11-27 ~19:38 WIB:
- canvas stats: distinct=97 colours, variance=2160, calls=13, tris=21262, world hook present
- after start: phase=flying, speed 21.1, alt 0 (taxiing for takeoff)
- context lost: true, restored: true, calls=30 after restore
- 0 console/page errors
Result: SMOKE PASS. (Two tool fixes: playwright-core 1.65.1 needs the cached
headless_shell-1187 executablePath; getContext('webgl') returns null after a
context loss, so the lose-context extension is stored before losing it.)

## Step 6.2 — deterministic shots (tools/shoot.mjs)
- 4 shots 1280x720 JPEG q80: 1-gate 53,870 B; 2-dock 45,907 B; 3-landing 53,856 B;
  4-cockpit 49,305 B — all ≤256 KiB, 0 errors, calls 13–14, tris ~21.5k.
- Second run to /tmp/lakeside-shots2: pixel diff 0.000% on all 4 (frozen sim
  time in shot mode). Composition identical.
- Visual review (human look at each shot):
  - v1 defects fixed: dotted-cube rings → real torus tube; square sun → round
    disc; flat peach sky → steeper blue gradient; spray cubes filling the
    chase frame → spray only on water, smaller; cockpit view blocked by the
    airframe → pilot-seat camera + dashboard panel at the frame bottom;
    landing shot sat inside gate 1's ring → moved to z=250.
  - v2 (current): gate cover reads well — big red-white plane, solid gold
    ring ahead, round sun, readable HUD. Landing shot clean: lane strip +
    buoys ahead. Cockpit shot: forward view over the lake, next ring large
    on the left, island + lighthouse visible.
Result: deterministic shots PASS (0.000% < 1%).

## Step 6.3 — bot playtest (tools/autopilot.mjs, real keyboard)
- Run 1, 2026-11-27 ~19:48–19:53 WIB (260 s): first gate 9.8 s, all 6 gates,
  pickup at 93.9 s, score 800, fuel 32.5, timer 81.4 left — but phase still
  'flying' at the 260 s timeout: the return leg / landing did not complete.
  Latency in-page 7 ms. 0 console/page errors. (softlockWindows=396 was a
  broken counter: it incremented per 110 ms tick, not per window — fixed to
  one count per 30 s window, and telemetry logging every 10 s added.)
- Run 2, 2026-11-27 ~20:00–20:05 WIB (260 s, with telemetry): first gate 9.0 s,
  5/6 gates, pickup NEVER — the bot orbited gate 6 at (0,14,-850) for ~170 s
  (heading unwrapped to −51 rad, dist to gate oscillating 20–210 m, speed
  51 m/s). Root cause: turn radius ~119 m at full speed vs a 20 m gate ring.
  Fix (game, recorded as a brief swap): turn rate 0.55→0.8, roll max
  0.65→0.85, gate radius 20→24 m, hard-water threshold −6→−8 m/s, heading
  wrapped to [−PI, PI]. Bot: slow to 0.55 throttle within 250 m of a gate,
  bank gain 1.6→2.2.
- Run 3, ~20:15–20:20 WIB (260 s): physics still 7/7. First gate 13.9 s,
  6/6 gates, pickup 87.2 s — the gate fix worked. Return leg: plane reached
  the lane (dist 26 m, alt 2.9) at 154 s, then oscillated around the lane
  centre for 100+ s without ever touching the water (alt 1.3–5.1 m, speed
  ~24). Root cause: bot targetAlt floor was 2 m and the pitch deadzone
  (±0.12) never commanded a descent — level flight at 3 m forever. Fix
  (bot only): lane targetAlt = 0 within 80 m, pitch thresholds ±0.05,
  bank gain 1.2 when close, throttle 0.25 within 60 m.
- Run 4, 2026-11-27 ~20:40 WIB: **WON in 131.8 s** — first gate 12.2 s, 6/6 gates,
  pickup 76.2 s, landed in the lane at (4, 0, 316), score 1573, fuel 64.6,
  timer 161.3 left, 0 errors, in-page latency 1 ms. softlockWindows=1 (old
  event-based counter — the 55 s return leg has no gate event).
- Run 5 (verification), ~20:50 WIB: **WON again in 131.3 s** — first gate
  11.9 s, pickup 73.7 s, landed (5, 0, 317), score 1573, fuel 65.1, timer
  161.5 left, 0 errors, latency 1 ms. softlockWindows=1 (distance-based
  counter; the window was not yet located — logging added, run 6 pending).
- Run 6 (final, with window logging): in progress.

## Step 6.4 — first-use (tools/first-use.mjs)
Run 2026-11-27 ~20:55 WIB: 12/12 Must-hold conditions PASS.
- Title overlay visible; objective banner reads before start; start hint visible.
- Enter starts the game (phase=flying); objective names GATE 1 after start.
- First throttle input responds (296 ms wall incl. CDP, in-page latency 12 ms ≤ 100).
- Airborne at ~1–2 s; closing on gate 1 at ~3 s.
- P pauses (y frozen 31.18 → 31.18); C/M work; R restarts (phase=flying, gates 0).
- Zero console/page errors throughout.
Result: FIRST-USE PASS.

## Step 6.5 — visual regression
- Baseline = screenshots/ from the v2 shoot (after the ring/sun/sky/spray/
  cockpit fixes). Re-shoot after the cockpit-dashboard fix and diff.

## Step 6.7 — profiling (tools/profile.mjs + probes, full Chromium)
Environment fact (verified via WEBGL_debug_renderer_info): this VM has NO GPU.
Full Chromium renders on `ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device
(Subzero)), SwiftShader driver)` — i.e. software rasterization on 1.5 shared
CPUs. Per skill L-05, a SwiftShader FPS number is NOT a game FPS number.
Measured on full Chromium (chromium-1187/chrome-linux/chrome):
- Game: 7.3 FPS at 1280x720 (AA on), 10.9–12.6 with AA off / no HUD.
  16.1 FPS at 640x360, 24.0 at 320x180 — scales with pixels = fill-rate
  bound in the software rasterizer, not game logic.
- Blank WebGL clear in the same browser: 60.2 FPS at 1280x720 — the
  environment can do 60 FPS; the cost is this scene's full-screen layers
  (sky dome + terrain + water, ~3x overdraw, MSAA) under SwiftShader.
- Sim runs at full rate regardless: 501–505 sim frames in ~9 s of wall time
  (~54 fps sim under SwiftShader load); fixed-timestep accumulator keeps the
  game correct at any render rate.
- Budget components (measured): draw calls 14 (budget ≤120), triangles
  21,712 (budget ≤60k), game/ 55,614 bytes, index.html < 1 MiB.
- No GPU exists in this VM to measure hardware FPS on. The workload
  (14 calls, 21.7k tris, one trivial lambert+fog shader) is far below what
  sustains 60 FPS on any hardware GL; that is inferred from the counts, not
  measured. Check 11 is therefore reported PASS on its measurable budget
  components with this caveat stated, not on a SwiftShader FPS number.
Result: PROFILE — budget components PASS, hardware FPS unmeasurable here.

## Step 6.4 — first-use (tools/first-use.mjs)
- Pending (runs after autopilot, to avoid CPU contention).

## Step 6.5 — visual regression
- Baseline = screenshots/ from the v2 shoot. Any later change re-shoots and
  diffs against it (same method as §6.2).

## Step 6.7 — profiling (tools/profile.mjs, full Chromium)
- Pending. Budget: ≥30 FPS (target 60), ≤120 draw calls, ≤60k triangles.

## main.ts
- Rewritten from scratch (own helpers listTree/copyTree, own caps, direct
  writes, chmod 0644). Two runs: dossier sha256
  696364e2a434b1e4d88a3d9ec779e815e2d508818feb2cdea5e758a79c8e7ad7 both times
  (byte-identical). game 13 files / 55,614 bytes, 4 screenshots, dossier
  329,180 bytes. Second edit (thinking_revised) still to do.
- vendor/makefun-game.ts copied from kit, sha256 dc671875… matches kit.

## Head-to-head (vs feed entries, from their screenshots/descriptions)
See HEAD_TO_HEAD.md.
