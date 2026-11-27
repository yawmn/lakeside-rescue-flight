# Technique transfer from majidmanzarpour/threejs-game-skills (reference only)
Source: https://github.com/majidmanzarpour/threejs-game-skills (MIT, 10 skills).
Read 28 Nov 2026. NOT installed (no Muse target; wrong stack; paid
generators rejected). Nothing copied verbatim; patterns translated to raw
WebGL by hand. See PHASE1_AUDIT_AND_SKILLS.md for the full evaluation.

## Adopted patterns (what we take, and how it maps to raw WebGL)
1. Visual scorecard (aaa-graphics-builder/references/visual-scorecard.md):
   10 categories, 0–3, premium bar = every category ≥2, average ≥2.3.
   Automatic failures: placeholder-dominated shots, hero = primitive +
   glow, HUD = stat cards, fog/darkness standing in for geometry, UI
   overlapping play path, not playable, no renderer diagnostics.
   Our self-score at HEAD 6633df1: ≈1.5 average (World 1, Materials 1,
   Lighting 1, VFX 1 are the gaps). Use it to score every pass.
2. Authoring recipes — "Glow does not make primitives look AAA. Build
   authored forms first, then materials, then lighting, then effects."
   Hero vehicle: lathe/extrude hull, glass dome, decals/trim/panel lines,
   state cues (boost/damage), named child meshes. Already partly applied
   (lathed fuselage, canopy bubble, panel lines); still missing: decals,
   trim, wear, state cues (damage smoke, pickup glow).
3. Game feel (gameplay-systems): FOV punch on throttle, trauma shake on
   impact, hitstop on gate pass, easing on UI. Raw WebGL mapping: FOV =
   projection matrix fov per frame; shake = sin-based (determinism-safe);
   hitstop = brief fixed-timestep freeze — CAREFUL: must not break the
   autopilot or shot determinism; gate-pass burst is the safe first item.
4. VFX builder: event-driven particles with anticipation → impact →
   aftermath; depth-softened contact; distinct 3D topologies (not just
   glow blobs). Mapping: seeded quad puffs driven by world events
   (gate pass, splash, wake), never Math.random, never per-frame alloc.
5. UI designer: genre-specific HUD (not stat cards), safe areas, text
   fit. Mapping: keep DOM HUD; add VSI + compass tape; keep ≤25% viewport.
6. QA-release: canvas inspector with measured pixel metrics
   (color entropy, edge density, luminance contrast) + render-budget rows.
   Mapping: our tools/smoke.mjs + shoot.mjs already measure distinct
   colours / variance / calls / tris — extend with edge-density-style
   checks only if time allows; do not chase metrics with clutter.
7. Gameplay-systems design artefacts: design brief + core-loop contract
   + level plan, written BEFORE building. Our BRIEF.md already does this;
   keep updating it with swaps, never silently.

## Rejected (do not adopt)
- Stack: TypeScript + Vite + Three.js + npm + Rapier/cannon-es. Engine
  switch mid-bounty = rewrite + full re-QA, no time. NO.
- Paid generators: Tripo (3D), Gemini image (2D), ElevenLabs (audio).
  Free-only account rule (L-06). Procedural/original art only. NO.
- install.sh / npx skills add: no Muse target; not run.
- Whole-repo adoption: 10 skills, most irrelevant to a raw-WebGL entry
  (same lesson as L-04: synthesis beats adoption).

## The two missing repos (do not chase)
- agi-oracle/web-game-development-skills: 404 (clone + browser). 27 Nov
  "SEBAGIAN COCOK" verdict is STALE and unverifiable.
- mengto/game-development-skills: 404 (clone + browser). No contents known.
