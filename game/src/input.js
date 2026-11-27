// input.js — keyboard + mouse input for Lakeside Rescue. Tracks held keys;
// the main loop turns them into pitch / bank / throttle. Latency is measured
// in-page: keydown timestamp vs the first frame the state visibly changes.
export function createInput() {
  const keys = {};
  let lastKeydownAt = 0;
  let pendingLatency = null; // { at, before: {pitch, throttle} }
  function onKeyDown(e) {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].includes(e.key)) e.preventDefault();
    if (!keys[e.key]) lastKeydownAt = performance.now();
    keys[e.key] = true;
  }
  function onKeyUp(e) { keys[e.key] = false; }
  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  return {
    keys,
    isDown(...names) { return names.some((n) => keys[n]); },
    // -1..1 pitch (W/S, arrows): W/Up = nose up.
    pitch() {
      let p = 0;
      if (keys['w'] || keys['W'] || keys['ArrowUp']) p += 1;
      if (keys['s'] || keys['S'] || keys['ArrowDown']) p -= 1;
      return p;
    },
    // -1..1 bank (A/D, arrows): D/Right = bank right.
    bank() {
      let b = 0;
      if (keys['d'] || keys['D'] || keys['ArrowRight']) b += 1;
      if (keys['a'] || keys['A'] || keys['ArrowLeft']) b -= 1;
      return b;
    },
    throttleUp() { return keys['Shift'] || keys['e'] || keys['E']; },
    throttleDown() { return keys['Control'] || keys['q'] || keys['Q']; },
    pressed(code) {
      // Edge-triggered read: true once per physical press.
      if (keys[code]) { keys[code] = false; return true; }
      return false;
    },
    markLatencyStart(before) {
      if (pendingLatency) return;
      // Only measure after a real keypress (lastKeydownAt is 0 before any key).
      if (!lastKeydownAt || performance.now() - lastKeydownAt > 1000) return;
      pendingLatency = { at: lastKeydownAt, before };
    },
    checkLatency(now, after) {
      if (!pendingLatency) return null;
      const b = pendingLatency.before;
      if (after.pitch !== b.pitch || after.throttle !== b.throttle) {
        const ms = now - pendingLatency.at;
        pendingLatency = null;
        return ms;
      }
      return null;
    },
    lastKeydownAt: () => lastKeydownAt,
  };
}
