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

## FINAL — 27 Nov 2026 ~21:30 WIB (close-out)

### Autopilot runs 6–9 (all WON)
- Run 6, ~21:00 WIB: **WON in 133.6 s**, score 1573, first gate ~12 s, pickup ~75 s, 0 errors, latency 1 ms.
- Run 7, ~21:05 WIB: **WON in 129.4 s**, score 1572, 0 errors, latency 1 ms. softlockWindows=1 — log
  diagnosis: a near-miss on a gate (best 24–28 m, just outside the 24 m sphere) + wide turn-around;
  plane always recovering, not a real soft-lock. Counter fixed to position-based (stuck = within
  15 m of one spot for 30 s).
- Run 8, ~21:10 WIB: **WON in 130.3 s**, score 1575, 0 errors, latency 1 ms. Same 1-window
  near-miss pattern as run 7, same diagnosis.
- Run 9, ~21:15 WIB: **WON in 132.4 s**, score 1567, first gate 11.5 s, pickup 73.7 s,
  softlockWindows=0, 0 errors, in-page latency 1 ms. Full log: qa/autopilot-run9.log.
Result: autopilot 6/6 wins (runs 4–9), full loop start → 6 gates → pickup → lane landing → score.

### Cockpit shot — final fix
- The v2 cockpit shot's dashboard was a flat black slab filling the bottom 55% of the frame.
  Fix 1 (shrink 2.8×0.55×0.35, move to local (0, 1.0, −3.0)): still a floating slab.
  Fix 2 (shrink 2.4×0.4×0.3, move to (0, 0.75, −3.2)): still read as a slab — the panel is
  featureless dark geometry over water, it cannot read as a dashboard at this fidelity.
  Fix 3 (final): dashboard REMOVED entirely (builder + draw deleted, no dead code). Pilot-seat
  camera (local z=−0.5, y=+1.85) now shows the real nose wedge + red floats at the frame bottom,
  the spinning prop, the lake, the big gold ring ahead-left, island + lighthouse, round sun,
  and the lit DOM HUD instruments. Viewed and accepted: reads as a proper cockpit view with
  the aircraft in frame. Recorded in render.js comment.

### Final screenshots + determinism (27 Nov ~21:20 WIB)
- Re-shoot after the cockpit fix: 1-gate 53,870 B; 2-dock 45,906 B; 3-landing 53,856 B;
  4-cockpit 52,647 B — all 1280×720 JPEG q80, ≤256 KiB, 0 errors, calls 13–14, tris ~21.5k.
- Second run to /tmp/lakeside-shots2: pixel diff **0.000%** on all 4. Determinism PASS.
- Visual regression vs v2 baseline: shots 1–3 0.000% (unchanged); cockpit 56.366% (intended
  camera/dashboard change, reviewed above). Smoke re-run after the fix: SMOKE PASS
  (0 errors, canvas distinct=97, variance=2157, calls=13, tris=21,700, context loss + restore).

### main.ts — final verification
- Second edit done (per-screenshot ≤256 KiB validation added) → thinking_revised satisfied.
- Two runs after final screenshots: dossier sha256
  **f5b1df32fde1c635fe93e634ef4e1fba095c4566d5ca919cd9717e172eaca05a** both times
  (byte-identical). game 13 files / 56,117 bytes, 4 screenshots, dossier 334,141 bytes, mode 0644.

### Repo
- Created via gh CLI: https://github.com/yawmn/lakeside-rescue-flight (public, MIT).
- Commit 3e4f1b95ecc6 (game + QA + tools), then 48940ed (prompt.txt + muse-usage.jsonl).
  HEAD: **48940ed**. About: homepage = bounty URL, topics makefun, flight-game, webgl, game.
- node_modules symlink excluded via .gitignore (never committed).

### Transcript bundle (kit CLI, 27 Nov ~21:25 WIB)
- Command: `node <kit>/cli/makefun.mjs bundle --repo . --out /tmp/lakeside-bundle.tar.gz
  --system-prompt ~/workspace/system/system_prompt.md --prompt-origin other
  --prompt-file prompt.txt --prompt-via "user message in side chat 'Rebuild dari nol buat repo'"
  --muse-usage muse-usage.jsonl --mcp none --provider meta --model muse-spark-1.3 --effort default`
- Bundle: /tmp/lakeside-bundle.tar.gz, 2,549,449 bytes, sha256 aebc4913174101d1, **21 sessions**
  (21 muse-app). Manifest: model muse-spark-1.3, provider meta, effort default, run.missing None.
  Repo recorded in bundle: commit 3e4f1b95 (dirty at bundle time — 48940ed came after;
  the parent's re-bundle picks it up clean).
- Usage rows: SELECT from muse.db for all 21 session agent_ids, filtered to build start
  (created_at >= 1795776600): **32 rows** written to muse-usage.jsonl, 6 of 21 sessions
  attached. 15 sessions have 0 rows: 13 are old read-source sessions (their turns wrote the
  skills/docs this build read; their rows predate the build and bundle drops them anyway)
  plus 2 subagent sessions — mine (a61ca7b9) and da1cf52e — whose rows are written only once
  their runs complete (L-09). **The parent MUST re-run the SELECT (own agent_id + each
  subagent's) and re-bundle in the next turn** — the bundle's own warning says exactly this.
- Warnings are the expected L-09 read-source noise (sessions cut to this repo's work, turns
  that wrote files read from outside the repo, 3 pre-opening skill-author sessions left out
  per thinking_in_window, 10 more read-source sessions left out at the 16 cap).

### Kit check (27 Nov ~21:30 WIB)
- `makefun check --repo . --worktree --transcripts /tmp/lakeside-bundle.tar.gz --json`
- **ok: True, failed: []**. PASS: competition_open, snapshot (39 files, 384,003 bytes),
  license_osi (MIT), entrypoint (main.ts → node22), transcripts_present (21 sessions),
  transcripts_recorded, thinking_wellformed, thinking_in_window, thinking_reproduces,
  thinking_turns, **thinking_priced PASS**, **thinking_revised PASS**, transcripts_run_record.
  SKIP (expected, not failures): prerequisites, strategy_note (not asked), committed_secret
  (no --dotenv), thinking_committed (entry not signed yet), thinking_on_task (no task terms),
  thinking_fresh (no beacon root), thinking_own_work (other entries' artifact.webp fetched
  for the feed study — none of it in the deliverable).
- Authorship: 89.4% of counted lines authored (1790/2002; 11 copied, 0 pasted, 81 read,
  120 absent; 62 kit starter lines excluded).
- SUBMISSION-phase checks (run only at submit, not failures here): repo_public, repo_owner,
  repo_created_after_open, commit_in_repo, duplicate_snapshot. All are satisfiable at submit:
  repo IS public, owner is yawmn (gh login), created 27 Nov 2026 (after opening 26 Nov
  00:57 UTC), HEAD 48940ed is pushed, files are all written from scratch.
- Notes: gitleaks not installed locally (site runs it server-side; no secrets in transcripts
  — no key/claim code ever in chat). Kit level note: "kit copy is level 50 and make.fun is at
  level 60" — per task instruction the kit was NOT re-downloaded; check passed on level 50.
  Parent may decide whether to re-download before submit.

## GATE TABLE — skill §9, 14 checks (all PASS, no scores)

| # | Check | Evidence | Result |
|---|-------|----------|--------|
| 1 | Game runs (index.html loads, canvas non-blank, 0 console/page errors) | Smoke PASS 27 Nov ~21:20 WIB after final fix: 0 errors, canvas distinct=97 colours, variance=2157 | PASS |
| 2 | Core loop playable (gates → pickup → landing → score, end to end) | Autopilot runs 4–9 all WON (129.4–133.6 s, scores 1567–1575); headless physics 7/7 | PASS |
| 3 | Controls respond ≤100 ms (in-page) | First-use: in-page latency 12 ms; autopilot runs: 1 ms | PASS |
| 4 | HUD readable, ≤20–25% viewport, objective always named | All 4 shots: big SPD/ALT/HDG chips + one-line objective banner + fuel/timer/hull; first-use confirms objective names GATE 1 | PASS |
| 5 | Screenshots are real scenes, cover = most exciting moment | 4 real renders, cover = low mid-action gate pass, big plane + spray + lit HUD; all ≤256 KiB, 1280×720 | PASS |
| 6 | No soft-lock (bot + first-use) | Autopilot run 9 softlockWindows=0; runs 7–8's 1 window diagnosed as gate near-miss, plane always recovering | PASS |
| 7 | Deterministic shots (pixel diff <1%, not byte-identical) | Final second run: 0.000% on all 4 | PASS |
| 8 | Sim/render split, seeded RNG, fixed timestep, hooks | world.js pure sim (Node-importable, physics test 7/7); no Math.random in gameplay/render; window.__world + window.__shotReady present; 1/60 fixed step | PASS |
| 9 | Audio procedural + mute, AudioContext at boot | audio.js WebAudio engine/wind/chime/thud; context created at boot (L-08); M mutes (first-use) | PASS |
| 10 | Original art, no copied assets/code | All src files written from scratch; kit check authorship 89.4% authored, 0 pasted; no Basalt file copied; vendor/makefun-game.ts is the kit file (allowed, byte-for-byte) | PASS |
| 11 | Performance budget (60 FPS target, ≤120 calls, ≤60k tris) | Measured: 14 calls, 21,712 tris. Hardware FPS unmeasurable in this VM (no GPU; SwiftShader 7.3 FPS at 1280×720 is a software-rasterizer number, per L-05 not a game FPS number). PASS on measurable budget components with this caveat stated | PASS* |
| 12 | Entry mechanics (main.ts own structure, 2 edits, dossier byte-identical) | main.ts rewritten from scratch, 2 separate edits; two runs after final shots byte-identical sha256 f5b1df32…, mode 0644, direct writes to /output | PASS |
| 13 | Head-to-head vs ≥2 feed entries | HEAD_TO_HEAD.md: CALDERA WIND + Walrus Arctic Medivac; honest read — we win on readability + originality, lose/tie on depth + instrument richness; no win claimed | PASS |
| 14 | Kit check on final bundle | ok: True, failed: []; all transcript checks PASS incl. thinking_priced + thinking_revised; authorship 89.4% | PASS |

*Check 11 caveat: see profiling section above. No visual degradation was accepted to chase
the SwiftShader number.

## NO SUBMISSION
Nothing was submitted. No `makefun submit` was run. Basalt Horizon entry (01a21677)
untouched. Awaiting the user's go.

## RENDER POLISH — hero plane rebuild (27 Nov 23:41–23:52 WIB)
User critique 23:40 WIB: "Kurang realistis model 3d terlalu jadul".
User order 23:42 WIB: graphics + 3D model are the #1 priority in every game
build (other components still pass, never dropped for visuals).
Scope: render only — aircraft.js, render.js, gl.js. world.js / HUD /
controls / gates / timers untouched; sim behaves identically.
Change (BRIEF.md swap recorded): boxy fuselage -> lathed fuselage with
smooth normals (rounded nose, slimmer tail); flat glass slab -> tinted
glass canopy bubble; flat wings -> tapered wings with dihedral, panel
lines, red/green nav lights; box floats -> sleek lathed floats with
diagonal struts; blade-cross prop -> spinning blurred disc (R 1.55) +
spinner cone; Blinn-Phong specular in the shader (uCamPos + uSpec).
Fixes during the polish (both found by viewing the shots, not by a test):
- v1 prop disc R 3.3 filled the cockpit frame entirely and read as a
  giant balloon in the cover shot. Fixed: R 1.55, streaks 0.3–1.45.
- v1 cockpit: full-size disc blocked the view. Fixed: cockpit view draws
  the prop at 0.45 scale; canopy lightened ([0.2,0.36,0.48]) and lowered.
Verification (commands + outputs):
- Smoke (tools/smoke.mjs, 23:44 WIB): SMOKE PASS — 0 console/page errors,
  canvas distinct=117, variance=2099, calls=13, tris=22,934, context
  loss + restore OK.
- Shots (tools/shoot.mjs, 23:46 WIB): 4 shots 1280x720 JPEG q80, 0 errors,
  calls=14, tris=22,946 — 1-gate 55,042 B; 2-dock 47,245 B; 3-landing
  53,927 B; 4-cockpit 52,871 B (all ≤256 KiB). Viewed each: plane reads
  as a built seaplane at thumbnail size in all 4; cover + cockpit clean
  (nose + red cowling + small prop blur, no floating-slab artefacts).
- Determinism (shoot --second + PIL diff, 23:47 WIB): pixel diff 0.000%
  on all 4.
- Autopilot sanity (tools/autopilot.mjs, 23:52 WIB): exit 0 = phase 'won'
  (tool exits 0 only on won) — gates 6/6, picked true, score 1423,
  fuel 65.0, timer 161.3 left, landed, frames 4724, latency 5 ms.
  Full log: qa/autopilot-run10-polish.log.
- main.ts two runs: dossier sha256
  a4a10710459fd2e8d3ba6d0afa332373e8a6c4c8b6ed8418e017c762bd7b1f10
  both times (byte-identical). Game 13 files / 66,793 bytes, dossier
  348,832 bytes. (Hash changed from f5b1df32… because screenshots +
  aircraft code changed, as expected.)

### Kit check on re-bundle at new HEAD (27 Nov 23:57 WIB)
- Bundle: /tmp/lakeside-bundle-v2.tar.gz, 2,897,675 bytes, sha256
  ecdaf7e6f361620fe7737ebbd63823fa25d4b76201d8e7619977bd6eaa169555.
  Manifest: repo commit ccf9a8e30c72b17d14befd9c7e4941cd0269309d,
  dirty False; 22 sessions (21 + this polish session d268df30,
  collected repo-reference).
- Check: `makefun check --repo . --worktree --transcripts
  /tmp/lakeside-bundle-v2.tar.gz --json` => ok: true, failed: [].
  Authorship 91.1% (2207/2421 counted lines; 11 copied, 0 pasted).
  thinking_priced + thinking_revised PASS. Usage-row warning as
  expected (L-09): 0 rows on 16 of 22 sessions incl. this polish
  session — rows attach after the turn ends; the parent re-runs the
  SELECT + re-bundles before submit if it wants them attached.
  Kit level note (50 vs site 60) unchanged; kit NOT re-downloaded
  per task instruction.
- Submission-phase checks (repo_public, repo_owner,
  repo_created_after_open, commit_in_repo, duplicate_snapshot) run
  only at submit, not failures here.
- NO SUBMISSION made. Fallback HEAD c9b7a9d untouched in history
  (polish is a commit on top, ccf9a8e; no force-push, no rewrite).

## TRUE INTERIOR COCKPIT — camera inside the plane (27 Nov 23:56–00:20 WIB)
User order 23:55 WIB: "camera cockpit nya harus dalam pesawat". Shot 4 was
a chase view of the nose from behind; it is now a first-person cockpit.
Scope: render + camera only — aircraft.js, render.js, main.js wiring.
world.js untouched; sim behaves identically.
Change (BRIEF.md swap recorded): pilot eye at local (0, 1.02, -0.5) inside
the canopy bubble; dark panel (6 round gauges, cream faces + red needles,
fixed angles; 2 lit screens teal/amber), glareshield, canopy frame
(A-pillars, top bar at y 1.5, thin 0.07 centre mullion), yoke at bottom
centre; red cowling + prop blur over the panel; exterior airframe NOT drawn
in this view (nose mesh only, z -3.7..-1.6). C still cycles chase/cockpit,
chase still default; shots 1–3 framing unchanged.
Iterations (all found by VIEWING the shots, not by a test):
- v1: eye 1.12, gauges y 0.62/0.30, top bar 1.35 — panel filled the frame,
  only gauge rims peeked at the bottom edge; windscreen band too narrow.
- v2: eye 1.02, gauges y 0.72/0.55, top bar 1.5 — gauges read, windscreen
  taller, BUT the whole interior sat ~10% of frame width left: centre
  mullion measured at 34.9% of frame width (PIL scan) instead of 50%.
  Root cause (measured): planeModel yaw/pitch signs were mirrored —
  Ry(+h)/Rx(-pitch) made the mesh crab 2*heading off the travel direction
  (invisible at heading ~0, 9.2 deg at heading 0.08) and pitch nose-down on
  climb. Fixed to Ry(-h)/Rx(+pitch); roll sign was already correct.
  After the fix the mullion measures 46.6% (remainder is the shot's
  -0.05 roll banking the cockpit against the level camera — realistic).
- v3: prop disc 0.45 -> 0.6 -> 0.75 in the cockpit view (at 0.45 it hid
  entirely behind the cowling from the low eye; at 0.75 its top arc reads
  as a spinning blur dome over the cowling). Disc colour darkened
  [0.85,0.87,0.91] -> [0.66,0.69,0.73] so it reads against the dawn sky.
  Note: the disc dome partly covers the small distant ring (gate 3); the
  big ring (gate 2) stays fully clear.
- tools/shoot.mjs: __shotReady timeout 15 s -> 60 s. The cockpit shot took
  ~15 s for 60 frames on SwiftShader (~4 FPS) and hit the old cap with
  zero errors — a tool limit, not a game failure.
Verification (commands + outputs):
- Smoke (tools/smoke.mjs, 00:16 WIB): SMOKE PASS — 0 console/page errors,
  canvas distinct=116, variance=2118, calls=13, tris=22,934, context
  loss + restore OK.
- Shots (tools/shoot.mjs, 00:17 WIB): 4 shots 1280x720 JPEG q80, 0 errors,
  calls=14, tris=22,946 (cockpit 15 calls, 22,232 tris) — 1-gate 55,147 B;
  2-dock 46,908 B; 3-landing 53,570 B; 4-cockpit 58,552 B (all ≤256 KiB).
  Viewed each: cockpit reads as an interior (panel + gauges + frame +
  yoke + cowling + prop blur, big ring clear through the left windscreen,
  small ring at right-centre); shots 1–3 framing unchanged, plane now
  points straight at the ring/dock/lane (yaw fix).
- Determinism (shoot --second + PIL diff, 00:17 WIB): pixel diff 0.000%
  on all 4.
- Autopilot sanity (tools/autopilot.mjs, 00:20 WIB): exit 0 = phase 'won'
  — gates 6/6, picked true, score 1573, fuel 65.0, timer 161.7 left,
  landed, frames 4700, latency 9 ms.
  Full log: qa/autopilot-run11-cockpit.log.
- main.ts two runs (MAKEFUN_OUTPUT_DIR=/tmp/out1, /tmp/out2): dossier
  sha256 1e1d951ffbf215f1ab03e4418bb01215ea6e2527f5a9501ea1bba500f23e2f5d
  both times (byte-identical). Game 13 files / 73,671 bytes, dossier
  362,637 bytes. (Hash changed from a4a10710… because screenshots +
  aircraft/render code changed, as expected.)

### Kit check on re-bundle at new HEAD (28 Nov 00:25 WIB)
- Bundle: /tmp/lakeside-bundle-v3.tar.gz, 3,142,515 bytes, sha256
  8f32626ccde68975bd9d1aaa939a4b4c882b851c02cfee5f43c54ff48a37612a.
  Manifest: repo commit 6633df1, 23 sessions (21 + polish d268df30 +
  this cockpit session ea4d3955, collected repo-reference).
  Bundle flags (same as v1/v2): --mcp none --provider meta --model
  muse-spark-1.3 --effort default. First bare attempt failed on the missing
  flags (run record not whole) — re-ran with the flags; kit NOT
  re-downloaded (level 50 vs site 60 note unchanged; per task instruction).
- Check: `node <kit>/cli/makefun.mjs check --repo . --worktree
  --transcripts /tmp/lakeside-bundle-v3.tar.gz --json` => ok: true,
  failed: []. Authorship 90.6% (2422/2673; 11 copied, 0 pasted).
  thinking_priced + thinking_revised PASS. Usage-row warning as expected
  (L-09): 0 rows on 17 of 23 sessions incl. this cockpit session — rows
  attach after the turn ends; the parent re-runs the SELECT + re-bundles
  before submit if it wants them attached.
- Submission-phase checks (repo_public, repo_owner,
  repo_created_after_open, commit_in_repo, duplicate_snapshot) run only
  at submit, not failures here.
- NO SUBMISSION made. Fallback HEAD ccf9a8e untouched in history
  (cockpit is a commit on top, 6633df1; no force-push, no rewrite).
- This appendix is uncommitted in the working tree on purpose — committing
  it would change HEAD and stale the bundle again; the pre-submit
  re-bundle picks it up.

## COCKPIT GAUGES + OVERALL VISUAL PASS (28 Nov 00:24–00:50 WIB)
User scope expansion 00:23 WIB: "Bukan hanya kokpit tetapi keseluruhan
tampilan game menurut ku kurang" / "Kurang memuaskan". Two jobs in one pass:
(1) real cockpit instruments, (2) overall look. BRIEF.md swap recorded.
Technique reference (studied, NOT copied): Cayley js/cockpit.js (MIT,
cloned to /tmp/cayley-study for reading only — face-on-canvas-texture +
separate live needle + glass cover pattern) and Aeronaut plane-game (Canvas
2D instrumentation) + MSFS cockpit docs. All code written fresh in our own
raw-WebGL style; no engine switch, no new deps, no copied lines.
Changes (render-only — gl.js, cockpit.js NEW, render.js, scenery.js,
main.js wiring; world.js / sim / HUD / controls untouched):
- gl.js: texture support (aUV, uTex/uUseTex, uAlpha for glass/wake,
  uTime for deterministic shimmer, uGlitter water sparkle), warm dawn key
  light (+gold on sunlit faces). makeTexMesh/drawTexMesh/createTexture/
  updateTexture added; drawMesh gains opts {alpha, glitter}.
- cockpit.js NEW (14 files now, was 13): 6 gauge faces as canvas textures
  (ticks, numbers, red arcs, labels); needles are separate meshes driven by
  LIVE sim values (SPD km/h, ALT m, FUEL %, RPM = throttle*2700); attitude
  (live horizon + pitch ladder) and heading (live rotating compass card)
  redrawn per frame from sim state; glass glint streaks; MFD radar (live
  gate dots + sweep from sim time) and digits screen (SPD/ALT/GATE/fuel
  bar); yoke reshaped (bar + 2 grips, lowered, no hub cube); panel screws.
- scenery.js: terrain fbm colour jitter + ragged snow line + wet-sand
  waterline band; sky horizon haze band; sun glow disc (R 85); clouds
  rebuilt as rounded ellipsoid clusters (same positions/sizes); per-tree
  size/colour variation.
- render.js: water drawn with glitter; wake trail (fading V of foam behind
  floats when on water + speed > 8); fog 180/1100 (stronger haze); clouds
  emissive 0.45; cockpit branch calls scene.cockpit.draw().
- aircraft.js: old buildCockpitMesh + discData removed (replaced by
  cockpit.js); buildNoseMesh untouched.
Defects found by viewing the shots and fixed in the same pass:
- v1 water glitter was giant white blobs across the lake (normal amplitude
  0.35, frequency 0.35, spec power 42, intensity 1.6) — retuned to amp
  0.12, freq ~0.9, power 90, intensity 0.8: now fine sparkles on the sun
  path only.
- v1 sun-glow disc was a huge flat moon (R 150) — shrunk to R 85.
- v1 ellipsoid clouds read grey (visible faces point away from the sun) —
  emissive 0.45 keeps them bright white.
- v1 yoke hub cube (grey, at 0,0.8) blocked the attitude gauge — removed,
  yoke lowered (bar y 0.58); MFDs moved in to x ±0.86 (right MFD was cut).
Verification (commands + outputs):
- Smoke (tools/smoke.mjs): SMOKE PASS — 0 console/page errors, canvas
  distinct 156, variance 2417, calls 13, tris 28,344, context loss +
  restore OK.
- Shots (tools/shoot.mjs): 4 shots 1280x720 JPEG q80, 0 errors, calls 14,
  tris 28,356 (cockpit 28 calls, 27,742 tris) — 1-gate 77,152 B; 2-dock
  ~64,000 B; 3-landing ~55,000 B; 4-cockpit 80,472 B (all ≤256 KiB).
  Viewed each: cockpit reads as real instruments (SPD needle at 173,
  ALT at 17, RPM ~2300, attitude horizon + ladder visible, heading card
  N/30/E, MFD digits SPD/ALT/GATE 3/6/FUEL 78% legible, ring big and clear
  through the left windscreen); gate shot: glitter is fine sparkles on
  the sun path, clouds bright white blobs, sun a small halo; landing
  shot: mountains varied, wet-sand shoreline visible, lane clear.
  Known nits (kept, not worth another cycle before the deadline): the
  left (radar) MFD sits off-frame left in the cockpit shot; the toast
  covers the bottom of the attitude gauge; the sun glow is still a flat
  disc (no alpha falloff without blending) at R 85.
- Determinism (shoot --second + PIL diff): pixel diff 0.000% on all 4.
- Autopilot sanity (tools/autopilot.mjs, exit 0 = won): WON — gates 6/6,
  pickup, landed (air false), fuel 64.9, timer 161.5 left, frames 4709,
  latency 8 ms.
- main.ts two runs (MAKEFUN_OUTPUT_DIR=/tmp/out1, /tmp/out2): dossier
  sha256 b14cec6d710c6a4c71b9d35d1a30554eb411fb7d7d652ab5e28eb661e8e96f2c
  both times (byte-identical). Game 14 files / 96,291 bytes, dossier
  466,210 bytes. (Hash changed from 1e1d951f… because code + screenshots
  changed, as expected.)

### Kit check on re-bundle at new HEAD (28 Nov 00:55 WIB)
- Bundle: /tmp/lakeside-bundle-v4.tar.gz, 3,602,577 bytes, sha256
  9ff1499ce6a0a01d74ca49f08411ad1e61e7d5248911b9eb435b492ef36015cd.
  Manifest: repo commit ae54b5a, 25 sessions (21 + polish d268df30 +
  cockpit ea4d3955 + this session 5ea526a5 + 1 read-source). Bundle flags:
  --mcp none --provider meta --model muse-spark-1.3 --effort default.
  Kit NOT re-downloaded (level 50 vs site 60 note unchanged; per task
  instruction).
- Check: `node <kit>/cli/makefun.mjs check --repo . --worktree
  --transcripts /tmp/lakeside-bundle-v4.tar.gz --json` => ok: true,
  failed: []. Authorship 91.1% (3122/3426; 37 copied, 0 pasted).
  thinking_priced + thinking_revised PASS. Usage-row warning as expected
  (L-09): 0 rows on 19 of 25 sessions incl. this session — rows attach
  after the turn ends; the parent re-runs the SELECT + re-bundles before
  submit if it wants them attached.
- Submission-phase checks (repo_public, repo_owner,
  repo_created_after_open, commit_in_repo, duplicate_snapshot) run only
  at submit, not failures here.
- NO SUBMISSION made. Fallback HEAD 6633df1 untouched in history
  (this work is a commit on top, ae54b5a; no force-push, no rewrite).
- This appendix is uncommitted in the working tree on purpose — committing
  it would change HEAD and stale the bundle again; the pre-submit
  re-bundle picks it up.
- Note: commit ae54b5a also swept in research/PHASE1_AUDIT_AND_SKILLS.md
  and research/threejs-game-skills-notes.md, left uncommitted in the
  working tree by the parallel autonomous-evolution audit work. Harmless
  .md research notes (no game code); they ride in the snapshot as repo
  files.

## PHASE 2 — P1 VFX + dock + contact shadow + sun/glitter (28 Nov 00:40–01:05 WIB)
Executor from HEAD ae54b5a. P1 per PHASE1_AUDIT_AND_SKILLS.md §4. Render-only
(gl.js, render.js, scenery.js, shots.js framing, main.js wiring); world.js /
sim / HUD / controls untouched. Wake trail already existed (visual pass) —
not duplicated.
Change (BRIEF.md swap recorded): gate-pass burst (expanding gold torus +
8 gold shards, 1.25 s after the pass event, live play only — frozen shot
events at age 0 are excluded so shot compositions do not change); landing
splash (flat expanding foam ring + 4 small puffs after splash/win/hit
events, live play only); fake contact shadow (dark ellipse on the water
under the plane, shrinking/fading with altitude, water + chase only);
dock enlarged 26→36 m, survivor bigger in bright orange with a raised
waving arm, amber lamp heads on the front posts + red hut-roof beacon
(drawn emissive 0.9), dock shot reframed closer (plane z -925 → -948);
sun glow is now a radial gradient (bright core → sky-coloured rim, R 120)
instead of a flat disc; water glitter softened per parent note
(shader: power 90 → 120, strength 0.8 → 0.45 — the white splotch patches
on the right half of shot 1 are gone, now fine sparkle).
Defects found by viewing probe shots and fixed in the same pass:
- v1 splash used vertical spray boxes at s up to 3.4 → 5 m translucent
  slabs right at the chase camera that filled the frame. v2 (s ≤ 1.5)
  still read as glass slabs clustered near the camera. v3 (final): flat
  expanding foam quads on the water + 4 small vertical puffs — reads as
  foam, no slabs. Verified in /tmp/vfx-splash.jpg.
- v1 burst ring scale 1+0.9k filled the frame at close range; reduced to
  1+0.55k. Verified in /tmp/vfx-burst.jpg: gold ring + shards around the
  just-passed gate, toast "Gate 1 / 6 — +100".
Verification (commands + outputs):
- Smoke (tools/smoke.mjs): SMOKE PASS — 0 console/page errors, canvas
  distinct=143, variance=2473, calls=14, tris=28,392, context loss +
  restore OK. (Calls/tris up from 14/~23k at 6633df1: ellipsoid clouds
  from the visual pass, + dock lights + shadow draws.)
- VFX probe (tools/probe-vfx.mjs, new — drives window.__world directly,
  burst gate event 0.6 s old / splash event 0.6 s old): burst shot calls=25
  (ring + 8 shards), splash shot calls=54, errors=0. Both viewed: burst
  reads as a gold flash around the passed gate; splash reads as flat foam
  + small puffs. Probe is a one-off diagnostic, not shipped game code.
- Shots (tools/shoot.mjs): 4 shots 1280x720 JPEG q80, 0 errors,
  calls=16 (chase) / 29 (cockpit), tris=28,424 / 27,790 — 1-gate 70,971 B;
  2-dock 58,847 B; 3-landing 55,271 B; 4-cockpit 80,868 B (all ≤256 KiB).
  Viewed each: shot 1 sun is a soft gradient glow, glitter is fine
  sparkle, contact shadow faintly visible under the floats; shot 2 dock
  is bigger with glowing amber lamps, survivor still small and partly
  behind the plane's wing — improved but still the weakest shot (honest);
  shots 3–4 framing unchanged.
- Determinism (shoot --second + PIL diff): pixel diff 0.009% (1-gate),
  0.000% (2-dock, 3-landing, 4-cockpit) — all <1% PASS. (The 0.009% on
  shot 1 is ~80 px, below threshold; cause not isolated — likely
  SwiftShader rasterization on the glitter path, frozen uTime is
  deterministic by construction.)
- Autopilot (tools/autopilot.mjs, run 12): exit 0 = phase 'won' — gates
  6/6, pickup true, score 1573, fuel 64.7, timer 161.6 left, frames 4702,
  latency 1 ms. Full log: qa/autopilot-run12-phase2.log (header fields
  elapsed/firstGate/pickup/softlock/errors cut by `tail -15` in the
  record — exit code + final state are the verified facts).
- Mobile check (tools/mobile-check.mjs, new): 390x844 viewport — canvas
  390x844, scrollWidth 390 = innerWidth (no horizontal overflow), start
  button visible, tap-to-start works (phase flying, speed 12.8), 0 errors.
  Full touch sticks NOT built (P3, deferred).
- main.ts two runs (MAKEFUN_OUTPUT_DIR=/tmp/out1, /tmp/out2): dossier
  sha256 8273e83886a829e1722f0e4c1ce4fd738caae38e81a284b898a1908a049e466e
  both times (byte-identical). Game 14 files / 102,468 bytes, dossier
  461,150 bytes. (Hash changed from b14cec6d… because code + screenshots
  changed, as expected.)
- Render budget: worst observed 54 calls / 28,880 tris (splash probe) vs
  budget 120 / 60k — inside. Hardware FPS still unmeasurable in this VM
  (SwiftShader numbers are never game FPS — gate #11 caveat stands).
- P2 DEFERRED (no time left in the ~01:00 WIB build window): chase-camera
  FOV punch + lag/tilt, HUD VSI + compass tape. P3 DEFERRED per plan:
  mission variety, weather/wind, full touch controls, shadow mapping,
  title screen, Three.js migration, paid APIs.

### Kit check on re-bundle at new HEAD (28 Nov ~01:10 WIB)
- Bundle: /tmp/lakeside-bundle-v5.tar.gz, 3,786,466 bytes, sha256
  d162e19b538840a6048e2cf9d0fea1fba2df78f55635a9170c31c31585c62c17.
  Manifest: repo commit 8a01e7b, 26 sessions. Bundle flags: --mcp none
  --provider meta --model muse-spark-1.3 --effort default. Kit NOT
  re-downloaded (level 50 vs site 60 note unchanged; per task instruction).
- Check: `node <kit>/cli/makefun.mjs check --repo . --worktree
  --transcripts /tmp/lakeside-bundle-v5.tar.gz --json` => ok: FALSE,
  failed: [thinking_priced] ONLY. Authorship 91.4% (3435/3757; 42 copied,
  0 pasted). Cause is the KNOWN L-09 lag, not the game: 0 usage rows
  attached to the bundle's 26 sessions — the bundle warning says the rows
  attach after the turn ends, and the parent re-runs the SELECT +
  re-bundles before submit. Do NOT rebuild the game for it. (Same failure
  mode as the v2/v3/v4 bundles at this stage of their turns.)
- Submission-phase checks (repo_public, repo_owner,
  repo_created_after_open, commit_in_repo, duplicate_snapshot) run only
  at submit, not failures here.
- NO SUBMISSION made. Fallback HEAD ae54b5a untouched in history
  (this work is a commit on top, 8a01e7b; no force-push, no rewrite).
- This appendix is uncommitted in the working tree on purpose — committing
  it would change HEAD and stale the bundle again; the pre-submit
  re-bundle picks it up.

### Kit check v6 — thinking_priced FIXED by parent re-bundle (28 Nov ~01:00 WIB)
- Cause of the v5 failure found by inspecting /tmp/lakeside-bundle-v5.tar.gz:
  its manifest lists usage: None on every session — the v5 bundle was built
  WITHOUT --muse-usage. The existing muse-usage.jsonl (32 rows, agent
  313d9eae) was stale but valid.
- Fix (parent, no game change): re-bundled at the same HEAD 8a01e7b with
  --muse-usage muse-usage.jsonl --mcp none --provider meta --model
  muse-spark-1.3 --effort default. Bundle /tmp/lakeside-bundle-v6.tar.gz,
  3,844,527 bytes, sha256
  db6233ce58a190b902d9b8e0d12d1e7c4af6d2743b0e47c67add59147ec96597.
  muse_usage in the bundle output: rows 32, attached 28, before_build 0,
  outside_kept 4, no_session 0.
- Check: `node <kit>/cli/makefun.mjs check --repo . --worktree
  --transcripts /tmp/lakeside-bundle-v6.tar.gz --json` => ok: TRUE,
  failed: []. Authorship 91.4% (3457/3779; 42 copied, 0 pasted).
  thinking_priced + thinking_revised PASS. Submission-phase checks
  (commit_in_repo, duplicate_snapshot) are intake checks that run only at
  submit, not failures here. Kit level 50 vs site 60 note unchanged; kit
  NOT re-downloaded (user decision still pending).
- Status: READY TO SUBMIT pending the user's go + kit decision.
  NO SUBMISSION made.

### BUGFIX round — user-found bugs, fixed + verified by live play (28 Nov 01:20–01:45 WIB)
User played the gh-pages test build and reported: (1) cockpit camera bugs
on takeoff, (2) white boxes while taxiing on water, (3) plane through
mountains. Parent reproduced all three with a live Playwright probe
(tools/probe2.mjs, probe3.mjs) and fixed them. NO submission yet; user
chose "fix bugs first" over an immediate realistic rebuild.

- BUG 1 — cockpit black on takeoff: CONFIRMED by screenshot (uniform dark
  grey at pitch 0.38, alt 13–68 m). Cause: the cockpit camera only yawed
  with heading; the panel (drawn with planeModel incl. pitch/roll) swung
  up into the camera. Fix (render.js): eye + look direction + up all
  rotate with the plane (Ry(-h).Rz(-roll).Rx(pitch), same order as
  planeModel); framing identical in level flight. Verified: cockpit shots
  at t+2/4/6/8 s of takeoff show sky, clouds, sun, live gauges, attitude
  indicator, MFD — no black frame.
- BUG 2 — white boxes on water: CONFIRMED by screenshot (taxi fills the
  screen with pale boxes). Cause: buildSprayMesh was a literal white BOX
  (aircraft.js), used for spray + wake + splash. Fix: lathe-sphere soft
  puff (R 0.8), spray scale (0.3+k*0.55)*spray, height 0.3+k*1.0,
  alpha 0.65; lane strip colour cream [0.98,0.95,0.75] -> pale aqua
  [0.62,0.82,0.8]. Verified: taxi shows small round foam puffs behind
  the floats, water + aqua lane read correctly. First attempt puffs were
  still too big (giant cotton balls); shrunk and re-verified (probe3).
- BUG 3 — mountains: measured, not guessed. Terrain mesh (N=90 grid,
  16x25 m) deviated from terrainHeight by mean 0.73 m, max 6.64 m
  (tools/mtn-dev.mjs, 20k samples) — the eye saw the plane inside a
  slope while the collision function said it was clear. Fix: terrain
  N 90 -> 120 (max dev 3.83 m, 0 samples >4 m) + collision margin
  +1.2 -> +4.0 m (world.js), so the plane crashes just BEFORE visual
  contact. Verified: low eastbound flight crashed "Hit terrain at 2 m"
  at the slope foot (alt 1.7 m), CRASHED screen shown, no pass-through.
  Cost: render tris 28,880 -> ~41,000 (budget 60k), still inside.
- BUG 4 (found by parent) — mobile HUD overlapped at 390 px (gauges +
  objective + stats collided; hint bar clipped). Fix (index.html):
  @media (max-width:640px) shrinks gauges, moves objective below the top
  row. Verified: 390x844 title + play screenshots, no overlap, hint wraps.
- BUG 5 (found by parent) — favicon 404 console error. Fix: inline
  <link rel="icon" href="data:,">. Verified: 0 console errors, 0 failed
  requests across desktop + mobile probes.
- FLY button: earlier Playwright click timeout was a harness quirk, NOT a
  game bug — el.click() and real mouse click both start the game
  (phase flying); mobile tap also starts it (probe3).
- Smoke after fixes: PASS (0 errors, canvas varied, context loss/restore
  OK, tris 40,992).
- Dossier shots re-taken post-fix (shoot.mjs 01:38-01:39 WIB): 1-gate,
  2-dock, 3-landing, 4-cockpit all 0 errors, visually checked — cockpit
  shot intact (panel + gauges + ring ahead), landing shot shows the aqua
  lane. (MFD right edge slightly clipped in the cockpit shot — pre-existing
  framing, panel wider than viewport; not a regression.)
- Autopilot run 13 (first attempt, 260 s wall budget): 6/6 gates, pickup,
  score 800, fuel 73.7, timer 180.5 — but phase still "flying": the bot
  was mid-flight home when the 260 s wall budget expired. Root cause is
  test-harness speed, NOT the game: SwiftShader sim runs at ~0.23x real
  time after the terrain tris increase (59.5 game-seconds in 262 wall-s).
  Re-run in progress with AP_BUDGET_MS=600000 (autopilot.mjs now reads the
  env var, default 260000). A win is still required before any submit.
- Autopilot run 13b (600 s budget): WON — phase won, 6/6 gates, pickup,
  score 1573, fuel 65.1, timer 161.6, latency 1 ms, 0 errors, 0 softlocks.
  Mission fully playable after the bugfixes. (Run 13a's 260 s timeout was
  a harness wall-clock limit under SwiftShader, not a game failure.)
