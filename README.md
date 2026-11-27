# Lakeside Rescue — alpine seaplane rescue

[![make.fun](https://make.fun/badge/best-flight-game-20261126-0057.svg)](https://make.fun/bounty/best-flight-game-20261126-0057)
[![rank](https://make.fun/badge/best-flight-game-20261126-0057/yawmn/lakeside-rescue-flight/rank.svg)](https://make.fun/bounty/best-flight-game-20261126-0057)
[![reward](https://make.fun/badge/best-flight-game-20261126-0057/yawmn/lakeside-rescue-flight/reward.svg)](https://make.fun/bounty/best-flight-game-20261126-0057)

An entry for the [Make.fun bounty "Make the best flight game"](https://make.fun/bounty/best-flight-game-20261126-0057) (best-flight-game-20261126-0057).

A 3D flight game written from scratch in raw WebGL — own shaders, own math,
own renderer, no engine, no library, no network. A red-white seaplane rescues
a stranded survivor from a wooden dock at the far end of a turquoise alpine
lake at dawn: fly through 6 glowing buoy gates, pick the survivor up low and
slow, then bring the plane home for a gentle water landing in the marked lane
before fuel or time runs out.

## How to play

Serve the game and open it in a desktop browser:

```sh
python3 -m http.server 8080 --directory game
# open http://localhost:8080
```

Or open `game/index.html` directly from any static server. No network, no
build step, no install.

## Controls

- **Shift / E** — throttle up · **Ctrl / Q** — throttle down
- **W / S** or **↑ / ↓** — pitch (nose up / down)
- **A / D** or **← / →** — bank (banking turns the nose)
- **C** — chase / cockpit camera · **P** — pause · **M** — mute · **R** — restart
- **Enter** or click — start

## The mission

1. Take off from the start lane (full throttle, gentle nose-up past 27 m/s).
2. Fly the 6 buoy gates in order — each one is worth 100 points.
3. Slow down low over the floating dock to pick up the survivor (+200).
4. Fly home and land gently in the marked lane: touchdown slower than
   38 m/s and softer than −4 m/s wins, with a smooth-landing bonus.
5. Hard water hits cost hull; terrain costs everything. Fuel and the
   240-second timer are always running.

## Screenshots

`1-gate.jpg` is the cover: a low mid-action pass through the first buoy gate.
Then the dock pickup, the water landing, and the cockpit view — all real
renders of the game's own code (`?shot=<scene>&seed=1`, deterministic).

## Tech

Vanilla JavaScript + raw WebGL, split into a pure simulation (`game/src/world.js`,
testable without a browser) and a renderer (`game/src/render.js`, `gl.js`,
`scenery.js`, `aircraft.js`). Seeded RNG throughout — no `Math.random` in
gameplay or render code. Procedural WebAudio engine/wind/chimes, no audio
files. Deterministic screenshots via `?shot=&seed=`.

## License

MIT — see LICENSE.
