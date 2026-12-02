import { simulateThrow, topValue } from '../src/dice.js';
import * as THREE from 'three';
import { mulberry32 } from '../src/engine.js';
let bad = 0, n = 0, fr = 0, maxf = 0, inside = 0; const t0 = Date.now();
for (let i = 0; i < 600; i++) {
  const value = 1 + (i % 6); const rng = mulberry32(i + 5);
  const corners = [[-0.2, 0.2], [0.2, 0.2], [0.2, -0.2], [-0.2, -0.2]];
  const r = simulateThrow({ half: 0.3375, size: 0.042, from: corners[i % 4], value, rng, power: 0.6 + (i % 5) * 0.2,
    obstacles: [[0.1, 0.1, 0.016, 0.05], [-0.1, 0.05, 0.016, 0.05]] });
  const last = r.frames[r.frames.length - 1];
  const q = new THREE.Quaternion(...last.q).multiply(r.local);
  n++; if (topValue(q) !== value) bad++;
  if (Math.abs(last.p[0]) < 0.3375 && Math.abs(last.p[2]) < 0.3375) inside++;
  fr += r.frames.length; maxf = Math.max(maxf, r.frames.length);
}
console.log(`dice: ${n - bad}/${n} show the decided value, ${inside}/${n} inside board, avg ${Math.round(fr / n)} frames (${(fr / n / 60).toFixed(2)}s), max ${maxf}, ${((Date.now() - t0) / n).toFixed(1)} ms per sim`);
process.exit(bad || inside < n ? 1 : 0);
