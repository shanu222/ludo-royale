// Physically simulated dice throw (cannon-es). The throw is simulated ahead of time, then
// the die's faces are re-oriented so the face that lands on top shows the fair, pre-decided value.
import * as CANNON from 'cannon-es';
import * as THREE from 'three';

// BoxGeometry face order: +x, -x, +y, -y, +z, -z. Opposite faces sum to 7.
export const FACE_VALUES = [3, 4, 1, 6, 2, 5];
const NORMALS = [
  new THREE.Vector3(1, 0, 0), new THREE.Vector3(-1, 0, 0), new THREE.Vector3(0, 1, 0),
  new THREE.Vector3(0, -1, 0), new THREE.Vector3(0, 0, 1), new THREE.Vector3(0, 0, -1),
];

const ROTATIONS = (() => {
  const out = []; const seen = new Set();
  const e = new THREE.Euler(); const q = new THREE.Quaternion();
  for (let a = 0; a < 4; a++) for (let b = 0; b < 4; b++) for (let c = 0; c < 4; c++) {
    e.set(a * Math.PI / 2, b * Math.PI / 2, c * Math.PI / 2); q.setFromEuler(e);
    const k = NORMALS.slice(0, 3).map((n) => n.clone().applyQuaternion(q).toArray().map((v) => Math.round(v)).join()).join('|');
    if (!seen.has(k)) { seen.add(k); out.push(q.clone()); }
  }
  return out;
})();

/**
 * Simulate a throw on a flat board centred at the origin (board-local coordinates, y = 0 surface).
 * opts: { half, size, from: [x,z], obstacles: [[x,z,r,h]], power (0.6..1.4), value, rng }
 * Returns { frames: [{p:[x,y,z], q:[x,y,z,w]}], local: Quaternion, impacts: [{frame, v}] }
 */
export function simulateThrow(opts) {
  const rng = opts.rng || Math.random;
  const half = opts.half; const s = opts.size; const h = s / 2;
  const world = new CANNON.World({ gravity: new CANNON.Vec3(0, -9.82, 0) });
  world.allowSleep = false;
  world.solver.iterations = 12;
  const matDie = new CANNON.Material('die'); const matBoard = new CANNON.Material('board');
  world.addContactMaterial(new CANNON.ContactMaterial(matDie, matBoard, { friction: 0.22, restitution: 0.42 }));

  const ground = new CANNON.Body({ mass: 0, material: matBoard, shape: new CANNON.Plane() });
  ground.quaternion.setFromEuler(-Math.PI / 2, 0, 0);
  world.addBody(ground);
  const wallH = 0.3;
  const walls = [[half + 0.05, 0, 0.05, half + 0.1], [-half - 0.05, 0, 0.05, half + 0.1], [0, half + 0.05, half + 0.1, 0.05], [0, -half - 0.05, half + 0.1, 0.05]];
  for (const [x, z, hx, hz] of walls) {
    const b = new CANNON.Body({ mass: 0, material: matBoard, shape: new CANNON.Box(new CANNON.Vec3(hx, wallH, hz)) });
    b.position.set(x, wallH, z); world.addBody(b);
  }
  for (const [x, z, r, hh] of opts.obstacles || []) {
    const b = new CANNON.Body({ mass: 0, material: matBoard, shape: new CANNON.Box(new CANNON.Vec3(r, hh / 2, r)) });
    b.position.set(x, hh / 2, z); world.addBody(b);
  }

  const die = new CANNON.Body({ mass: 0.02, material: matDie, shape: new CANNON.Box(new CANNON.Vec3(h, h, h)) });
  die.linearDamping = 0.12; die.angularDamping = 0.18;
  const [fx, fz] = opts.from;
  die.position.set(fx * 0.82, 0.09 + rng() * 0.03, fz * 0.82);
  die.quaternion.setFromEuler(rng() * 6.28, rng() * 6.28, rng() * 6.28);
  // Aim at a random point near the centre, so the die crosses the board like a real throw.
  const tx = (rng() - 0.5) * half * 0.7; const tz = (rng() - 0.5) * half * 0.7;
  const dx = tx - die.position.x; const dz = tz - die.position.z; const d = Math.hypot(dx, dz) || 1;
  const p = Math.max(0.55, Math.min(1.5, opts.power || 1));
  const speed = (0.95 + rng() * 0.35) * p;
  die.velocity.set((dx / d) * speed, 0.35 + rng() * 0.3, (dz / d) * speed);
  die.angularVelocity.set((rng() - 0.5) * 50, (rng() - 0.5) * 30, (rng() - 0.5) * 50);
  world.addBody(die);

  const impacts = []; let frame = 0; let lastImpact = -10;
  die.addEventListener('collide', (e) => {
    const v = Math.abs(e.contact.getImpactVelocityAlongNormal());
    if (v > 0.12 && frame - lastImpact > 2) { impacts.push({ frame, v }); lastImpact = frame; }
  });

  const frames = []; let calm = 0;
  for (frame = 0; frame < 330; frame++) {
    world.step(1 / 120); world.step(1 / 120);
    frames.push({ p: [die.position.x, die.position.y, die.position.z], q: [die.quaternion.x, die.quaternion.y, die.quaternion.z, die.quaternion.w] });
    const still = die.velocity.length() < 0.03 && die.angularVelocity.length() < 0.25 && die.position.y < h * 1.6;
    calm = still ? calm + 1 : 0;
    if (calm > 14 && frame > 40) break;
  }

  // Snap the last pose perfectly flat, then choose the face mapping for the requested value.
  const last = frames[frames.length - 1];
  const q = new THREE.Quaternion(...last.q);
  const qi = q.clone().invert();
  const upLocal = new THREE.Vector3(0, 1, 0).applyQuaternion(qi);
  let best = 0; let bv = -2;
  NORMALS.forEach((n, i) => { const v = n.dot(upLocal); if (v > bv) { bv = v; best = i; } });
  const corr = new THREE.Quaternion().setFromUnitVectors(NORMALS[best].clone().applyQuaternion(q), new THREE.Vector3(0, 1, 0));
  const flat = corr.multiply(q);
  const settle = 8;
  const base = frames.slice(-1)[0];
  for (let i = 1; i <= settle; i++) {
    const t = i / settle; const qq = q.clone().slerp(flat, t);
    frames.push({ p: [base.p[0], base.p[1] + (h - base.p[1]) * t, base.p[2]], q: [qq.x, qq.y, qq.z, qq.w] });
  }
  const want = FACE_VALUES.indexOf(opts.value);
  const target = NORMALS[best];
  const local = ROTATIONS.find((r) => NORMALS[want].clone().applyQuaternion(r).distanceTo(target) < 1e-3) || new THREE.Quaternion();
  return { frames, local, impacts, rest: [base.p[0], h, base.p[2]] };
}

// Which value is on top for a mesh quaternion (used by tests).
export function topValue(meshQuat) {
  const up = new THREE.Vector3(0, 1, 0);
  let best = 0; let bv = -2;
  NORMALS.forEach((n, i) => { const v = n.clone().applyQuaternion(meshQuat).dot(up); if (v > bv) { bv = v; best = i; } });
  return FACE_VALUES[best];
}
