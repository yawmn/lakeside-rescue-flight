// audio.js — procedural WebAudio for Lakeside Rescue. No audio files, no
// network. The AudioContext is created eagerly at boot (L-08: creating it on
// the first input costs ~119 ms in headless Chrome); it is resumed on the
// first gesture and muted with M.
import { mulberry32 } from './rng.js';

export function createAudio() {
  const ctx = new (window.AudioContext || window.webkitAudioContext)();
  const master = ctx.createGain();
  master.gain.value = 0.5;
  master.connect(ctx.destination);
  // Engine: sawtooth through a lowpass, pitch follows throttle.
  const eng = ctx.createOscillator();
  eng.type = 'sawtooth';
  eng.frequency.value = 55;
  const engFilter = ctx.createBiquadFilter();
  engFilter.type = 'lowpass'; engFilter.frequency.value = 320;
  const engGain = ctx.createGain(); engGain.gain.value = 0.0;
  eng.connect(engFilter); engFilter.connect(engGain); engGain.connect(master);
  eng.start();
  // Wind: seeded noise buffer looped through a bandpass.
  const rng = mulberry32(1234);
  const len = ctx.sampleRate * 2;
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = rng() * 2 - 1;
  const noise = ctx.createBufferSource();
  noise.buffer = buf; noise.loop = true;
  const windFilter = ctx.createBiquadFilter();
  windFilter.type = 'bandpass'; windFilter.frequency.value = 500; windFilter.Q.value = 0.6;
  const windGain = ctx.createGain(); windGain.gain.value = 0.0;
  noise.connect(windFilter); windFilter.connect(windGain); windGain.connect(master);
  noise.start();
  let muted = false;
  return {
    ctx, muted: false,
    resume() { if (ctx.state === 'suspended') ctx.resume(); },
    setMuted(m) {
      muted = m; this.muted = m;
      master.gain.value = m ? 0 : 0.5;
    },
    update(w) {
      if (muted || w.phase !== 'flying') { engGain.gain.value = 0; windGain.gain.value = 0; return; }
      eng.frequency.value = 55 + w.throttle * 75 + w.speed * 0.4;
      engGain.gain.value = 0.05 + w.throttle * 0.05;
      windGain.gain.value = Math.min(0.12, w.speed * 0.002);
    },
    chime() {
      if (muted) return;
      const notes = [660, 880, 990];
      notes.forEach((f, i) => {
        const o = ctx.createOscillator(), g = ctx.createGain();
        o.type = 'sine'; o.frequency.value = f;
        g.gain.setValueAtTime(0.18, ctx.currentTime + i * 0.09);
        g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + i * 0.09 + 0.35);
        o.connect(g); g.connect(master);
        o.start(ctx.currentTime + i * 0.09); o.stop(ctx.currentTime + i * 0.09 + 0.4);
      });
    },
    thud() {
      if (muted) return;
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.type = 'sine'; o.frequency.setValueAtTime(120, ctx.currentTime);
      o.frequency.exponentialRampToValueAtTime(40, ctx.currentTime + 0.25);
      g.gain.setValueAtTime(0.3, ctx.currentTime);
      g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.3);
      o.connect(g); g.connect(master);
      o.start(); o.stop(ctx.currentTime + 0.3);
    },
  };
}
