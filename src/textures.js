// Procedural canvas textures: board, marble, wood, felt, wallpaper, dice faces, glow.
import * as THREE from 'three';
import * as E from './engine.js';

export const BOARD_COLORS = { red: '#c8323a', green: '#1d9a55', yellow: '#e8a90c', blue: '#2b6fd1' };
export const TOKEN_COLORS = { red: '#e0393f', green: '#22b062', yellow: '#f5bb12', blue: '#2f7fe6' };

function canvas(w, h = w) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
function tex(c, { repeat = 1, srgb = true, aniso = 8 } = {}) {
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = aniso;
  if (repeat !== 1) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(repeat, repeat); }
  return t;
}
function rnd(seed) { let a = seed; return () => ((a = (a * 16807) % 2147483647) / 2147483647); }

function star(ctx, x, y, r, n = 5) {
  ctx.beginPath();
  for (let i = 0; i < n * 2; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / n; const rr = i % 2 ? r * 0.45 : r;
    ctx.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
  }
  ctx.closePath();
}
function rrect(ctx, x, y, w, h, r) {
  ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}

export function boardTexture(size = 1536) {
  const c = canvas(size); const g = c.getContext('2d'); const S = size / 15;
  // ivory parchment
  const bg = g.createRadialGradient(size / 2, size / 2, size * 0.1, size / 2, size / 2, size * 0.75);
  bg.addColorStop(0, '#fbf5e6'); bg.addColorStop(1, '#efe3c8');
  g.fillStyle = bg; g.fillRect(0, 0, size, size);
  const shade = (hex, k) => { const n = parseInt(hex.slice(1), 16); const f = (v) => Math.max(0, Math.min(255, Math.round(v * k))); return `rgb(${f(n >> 16)},${f((n >> 8) & 255)},${f(n & 255)})`; };
  const bases = { red: [0, 0], green: [9, 0], yellow: [9, 9], blue: [0, 9] };
  for (const col of E.COLORS) {
    const [bx, by] = bases[col]; const x = bx * S; const y = by * S; const hex = BOARD_COLORS[col];
    const gr = g.createLinearGradient(x, y, x + 6 * S, y + 6 * S); gr.addColorStop(0, shade(hex, 1.12)); gr.addColorStop(1, shade(hex, 0.82));
    g.fillStyle = gr; g.fillRect(x, y, 6 * S, 6 * S);
    // inner ivory court
    g.fillStyle = '#fbf5e6'; rrect(g, x + S * 0.75, y + S * 0.75, S * 4.5, S * 4.5, S * 0.5); g.fill();
    g.strokeStyle = 'rgba(120,85,30,0.55)'; g.lineWidth = S * 0.06; g.stroke();
    // token wells
    for (const [sx, sy] of E.BASE_SPOTS[col]) {
      const cx = sx * S; const cy = sy * S;
      g.fillStyle = shade(hex, 0.9); g.beginPath(); g.arc(cx, cy, S * 0.62, 0, 7); g.fill();
      g.fillStyle = 'rgba(0,0,0,0.18)'; g.beginPath(); g.arc(cx, cy + S * 0.05, S * 0.5, 0, 7); g.fill();
      g.fillStyle = shade(hex, 1.05); g.beginPath(); g.arc(cx, cy, S * 0.46, 0, 7); g.fill();
    }
  }
  // track cells
  const cell = (cx, cy, fill) => { g.fillStyle = fill; g.fillRect(cx * S, cy * S, S, S); };
  E.TRACK.forEach(([x, y]) => cell(x, y, '#fbf6ea'));
  for (const col of E.COLORS) {
    E.HOME_COL[col].forEach(([x, y]) => cell(x, y, BOARD_COLORS[col]));
    const [sx, sy] = E.TRACK[E.START[col]]; cell(sx, sy, BOARD_COLORS[col]);
  }
  // grid lines
  g.strokeStyle = 'rgba(90,60,20,0.55)'; g.lineWidth = S * 0.035;
  const all = E.TRACK.concat(...Object.values(E.HOME_COL));
  for (const [x, y] of all) g.strokeRect(x * S, y * S, S, S);
  // safe stars + start arrows
  for (const ci of E.SAFE_CELLS) {
    const [x, y] = E.TRACK[ci]; const isStart = Object.values(E.START).includes(ci);
    star(g, (x + 0.5) * S, (y + 0.5) * S, S * 0.32);
    g.fillStyle = isStart ? 'rgba(255,255,255,0.85)' : 'rgba(150,110,40,0.5)'; g.fill();
    g.strokeStyle = isStart ? 'rgba(255,255,255,0.0)' : 'rgba(110,75,20,0.6)'; g.lineWidth = S * 0.03; g.stroke();
  }
  // centre: four triangles
  const cx = 7.5 * S; const cy = 7.5 * S;
  const tri = { red: [[6, 6], [6, 9]], green: [[6, 6], [9, 6]], yellow: [[9, 6], [9, 9]], blue: [[6, 9], [9, 9]] };
  for (const col of E.COLORS) {
    const [[ax, ay], [bx, by]] = tri[col];
    const gr = g.createLinearGradient(ax * S, ay * S, cx, cy); gr.addColorStop(0, shade(BOARD_COLORS[col], 1.08)); gr.addColorStop(1, shade(BOARD_COLORS[col], 0.78));
    g.fillStyle = gr; g.beginPath(); g.moveTo(ax * S, ay * S); g.lineTo(bx * S, by * S); g.lineTo(cx, cy); g.closePath(); g.fill();
    g.strokeStyle = 'rgba(90,60,20,0.5)'; g.lineWidth = S * 0.035; g.stroke();
  }
  // gold medallion
  g.fillStyle = '#d4a73c'; g.beginPath(); g.arc(cx, cy, S * 0.62, 0, 7); g.fill();
  g.fillStyle = '#f3d27a'; g.beginPath(); g.arc(cx, cy, S * 0.5, 0, 7); g.fill();
  g.fillStyle = '#b8862a'; star(g, cx, cy, S * 0.36, 8); g.fill();
  // outer frame line
  g.strokeStyle = 'rgba(90,60,20,0.8)'; g.lineWidth = S * 0.08; g.strokeRect(S * 0.04, S * 0.04, size - S * 0.08, size - S * 0.08);
  return tex(c);
}

export function marbleTexture(size = 1024) {
  const c = canvas(size); const g = c.getContext('2d'); const r = rnd(7);
  const T = size / 2;
  for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) {
    const dark = (i + j) % 2 === 1;
    g.fillStyle = dark ? '#3b2618' : '#e6d9c2'; g.fillRect(i * T, j * T, T, T);
    g.save(); g.beginPath(); g.rect(i * T, j * T, T, T); g.clip();
    for (let k = 0; k < 18; k++) {
      g.strokeStyle = dark ? `rgba(200,210,200,${0.05 + r() * 0.12})` : `rgba(120,110,95,${0.05 + r() * 0.16})`;
      g.lineWidth = 0.6 + r() * 2.2; g.beginPath();
      let x = i * T + r() * T; let y = j * T + r() * T; g.moveTo(x, y);
      for (let s = 0; s < 6; s++) { x += (r() - 0.3) * T * 0.4; y += (r() - 0.5) * T * 0.4; g.lineTo(x, y); }
      g.stroke();
    }
    g.restore();
    g.strokeStyle = '#b08a3e'; g.lineWidth = 6; g.strokeRect(i * T + 3, j * T + 3, T - 6, T - 6);
  }
  return tex(c, { repeat: 20 });
}

export function woodTexture(size = 512, base = '#5a321a') {
  const c = canvas(size); const g = c.getContext('2d'); const r = rnd(11);
  g.fillStyle = base; g.fillRect(0, 0, size, size);
  for (let i = 0; i < 140; i++) {
    const y = r() * size; g.strokeStyle = `rgba(${r() < 0.5 ? '20,8,2' : '140,80,40'},${0.06 + r() * 0.12})`;
    g.lineWidth = 1 + r() * 3; g.beginPath(); g.moveTo(0, y);
    for (let x = 0; x <= size; x += 32) g.lineTo(x, y + Math.sin(x * 0.02 + i) * 4 * r());
    g.stroke();
  }
  return tex(c, { repeat: 1 });
}

export function feltTexture(hex) {
  const c = canvas(256); const g = c.getContext('2d'); const r = rnd(3);
  g.fillStyle = hex; g.fillRect(0, 0, 256, 256);
  const img = g.getImageData(0, 0, 256, 256);
  for (let i = 0; i < img.data.length; i += 4) { const n = (r() - 0.5) * 22; img.data[i] += n; img.data[i + 1] += n; img.data[i + 2] += n; }
  g.putImageData(img, 0, 0);
  return tex(c, { repeat: 4 });
}

export function wallTexture() {
  const c = canvas(512); const g = c.getContext('2d');
  g.fillStyle = '#4a0f1c'; g.fillRect(0, 0, 512, 512);
  g.fillStyle = 'rgba(214,167,80,0.16)';
  for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) {
    const cx = x * 128 + (y % 2 ? 64 : 0) + 32; const cy = y * 128 + 64;
    g.beginPath(); g.ellipse(cx, cy, 22, 40, 0, 0, 7); g.fill();
    g.beginPath(); g.ellipse(cx, cy, 40, 14, 0, 0, 7); g.fill();
  }
  return tex(c, { repeat: 1 });
}

export function carpetTexture() {
  const c = canvas(256, 1024); const g = c.getContext('2d');
  g.fillStyle = '#7a1022'; g.fillRect(0, 0, 256, 1024);
  g.strokeStyle = '#d4a73c'; g.lineWidth = 10; g.strokeRect(14, -10, 228, 1044);
  g.lineWidth = 3; g.strokeRect(30, -10, 196, 1044);
  g.fillStyle = 'rgba(212,167,60,0.35)';
  for (let y = 60; y < 1024; y += 128) { g.beginPath(); g.moveTo(128, y - 40); g.lineTo(168, y); g.lineTo(128, y + 40); g.lineTo(88, y); g.closePath(); g.fill(); }
  const t = tex(c); t.wrapT = THREE.RepeatWrapping; return t;
}

export function windowTexture() {
  const c = canvas(256, 512); const g = c.getContext('2d');
  const gr = g.createLinearGradient(0, 0, 0, 512); gr.addColorStop(0, '#0c1b3d'); gr.addColorStop(1, '#2a3f6e');
  g.fillStyle = gr; g.beginPath(); g.moveTo(0, 512); g.lineTo(0, 128); g.arc(128, 128, 128, Math.PI, 0); g.lineTo(256, 512); g.closePath(); g.fill();
  g.fillStyle = 'rgba(255,255,255,0.8)'; const r = rnd(5);
  for (let i = 0; i < 30; i++) { g.globalAlpha = 0.3 + r() * 0.7; g.fillRect(r() * 256, 60 + r() * 300, 2, 2); }
  g.globalAlpha = 1; g.fillStyle = '#f6efd2'; g.beginPath(); g.arc(180, 150, 22, 0, 7); g.fill();
  g.strokeStyle = '#c9a046'; g.lineWidth = 8;
  g.beginPath(); g.moveTo(128, 0); g.lineTo(128, 512); g.moveTo(0, 300); g.lineTo(256, 300); g.stroke();
  g.lineWidth = 14; g.beginPath(); g.moveTo(4, 512); g.lineTo(4, 128); g.arc(128, 128, 124, Math.PI, 0); g.lineTo(252, 512); g.stroke();
  return tex(c);
}

export function glowTexture() {
  const c = canvas(128); const g = c.getContext('2d');
  const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  gr.addColorStop(0, 'rgba(255,240,200,1)'); gr.addColorStop(0.25, 'rgba(255,200,120,0.6)'); gr.addColorStop(1, 'rgba(255,160,60,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
  return tex(c);
}

const PIPS = { 1: [[0.5, 0.5]], 2: [[0.27, 0.27], [0.73, 0.73]], 3: [[0.27, 0.27], [0.5, 0.5], [0.73, 0.73]],
  4: [[0.27, 0.27], [0.73, 0.27], [0.27, 0.73], [0.73, 0.73]], 5: [[0.27, 0.27], [0.73, 0.27], [0.5, 0.5], [0.27, 0.73], [0.73, 0.73]],
  6: [[0.27, 0.25], [0.73, 0.25], [0.27, 0.5], [0.73, 0.5], [0.27, 0.75], [0.73, 0.75]] };
export function diceFace(value, body, pip, accent) {
  const c = canvas(256); const g = c.getContext('2d');
  g.fillStyle = body; g.fillRect(0, 0, 256, 256);
  const vg = g.createRadialGradient(128, 128, 60, 128, 128, 190); vg.addColorStop(0, 'rgba(255,255,255,0.08)'); vg.addColorStop(1, 'rgba(0,0,0,0.18)');
  g.fillStyle = vg; g.fillRect(0, 0, 256, 256);
  for (const [x, y] of PIPS[value]) {
    const r = value === 1 ? 30 : 23;
    g.fillStyle = 'rgba(0,0,0,0.25)'; g.beginPath(); g.arc(x * 256 + 2, y * 256 + 3, r, 0, 7); g.fill();
    g.fillStyle = value === 1 && accent ? accent : pip; g.beginPath(); g.arc(x * 256, y * 256, r, 0, 7); g.fill();
  }
  return tex(c, { aniso: 4 });
}

export function ringTexture() {
  const c = canvas(128); const g = c.getContext('2d');
  const gr = g.createRadialGradient(64, 64, 30, 64, 64, 62);
  gr.addColorStop(0, 'rgba(255,215,110,0)'); gr.addColorStop(0.55, 'rgba(255,215,110,0.95)'); gr.addColorStop(0.75, 'rgba(255,240,190,0.7)'); gr.addColorStop(1, 'rgba(255,215,110,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
  return tex(c);
}
