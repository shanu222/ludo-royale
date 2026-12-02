// The grand hall: architecture, floor, rugs, curtains, sconces, ceiling, decor.
// Everything is procedural (canvas textures + simple geometry) so it loads instantly and runs on phones.
import * as THREE from 'three';

const R = (seed) => { let a = seed >>> 0 || 1; return () => ((a = (a * 16807) % 2147483647) / 2147483647); };
function cv(w, h = w) { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; }
function tex(c, rx = 1, ry = rx, srgb = true) {
  const t = new THREE.CanvasTexture(c); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  if (rx !== 1 || ry !== 1) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rx, ry); }
  return t;
}
function veins(g, x, y, w, h, r, color, n) {
  for (let k = 0; k < n; k++) {
    g.strokeStyle = color.replace('A', (0.04 + r() * 0.13).toFixed(3)); g.lineWidth = 0.5 + r() * 1.8; g.beginPath();
    let px = x + r() * w; let py = y + r() * h; g.moveTo(px, py);
    for (let s = 0; s < 8; s++) { px += (r() - 0.35) * w * 0.25; py += (r() - 0.5) * h * 0.25; g.quadraticCurveTo(px + (r() - 0.5) * 30, py + (r() - 0.5) * 30, px, py); }
    g.stroke();
  }
}

// Polished cream marble, large tiles with dark keystones and a thin brass inlay.
export function floorTexture() {
  const [c, g] = cv(1024); const r = R(17); const T = 512;
  for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) {
    const x = i * T; const y = j * T;
    const gr = g.createLinearGradient(x, y, x + T, y + T);
    const tone = (i + j) % 2 ? ['#efe6d6', '#e3d6c0'] : ['#f3ebdd', '#e8dcc7'];
    gr.addColorStop(0, tone[0]); gr.addColorStop(1, tone[1]); g.fillStyle = gr; g.fillRect(x, y, T, T);
    g.save(); g.beginPath(); g.rect(x, y, T, T); g.clip(); veins(g, x, y, T, T, r, 'rgba(150,128,100,A)', 26); veins(g, x, y, T, T, r, 'rgba(255,255,255,A)', 10); g.restore();
    g.strokeStyle = 'rgba(120,96,64,0.45)'; g.lineWidth = 2; g.strokeRect(x + 1, y + 1, T - 2, T - 2);
  }
  // keystones at tile corners
  for (const [x, y] of [[0, 0], [512, 0], [0, 512], [512, 512], [1024, 0], [0, 1024], [1024, 1024], [1024, 512], [512, 1024]]) {
    g.save(); g.translate(x, y); g.rotate(Math.PI / 4);
    const s = 62; g.fillStyle = '#3a2316'; g.fillRect(-s / 2, -s / 2, s, s);
    veins(g, -s / 2, -s / 2, s, s, r, 'rgba(210,170,120,A)', 4);
    g.strokeStyle = '#c99a45'; g.lineWidth = 4; g.strokeRect(-s / 2, -s / 2, s, s); g.restore();
  }
  return tex(c, 11, 11);
}

export function borderTexture() {
  const [c, g] = cv(512, 64); const r = R(5);
  g.fillStyle = '#2e1c12'; g.fillRect(0, 0, 512, 64); veins(g, 0, 0, 512, 64, r, 'rgba(220,180,120,A)', 14);
  g.fillStyle = '#c99a45'; g.fillRect(0, 8, 512, 3); g.fillRect(0, 53, 512, 3);
  for (let x = 16; x < 512; x += 64) { g.save(); g.translate(x + 16, 32); g.rotate(Math.PI / 4); g.fillStyle = '#c99a45'; g.fillRect(-7, -7, 14, 14); g.restore(); }
  return tex(c, 20, 1);
}

// Persian-style rug: field, medallion, corner pieces, layered borders and fringe.
export function rugTexture(field = '#7c1424', border = '#14213d') {
  const [c, g] = cv(1024); const r = R(31);
  g.fillStyle = border; g.fillRect(0, 0, 1024, 1024);
  const band = (inset, w, col) => { g.strokeStyle = col; g.lineWidth = w; g.strokeRect(inset, inset, 1024 - inset * 2, 1024 - inset * 2); };
  g.fillStyle = field; g.fillRect(120, 120, 784, 784);
  // field pattern
  g.save(); g.beginPath(); g.rect(120, 120, 784, 784); g.clip();
  for (let y = 120; y < 904; y += 56) for (let x = 120 + ((y / 56) % 2) * 28; x < 904; x += 56) {
    g.fillStyle = 'rgba(214,167,80,0.20)'; g.beginPath(); g.moveTo(x, y - 10); g.lineTo(x + 10, y); g.lineTo(x, y + 10); g.lineTo(x - 10, y); g.closePath(); g.fill();
    g.fillStyle = 'rgba(20,33,61,0.35)'; g.beginPath(); g.arc(x + 28, y + 28, 4, 0, 7); g.fill();
  }
  g.restore();
  // medallion
  const md = (rad, col) => { g.fillStyle = col; g.beginPath(); for (let i = 0; i < 32; i++) { const a = (i / 32) * Math.PI * 2; const rr = rad * (i % 2 ? 0.82 : 1); g.lineTo(512 + Math.cos(a) * rr, 512 + Math.sin(a) * rr * 0.9); } g.closePath(); g.fill(); };
  md(230, '#d6a64f'); md(205, border); md(170, '#9c2a2a'); md(120, '#e8c77a'); md(85, border); md(50, '#d6a64f');
  // corner quarter-medallions
  for (const [x, y] of [[120, 120], [904, 120], [120, 904], [904, 904]]) {
    g.save(); g.beginPath(); g.rect(120, 120, 784, 784); g.clip();
    g.fillStyle = '#d6a64f'; g.beginPath(); g.arc(x, y, 150, 0, 7); g.fill();
    g.fillStyle = border; g.beginPath(); g.arc(x, y, 125, 0, 7); g.fill();
    g.fillStyle = '#9c2a2a'; g.beginPath(); g.arc(x, y, 90, 0, 7); g.fill(); g.restore();
  }
  // borders
  band(30, 8, '#d6a64f'); band(60, 30, '#9c2a2a'); band(95, 6, '#d6a64f'); band(116, 4, '#e8c77a');
  for (let i = 0; i < 1024; i += 40) {
    for (const [x, y] of [[i, 60], [i, 964], [60, i], [964, i]]) { g.fillStyle = '#e8c77a'; g.beginPath(); g.arc(x, y, 6, 0, 7); g.fill(); }
  }
  // wool texture noise
  const img = g.getImageData(0, 0, 1024, 1024); const d = img.data;
  for (let i = 0; i < d.length; i += 4) { const n = (r() - 0.5) * 26; d[i] += n; d[i + 1] += n; d[i + 2] += n; }
  g.putImageData(img, 0, 0);
  return tex(c);
}

export function runnerTexture() {
  const [c, g] = cv(256, 1024);
  g.fillStyle = '#7a1022'; g.fillRect(0, 0, 256, 1024);
  g.fillStyle = '#d6a64f'; g.fillRect(10, 0, 8, 1024); g.fillRect(238, 0, 8, 1024); g.fillRect(26, 0, 3, 1024); g.fillRect(227, 0, 3, 1024);
  for (let y = 64; y < 1024; y += 128) {
    g.fillStyle = 'rgba(214,166,79,0.55)'; g.beginPath(); g.moveTo(128, y - 44); g.lineTo(176, y); g.lineTo(128, y + 44); g.lineTo(80, y); g.closePath(); g.fill();
    g.fillStyle = '#7a1022'; g.beginPath(); g.moveTo(128, y - 28); g.lineTo(158, y); g.lineTo(128, y + 28); g.lineTo(98, y); g.closePath(); g.fill();
    g.fillStyle = 'rgba(214,166,79,0.8)'; g.beginPath(); g.arc(128, y, 7, 0, 7); g.fill();
  }
  const r = R(9); const img = g.getImageData(0, 0, 256, 1024); const d = img.data;
  for (let i = 0; i < d.length; i += 4) { const n = (r() - 0.5) * 22; d[i] += n; d[i + 1] += n; d[i + 2] += n; }
  g.putImageData(img, 0, 0);
  return tex(c, 1, 2);
}

// Raised wood panels for the lower wall (one panel per texture repeat).
export function panelTexture() {
  const [c, g] = cv(512, 512); const r = R(3);
  g.fillStyle = '#4a2a17'; g.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 120; i++) { const y = r() * 512; g.strokeStyle = `rgba(${r() < 0.5 ? '25,10,4' : '120,70,35'},${0.05 + r() * 0.1})`; g.lineWidth = 1 + r() * 2; g.beginPath(); g.moveTo(0, y); g.bezierCurveTo(170, y + r() * 8, 340, y - r() * 8, 512, y + r() * 6); g.stroke(); }
  const x = 56; const y = 70; const w = 400; const h = 372;
  g.fillStyle = 'rgba(0,0,0,0.28)'; g.fillRect(x, y, w, h);
  g.fillStyle = 'rgba(255,220,170,0.10)'; g.fillRect(x + 10, y + 10, w - 20, h - 20);
  g.strokeStyle = 'rgba(255,210,150,0.35)'; g.lineWidth = 4; g.beginPath(); g.moveTo(x, y + h); g.lineTo(x, y); g.lineTo(x + w, y); g.stroke();
  g.strokeStyle = 'rgba(0,0,0,0.55)'; g.beginPath(); g.moveTo(x + w, y); g.lineTo(x + w, y + h); g.lineTo(x, y + h); g.stroke();
  g.strokeStyle = '#c99a45'; g.lineWidth = 3; g.strokeRect(x + 22, y + 22, w - 44, h - 44);
  return tex(c);
}

export function damaskTexture(base = '#3d0d17') {
  const [c, g] = cv(256, 512);
  g.fillStyle = base; g.fillRect(0, 0, 256, 512);
  const motif = (cx, cy, s) => {
    g.save(); g.translate(cx, cy); g.scale(s, s); g.fillStyle = 'rgba(214,167,80,0.17)';
    g.beginPath(); g.moveTo(0, -90); g.bezierCurveTo(40, -60, 50, -10, 0, 20); g.bezierCurveTo(-50, -10, -40, -60, 0, -90); g.fill();
    g.beginPath(); g.moveTo(0, 20); g.bezierCurveTo(60, 30, 70, 80, 0, 100); g.bezierCurveTo(-70, 80, -60, 30, 0, 20); g.fill();
    g.beginPath(); g.ellipse(-55, -20, 14, 34, -0.5, 0, 7); g.fill(); g.beginPath(); g.ellipse(55, -20, 14, 34, 0.5, 0, 7); g.fill();
    g.fillStyle = 'rgba(214,167,80,0.25)'; g.beginPath(); g.arc(0, -20, 8, 0, 7); g.fill();
    g.restore();
  };
  motif(128, 140, 1); motif(0, 400, 0.9); motif(256, 400, 0.9);
  return tex(c, 1, 1);
}

export function ceilingTexture() {
  const [c, g] = cv(512);
  g.fillStyle = '#2a170d'; g.fillRect(0, 0, 512, 512);
  const cell = 256;
  for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) {
    const x = i * cell; const y = j * cell;
    g.fillStyle = '#3a2213'; g.fillRect(x + 18, y + 18, cell - 36, cell - 36);
    const gr = g.createRadialGradient(x + cell / 2, y + cell / 2, 10, x + cell / 2, y + cell / 2, cell * 0.6);
    gr.addColorStop(0, '#5a361d'); gr.addColorStop(1, '#2c180c'); g.fillStyle = gr; g.fillRect(x + 34, y + 34, cell - 68, cell - 68);
    g.strokeStyle = '#c99a45'; g.lineWidth = 3; g.strokeRect(x + 34, y + 34, cell - 68, cell - 68); g.strokeRect(x + 18, y + 18, cell - 36, cell - 36);
    g.fillStyle = '#c99a45'; g.beginPath(); g.arc(x + cell / 2, y + cell / 2, 14, 0, 7); g.fill();
  }
  return tex(c, 10, 10);
}

export function curtainTexture() {
  const [c, g] = cv(256, 512);
  for (let x = 0; x < 256; x++) { const k = 0.55 + 0.45 * Math.cos((x / 256) * Math.PI * 2 * 5); g.fillStyle = `rgb(${Math.round(92 * k + 30)},${Math.round(10 * k + 6)},${Math.round(22 * k + 10)})`; g.fillRect(x, 0, 1, 512); }
  g.fillStyle = '#c99a45'; g.fillRect(0, 470, 256, 10);
  for (let x = 2; x < 256; x += 6) { g.fillStyle = '#d6a64f'; g.fillRect(x, 480, 3, 26); }
  return tex(c);
}

export function windowTexture() {
  const [c, g] = cv(256, 512); const r = R(5);
  const gr = g.createLinearGradient(0, 0, 0, 512); gr.addColorStop(0, '#07122b'); gr.addColorStop(0.7, '#1d335e'); gr.addColorStop(1, '#3a4a70');
  g.fillStyle = gr; g.beginPath(); g.moveTo(0, 512); g.lineTo(0, 128); g.arc(128, 128, 128, Math.PI, 0); g.lineTo(256, 512); g.closePath(); g.fill();
  for (let i = 0; i < 40; i++) { g.globalAlpha = 0.25 + r() * 0.7; g.fillStyle = '#fff'; g.fillRect(r() * 256, 30 + r() * 300, 1.6, 1.6); }
  g.globalAlpha = 1;
  const mg = g.createRadialGradient(176, 140, 4, 176, 140, 60); mg.addColorStop(0, 'rgba(255,248,220,1)'); mg.addColorStop(0.35, 'rgba(255,240,200,0.9)'); mg.addColorStop(0.4, 'rgba(255,240,200,0.25)'); mg.addColorStop(1, 'rgba(255,240,200,0)');
  g.fillStyle = mg; g.fillRect(100, 60, 160, 160);
  // distant city lights
  for (let i = 0; i < 26; i++) { g.fillStyle = `rgba(255,${190 + r() * 50},120,${0.5 + r() * 0.5})`; g.fillRect(r() * 256, 430 + r() * 60, 2, 2); }
  g.strokeStyle = '#b48a3c'; g.lineWidth = 6;
  g.beginPath(); g.moveTo(128, 0); g.lineTo(128, 512); for (const y of [220, 330, 440]) { g.moveTo(0, y); g.lineTo(256, y); } g.stroke();
  g.lineWidth = 3; g.beginPath(); g.moveTo(64, 0); g.lineTo(64, 512); g.moveTo(192, 0); g.lineTo(192, 512); g.stroke();
  g.lineWidth = 16; g.beginPath(); g.moveTo(6, 512); g.lineTo(6, 128); g.arc(128, 128, 122, Math.PI, 0); g.lineTo(250, 512); g.stroke();
  return tex(c);
}

export function paintingTexture(seed) {
  const [c, g] = cv(512, 384); const r = R(seed);
  const sky = g.createLinearGradient(0, 0, 0, 384); sky.addColorStop(0, ['#1c2a4a', '#4a2a1a', '#22323a'][seed % 3]); sky.addColorStop(0.6, ['#c98a4a', '#e0b070', '#9fb0a0'][seed % 3]); sky.addColorStop(1, '#2a1a10');
  g.fillStyle = sky; g.fillRect(0, 0, 512, 384);
  g.fillStyle = 'rgba(255,230,170,0.85)'; g.beginPath(); g.arc(150 + r() * 220, 120 + r() * 60, 26, 0, 7); g.fill();
  for (let l = 0; l < 4; l++) {
    g.fillStyle = `rgba(${30 + l * 12},${22 + l * 8},${16 + l * 6},${0.55 + l * 0.12})`; g.beginPath(); g.moveTo(0, 384);
    let y = 210 + l * 40; for (let x = 0; x <= 512; x += 32) { y += (r() - 0.5) * 34; g.lineTo(x, y); }
    g.lineTo(512, 384); g.closePath(); g.fill();
  }
  const img = g.getImageData(0, 0, 512, 384); const d = img.data;
  for (let i = 0; i < d.length; i += 4) { const n = (r() - 0.5) * 18; d[i] += n; d[i + 1] += n; d[i + 2] += n; }
  g.putImageData(img, 0, 0);
  return tex(c);
}

// Royal emblem over the grand arch: crown, laurel ring and four coloured gems (no text).
export function crestTexture() {
  const [c, g] = cv(512);
  const gr = g.createLinearGradient(0, 60, 0, 460); gr.addColorStop(0, '#fff0bf'); gr.addColorStop(0.5, '#e4b75a'); gr.addColorStop(1, '#9b6c1b');
  g.shadowColor = 'rgba(0,0,0,0.6)'; g.shadowBlur = 14; g.shadowOffsetY = 5;
  g.strokeStyle = gr; g.lineWidth = 16; g.beginPath(); g.arc(256, 290, 150, 0, Math.PI * 2); g.stroke();
  g.lineWidth = 5; g.beginPath(); g.arc(256, 290, 124, 0, Math.PI * 2); g.stroke();
  g.fillStyle = gr;
  for (let i = 0; i < 22; i++) { // laurel leaves
    const a = Math.PI * 0.62 + (i / 21) * Math.PI * 1.76; if (Math.abs(a - Math.PI * 1.5) < 0.35) continue;
    const x = 256 + Math.cos(a) * 178; const y = 290 + Math.sin(a) * 178;
    g.save(); g.translate(x, y); g.rotate(a + Math.PI / 2); g.beginPath(); g.ellipse(0, 0, 9, 22, 0.5, 0, Math.PI * 2); g.fill(); g.restore();
  }
  g.beginPath(); g.moveTo(150, 160); g.lineTo(170, 60); g.lineTo(212, 120); g.lineTo(256, 40); g.lineTo(300, 120); g.lineTo(342, 60); g.lineTo(362, 160); g.closePath(); g.fill();
  g.shadowBlur = 0; g.shadowOffsetY = 0;
  for (const [x, y] of [[170, 60], [256, 40], [342, 60]]) { g.beginPath(); g.arc(x, y, 12, 0, 7); g.fill(); }
  const gems = [['#c8323a', 206, 240], ['#1d9a55', 306, 240], ['#2b6fd1', 206, 340], ['#e8a90c', 306, 340]];
  for (const [col, x, y] of gems) { g.fillStyle = col; g.beginPath(); g.arc(x, y, 30, 0, 7); g.fill(); g.strokeStyle = '#f3d27a'; g.lineWidth = 5; g.stroke(); g.fillStyle = 'rgba(255,255,255,0.4)'; g.beginPath(); g.arc(x - 9, y - 10, 9, 0, 7); g.fill(); }
  return tex(c);
}

export function leafTexture() {
  const [c, g] = cv(256); const r = R(77);
  g.fillStyle = '#1d3b22'; g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 900; i++) { g.fillStyle = `rgba(${40 + r() * 50},${80 + r() * 70},${40 + r() * 30},${0.5 + r() * 0.5})`; g.beginPath(); g.ellipse(r() * 256, r() * 256, 3 + r() * 5, 1.5 + r() * 2, r() * 3, 0, 7); g.fill(); }
  return tex(c, 2, 2);
}

// ---------------------------------------------------------------------------------------------
export function buildHallArchitecture(stage, hall, M) {
  const add = (m) => { hall.add(m); return m; };
  const W = 22; const D = 22; const CZ = -2; const H = 6.5;
  const gold = M.gold;

  // floor + border band
  const floorMat = new THREE.MeshStandardMaterial({ map: floorTexture(), roughness: 0.12, metalness: 0.0, envMapIntensity: 1.4 });
  const floor = add(new THREE.Mesh(new THREE.PlaneGeometry(W, D), floorMat)); floor.rotation.x = -Math.PI / 2; floor.position.z = CZ; floor.receiveShadow = true;
  const bt = borderTexture(); const bMat = new THREE.MeshStandardMaterial({ map: bt, roughness: 0.15 });
  for (const [x, z, w, rot] of [[0, CZ - D / 2 + 0.6, W - 1.2, 0], [0, CZ + D / 2 - 0.6, W - 1.2, 0], [-W / 2 + 0.6, CZ, D - 1.2, Math.PI / 2], [W / 2 - 0.6, CZ, D - 1.2, Math.PI / 2]]) {
    const b = add(new THREE.Mesh(new THREE.PlaneGeometry(w, 0.5), bMat)); b.rotation.set(-Math.PI / 2, 0, rot); b.position.set(x, 0.002, z); b.receiveShadow = true;
  }

  // red carpet runner from the doors to the main table, with brass stanchions and velvet ropes
  const run = add(new THREE.Mesh(new THREE.PlaneGeometry(1.5, 7.6), new THREE.MeshStandardMaterial({ map: runnerTexture(), roughness: 0.95 })));
  run.rotation.x = -Math.PI / 2; run.position.set(0, 0.004, 5.0); run.receiveShadow = true;
  const ropeMat = new THREE.MeshStandardMaterial({ color: '#8a1023', roughness: 0.6 });
  const postGeo = new THREE.CylinderGeometry(0.025, 0.03, 0.9, 12); const baseGeo = new THREE.CylinderGeometry(0.13, 0.15, 0.04, 20); const ballGeo = new THREE.SphereGeometry(0.045, 14, 10);
  for (const side of [-1, 1]) {
    const pts = [];
    for (let i = 0; i < 5; i++) {
      const z = 8.2 - i * 1.6; const x = side * 1.05;
      const p = add(new THREE.Mesh(postGeo, gold)); p.position.set(x, 0.47, z); p.castShadow = true;
      const b = add(new THREE.Mesh(baseGeo, gold)); b.position.set(x, 0.02, z);
      const ball = add(new THREE.Mesh(ballGeo, gold)); ball.position.set(x, 0.94, z);
      pts.push(new THREE.Vector3(x, 0.88, z));
    }
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i]; const b = pts[i + 1]; const mid = a.clone().lerp(b, 0.5); mid.y -= 0.22;
      const curve = new THREE.QuadraticBezierCurve3(a, mid, b);
      add(new THREE.Mesh(new THREE.TubeGeometry(curve, 16, 0.018, 8, false), ropeMat));
    }
  }

  // rugs under every table
  const rugs = [rugTexture('#7c1424', '#14213d'), rugTexture('#14315a', '#5a1020'), rugTexture('#1d4a3a', '#3d1a10')];
  stage.rugMats = rugs.map((t) => new THREE.MeshStandardMaterial({ map: t, roughness: 0.96 }));

  // walls
  const panelTex = panelTexture(); const damask = damaskTexture(); const winTex = windowTexture(); const curtTex = curtainTexture();
  const wallMat = new THREE.MeshStandardMaterial({ map: damask, roughness: 0.88 });
  const winMat = new THREE.MeshBasicMaterial({ map: winTex, transparent: true, fog: false });
  const curtMat = new THREE.MeshStandardMaterial({ map: curtTex, roughness: 0.75, side: THREE.DoubleSide });
  const sconceMat = new THREE.SpriteMaterial({ map: M.glow, color: new THREE.Color(6.5, 4.5, 2.3), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true });
  const pilasterMat = M.woodLight;
  const curtainGeo = (() => { const gg = new THREE.PlaneGeometry(0.62, 3.4, 24, 1); const p = gg.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i); const y = p.getY(i); const pinch = 1 - Math.min(1, Math.max(0, (y + 0.2) / 1.9)) * 0; p.setZ(i, Math.sin(x * 40) * 0.035 * (0.6 + 0.4 * pinch)); } gg.computeVertexNormals(); return gg; })();
  stage.wallLights = [];
  const mkWall = (len, x, z, ry, opts = {}) => {
    const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = ry; hall.add(g);
    const dm = wallMat.clone(); dm.map = damask.clone(); dm.map.needsUpdate = true; dm.map.wrapS = dm.map.wrapT = THREE.RepeatWrapping; dm.map.repeat.set(len / 1.1, (H - 1.4) / 2.2);
    const wall = new THREE.Mesh(new THREE.PlaneGeometry(len, H - 1.4), dm); wall.position.y = 1.4 + (H - 1.4) / 2; g.add(wall);
    const pm = new THREE.MeshStandardMaterial({ map: panelTex.clone(), roughness: 0.5 }); pm.map.needsUpdate = true; pm.map.wrapS = THREE.RepeatWrapping; pm.map.repeat.set(len / 1.4, 1);
    const wain = new THREE.Mesh(new THREE.BoxGeometry(len, 1.4, 0.08), [M.wood, M.wood, M.wood, M.wood, pm, M.wood]); wain.position.set(0, 0.7, 0.04); g.add(wain);
    const skirting = new THREE.Mesh(new THREE.BoxGeometry(len, 0.18, 0.12), M.wood); skirting.position.set(0, 0.09, 0.08); g.add(skirting);
    const rail = new THREE.Mesh(new THREE.BoxGeometry(len, 0.07, 0.14), gold); rail.position.set(0, 1.42, 0.08); g.add(rail);
    for (const [yy, hh, dd, mat] of [[H - 0.12, 0.24, 0.34, M.wood], [H - 0.32, 0.08, 0.26, gold], [H - 0.45, 0.14, 0.2, M.wood]]) {
      const cr = new THREE.Mesh(new THREE.BoxGeometry(len, hh, dd), mat); cr.position.set(0, yy, dd / 2); g.add(cr);
    }
    const n = Math.max(2, Math.round(len / 3.4));
    for (let i = 0; i <= n; i++) {
      const px = -len / 2 + (i * len) / n;
      if (i > 0 && i < n) {
        const pil = new THREE.Mesh(new THREE.BoxGeometry(0.42, H - 1.95, 0.14), pilasterMat); pil.position.set(px, 1.45 + (H - 1.95) / 2, 0.08); g.add(pil);
        for (const fx of [-0.12, 0, 0.12]) { const fl = new THREE.Mesh(new THREE.BoxGeometry(0.035, H - 2.4, 0.02), M.wood); fl.position.set(px + fx, 1.45 + (H - 1.95) / 2, 0.16); g.add(fl); }
        const cap = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.22, 0.26), gold); cap.position.set(px, H - 0.58, 0.13); g.add(cap);
        const base = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.12, 0.22), gold); base.position.set(px, 1.52, 0.12); g.add(base);
        // sconce on the pilaster
        const plate = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.03, 18), gold); plate.rotation.x = Math.PI / 2; plate.position.set(px, 2.9, 0.18); g.add(plate);
        for (const sx of [-0.14, 0.14]) {
          const arm = new THREE.Mesh(new THREE.TorusGeometry(0.1, 0.012, 6, 14, Math.PI), gold); arm.position.set(px + sx * 0.5, 2.92, 0.26); arm.rotation.z = sx > 0 ? 0 : Math.PI; arm.rotation.y = Math.PI / 2; g.add(arm);
          const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.02, 0.04, 10), gold); cup.position.set(px + sx, 3.0, 0.3); g.add(cup);
          const candle = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.1, 8), new THREE.MeshStandardMaterial({ color: '#f6eedd', emissive: '#5a3a14' })); candle.position.set(px + sx, 3.07, 0.3); g.add(candle);
          const fl = new THREE.Sprite(sconceMat); fl.scale.set(0.16, 0.16, 1); fl.position.set(px + sx, 3.15, 0.3); g.add(fl);
        }
        const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: M.glow, color: '#ffb866', blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0.25 })); halo.scale.set(1.4, 1.4, 1); halo.position.set(px, 3.1, 0.25); g.add(halo);
      }
      if (i < n && !opts.noWindows) {
        const wx = px + len / n / 2;
        if (opts.skip && opts.skip.includes(i)) continue;
        const frame = new THREE.Mesh(new THREE.BoxGeometry(1.6, 3.2, 0.1), M.wood); frame.position.set(wx, 3.15, 0.02); g.add(frame);
        const win = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 3.0), winMat); win.position.set(wx, 3.15, 0.08); g.add(win);
        const sill = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.08, 0.26), gold); sill.position.set(wx, 1.62, 0.12); g.add(sill);
        for (const s of [-1, 1]) { const ct = new THREE.Mesh(curtainGeo, curtMat); ct.position.set(wx + s * 0.86, 3.2, 0.24); g.add(ct); }
        const val = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.32, 0.16), curtMat); val.position.set(wx, 4.95, 0.3); g.add(val);
        const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 2.4, 10), gold); rod.rotation.z = Math.PI / 2; rod.position.set(wx, 4.78, 0.32); g.add(rod);
      }
    }
    return g;
  };
  mkWall(W, 0, CZ - D / 2, 0, { skip: [2, 3] });
  mkWall(D, -W / 2, CZ, Math.PI / 2); mkWall(D, W / 2, CZ, -Math.PI / 2); mkWall(W, 0, CZ + D / 2, Math.PI);

  // far wall centrepiece: grand arch with the crest and two paintings
  const back = new THREE.Group(); back.position.set(0, 0, CZ - D / 2 + 0.02); hall.add(back);
  const archShape = new THREE.Shape(); archShape.moveTo(-1.9, 0); archShape.lineTo(-1.9, 3.4); archShape.absarc(0, 3.4, 1.9, Math.PI, 0, true); archShape.lineTo(1.9, 0); archShape.lineTo(-1.9, 0);
  const archInner = new THREE.Mesh(new THREE.ShapeGeometry(archShape, 24), new THREE.MeshStandardMaterial({ color: '#160b06', roughness: 0.9 })); archInner.position.set(0, 0, 0.05); back.add(archInner);
  const archEdge = new THREE.Mesh(new THREE.TorusGeometry(1.95, 0.07, 10, 40, Math.PI), gold); archEdge.position.set(0, 3.4, 0.1); back.add(archEdge);
  for (const s of [-1, 1]) { const jamb = new THREE.Mesh(new THREE.BoxGeometry(0.14, 3.4, 0.14), gold); jamb.position.set(s * 1.95, 1.7, 0.1); back.add(jamb); }
  const crest = new THREE.Mesh(new THREE.PlaneGeometry(2.0, 2.0), new THREE.MeshBasicMaterial({ map: crestTexture(), transparent: true, fog: false, toneMapped: false, color: new THREE.Color(1.25, 1.15, 1.0) })); crest.position.set(0, 3.55, 0.12); back.add(crest);
  stage.crest = crest;
  for (const s of [-1, 1]) {
    const pf = new THREE.Mesh(new THREE.BoxGeometry(2.2, 1.7, 0.08), gold); pf.position.set(s * 4.6, 3.3, 0.18); back.add(pf);
    const pic = new THREE.Mesh(new THREE.PlaneGeometry(1.95, 1.45), new THREE.MeshStandardMaterial({ map: paintingTexture(s > 0 ? 4 : 7), roughness: 0.7 })); pic.position.set(s * 4.6, 3.3, 0.23); back.add(pic);
    const lamp = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.9, 8), gold); lamp.rotation.z = Math.PI / 2; lamp.position.set(s * 4.6, 4.32, 0.35); back.add(lamp);
    const lg = new THREE.Sprite(new THREE.SpriteMaterial({ map: M.glow, color: '#ffcf8a', blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0.35 })); lg.scale.set(2.2, 1.1, 1); lg.position.set(s * 4.6, 3.8, 0.4); back.add(lg);
  }

  // coffered ceiling
  const ceil = add(new THREE.Mesh(new THREE.PlaneGeometry(W, D), new THREE.MeshStandardMaterial({ map: ceilingTexture(), roughness: 0.7 })));
  ceil.rotation.x = Math.PI / 2; ceil.position.set(0, H, CZ);

  // urns with topiaries and floor candelabras
  const leaf = new THREE.MeshStandardMaterial({ map: leafTexture(), roughness: 0.85 });
  const urnPts = [[0, 0], [0.2, 0], [0.22, 0.05], [0.12, 0.12], [0.1, 0.25], [0.26, 0.45], [0.3, 0.6], [0.24, 0.72], [0.28, 0.76], [0, 0.76]].map(([a, b]) => new THREE.Vector2(a, b));
  const urnGeo = new THREE.LatheGeometry(urnPts, 24);
  const plinthGeo = new THREE.BoxGeometry(0.56, 0.5, 0.56);
  const marble = new THREE.MeshStandardMaterial({ color: '#e9e0d0', roughness: 0.2 });
  for (const [x, z] of [[-9.6, 6.8], [9.6, 6.8], [-9.6, -10.9], [9.6, -10.9], [-2.6, -12.2], [2.6, -12.2]]) {
    const g = new THREE.Group(); g.position.set(x, 0, z); hall.add(g);
    const pl = new THREE.Mesh(plinthGeo, marble); pl.position.y = 0.25; pl.castShadow = true; g.add(pl);
    const urn = new THREE.Mesh(urnGeo, gold); urn.position.y = 0.5; g.add(urn);
    const ball = new THREE.Mesh(new THREE.IcosahedronGeometry(0.48, 2), leaf); ball.position.y = 1.65; g.add(ball);
    const ball2 = new THREE.Mesh(new THREE.IcosahedronGeometry(0.32, 2), leaf); ball2.position.y = 2.35; g.add(ball2);
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.04, 0.5, 8), M.wood); stem.position.y = 1.2; g.add(stem);
  }
  const flame = new THREE.SpriteMaterial({ map: M.glow, color: new THREE.Color(6.5, 4.5, 2.3), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true });
  for (const [x, z] of [[-6.2, 7.6], [6.2, 7.6], [-7.8, -6.5], [7.8, -6.5]]) {
    const g = new THREE.Group(); g.position.set(x, 0, z); hall.add(g);
    const stand = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.05, 1.7, 10), gold); stand.position.y = 0.85; g.add(stand);
    const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.22, 0.06, 18), gold); foot.position.y = 0.03; g.add(foot);
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2; const rr = i === 0 ? 0 : 0.18; const cx = Math.cos(a) * rr; const cz = Math.sin(a) * rr; const y = i === 0 ? 1.85 : 1.72;
      const c = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.12, 8), new THREE.MeshStandardMaterial({ color: '#f6eedd', emissive: '#5a3a14' })); c.position.set(cx, y, cz); g.add(c);
      const f = new THREE.Sprite(flame); f.scale.set(0.15, 0.15, 1); f.position.set(cx, y + 0.09, cz); g.add(f);
    }
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.012, 6, 24), gold); ring.rotation.x = Math.PI / 2; ring.position.y = 1.65; g.add(ring);
  }
}

// A seated guest or opponent: shaped torso, sleeves, legs under the table, face and hair.
export function makePerson(stage, { shirt, skin, hair = '#1c130d', longHair = false, accent = '#d6a64f' }) {
  const g = new THREE.Group();
  const shirtM = new THREE.MeshStandardMaterial({ color: shirt, roughness: 0.62, metalness: 0.02 });
  const darkM = new THREE.MeshStandardMaterial({ color: new THREE.Color(shirt).multiplyScalar(0.45), roughness: 0.7 });
  const skinM = new THREE.MeshStandardMaterial({ color: skin, roughness: 0.55 });
  const hairM = new THREE.MeshStandardMaterial({ color: hair, roughness: 0.45, metalness: 0.05 });
  const trouserM = new THREE.MeshStandardMaterial({ color: '#1d1a20', roughness: 0.8 });
  const accentM = new THREE.MeshStandardMaterial({ color: accent, metalness: 0.85, roughness: 0.3 });
  // legs (seated, under the table)
  for (const s of [-1, 1]) {
    const thigh = new THREE.Mesh(new THREE.CapsuleGeometry(0.07, 0.34, 4, 10), trouserM); thigh.rotation.x = Math.PI / 2; thigh.position.set(s * 0.1, 0.55, -0.16); g.add(thigh);
    const shin = new THREE.Mesh(new THREE.CapsuleGeometry(0.06, 0.36, 4, 10), trouserM); shin.position.set(s * 0.1, 0.3, -0.35); g.add(shin);
    const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.06, 0.2), new THREE.MeshStandardMaterial({ color: '#120c08', roughness: 0.3 })); shoe.position.set(s * 0.1, 0.04, -0.4); g.add(shoe);
  }
  const torso = new THREE.Group(); torso.position.y = 0.52; g.add(torso);
  const prof = [[0, 0], [0.15, 0], [0.165, 0.06], [0.15, 0.18], [0.175, 0.32], [0.19, 0.41], [0.16, 0.47], [0.07, 0.52], [0.05, 0.53], [0, 0.53]].map(([a, b]) => new THREE.Vector2(a, b));
  const body = new THREE.Mesh(new THREE.LatheGeometry(prof, 28), shirtM); body.scale.z = 0.72; body.castShadow = true; torso.add(body);
  // waistcoat / jacket front panel
  const vest = new THREE.Mesh(new THREE.LatheGeometry(prof.slice(0, 7).map((v) => new THREE.Vector2(v.x * 1.04, v.y)), 28, -Math.PI * 0.62, Math.PI * 1.24), darkM); vest.scale.z = 0.74; vest.rotation.y = Math.PI; torso.add(vest);
  for (let i = 0; i < 3; i++) { const b = new THREE.Mesh(new THREE.SphereGeometry(0.009, 8, 6), accentM); b.position.set(0, 0.12 + i * 0.08, -0.128); torso.add(b); }
  const belt = new THREE.Mesh(new THREE.TorusGeometry(0.152, 0.012, 6, 28), accentM); belt.rotation.x = Math.PI / 2; belt.scale.y = 0.72; belt.position.y = 0.03; torso.add(belt);
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.05, 0.09, 12), skinM); neck.position.y = 0.56; torso.add(neck);
  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.058, 0.014, 6, 18), shirtM); collar.rotation.x = Math.PI / 2; collar.position.y = 0.53; torso.add(collar);
  const head = new THREE.Group(); head.position.y = 0.7; torso.add(head);
  const skull = new THREE.Mesh(new THREE.SphereGeometry(0.1, 24, 18), skinM); skull.scale.set(0.9, 1.12, 0.98); skull.castShadow = true; head.add(skull);
  const jaw = new THREE.Mesh(new THREE.SphereGeometry(0.075, 18, 12), skinM); jaw.position.set(0, -0.045, -0.02); jaw.scale.set(0.95, 0.8, 1); head.add(jaw);
  for (const s of [-1, 1]) { const ear = new THREE.Mesh(new THREE.SphereGeometry(0.022, 10, 8), skinM); ear.scale.set(0.5, 1, 0.8); ear.position.set(s * 0.09, 0, 0.005); head.add(ear); }
  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.014, 0.04, 8), skinM); nose.rotation.x = -Math.PI / 2 + 0.3; nose.position.set(0, -0.005, -0.1); head.add(nose);
  const eyeW = new THREE.MeshStandardMaterial({ color: '#f4efe8', roughness: 0.3 }); const eyeD = new THREE.MeshBasicMaterial({ color: '#1a120c' });
  for (const s of [-1, 1]) {
    const ew = new THREE.Mesh(new THREE.SphereGeometry(0.015, 10, 8), eyeW); ew.scale.set(1.2, 0.8, 0.6); ew.position.set(s * 0.035, 0.022, -0.088); head.add(ew);
    const ed = new THREE.Mesh(new THREE.SphereGeometry(0.008, 8, 6), eyeD); ed.position.set(s * 0.035, 0.022, -0.097); head.add(ed);
    const brow = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.007, 0.01), hairM); brow.position.set(s * 0.036, 0.045, -0.093); brow.rotation.z = s * -0.12; head.add(brow);
  }
  const mouth = new THREE.Mesh(new THREE.TorusGeometry(0.016, 0.004, 4, 12, Math.PI), new THREE.MeshBasicMaterial({ color: '#7a3b30' })); mouth.rotation.z = Math.PI; mouth.position.set(0, -0.04, -0.092); head.add(mouth);
  const cap = new THREE.Mesh(new THREE.SphereGeometry(0.106, 24, 14, 0, Math.PI * 2, 0, Math.PI * (longHair ? 0.6 : 0.5)), hairM); cap.scale.set(0.95, 1.12, 1.02); cap.position.y = 0.012; cap.rotation.x = -0.32; head.add(cap);
  if (longHair) {
    const back = new THREE.Mesh(new THREE.CapsuleGeometry(0.085, 0.14, 4, 12), hairM); back.position.set(0, -0.06, 0.05); back.scale.set(1.05, 1, 0.6); head.add(back);
    const bun = new THREE.Mesh(new THREE.SphereGeometry(0.045, 12, 10), hairM); bun.position.set(0, 0.06, 0.1); head.add(bun);
  } else {
    const fringe = new THREE.Mesh(new THREE.SphereGeometry(0.1, 18, 10, 0, Math.PI * 2, 0, Math.PI * 0.32), hairM); fringe.position.set(0, 0.03, -0.01); fringe.rotation.x = 0.35; fringe.scale.set(0.98, 1, 1.05); head.add(fringe);
  }
  const arms = [];
  for (const side of [-1, 1]) {
    const sh = new THREE.Group(); sh.position.set(side * 0.19, 0.43, 0); torso.add(sh);
    const pad = new THREE.Mesh(new THREE.SphereGeometry(0.06, 12, 10), darkM); pad.scale.set(1, 0.8, 1); sh.add(pad);
    const upper = new THREE.Mesh(new THREE.CapsuleGeometry(0.048, 0.2, 4, 12), shirtM); upper.position.y = -0.13; sh.add(upper);
    const elbow = new THREE.Group(); elbow.position.y = -0.25; sh.add(elbow);
    const fore = new THREE.Mesh(new THREE.CapsuleGeometry(0.042, 0.18, 4, 12), shirtM); fore.position.y = -0.11; elbow.add(fore);
    const cuff = new THREE.Mesh(new THREE.TorusGeometry(0.042, 0.008, 6, 14), accentM); cuff.rotation.x = Math.PI / 2; cuff.position.y = -0.2; elbow.add(cuff);
    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.04, 12, 10), skinM); hand.scale.set(0.9, 1.1, 0.7); hand.position.y = -0.245; elbow.add(hand);
    sh.rotation.x = -0.55; elbow.rotation.x = -0.95;
    arms.push({ sh, elbow });
  }
  g.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  g.userData = { torso, head, arms, act: 'idle', actT: 0, lean: 0, phase: Math.random() * 6, shirtM };
  return g;
}
