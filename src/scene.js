// Ludo Royale — 3D hall, tables, board, tokens, dice and avatars (Three.js).
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import * as E from './engine.js';
import * as TX from './textures.js';
import { simulateThrow, FACE_VALUES } from './dice.js';

export const C = 0.045; // one board cell (m)
const HALF = 7.5 * C; // board half size
const TABLE_TOP = 0.76;
const BOARD_Y = TABLE_TOP + 0.017; // board playing surface
const DIE = 0.042;
const TOKEN_H = 0.05;

export const TABLES = [
  { id: 'classic', mode: 'classic', title: 'Classic Ludo', sub: 'Four tokens. The real rules.', pos: [0, 0] },
  { id: 'quick', mode: 'quick', title: 'Quick Ludo', sub: 'Two tokens. Five-minute games.', pos: [-3.7, -1.5] },
  { id: 'power', mode: 'classic', power: true, title: 'Power Ludo', sub: 'Power cards hidden on the board.', pos: [3.7, -1.5] },
  { id: 'team', mode: 'team', title: 'Team 2v2', sub: 'Partners sit opposite.', pos: [-2.1, -4.7] },
  { id: 'pass', mode: 'classic', pass: true, title: 'Pass & Play', sub: 'Friends on one device.', pos: [2.1, -4.7] },
];

export const SKINS = {
  dice: {
    ivory: { name: 'Ivory', body: '#f6efdf', pip: '#1c1814', accent: '#b3122b', metal: 0, rough: 0.32, price: 0 },
    ebony: { name: 'Ebony', body: '#1f1b18', pip: '#f1e5c8', accent: '#d4a73c', metal: 0, rough: 0.28, price: 300 },
    ruby: { name: 'Ruby', body: '#9e1027', pip: '#fff4e0', accent: '#ffd36b', metal: 0.1, rough: 0.2, price: 450 },
    jade: { name: 'Jade', body: '#2f8a68', pip: '#f6f1e3', accent: '#ffd36b', metal: 0.05, rough: 0.22, price: 450 },
    gold: { name: 'Royal Gold', body: '#d6a338', pip: '#3a2400', accent: '#7a0f1f', metal: 0.75, rough: 0.28, price: 800 },
  },
  felt: {
    emerald: { name: 'Emerald', hex: '#0f5a3c', price: 0 },
    royal: { name: 'Royal Blue', hex: '#1b3c86', price: 250 },
    burgundy: { name: 'Burgundy', hex: '#6a1426', price: 250 },
    midnight: { name: 'Midnight', hex: '#191d2b', price: 400 },
  },
  tokens: {
    pawn: { name: 'Classic Pawn', price: 0 },
    crown: { name: 'Crown', price: 500 },
    gem: { name: 'Gem', price: 900 },
  },
};

const ease = { inOut: (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2), out: (t) => 1 - Math.pow(1 - t, 3), lin: (t) => t };

export class Stage {
  constructor(canvas, opts = {}) {
    this.canvas = canvas;
    this.opts = opts;
    this.tweens = [];
    this.speed = 1;
    this.listeners = {};
    this.quality = opts.quality || 'medium';
    this.mode = 'hall';
    this.tokens = {}; // key "pi:ti" -> {group, pawn, ring, shield, pi, ti}
    this.avatars = {};
    this.movable = new Set();
    this.orbMeshes = [];
    this.particles = [];
    this.insets = { top: 0, bottom: 0, left: 0, right: 0 };
    this.viewKind = 'seat';
    this.frameTimes = [];
    this.lastT = performance.now();
    this.time = 0;
    this.initRenderer();
    this.buildHall();
    this.bindInput();
    this.resize();
    this.overview(true);
    this.loop = this.loop.bind(this);
    requestAnimationFrame(this.loop);
  }

  on(name, fn) { (this.listeners[name] ||= []).push(fn); }
  emit(name, ...a) { (this.listeners[name] || []).forEach((f) => { try { f(...a); } catch (e) { console.error(e); } }); }

  // ---------------- renderer & quality ----------------
  initRenderer() {
    const r = new THREE.WebGLRenderer({ canvas: this.canvas, antialias: true, powerPreference: 'high-performance', alpha: false });
    r.outputColorSpace = THREE.SRGBColorSpace;
    r.toneMapping = THREE.ACESFilmicToneMapping;
    r.toneMappingExposure = 1.05;
    r.shadowMap.enabled = true;
    r.shadowMap.type = THREE.PCFShadowMap;
    this.renderer = r;
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#120b08');
    this.scene.fog = new THREE.Fog('#120b08', 11, 24);
    const pm = new THREE.PMREMGenerator(r);
    this.scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environmentIntensity = 0.32;
    pm.dispose();
    this.camera = new THREE.PerspectiveCamera(45, 1, 0.02, 60);
    this.camTarget = new THREE.Vector3();
    this.raycaster = new THREE.Raycaster();
    this.applyQuality(this.quality);
  }

  applyQuality(q) {
    this.quality = q;
    const dpr = window.devicePixelRatio || 1;
    this.renderer.setPixelRatio(Math.min(dpr, q === 'high' ? 2 : q === 'medium' ? 1.5 : 1));
    this.renderer.shadowMap.enabled = q !== 'low';
    if (this.spot) {
      const sz = q === 'high' ? 2048 : 1024;
      if (this.spot.shadow.mapSize.x !== sz) { this.spot.shadow.mapSize.set(sz, sz); this.spot.shadow.map?.dispose(); this.spot.shadow.map = null; }
    }
    this.scene.traverse((o) => { if (o.material) { const m = Array.isArray(o.material) ? o.material : [o.material]; m.forEach((x) => (x.needsUpdate = true)); } });
    this.resize();
  }

  resize() {
    const w = this.canvas.clientWidth || window.innerWidth; const h = this.canvas.clientHeight || window.innerHeight;
    this.W = w; this.H = h;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    if (this.mode === 'game' && !this.camTween) this.seatView(this.viewKind, true);
    else if (this.mode === 'hall' && !this.camTween) this.overview(true);
  }

  // ---------------- materials ----------------
  mats() {
    if (this._m) return this._m;
    const wood = TX.woodTexture(512, '#4a2814');
    const woodLight = TX.woodTexture(512, '#6b3d1f');
    this._m = {
      wood: new THREE.MeshStandardMaterial({ map: wood, roughness: 0.42, metalness: 0.05 }),
      woodLight: new THREE.MeshStandardMaterial({ map: woodLight, roughness: 0.45 }),
      gold: new THREE.MeshStandardMaterial({ color: '#d2a24a', metalness: 0.9, roughness: 0.28 }),
      velvet: new THREE.MeshStandardMaterial({ color: '#7d1428', roughness: 0.85 }),
      board: new THREE.MeshStandardMaterial({ map: TX.boardTexture(this.quality === 'low' ? 1024 : 1536), roughness: 0.55 }),
      glow: TX.glowTexture(),
      ring: TX.ringTexture(),
    };
    return this._m;
  }

  // ---------------- hall ----------------
  buildHall() {
    const S = this.scene; const M = this.mats();
    const hall = new THREE.Group(); S.add(hall); this.hall = hall;
    // floor
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(22, 22), new THREE.MeshStandardMaterial({ map: TX.marbleTexture(), roughness: 0.18, metalness: 0.0 }));
    floor.rotation.x = -Math.PI / 2; floor.position.z = -2; floor.receiveShadow = true; hall.add(floor);
    const carpet = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 9), new THREE.MeshStandardMaterial({ map: TX.carpetTexture(), roughness: 0.95 }));
    carpet.rotation.x = -Math.PI / 2; carpet.position.set(0, 0.004, 5.4); carpet.receiveShadow = true; hall.add(carpet);
    // walls
    const wallMat = new THREE.MeshStandardMaterial({ map: TX.wallTexture(), roughness: 0.9 });
    wallMat.map.wrapS = wallMat.map.wrapT = THREE.RepeatWrapping; wallMat.map.repeat.set(8, 2.5);
    const winTex = TX.windowTexture();
    const mkWall = (w, x, z, ry) => {
      const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = ry; hall.add(g);
      const wall = new THREE.Mesh(new THREE.PlaneGeometry(w, 6.5), wallMat); wall.position.y = 3.25; g.add(wall);
      const wain = new THREE.Mesh(new THREE.BoxGeometry(w, 1.3, 0.08), M.wood); wain.position.set(0, 0.65, 0.04); g.add(wain);
      const rail = new THREE.Mesh(new THREE.BoxGeometry(w, 0.06, 0.12), M.gold); rail.position.set(0, 1.32, 0.06); g.add(rail);
      const crown = new THREE.Mesh(new THREE.BoxGeometry(w, 0.25, 0.2), M.wood); crown.position.set(0, 6.3, 0.1); g.add(crown);
      const n = Math.floor(w / 3.2);
      for (let i = 0; i < n; i++) {
        const px = -w / 2 + (i + 0.5) * (w / n);
        const col = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.19, 6.2, 16), M.woodLight); col.position.set(px - w / n / 2 + 0.01, 3.1, 0.18);
        if (i > 0) g.add(col);
        const cap = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.18, 0.4), M.gold); cap.position.set(px - w / n / 2, 6.05, 0.2); if (i > 0) g.add(cap);
        const win = new THREE.Mesh(new THREE.PlaneGeometry(1.3, 2.6), new THREE.MeshBasicMaterial({ map: winTex, transparent: true })); win.position.set(px, 3.2, 0.03); g.add(win);
      }
    };
    mkWall(22, 0, -13, 0); mkWall(22, -11, -2, Math.PI / 2); mkWall(22, 11, -2, -Math.PI / 2); mkWall(22, 0, 9, Math.PI);
    const ceil = new THREE.Mesh(new THREE.PlaneGeometry(22, 22), new THREE.MeshStandardMaterial({ color: '#1d120b', roughness: 0.9 }));
    ceil.rotation.x = Math.PI / 2; ceil.position.set(0, 6.5, -2); hall.add(ceil);
    // lights
    S.add(new THREE.HemisphereLight('#ffe2b8', '#2a1408', 0.55));
    this.chandeliers = [];
    for (const [x, z, main] of [[0, -0.2, 1], [-3.7, -2, 0], [3.7, -2, 0], [0, -5.2, 0], [0, 4.2, 0]]) this.makeChandelier(x, z, !!main);
    const spot = new THREE.SpotLight('#fff1d6', 26, 9, 0.42, 0.55, 1.4);
    spot.position.set(0.55, 3.2, 0.9); spot.castShadow = true;
    spot.shadow.mapSize.set(this.quality === 'high' ? 2048 : 1024, this.quality === 'high' ? 2048 : 1024);
    spot.shadow.bias = -0.00015; spot.shadow.normalBias = 0.01; spot.shadow.camera.near = 1; spot.shadow.camera.far = 6;
    S.add(spot); S.add(spot.target); this.spot = spot;
    // tables
    this.tables = {};
    for (const t of TABLES) this.makeTable(t);
    // potted palms by the walls
    for (const [x, z] of [[-9.5, 6.5], [9.5, 6.5], [-9.5, -11], [9.5, -11]]) this.makePlant(x, z);
  }

  makeChandelier(x, z, main) {
    const M = this.mats(); const g = new THREE.Group(); g.position.set(x, 4.6, z); this.hall.add(g);
    const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 1.9, 8), M.gold); rod.position.y = 0.95; g.add(rod);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.62, 0.03, 10, 40), M.gold); ring.rotation.x = Math.PI / 2; g.add(ring);
    const ring2 = new THREE.Mesh(new THREE.TorusGeometry(0.34, 0.025, 10, 32), M.gold); ring2.rotation.x = Math.PI / 2; ring2.position.y = 0.32; g.add(ring2);
    const crystal = new THREE.MeshStandardMaterial({ color: '#fff8ea', metalness: 0.1, roughness: 0.02, transparent: true, opacity: 0.85 });
    const flameMat = new THREE.SpriteMaterial({ map: M.glow, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true });
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2;
      const cx = Math.cos(a) * 0.62; const cz = Math.sin(a) * 0.62;
      const candle = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.12, 8), new THREE.MeshStandardMaterial({ color: '#f5ecd8', emissive: '#4a3010' }));
      candle.position.set(cx, 0.08, cz); g.add(candle);
      const fl = new THREE.Sprite(flameMat); fl.scale.set(0.18, 0.18, 1); fl.position.set(cx, 0.18, cz); g.add(fl);
      const drop = new THREE.Mesh(new THREE.OctahedronGeometry(0.035), crystal); drop.position.set(cx, -0.12, cz); drop.scale.y = 1.8; g.add(drop);
    }
    const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: M.glow, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0.45 }));
    halo.scale.set(2.4, 2.4, 1); halo.position.y = 0.1; g.add(halo);
    const light = new THREE.PointLight('#ffd49a', main ? 9 : 6, 9, 1.3); light.position.y = -0.1; g.add(light);
    this.chandeliers.push({ g, light, base: light.intensity, phase: Math.random() * 10 });
  }

  makePlant(x, z) {
    const g = new THREE.Group(); g.position.set(x, 0, z); this.hall.add(g);
    const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.24, 0.6, 20), this.mats().gold); pot.position.y = 0.3; g.add(pot);
    const leaf = new THREE.MeshStandardMaterial({ color: '#1f4a2a', roughness: 0.7, side: THREE.DoubleSide });
    for (let i = 0; i < 9; i++) {
      const l = new THREE.Mesh(new THREE.ConeGeometry(0.12, 1.3, 5), leaf);
      const a = (i / 9) * Math.PI * 2; l.position.set(Math.cos(a) * 0.25, 1.15, Math.sin(a) * 0.25);
      l.rotation.set(Math.sin(a) * 0.7, 0, -Math.cos(a) * 0.7); g.add(l);
    }
  }

  feltMaterial(id) {
    this._felt ||= {};
    if (!this._felt[id]) this._felt[id] = new THREE.MeshStandardMaterial({ map: TX.feltTexture((SKINS.felt[id] || SKINS.felt.emerald).hex), roughness: 0.95 });
    return this._felt[id];
  }

  makeTable(t) {
    const M = this.mats();
    const root = new THREE.Group(); root.position.set(t.pos[0], 0, t.pos[1]); this.hall.add(root);
    const shape = new THREE.Shape(); const w = 0.62; const r = 0.12;
    shape.moveTo(-w + r, -w); shape.lineTo(w - r, -w); shape.quadraticCurveTo(w, -w, w, -w + r); shape.lineTo(w, w - r);
    shape.quadraticCurveTo(w, w, w - r, w); shape.lineTo(-w + r, w); shape.quadraticCurveTo(-w, w, -w, w - r); shape.lineTo(-w, -w + r); shape.quadraticCurveTo(-w, -w, -w + r, -w);
    const topGeo = new THREE.ExtrudeGeometry(shape, { depth: 0.05, bevelEnabled: true, bevelThickness: 0.012, bevelSize: 0.012, bevelSegments: 3, curveSegments: 8 });
    const top = new THREE.Mesh(topGeo, M.wood); top.rotation.x = -Math.PI / 2; top.position.y = TABLE_TOP - 0.062; top.castShadow = true; top.receiveShadow = true; root.add(top);
    const felt = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 1.1), this.feltMaterial('emerald')); felt.rotation.x = -Math.PI / 2; felt.position.y = TABLE_TOP + 0.001; felt.receiveShadow = true; root.add(felt);
    const trimGeo = new THREE.TorusGeometry(1, 0.006, 6, 4); // replaced by 4 gold strips below
    trimGeo.dispose();
    for (const [x, z, sx, sz] of [[0, 0.556, 1.12, 0.012], [0, -0.556, 1.12, 0.012], [0.556, 0, 0.012, 1.12], [-0.556, 0, 0.012, 1.12]]) {
      const s = new THREE.Mesh(new THREE.BoxGeometry(sx, 0.004, sz), M.gold); s.position.set(x, TABLE_TOP + 0.002, z); root.add(s);
    }
    const apron = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.12, 1.1), M.wood); apron.position.y = TABLE_TOP - 0.13; root.add(apron);
    const legPts = [[0.0, 0], [0.05, 0], [0.04, 0.06], [0.03, 0.2], [0.045, 0.35], [0.028, 0.5], [0.04, 0.6], [0.04, 0.64], [0.0, 0.64]].map(([a, b]) => new THREE.Vector2(a, b));
    const legGeo = new THREE.LatheGeometry(legPts, 14);
    for (const [x, z] of [[0.48, 0.48], [-0.48, 0.48], [0.48, -0.48], [-0.48, -0.48]]) { const l = new THREE.Mesh(legGeo, M.wood); l.position.set(x, 0, z); l.castShadow = true; root.add(l); }
    // board
    const board = new THREE.Group(); board.position.y = BOARD_Y; root.add(board);
    const frame = new THREE.Mesh(new RoundedBoxGeometry(HALF * 2 + 0.05, 0.016, HALF * 2 + 0.05, 3, 0.006), M.wood);
    frame.position.y = -0.009; frame.castShadow = true; frame.receiveShadow = true; board.add(frame);
    const inlay = new THREE.Mesh(new THREE.BoxGeometry(HALF * 2 + 0.014, 0.001, HALF * 2 + 0.014), M.gold); inlay.position.y = -0.0006; board.add(inlay);
    const face = new THREE.Mesh(new THREE.PlaneGeometry(HALF * 2, HALF * 2), M.board); face.rotation.x = -Math.PI / 2; face.position.y = 0.0004; face.receiveShadow = true; board.add(face);
    const pieces = new THREE.Group(); board.add(pieces);
    // chairs: south, west, north, east
    const chairs = [];
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 2; const c = this.makeChair();
      c.position.set(Math.sin(a) * 0.98, 0, Math.cos(a) * 0.98); c.rotation.y = a; root.add(c); chairs.push(c);
    }
    const hit = new THREE.Mesh(new THREE.BoxGeometry(1.5, 1.4, 1.5), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false, colorWrite: false }));
    hit.position.y = 0.7; hit.userData.tableId = t.id; root.add(hit);
    const entry = { def: t, root, board, pieces, felt, chairs, hit, npcs: [] };
    this.tables[t.id] = entry;
    this.decorateTable(entry);
  }

  makeChair() {
    const M = this.mats(); const g = new THREE.Group();
    const seat = new THREE.Mesh(new RoundedBoxGeometry(0.46, 0.07, 0.44, 2, 0.02), M.velvet); seat.position.y = 0.47; seat.castShadow = true; g.add(seat);
    const frame = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.04, 0.46), M.wood); frame.position.y = 0.43; g.add(frame);
    const back = new THREE.Mesh(new RoundedBoxGeometry(0.46, 0.62, 0.05, 2, 0.02), M.wood); back.position.set(0, 0.8, 0.22); back.castShadow = true; g.add(back);
    const pad = new THREE.Mesh(new RoundedBoxGeometry(0.36, 0.42, 0.03, 2, 0.012), M.velvet); pad.position.set(0, 0.8, 0.195); g.add(pad);
    const knob = new THREE.Mesh(new THREE.SphereGeometry(0.025, 10, 8), M.gold);
    for (const x of [-0.21, 0.21]) { const k = knob.clone(); k.position.set(x, 1.13, 0.22); g.add(k); }
    const leg = new THREE.CylinderGeometry(0.018, 0.014, 0.43, 8);
    for (const [x, z] of [[0.2, 0.19], [-0.2, 0.19], [0.2, -0.19], [-0.2, -0.19]]) { const l = new THREE.Mesh(leg, M.wood); l.position.set(x, 0.215, z); g.add(l); }
    return g;
  }

  // Background life: guests and pieces at tables you are not sitting at.
  decorateTable(entry) {
    const seed = entry.def.id.length;
    const n = entry.def.id === 'classic' ? 0 : 2 + (seed % 2);
    const looks = [['#2b5d8a', '#8d5a3b'], ['#7b2a2a', '#e0b48c'], ['#3d6b3a', '#c68e62'], ['#5b3f7a', '#f0c9a0']];
    for (let i = 0; i < n; i++) {
      const seat = (i + seed) % 4;
      if (seat === 0 && entry.def.id !== 'team') continue;
      const [shirt, skin] = looks[(i + seed) % 4];
      const av = this.makeAvatar(shirt, skin, i % 2 === 0);
      this.seatAvatar(entry, av, seat); entry.npcs.push(av);
    }
    // a few decorative tokens on the board
    const cols = E.COLORS;
    for (let i = 0; i < 6; i++) {
      const col = cols[i % 4]; const p = (i * 9 + seed * 5) % 51;
      const tk = this.makeToken(col, 'pawn');
      const [gx, gy] = E.gridPos(col, p, 0); tk.position.set((gx - 7.5) * C, 0, (gy - 7.5) * C);
      entry.pieces.add(tk); tk.userData.decor = true;
    }
  }

  // ---------------- avatars ----------------
  makeAvatar(shirt, skin, longHair) {
    const g = new THREE.Group();
    const shirtM = new THREE.MeshStandardMaterial({ color: shirt, roughness: 0.75 });
    const skinM = new THREE.MeshStandardMaterial({ color: skin, roughness: 0.6 });
    const hairM = new THREE.MeshStandardMaterial({ color: '#1c130d', roughness: 0.7 });
    const torso = new THREE.Group(); torso.position.y = 0.52; g.add(torso);
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.19, 0.48, 18), shirtM); body.position.y = 0.24; body.castShadow = true; torso.add(body);
    const shoulders = new THREE.Mesh(new THREE.SphereGeometry(0.155, 16, 10), shirtM); shoulders.scale.set(1.25, 0.55, 0.85); shoulders.position.y = 0.47; torso.add(shoulders);
    const collar = new THREE.Mesh(new THREE.TorusGeometry(0.06, 0.012, 6, 16), this.mats().gold); collar.rotation.x = Math.PI / 2; collar.position.y = 0.52; torso.add(collar);
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.045, 0.08, 10), skinM); neck.position.y = 0.55; torso.add(neck);
    const head = new THREE.Group(); head.position.y = 0.68; torso.add(head);
    const skull = new THREE.Mesh(new THREE.SphereGeometry(0.105, 20, 16), skinM); skull.scale.set(0.95, 1.08, 1); skull.castShadow = true; head.add(skull);
    const hair = new THREE.Mesh(new THREE.SphereGeometry(0.112, 20, 12, 0, Math.PI * 2, 0, Math.PI * (longHair ? 0.62 : 0.48)), hairM); hair.position.y = 0.012; hair.rotation.x = -0.25; head.add(hair);
    if (longHair) { const back = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.12, 0.2, 14, 1, true, Math.PI * 0.6, Math.PI * 0.8), hairM); back.position.set(0, -0.06, 0); back.rotation.y = Math.PI; head.add(back); }
    const eyeM = new THREE.MeshBasicMaterial({ color: '#1a1410' });
    for (const x of [-0.035, 0.035]) { const e = new THREE.Mesh(new THREE.SphereGeometry(0.011, 8, 6), eyeM); e.position.set(x, 0.01, -0.097); head.add(e); }
    const arms = [];
    for (const side of [-1, 1]) {
      const sh = new THREE.Group(); sh.position.set(side * 0.19, 0.44, 0); torso.add(sh);
      const upper = new THREE.Mesh(new THREE.CapsuleGeometry(0.045, 0.2, 4, 10), shirtM); upper.position.y = -0.13; sh.add(upper);
      const elbow = new THREE.Group(); elbow.position.y = -0.25; sh.add(elbow);
      const fore = new THREE.Mesh(new THREE.CapsuleGeometry(0.04, 0.18, 4, 10), shirtM); fore.position.y = -0.11; elbow.add(fore);
      const hand = new THREE.Mesh(new THREE.SphereGeometry(0.042, 10, 8), skinM); hand.position.y = -0.23; elbow.add(hand);
      sh.rotation.x = -0.55; elbow.rotation.x = -0.95;
      arms.push({ sh, elbow });
    }
    g.userData = { torso, head, arms, act: 'idle', actT: 0, lean: 0, phase: Math.random() * 6, shirtM };
    return g;
  }

  seatAvatar(entry, av, seat) {
    const a = (seat * Math.PI) / 2;
    av.position.set(Math.sin(a) * 0.95, 0.0, Math.cos(a) * 0.95);
    av.rotation.y = a;
    entry.root.add(av);
  }

  avatarAct(pi, act) {
    const av = this.avatars[pi]; if (!av) return;
    av.userData.act = act; av.userData.actT = 0;
  }

  updateAvatar(av, dt, active) {
    const u = av.userData; u.actT += dt; const t = this.time + u.phase;
    u.lean += ((active ? 0.18 : 0) - u.lean) * Math.min(1, dt * 4);
    u.torso.rotation.x = -u.lean + Math.sin(t * 1.3) * 0.015;
    u.torso.position.y = 0.52 + Math.sin(t * 1.6) * 0.004;
    u.head.rotation.set(Math.sin(t * 0.7) * 0.06, Math.sin(t * 0.45) * 0.25, 0);
    const [L, R] = u.arms;
    let lx = -0.55; let rx = -0.55; let le = -0.95; let re = -0.95; let lz = 0; let rz = 0;
    if (u.act === 'throw' && u.actT < 0.7) { const k = Math.sin((u.actT / 0.7) * Math.PI); rx = -0.55 - k * 0.9; re = -0.95 + k * 0.8; }
    else if (u.act === 'cheer' && u.actT < 1.6) { const k = Math.min(1, u.actT * 5) * (u.actT > 1.3 ? (1.6 - u.actT) / 0.3 : 1); lx = -0.55 - k * 2.4; rx = lx; le = -0.95 + k * 0.7; re = le; lz = -k * 0.4; rz = k * 0.4; u.torso.position.y += Math.abs(Math.sin(u.actT * 12)) * 0.02 * k; }
    else if (u.act === 'sad' && u.actT < 1.8) { const k = Math.min(1, u.actT * 3) * (u.actT > 1.4 ? (1.8 - u.actT) / 0.4 : 1); u.head.rotation.x = k * 0.45; u.torso.rotation.x += k * 0.12; }
    else if (u.act === 'think') { u.head.rotation.z = 0.12; rx = -1.6; re = -1.9; }
    else if (u.act !== 'idle' && u.actT > 2) u.act = 'idle';
    const lerp = Math.min(1, dt * 10);
    L.sh.rotation.x += (lx - L.sh.rotation.x) * lerp; R.sh.rotation.x += (rx - R.sh.rotation.x) * lerp;
    L.elbow.rotation.x += (le - L.elbow.rotation.x) * lerp; R.elbow.rotation.x += (re - R.elbow.rotation.x) * lerp;
    L.sh.rotation.z += (lz - L.sh.rotation.z) * lerp; R.sh.rotation.z += (rz - R.sh.rotation.z) * lerp;
  }

  // ---------------- tokens ----------------
  tokenGeo(style) {
    this._tg ||= {};
    if (this._tg[style]) return this._tg[style];
    const pts = [[0, 0], [0.0165, 0], [0.0172, 0.003], [0.0165, 0.006], [0.012, 0.009], [0.0095, 0.016], [0.0075, 0.026], [0.0062, 0.032], [0.0105, 0.035], [0.0105, 0.037], [0.006, 0.038]];
    const geos = [];
    const body = new THREE.LatheGeometry(pts.map(([a, b]) => new THREE.Vector2(a, b)), 28);
    geos.push(body);
    let top;
    if (style === 'gem') { top = new THREE.OctahedronGeometry(0.0105, 0); top.scale(1, 1.35, 1); top.translate(0, 0.049, 0); }
    else { top = new THREE.SphereGeometry(0.0095, 20, 14); top.translate(0, 0.045, 0); }
    geos.push(top);
    let crown = null;
    if (style === 'crown') { crown = new THREE.CylinderGeometry(0.008, 0.006, 0.008, 8, 1, true); crown.translate(0, 0.057, 0); }
    this._tg[style] = { body, top, crown };
    return this._tg[style];
  }

  tokenMat(color) {
    this._tm ||= {};
    if (!this._tm[color]) this._tm[color] = new THREE.MeshPhysicalMaterial({ color: TX.TOKEN_COLORS[color], roughness: 0.22, metalness: 0.05, clearcoat: 1, clearcoatRoughness: 0.12 });
    return this._tm[color];
  }

  makeToken(color, style) {
    const g = new THREE.Group(); const geo = this.tokenGeo(style); const m = this.tokenMat(color);
    const body = new THREE.Mesh(geo.body, m); body.castShadow = true; g.add(body);
    const topMat = style === 'gem' ? new THREE.MeshPhysicalMaterial({ color: TX.TOKEN_COLORS[color], roughness: 0.05, metalness: 0, transmission: 0.35, thickness: 0.01, clearcoat: 1 }) : m;
    const top = new THREE.Mesh(geo.top, topMat); top.castShadow = true; g.add(top);
    const band = new THREE.Mesh(new THREE.TorusGeometry(0.0103, 0.0016, 6, 24), this.mats().gold); band.rotation.x = Math.PI / 2; band.position.y = 0.036; g.add(band);
    if (geo.crown) { const c = new THREE.Mesh(geo.crown, this.mats().gold); g.add(c); }
    return g;
  }

  // ---------------- game table ----------------
  startGame(tableId, state, viewColor, skins) {
    this.endGame();
    const entry = this.tables[tableId]; this.active = entry; this.state = state; this.viewColor = viewColor;
    this.skins = skins;
    this.mode = 'game';
    entry.felt.material = this.feltMaterial(skins.felt);
    entry.npcs.forEach((n) => (n.visible = false));
    entry.chairs[0].visible = false;
    entry.pieces.children.slice().forEach((c) => { if (c.userData.decor) c.visible = false; });
    // rotate board so the viewer's base is at the near-left corner
    const ci = E.COLORS.indexOf(viewColor);
    const steps = (3 - ci + 4) % 4;
    entry.board.rotation.y = -steps * Math.PI / 2;
    this.boardRot = entry.board.rotation.y;
    // tokens
    const style = skins.tokens;
    state.players.forEach((p) => p.tokens.forEach((t, ti) => {
      const g = this.makeToken(p.color, style);
      const hit = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 0.07, 10), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false, colorWrite: false }));
      hit.position.y = 0.03; hit.userData.token = { pi: p.id, ti }; g.add(hit);
      const ring = new THREE.Mesh(new THREE.PlaneGeometry(0.06, 0.06), new THREE.MeshBasicMaterial({ map: this.mats().ring, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
      ring.rotation.x = -Math.PI / 2; ring.position.y = 0.0015; ring.visible = false; g.add(ring);
      const shield = new THREE.Mesh(new THREE.SphereGeometry(0.03, 20, 14), new THREE.MeshBasicMaterial({ color: '#7fd8ff', transparent: true, opacity: 0.28, depthWrite: false, blending: THREE.AdditiveBlending }));
      shield.position.y = 0.028; shield.visible = false; g.add(shield);
      entry.pieces.add(g);
      this.tokens[p.id + ':' + ti] = { g, ring, shield, hit, pi: p.id, ti, color: p.color };
    }));
    this.layoutTokens(state, true);
    // dice
    const ds = SKINS.dice[skins.dice] || SKINS.dice.ivory;
    const mats = FACE_VALUES.map((v) => new THREE.MeshStandardMaterial({ map: TX.diceFace(v, ds.body, ds.pip, ds.accent), roughness: ds.rough, metalness: ds.metal }));
    this.die = new THREE.Mesh(new RoundedBoxGeometry(DIE, DIE, DIE, 4, DIE * 0.16), mats);
    this.die.castShadow = true; this.dieLocal = new THREE.Quaternion();
    this.dieHolder = new THREE.Group(); this.dieHolder.add(this.die); entry.board.add(this.dieHolder);
    this.dieHolder.position.set(0, DIE / 2, 0); this.dieHolder.scale.setScalar(0.85);
    this.dieGlow = new THREE.Mesh(new THREE.PlaneGeometry(0.1, 0.1), new THREE.MeshBasicMaterial({ map: this.mats().ring, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0 }));
    this.dieGlow.rotation.x = -Math.PI / 2; this.dieGlow.position.y = 0.002; entry.board.add(this.dieGlow);
    // avatars for every player who is not the viewer
    const looks = { red: '#8c1d22', green: '#17663b', yellow: '#a8790a', blue: '#1d4f9c' };
    const skinsTone = ['#e2b48c', '#c68e62', '#8d5a3b', '#f0c9a0'];
    state.players.forEach((p) => {
      const rel = (E.COLORS.indexOf(p.color) - ci + 4) % 4; // 0 near-left(BL), 1 TL, 2 TR, 3 BR
      const seat = [0, 1, 2, 3][rel];
      if (p.color === viewColor) return;
      const av = this.makeAvatar(looks[p.color], skinsTone[p.id % 4], (p.avatarHair ?? p.id % 2) === 1);
      this.seatAvatar(entry, av, seat); this.avatars[p.id] = av;
    });
    this.updateOrbs(state);
    this.spot.position.set(entry.root.position.x + 0.5, 3.1, entry.root.position.z + 0.9);
    this.spot.target.position.set(entry.root.position.x, BOARD_Y, entry.root.position.z);
    this.seatView(this.viewKind, false);
  }

  endGame() {
    if (!this.active) return;
    const entry = this.active;
    Object.values(this.tokens).forEach((t) => { entry.pieces.remove(t.g); });
    Object.values(this.avatars).forEach((a) => entry.root.remove(a));
    this.orbMeshes.forEach((o) => entry.board.remove(o)); this.orbMeshes = [];
    if (this.dieHolder) { entry.board.remove(this.dieHolder); entry.board.remove(this.dieGlow); }
    entry.npcs.forEach((n) => (n.visible = true));
    entry.chairs[0].visible = true;
    entry.pieces.children.forEach((c) => { if (c.userData.decor) c.visible = true; });
    entry.board.rotation.y = 0;
    this.tokens = {}; this.avatars = {}; this.movable.clear(); this.active = null; this.state = null; this.diePlay = null;
    this.mode = 'hall';
  }

  local(gx, gy) { return new THREE.Vector3((gx - 7.5) * C, 0, (gy - 7.5) * C); }

  // Where every token should rest for a state (handles stacking).
  layoutFor(state) {
    const groups = new Map(); const out = {};
    state.players.forEach((p) => p.tokens.forEach((t, ti) => {
      let key;
      if (t < 0) key = 'b' + p.id + ':' + ti;
      else if (t <= E.LAST_TRACK) key = 'c' + E.cellOf(p.color, t);
      else if (t < E.HOME) key = 'h' + p.color + t;
      else key = 'f' + p.color;
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push({ p, t, ti });
    }));
    for (const [key, list] of groups) {
      const n = list.length;
      list.forEach((it, i) => {
        const [gx, gy] = E.gridPos(it.p.color, it.t, it.ti);
        const v = this.local(gx, gy); let s = 1;
        if (key[0] === 'f') { const a = (i / 4) * Math.PI * 2 + 0.785; v.x += Math.cos(a) * C * 0.28; v.z += Math.sin(a) * C * 0.28; s = 0.62; }
        else if (n > 1) {
          const offs = n === 2 ? [[-0.22, 0], [0.22, 0]] : n === 3 ? [[-0.22, 0.15], [0.22, 0.15], [0, -0.2]] : [[-0.22, -0.22], [0.22, -0.22], [-0.22, 0.22], [0.22, 0.22], [0, 0], [0, 0.3], [0.3, 0], [-0.3, 0]];
          const o = offs[i % offs.length]; v.x += o[0] * C; v.z += o[1] * C; s = n > 4 ? 0.62 : 0.76;
        }
        out[it.p.id + ':' + it.ti] = { v, s };
      });
    }
    return out;
  }

  layoutTokens(state, instant, except) {
    this.state = state;
    const L = this.layoutFor(state);
    for (const k of Object.keys(this.tokens)) {
      if (except && except.has(k)) continue;
      const tk = this.tokens[k]; const d = L[k]; if (!d) continue;
      tk.shield.visible = E.isShielded(state, tk.pi, tk.ti);
      if (instant) { tk.g.position.copy(d.v); tk.g.scale.setScalar(d.s); continue; }
      const from = tk.g.position.clone(); const s0 = tk.g.scale.x;
      if (from.distanceTo(d.v) < 1e-4 && Math.abs(s0 - d.s) < 1e-3) continue;
      this.tween(0.22, (t) => { tk.g.position.lerpVectors(from, d.v, t); tk.g.scale.setScalar(s0 + (d.s - s0) * t); }, ease.out);
    }
  }

  posFor(color, p, ti) { const [gx, gy] = E.gridPos(color, p, ti); return this.local(gx, gy); }

  async animateMove(ev, state) {
    const k = ev.pi + ':' + ev.ti; const tk = this.tokens[k]; if (!tk) return;
    const color = tk.color;
    const steps = ev.from < 0 ? [0] : ev.path;
    tk.g.scale.setScalar(1);
    let prevP = ev.from;
    for (let i = 0; i < steps.length; i++) {
      const p = steps[i];
      const a = tk.g.position.clone(); const b = this.posFor(color, p, ev.ti);
      const dur = (ev.from < 0 ? 0.36 : 0.15) / this.speed;
      const hgt = ev.from < 0 ? 0.06 : 0.028;
      await this.tween(dur, (t) => { tk.g.position.lerpVectors(a, b, t); tk.g.position.y = Math.sin(t * Math.PI) * hgt; }, ease.lin);
      this.emit('hop', { p, last: i === steps.length - 1, color });
      prevP = p;
    }
    void prevP;
    this.layoutTokens(state, false);
  }

  async animateCapture(ev, state) {
    const tk = this.tokens[ev.pi + ':' + ev.ti]; if (!tk) return;
    const a = tk.g.position.clone(); const b = this.posFor(tk.color, -1, ev.ti);
    this.burst(a, '#ffffff', 14);
    this.shake = 0.25;
    await this.tween(0.6 / this.speed, (t) => {
      tk.g.position.lerpVectors(a, b, t); tk.g.position.y = Math.sin(t * Math.PI) * 0.16;
      tk.g.rotation.z = t * Math.PI * 4; tk.g.scale.setScalar(1);
    }, ease.inOut);
    tk.g.rotation.z = 0;
    this.layoutTokens(state, false);
  }

  async animateSwap(ev, state) {
    const A = this.tokens[ev.a.pi + ':' + ev.a.ti]; const B = this.tokens[ev.b.pi + ':' + ev.b.ti];
    if (!A || !B) return;
    const a0 = A.g.position.clone(); const b0 = B.g.position.clone();
    await this.tween(0.7 / this.speed, (t) => {
      A.g.position.lerpVectors(a0, b0, t); A.g.position.y = Math.sin(t * Math.PI) * 0.12;
      B.g.position.lerpVectors(b0, a0, t); B.g.position.y = Math.sin(t * Math.PI) * 0.08;
    }, ease.inOut);
    this.layoutTokens(state, false);
  }

  homeSparkle(pi, ti) { const tk = this.tokens[pi + ':' + ti]; if (tk) this.burst(tk.g.position.clone(), '#ffd36b', 26); }

  setMovable(list) {
    this.movable = new Set(list.map((m) => m.pi + ':' + m.ti));
    for (const [k, tk] of Object.entries(this.tokens)) tk.ring.visible = this.movable.has(k);
  }

  updateOrbs(state) {
    if (!this.active) return;
    this.orbMeshes.forEach((o) => this.active.board.remove(o)); this.orbMeshes = [];
    if (!state.power) return;
    this._orbMat ||= new THREE.MeshStandardMaterial({ color: '#b46cff', emissive: '#6a1fd1', emissiveIntensity: 0.9, metalness: 0.3, roughness: 0.15 });
    for (const cell of state.orbs) {
      const [x, y] = E.TRACK[cell];
      const g = new THREE.Group(); g.position.copy(this.local(x + 0.5, y + 0.5));
      const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.011), this._orbMat); gem.position.y = 0.03; gem.scale.y = 1.4; g.add(gem);
      const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.mats().glow, color: '#c58bff', blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, opacity: 0.8 }));
      glow.scale.set(0.07, 0.07, 1); glow.position.y = 0.03; g.add(glow);
      g.userData.gem = gem; g.userData.cell = cell;
      this.active.board.add(g); this.orbMeshes.push(g);
    }
  }

  // ---------------- dice ----------------
  cornerFor(color) { const b = E.BASE_SPOTS[color]; const gx = (b[0][0] + b[3][0]) / 2; const gy = (b[0][1] + b[3][1]) / 2; const v = this.local(gx, gy); return [v.x, v.z]; }

  throwDice(color, value, power = 1) {
    const obstacles = [];
    for (const tk of Object.values(this.tokens)) obstacles.push([tk.g.position.x, tk.g.position.z, 0.016 * tk.g.scale.x, TOKEN_H * tk.g.scale.x]);
    const sim = simulateThrow({ half: HALF, size: DIE, from: this.cornerFor(color), value, power, obstacles });
    this.dieHolder.scale.setScalar(1);
    this.dieLocal.copy(sim.local);
    this.dieGlow.material.opacity = 0;
    return new Promise((resolve) => {
      this.diePlay = { sim, t: 0, impactIdx: 0, resolve, value };
    });
  }

  updateDice(dt) {
    const P = this.diePlay; if (!P) return;
    P.t += dt * 60 * Math.max(1, this.speed * 0.9);
    const f = Math.min(P.sim.frames.length - 1, Math.floor(P.t));
    const fr = P.sim.frames[f];
    this.dieHolder.position.set(fr.p[0], fr.p[1], fr.p[2]);
    this.dieHolder.quaternion.set(fr.q[0], fr.q[1], fr.q[2], fr.q[3]);
    this.die.quaternion.copy(this.dieLocal);
    while (P.impactIdx < P.sim.impacts.length && P.sim.impacts[P.impactIdx].frame <= f) { this.emit('diceHit', P.sim.impacts[P.impactIdx].v); P.impactIdx++; }
    if (f >= P.sim.frames.length - 1) {
      this.diePlay = null;
      this.dieGlow.position.set(fr.p[0], 0.002, fr.p[2]);
      this.tween(0.25, (t) => (this.dieGlow.material.opacity = t), ease.out);
      this.tween(0.12, (t) => this.dieHolder.position.setY(fr.p[1] + Math.sin(t * Math.PI) * 0.008), ease.lin);
      setTimeout(() => P.resolve(P.value), 120 / this.speed);
    }
  }

  parkDice() {
    if (!this.dieHolder || this.diePlay) return;
    const a = this.dieHolder.position.clone(); const b = new THREE.Vector3(0, DIE * 0.42, 0);
    if (a.distanceTo(b) < 0.001) return;
    const s0 = this.dieHolder.scale.x;
    const g0 = this.dieGlow.material.opacity;
    this.tween(0.35, (t) => {
      this.dieHolder.position.lerpVectors(a, b, t); this.dieHolder.position.y += Math.sin(t * Math.PI) * 0.03;
      this.dieHolder.scale.setScalar(s0 + (0.84 - s0) * t); this.dieGlow.material.opacity = g0 * (1 - t);
    }, ease.inOut);
  }

  // ---------------- particles ----------------
  burst(pos, color, n) {
    if (!this.active) return;
    const mat = new THREE.SpriteMaterial({ map: this.mats().glow, color, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false });
    for (let i = 0; i < n; i++) {
      const s = new THREE.Sprite(mat.clone()); s.scale.setScalar(0.014); s.position.copy(pos); s.position.y += 0.03;
      const a = Math.random() * Math.PI * 2; const sp = 0.15 + Math.random() * 0.25;
      s.userData = { v: new THREE.Vector3(Math.cos(a) * sp, 0.3 + Math.random() * 0.4, Math.sin(a) * sp), life: 0.7 + Math.random() * 0.4, age: 0 };
      this.active.board.add(s); this.particles.push(s);
    }
  }

  updateParticles(dt) {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const s = this.particles[i]; const u = s.userData; u.age += dt;
      u.v.y -= 1.2 * dt; s.position.addScaledVector(u.v, dt);
      s.material.opacity = Math.max(0, 1 - u.age / u.life);
      if (u.age > u.life) { s.parent?.remove(s); s.material.dispose(); this.particles.splice(i, 1); }
    }
  }

  // ---------------- camera ----------------
  setInsets(ins) { this.insets = { ...this.insets, ...ins }; }

  overview(instant) {
    this.mode = this.active ? this.mode : 'hall';
    this.camera.clearViewOffset();
    const portrait = this.H > this.W;
    this.hallYaw ??= 0;
    const r = portrait ? 10.2 : 7.6; // stays inside the front wall (z = 9)
    const target = new THREE.Vector3(0, portrait ? 0.2 : 0.5, portrait ? -2.6 : -2.2);
    const pos = new THREE.Vector3(Math.sin(this.hallYaw) * r, portrait ? 4.6 : 3.0, target.z + Math.cos(this.hallYaw) * r);
    this.camera.fov = portrait ? 64 : 48; this.camera.updateProjectionMatrix();
    this.moveCamera(pos, target, instant ? 0 : 1.3);
  }

  focusTable(id) {
    const t = this.tables[id]; if (!t) return;
    this.camera.clearViewOffset();
    const p = t.root.position; const portrait = this.H > this.W;
    this.camera.fov = portrait ? 60 : 45; this.camera.updateProjectionMatrix();
    this.moveCamera(new THREE.Vector3(p.x, portrait ? 2.6 : 2.1, p.z + (portrait ? 3.2 : 2.4)), new THREE.Vector3(p.x, portrait ? 0.4 : 0.7, p.z), 1.1);
    this.spot.position.set(p.x + 0.5, 3.1, p.z + 0.9); this.spot.target.position.set(p.x, BOARD_Y, p.z);
  }

  // Fits the board inside the safe screen area (between the HUD bars) for the current aspect.
  seatView(kind = 'seat', instant = false) {
    this.viewKind = kind;
    if (!this.active) return;
    const center = this.active.root.position.clone(); center.y = BOARD_Y;
    const W = this.W; const H = this.H; const I = this.insets;
    const safeW = Math.max(100, W - I.left - I.right); const safeH = Math.max(100, H - I.top - I.bottom);
    const portrait = H > W;
    const theta = kind === 'top' ? 1.48 : portrait ? 1.13 : 0.98; // elevation angle
    const fov = portrait ? 40 : 38;
    const cam = this.camera; const savedPos = cam.position.clone(); const savedOff = this._off || [0, 0];
    cam.fov = fov; cam.clearViewOffset(); cam.updateProjectionMatrix();
    const ext = HALF + 0.03;
    const corners = [[-ext, -ext], [ext, -ext], [ext, ext], [-ext, ext]].map(([x, z]) => new THREE.Vector3(center.x + x, BOARD_Y + 0.005, center.z + z));
    const dir = new THREE.Vector3(0, Math.sin(theta), Math.cos(theta));
    const pos = new THREE.Vector3();
    const measure = (d) => {
      pos.copy(center).addScaledVector(dir, d); cam.position.copy(pos); cam.lookAt(center); cam.updateMatrixWorld(true);
      let x0 = 9; let x1 = -9; let y0 = 9; let y1 = -9;
      for (const c of corners) { const p = c.clone().project(cam); x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x); y0 = Math.min(y0, p.y); y1 = Math.max(y1, p.y); }
      return { w: ((x1 - x0) / 2) * W, h: ((y1 - y0) / 2) * H, cx: ((x0 + x1) / 2) * W / 2, cy: ((y0 + y1) / 2) * H / 2 };
    };
    let lo = 0.3; let hi = 6;
    for (let i = 0; i < 28; i++) { const mid = (lo + hi) / 2; const m = measure(mid); if (m.w <= safeW * 0.97 && m.h <= safeH * 0.97) hi = mid; else lo = mid; }
    const m = measure(hi);
    cam.position.copy(savedPos); cam.lookAt(this.camTarget);
    if (Math.abs(savedOff[0]) > 0.5 || Math.abs(savedOff[1]) > 0.5) cam.setViewOffset(W, H, savedOff[0], savedOff[1], W, H);
    const wantCx = (I.left - I.right) / 2; const wantCy = (I.bottom - I.top) / 2; // pixels from screen centre (y up)
    const offX = m.cx - wantCx; const offY = -(m.cy - wantCy);
    this.viewOffset = [offX, offY];
    const finalPos = center.clone().addScaledVector(dir, hi);
    this.moveCamera(finalPos, center, instant ? 0 : 1.4, [offX, offY]);
  }

  moveCamera(pos, target, dur, offset = null) {
    const cam = this.camera;
    const p0 = cam.position.clone(); const t0 = this.camTarget.clone();
    const o0 = this._off || [0, 0]; const o1 = offset || [0, 0];
    const apply = (t) => {
      cam.position.lerpVectors(p0, pos, t); this.camTarget.lerpVectors(t0, target, t); cam.lookAt(this.camTarget);
      const ox = o0[0] + (o1[0] - o0[0]) * t; const oy = o0[1] + (o1[1] - o0[1]) * t; this._off = [ox, oy];
      if (Math.abs(ox) > 0.5 || Math.abs(oy) > 0.5) cam.setViewOffset(this.W, this.H, ox, oy, this.W, this.H); else cam.clearViewOffset();
    };
    if (this._camTw) { this.tweens = this.tweens.filter((x) => x !== this._camTw); this._camTw.resolve(); this._camTw = null; }
    if (!dur) { this.camTween = null; apply(1); return Promise.resolve(); }
    const tw = this.tween(dur, apply, ease.inOut);
    this._camTw = this.tweens[this.tweens.length - 1];
    this.camTween = tw; tw.then(() => { if (this.camTween === tw) { this.camTween = null; this._camTw = null; } });
    return tw;
  }

  // ---------------- input ----------------
  bindInput() {
    const el = this.canvas; let down = null;
    el.addEventListener('pointerdown', (e) => { down = { x: e.clientX, y: e.clientY, t: performance.now(), yaw: this.hallYaw || 0 }; });
    el.addEventListener('pointermove', (e) => {
      if (!down) return;
      if (this.mode === 'hall' && !this.camTween && !this.focused) {
        const dx = e.clientX - down.x;
        if (Math.abs(dx) > 6) { const lim = this.H > this.W ? 1.15 : 0.75; this.hallYaw = Math.max(-lim, Math.min(lim, down.yaw - dx * 0.005)); this.dragging = true; this.overview(true); }
      }
    });
    const up = (e) => {
      if (!down) return;
      const moved = Math.hypot(e.clientX - down.x, e.clientY - down.y);
      const dy = down.y - e.clientY; const dt = performance.now() - down.t;
      const d0 = down; down = null; this.dragging = false;
      if (this.mode === 'game' && dy > 40 && dt < 600 && Math.abs(e.clientX - d0.x) < dy * 1.2) { this.emit('swipeRoll', Math.min(1.45, 0.7 + (dy / dt) * 0.35)); return; }
      if (moved > 10) return;
      this.tap(e.clientX, e.clientY);
    };
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', () => { down = null; });
  }

  tap(x, y) {
    const r = el2ndc(this.canvas, x, y);
    this.raycaster.setFromCamera(r, this.camera);
    if (this.mode === 'game') {
      const hits = this.raycaster.intersectObjects(Object.values(this.tokens).map((t) => t.hit), false);
      // prefer a movable token among the hits
      const hit = hits.find((h) => this.movable.has(h.object.userData.token.pi + ':' + h.object.userData.token.ti)) || hits[0];
      if (hit) { this.emit('tokenTap', hit.object.userData.token); return; }
      // tap near a movable token on the board
      const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -BOARD_Y); const pt = new THREE.Vector3();
      if (this.raycaster.ray.intersectPlane(plane, pt)) {
        let best = null; let bd = C * 0.9;
        for (const k of this.movable) { const tk = this.tokens[k]; const w = tk.g.getWorldPosition(new THREE.Vector3()); const d = Math.hypot(w.x - pt.x, w.z - pt.z); if (d < bd) { bd = d; best = tk; } }
        if (best) { this.emit('tokenTap', { pi: best.pi, ti: best.ti }); return; }
      }
      this.emit('boardTap');
      return;
    }
    const hits = this.raycaster.intersectObjects(Object.values(this.tables).map((t) => t.hit), false);
    if (hits.length) this.emit('tableTap', hits[0].object.userData.tableId);
  }

  // Screen positions (px) for labels.
  screenOf(v) { const p = v.clone().project(this.camera); return { x: ((p.x + 1) / 2) * this.W, y: ((1 - p.y) / 2) * this.H, behind: p.z > 1 }; }
  tableLabelPositions() {
    const out = {};
    for (const [id, t] of Object.entries(this.tables)) { const v = t.root.position.clone(); v.y = 1.55; out[id] = this.screenOf(v); }
    return out;
  }
  avatarScreen(pi) { const av = this.avatars[pi]; if (!av) return null; const v = av.userData.head.getWorldPosition(new THREE.Vector3()); v.y += 0.2; return this.screenOf(v); }

  // ---------------- tween & loop ----------------
  tween(dur, fn, ez = ease.inOut) {
    let resolve; const p = new Promise((r) => (resolve = r));
    this.tweens.push({ t: 0, dur: Math.max(0.0001, dur), fn, ez, resolve });
    return p;
  }

  loop() {
    requestAnimationFrame(this.loop);
    const now = performance.now(); const raw = (now - this.lastT) / 1000; this.lastT = now;
    if (document.hidden) return;
    const dt = Math.min(0.05, raw);
    this.time += dt;
    for (let i = this.tweens.length - 1; i >= 0; i--) {
      const tw = this.tweens[i]; tw.t += dt; const k = Math.min(1, tw.t / tw.dur);
      try { tw.fn(tw.ez(k)); } catch (e) { console.error(e); }
      if (k >= 1) { this.tweens.splice(i, 1); tw.resolve(); }
    }
    this.updateDice(Math.min(0.2, raw));
    this.updateParticles(dt);
    for (const ch of this.chandeliers) ch.light.intensity = ch.base * (0.94 + Math.sin(this.time * 7 + ch.phase) * 0.03 + Math.sin(this.time * 13 + ch.phase) * 0.02);
    for (const t of Object.values(this.tables)) t.npcs.forEach((n) => n.visible && this.updateAvatar(n, dt, false));
    const st = this.state;
    for (const [pi, av] of Object.entries(this.avatars)) this.updateAvatar(av, dt, st && st.turn === +pi && !st.over);
    const pulse = 1 + Math.sin(this.time * 6) * 0.12;
    for (const k of this.movable) { const tk = this.tokens[k]; if (tk) { tk.ring.scale.setScalar(pulse); tk.ring.rotation.z = this.time; } }
    for (const o of this.orbMeshes) { o.userData.gem.rotation.y = this.time * 2; o.userData.gem.position.y = 0.03 + Math.sin(this.time * 3 + o.userData.cell) * 0.004; }
    if (this.mode === 'hall' && !this.camTween && !this.dragging && !this.focused) {
      this.hallYaw = (this.hallYaw || 0) + Math.sin(this.time * 0.15) * dt * 0.02;
      this.overview(true);
    }
    if (this.shake > 0) {
      this.shake = Math.max(0, this.shake - dt);
      const s = this.shake * 0.004; this.camera.position.x += (Math.random() - 0.5) * s; this.camera.position.y += (Math.random() - 0.5) * s;
    }
    this.renderer.render(this.scene, this.camera);
    this.emit('frame', dt);
    // auto quality: step down when the device struggles
    if (this.autoQuality) {
      this.frameTimes.push(dt);
      if (this.frameTimes.length >= 90) {
        const avg = this.frameTimes.reduce((a, b) => a + b, 0) / this.frameTimes.length; this.frameTimes = [];
        if (avg > 0.034 && this.quality !== 'low') { this.applyQuality(this.quality === 'high' ? 'medium' : 'low'); this.emit('quality', this.quality); }
      }
    }
  }
}

function el2ndc(el, x, y) { const r = el.getBoundingClientRect(); return new THREE.Vector2(((x - r.left) / r.width) * 2 - 1, -((y - r.top) / r.height) * 2 + 1); }
