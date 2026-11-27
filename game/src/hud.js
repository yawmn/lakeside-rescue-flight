// hud.js — DOM HUD for Lakeside Rescue. Big readable numbers, one-line
// objective, fuel / timer / hull bars. HUD is kept under ~22% of the viewport.
import { objectiveText, nextTarget, headingDeg, GATES } from './world.js';

export function createHUD(doc) {
  const $ = (id) => doc.getElementById(id);
  return {
    spd: $('hud-spd'), alt: $('hud-alt'), hdg: $('hud-hdg'),
    objective: $('hud-objective'), fuel: $('hud-fuel'), timer: $('hud-timer'),
    hull: $('hud-hull'), score: $('hud-score'), gates: $('hud-gates'),
    toast: $('hud-toast'), title: $('overlay-title'), end: $('overlay-end'),
    endTitle: $('end-title'), endScore: $('end-score'), endReason: $('end-reason'),
    hint: $('hud-hint'),
  };
}

export function updateHUD(h, w) {
  h.spd.textContent = Math.round(w.speed * 3.6); // km/h
  h.alt.textContent = Math.max(0, Math.round(w.pos[1]));
  h.hdg.textContent = String(Math.round(headingDeg(w))).padStart(3, '0') + '°';
  h.objective.textContent = objectiveText(w);
  h.fuel.style.width = Math.max(0, w.fuel) + '%';
  h.timer.textContent = Math.max(0, Math.ceil(w.timer)) + 's';
  h.hull.style.width = Math.max(0, w.hull) + '%';
  h.score.textContent = 'SCORE ' + w.score;
  h.gates.textContent = 'GATES ' + w.gatesPassed + '/' + GATES.length
    + (w.pickedUp ? ' · SURVIVOR ABOARD' : '');
  const last = w.events[w.events.length - 1];
  if (last && w.time - last.t < 3.5) {
    h.toast.textContent = last.text;
    h.toast.style.opacity = '1';
  } else {
    h.toast.style.opacity = '0';
  }
  h.title.style.display = w.phase === 'title' ? 'flex' : 'none';
  const ended = w.phase === 'won' || w.phase === 'crashed' || w.phase === 'failed';
  h.end.style.display = ended ? 'flex' : 'none';
  if (ended) {
    h.endTitle.textContent = w.phase === 'won' ? 'RESCUED!' : (w.phase === 'crashed' ? 'CRASHED' : 'MISSION FAILED');
    h.endScore.textContent = 'Score ' + w.score + ' · Gates ' + w.gatesPassed + '/6'
      + (w.pickedUp ? ' · Survivor picked up' : '');
    h.endReason.textContent = w.phase === 'won'
      ? (w.landedSmooth ? 'Smooth water landing — bonus earned.' : 'Landed in the lane.')
      : w.endReason + ' — press R or click Retry.';
  }
  h.hint.style.display = w.phase === 'flying' && w.time < 12 ? 'block' : 'none';
}
