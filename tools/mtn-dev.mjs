import { terrainHeight } from '../game/src/world.js';
const N = parseInt(process.argv[2] || '90', 10), x0 = -720, x1 = 720, z0 = -1450, z1 = 820;
// build grid
const H = [];
for (let j = 0; j <= N; j++) { H.push([]); for (let i = 0; i <= N; i++) H[j].push(terrainHeight(x0 + (x1-x0)*i/N, z0 + (z1-z0)*j/N)); }
function meshH(x, z) {
  const fx = (x - x0) / (x1 - x0) * N, fz = (z - z0) / (z1 - z0) * N;
  const i = Math.max(0, Math.min(N-1, Math.floor(fx))), j = Math.max(0, Math.min(N-1, Math.floor(fz)));
  const tx = fx - i, tz = fz - j;
  return H[j][i]*(1-tx)*(1-tz) + H[j][i+1]*tx*(1-tz) + H[j+1][i]*(1-tx)*tz + H[j+1][i+1]*tx*tz;
}
// deterministic pseudo-random sample
let s = 12345; const rnd = () => (s = (s*1103515245+12345)%2147483648) / 2147483648;
let maxDev = 0, maxAt = null, sum = 0, n = 0, over2 = 0, over4 = 0;
for (let k = 0; k < 20000; k++) {
  const x = -700 + rnd()*1400, z = -1400 + rnd()*2200;
  const exact = terrainHeight(x, z);
  if (exact < 2) continue; // only mountain regions matter
  const d = Math.abs(meshH(x, z) - exact);
  sum += d; n++;
  if (d > maxDev) { maxDev = d; maxAt = [x.toFixed(0), z.toFixed(0), exact.toFixed(1), meshH(x,z).toFixed(1)]; }
  if (d > 2) over2++; if (d > 4) over4++;
}
console.log('N=' + N, 'mountain samples:', n, 'mean dev:', (sum/n).toFixed(2), 'm, max dev:', maxDev.toFixed(2), 'm at', JSON.stringify(maxAt), 'over2m:', over2, 'over4m:', over4);
