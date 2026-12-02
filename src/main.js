// Ludo Royale — app controller: hall, table setup, turn loop, HUD, menus, progress.
import * as E from './engine.js';
import { Stage, TABLES, SKINS } from './scene.js';
import * as A from './audio.js';
import * as ST from './store.js';

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const frame = () => new Promise((r) => requestAnimationFrame(() => r()));
const esc = (t) => String(t).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const save = ST.load();
const BOT_NAMES = ['Ayesha', 'Bilal', 'Zara', 'Hamza', 'Sana', 'Omar', 'Hira', 'Danish', 'Mahnoor', 'Fahad', 'Iqra', 'Usman', 'Noor', 'Ali'];
const BOT_AV = ['🦊', '🐯', '🐼', '🦉', '🐨', '🐸', '🦄', '🐻', '🐺', '🦅'];
const AVATARS = ['🦁', '🐯', '🦊', '🐼', '🦉', '🐺', '🦅', '🐻', '🐨', '🐸', '🦄', '🐲', '👑', '⭐', '🌙', '🔥'];
const CNAME = { red: 'Red', green: 'Green', yellow: 'Yellow', blue: 'Blue' };
const CARD_ICON = { shield: '🛡️', boost: '🚀', swap: '🔄', freeze: '❄️', reroll: '🎲' };
const EMOJIS = ['😀', '😂', '😎', '😡', '😭', '👍', '🔥', '🙏'];
const PHRASES = ['Well played!', 'Hurry up!', 'Nice six!', 'Oops!'];
const LEVEL_X = { easy: 0.7, normal: 1, hard: 1.5 };

let stage = null; let G = null; let forced = null;
const speed = () => (save.settings.speed === 'fast' ? 1.8 : 1);
const vib = (ms) => { if (save.settings.vibrate && navigator.vibrate) try { navigator.vibrate(ms); } catch (e) { /* ignore */ } };
const ord = (n) => n + (['th', 'st', 'nd', 'rd'][(n % 100 > 10 && n % 100 < 14) ? 0 : n % 10] || 'th');

// ================= boot =================
function setFill(p, note) { $('#sp-fill').style.width = p + '%'; if (note) $('#sp-note').textContent = note; }
function webglOK() { try { const c = document.createElement('canvas'); return !!(c.getContext('webgl2') || c.getContext('webgl')); } catch (e) { return false; } }
function initialQuality() {
  const q = save.settings.quality; if (q !== 'auto') return q;
  const coarse = matchMedia('(pointer: coarse)').matches; const mem = navigator.deviceMemory || 4;
  return coarse ? (mem <= 3 ? 'low' : 'medium') : 'high';
}

async function boot() {
  setFill(12);
  await frame();
  if (!webglOK()) { setFill(100, 'This device cannot show 3D graphics. Please update your browser or try another device.'); return; }
  try {
    stage = new Stage($('#stage'), { quality: initialQuality() });
  } catch (e) {
    console.error(e); setFill(100, 'Could not start 3D graphics on this device. Please restart the app.'); return;
  }
  stage.autoQuality = save.settings.quality === 'auto';
  stage.speed = speed();
  setFill(60, 'Lighting the chandeliers…');
  wireStage(); buildLabels(); wireHall(); wireGame();
  await frame(); await frame();
  setFill(100, 'Ready');
  const go = $('#sp-go'); go.hidden = false; $('#sp-note').textContent = 'Best with sound on';
  go.onclick = () => {
    A.initAudio(); A.setSfx(save.settings.sfx); A.setMusic(save.settings.music);
    $('#splash').classList.add('gone'); setTimeout(() => $('#splash').remove(), 700);
    showHall();
    if (!save.profile.name) profileModal(true);
  };
  if (/[?&]autostart/.test(location.search)) go.click();
}

function wireStage() {
  stage.on('tableTap', (id) => { if (!G && !modals.length && $('#sheet').hidden) openSetup(id); });
  stage.on('tokenTap', onTokenTap);
  stage.on('swipeRoll', (power) => { if (G?.wait?.type === 'roll') G.wait.resolve({ power }); });
  let hops = 0;
  stage.on('hop', (e) => { if (e.last) A.sfx.land(); else A.sfx.hop(hops++); });
  stage.on('diceHit', (v) => A.sfx.diceHit(v));
  stage.on('frame', updateLabels);
  stage.on('quality', (q) => toast(`Graphics set to ${q} for smoother play`));
  window.addEventListener('resize', () => { stage.resize(); if (G) relayout(); });
  const cv = $('#stage');
  cv.addEventListener('webglcontextlost', (e) => {
    e.preventDefault(); persistGame();
    modal(`<h2>Graphics paused</h2><p class="muted">Your device reset the 3D graphics. Your game is saved.</p><div class="acts"><button class="btn gold" data-a="reload">Continue</button></div>`, { onAction: () => location.reload(), noClose: true });
  });
}

// ================= hall =================
function showHall() {
  $('#hall-ui').hidden = false; $('#game-ui').hidden = true; $('#labels').hidden = false;
  renderHall(); syncGuard();
}
function renderHall() {
  $('#coins').textContent = save.coins.toLocaleString();
  $('#me-name').textContent = save.profile.name || 'Player';
  $('#me-av').textContent = save.profile.avatar;
  const s = save.stats; $('#me-stats').textContent = s.games ? `${s.wins} wins · ${s.games} games` : 'New player';
  $('#btn-resume').hidden = !save.game;
  $('#daily-dot').hidden = !save.daily.list.some((c) => !c.claimed && c.progress >= ST.CHALLENGES[c.id].goal);
}

function buildLabels() {
  const root = $('#labels');
  for (const t of TABLES) {
    const el = document.createElement('button'); el.className = 'tlabel'; el.dataset.id = t.id;
    el.innerHTML = `<b>${t.title}</b><small>${t.sub}</small><em>TAP TO SIT</em>`;
    el.onclick = () => { A.sfx.click(); openSetup(t.id); };
    root.appendChild(el);
  }
}
function updateLabels() {
  const root = $('#labels');
  if (G || stage.mode !== 'hall') { root.hidden = true; return; }
  root.hidden = false;
  const pos = stage.tableLabelPositions(); const focused = !$('#sheet').hidden;
  for (const el of root.children) {
    const p = pos[el.dataset.id];
    el.style.left = p.x + 'px'; el.style.top = p.y + 'px';
    el.classList.toggle('dim', p.behind || focused || p.x < -40 || p.x > innerWidth + 40);
  }
}

function wireHall() {
  $('#btn-quick').onclick = () => { A.sfx.click(); const L = save.last; startTable({ tableId: 'classic', mode: 'classic', power: false, pass: false, players: L.players || 4, level: L.level || 'normal', color: L.color || 'red', fair: true, threeSixes: true }); };
  $('#btn-resume').onclick = () => { A.sfx.click(); resumeGame(); };
  $('#btn-tables').onclick = () => { A.sfx.click(); tablesModal(); };
  const hint = () => { $('#hall-hint').textContent = innerWidth < 400 ? 'Tap a table · swipe to look' : innerHeight > innerWidth ? 'Tap a table or swipe to look around' : 'Tap a table to take a seat'; };
  hint(); window.addEventListener('resize', hint);
  $('#btn-daily').onclick = () => { A.sfx.click(); dailyModal(); };
  $('#btn-shop').onclick = () => { A.sfx.click(); shopModal(); };
  $('#btn-rules').onclick = () => { A.sfx.click(); rulesModal(); };
  $('#btn-settings').onclick = () => { A.sfx.click(); settingsModal(); };
  $('#btn-profile').onclick = () => { A.sfx.click(); profileModal(false); };
  $('#sheet-x').onclick = () => { A.sfx.click(); closeSetup(); };
  $('#sh-go').onclick = () => { A.sfx.click(); const cfg = setupCfg; closeSetup(true); startTable(cfg); };
}

// ================= table setup =================
let setupCfg = null;
function openSetup(id) {
  const t = TABLES.find((x) => x.id === id); if (!t) return;
  const L = save.last;
  setupCfg = { tableId: id, mode: t.mode, power: !!t.power, pass: !!t.pass, players: t.mode === 'team' ? 4 : (L.players || 4), level: L.level || 'normal', color: L.color || 'red', fair: true, threeSixes: true, names: ['', '', '', ''] };
  stage.focused = true; stage.focusTable(id);
  $('#sh-kicker').textContent = t.pass ? 'Local multiplayer' : t.mode === 'team' ? 'You and a partner' : 'Play against bots';
  $('#sh-title').textContent = t.title; $('#sh-sub').textContent = t.sub + ' ' + tableBlurb(t);
  renderSetup(); $('#sheet').hidden = false; syncGuard();
}
function tablesModal() {
  modal(`<p class="kicker">The grand hall</p><h2>Choose a table</h2><div class="cardtgt">${TABLES.map((t) => `<button data-a="${t.id}"><span style="font-size:24px">${{ classic: '🎲', quick: '⚡', power: '💎', team: '🤝', pass: '📱' }[t.id]}</span><span><b>${t.title}</b><small class="muted" style="display:block;margin:2px 0 0">${t.sub}</small></span></button>`).join('')}</div>`,
    { onAction: (a, close) => { close(); openSetup(a); } });
}
function tableBlurb(t) {
  if (t.id === 'quick') return 'Each player has 2 tokens and one starts on the board.';
  if (t.id === 'power') return 'Land on a glowing gem to win a card: Shield, Boost, Swap, Freeze or Reroll.';
  if (t.id === 'team') return 'Your partner sits across from you. Partners never capture each other, and you win together.';
  if (t.id === 'pass') return 'Pass the phone around. Everyone plays on this device.';
  return 'Roll a 6 to bring a token out. Capture rivals and race all four tokens home.';
}
function seg(name, opts, val) { return `<div class="seg" data-k="${name}">${opts.map(([v, l]) => `<button data-v="${v}" class="${String(v) === String(val) ? 'on' : ''}">${l}</button>`).join('')}</div>`; }
function tog(name, title, sub, on, dis) { return `<div class="toggle"><span><b>${title}</b><small>${sub}</small></span><button class="sw ${on ? 'on' : ''}" data-t="${name}" ${dis ? 'disabled' : ''} role="switch" aria-checked="${on}" aria-label="${title}"></button></div>`; }
function renderSetup() {
  const c = setupCfg; let h = '';
  if (c.mode !== 'team') h += `<div class="field"><label>Players</label>${seg('players', [[2, '2'], [3, '3'], [4, '4']], c.players)}</div>`;
  if (c.pass) {
    const cols = seatColors(c.players, 'red');
    h += `<div class="field"><label>Player names</label><div class="names">${cols.map((col, i) => `<div class="nm"><i class="c-${col}"></i><input class="inp" maxlength="14" data-n="${i}" placeholder="${CNAME[col]}" value="${esc(c.names[i] || '')}"></div>`).join('')}</div></div>`;
  } else {
    h += `<div class="field"><label>Your colour</label><div class="colors">${E.COLORS.map((col) => `<button class="c-${col} ${c.color === col ? 'on' : ''}" data-c="${col}" aria-label="${CNAME[col]}"></button>`).join('')}</div></div>`;
    h += `<div class="field"><label>Bot skill</label>${seg('level', [['easy', 'Easy'], ['normal', 'Normal'], ['hard', 'Hard']], c.level)}</div>`;
  }
  h += `<div class="field">`;
  h += tog('power', 'Power cards', 'Glowing gems on the board give one-use cards.', c.power, c.tableId === 'power');
  h += tog('fair', 'Fair dice', 'If you are stuck in base for 3 turns, a 6 becomes more likely.', c.fair);
  h += tog('threeSixes', 'Three sixes rule', 'Rolling three 6s in a row ends your turn.', c.threeSixes);
  h += `</div>`;
  const body = $('#sh-body'); body.innerHTML = h;
  $$('.seg', body).forEach((sg) => sg.onclick = (e) => { const b = e.target.closest('button'); if (!b) return; A.sfx.click(); const v = b.dataset.v; c[sg.dataset.k] = isNaN(+v) ? v : +v; renderSetup(); });
  $$('.colors button', body).forEach((b) => b.onclick = () => { A.sfx.click(); c.color = b.dataset.c; renderSetup(); });
  $$('.sw', body).forEach((b) => b.onclick = () => { A.sfx.click(); c[b.dataset.t] = !c[b.dataset.t]; renderSetup(); });
  $$('input[data-n]', body).forEach((inp) => inp.oninput = () => (c.names[+inp.dataset.n] = inp.value.trim()));
}
function closeSetup(keepFocus) {
  $('#sheet').hidden = true;
  if (!keepFocus) { stage.focused = false; stage.overview(false); }
  syncGuard();
}
function seatColors(n, first) {
  const i = E.COLORS.indexOf(first);
  const seats = n === 2 ? [0, 2] : n === 3 ? [0, 1, 2] : [0, 1, 2, 3];
  return seats.map((k) => E.COLORS[(i + k) % 4]);
}

function startTable(cfg) {
  save.last = { players: cfg.mode === 'team' ? (save.last.players || 4) : cfg.players, level: cfg.level, color: cfg.color }; ST.save();
  let players;
  const names = BOT_NAMES.slice().sort(() => Math.random() - 0.5); const avs = BOT_AV.slice().sort(() => Math.random() - 0.5);
  if (cfg.pass) {
    players = seatColors(cfg.players, 'red').map((col, i) => ({ color: col, kind: 'human', name: cfg.names?.[i] || CNAME[col], avatar: ['🦁', '🐯', '🦊', '🐼'][i] }));
  } else {
    const n = cfg.mode === 'team' ? 4 : cfg.players;
    players = seatColors(n, cfg.color).map((col, i) => i === 0
      ? { color: col, kind: 'human', name: save.profile.name || 'You', avatar: save.profile.avatar }
      : { color: col, kind: 'bot', level: cfg.level, name: names[i], avatar: avs[i] });
  }
  const s = E.newGame({ mode: cfg.mode, power: cfg.power, fairDice: cfg.fair, threeSixes: cfg.threeSixes, players });
  startGame(cfg, s);
}

function resumeGame() {
  const g = save.game; if (!g) return;
  try {
    if (!g.s || !g.s.players || g.s.v !== 1) throw new Error('old save');
    startGame(g.cfg, g.s, true);
  } catch (e) { save.game = null; ST.save(); renderHall(); toast('That saved game could not be opened'); }
}

// ================= game =================
function startGame(cfg, s, resumed = false) {
  const viewer = s.players.find((p) => p.kind === 'human') || s.players[0];
  G = { cfg, s, viewColor: viewer.color, viewerId: viewer.id, wait: null, picking: null, paused: false, loopId: 0, lastProgress: Date.now(), coinsAtStart: save.coins, myStats: { captures: 0 } };
  stage.focused = false;
  stage.startGame(cfg.tableId, s, viewer.color, save.equip);
  $('#hall-ui').hidden = true; $('#labels').hidden = true; $('#game-ui').hidden = false;
  const t = TABLES.find((x) => x.id === cfg.tableId);
  $('#g-mode').textContent = (t ? t.title : 'Ludo') + (cfg.power && cfg.tableId !== 'power' ? ' · Power' : '');
  buildPanels(); relayout(); updatePanels(); updateSoundBtn();
  syncGuard();
  if (resumed) toast('Welcome back. Your game is restored.');
  else bigCall(cfg.pass ? 'Let’s play!' : 'Good luck!');
  runGame(G);
}

function relayout() {
  if (!G) return;
  requestAnimationFrame(() => {
    const W = innerWidth; const H = innerHeight; const land = W > H && H <= 640;
    const r = (el) => el && !el.hidden && el.innerHTML !== '' ? el.getBoundingClientRect() : null;
    const top = $('.g-top').getBoundingClientRect();
    const s1 = r($('.pp[data-slot="1"]')); const s2 = r($('.pp[data-slot="2"]'));
    const s0 = r($('.pp[data-slot="0"]')); const s3 = r($('.pp[data-slot="3"]'));
    const roll = $('#g-roll').getBoundingClientRect();
    let ins;
    if (land) {
      const leftEdge = Math.max(s1?.right || 0, s0?.right || 0, roll.right) + 8;
      const rightEdge = W - Math.min(s2?.left ?? W, s3?.left ?? W) + 8;
      const side = Math.max(leftEdge, rightEdge);
      ins = { top: top.bottom + 4, bottom: 8, left: side, right: side };
    } else {
      const t = Math.max(top.bottom, s1?.bottom || 0, s2?.bottom || 0) + 6;
      const b = H - Math.min(s0?.top ?? H, s3?.top ?? H, roll.top) + 6;
      ins = { top: t, bottom: b, left: 6, right: 6 };
    }
    stage.setInsets(ins); stage.seatView(stage.viewKind, true);
  });
}

function slotOf(p) { return (E.COLORS.indexOf(p.color) - E.COLORS.indexOf(G.viewColor) + 4) % 4; }
function buildPanels() {
  $$('.pp').forEach((el) => { el.innerHTML = ''; delete el.dataset.pi; el.className = 'pp'; });
  for (const p of G.s.players) {
    const el = $(`.pp[data-slot="${slotOf(p)}"]`);
    el.style.setProperty('--pc', `var(--${p.color})`);
    el.innerHTML = `<div class="pav"><svg class="ring" viewBox="0 0 54 54"><circle class="bg" cx="27" cy="27" r="25"/><circle class="tm" cx="27" cy="27" r="25"/></svg><span>${p.avatar || '🙂'}</span></div>
      <div class="pinfo"><b>${esc(p.name)}</b><small class="st"></small><div class="pips">${p.tokens.map(() => '<i></i>').join('')}</div></div>
      <div class="pdie"></div>`;
    el.dataset.pi = p.id;
  }
}
function panel(pi) { return $(`.pp[data-pi="${pi}"]`); }
function updatePanels() {
  if (!G) return;
  const s = G.s; const cur = E.current(s);
  for (const p of s.players) {
    const el = panel(p.id); if (!el) continue;
    el.classList.toggle('active', !s.over && p.id === cur.id);
    el.classList.toggle('frozen', p.frozen > 0);
    el.classList.toggle('done', p.rank > 0);
    const pips = $$('.pips i', el); p.tokens.forEach((t, i) => { if (pips[i]) pips[i].className = t === E.HOME ? 'home' : t >= 0 ? 'out' : ''; });
    let st = '';
    if (p.rank > 0 && s.mode !== 'team') st = ord(p.rank) + ' place';
    else if (s.mode === 'team' && E.finishedAll(p)) st = 'Helping partner';
    else if (!s.over && p.id === cur.id) st = p.kind === 'bot' ? (s.phase === 'roll' ? 'Rolling…' : 'Thinking…') : (s.phase === 'roll' ? 'Your turn' : 'Pick a token');
    else if (s.mode === 'team') st = p.team === s.players[G.viewerId].team ? 'Your team' : 'Rivals';
    else st = p.kind === 'bot' ? cap(p.level) + ' bot' : '';
    const stEl = $('.st', el); if (stEl) stEl.textContent = st;
    let cd = $('.pcard', el);
    if (p.card) { if (!cd) { cd = document.createElement('span'); cd.className = 'pcard'; el.appendChild(cd); } cd.textContent = CARD_ICON[p.card]; } else cd?.remove();
    let rk = $('.rank', el);
    if (p.rank > 0 && s.mode !== 'team') { if (!rk) { rk = document.createElement('span'); rk.className = 'rank'; el.appendChild(rk); } rk.textContent = ord(p.rank); } else rk?.remove();
  }
  updateCardBtn();
}
const cap = (t) => t[0].toUpperCase() + t.slice(1);

function showDie(pi, v) {
  const el = panel(pi); if (!el) return; const d = $('.pdie', el);
  d.textContent = v; d.classList.remove('show'); void d.offsetWidth; d.classList.add('show');
}
function bubble(pi, text) {
  const el = panel(pi); if (!el) return;
  $$('.bubble', el).forEach((b) => b.remove());
  const b = document.createElement('div'); b.className = 'bubble' + ([...text].length <= 2 ? ' big' : ''); b.textContent = text; el.appendChild(b);
  setTimeout(() => b.remove(), 2200);
}
function setTimerRing(pi, frac) {
  for (const p of G.s.players) { const c = $('.pp[data-pi="' + p.id + '"] .tm'); if (c) c.style.strokeDashoffset = p.id === pi ? String(157 * (1 - frac)) : '157'; }
}

// ---- human input ----
function humanWait(g, type) {
  return new Promise((resolve) => {
    const p = E.current(g.s);
    const done = (v) => { if (g.wait?.resolve !== wrapped) return; clearInterval(g.timer); g.wait = null; g.lastProgress = Date.now(); setRoll(false); setTimerRing(-1, 0); resolve(v); };
    const wrapped = done;
    g.wait = { type, resolve: wrapped, pi: p.id, since: Date.now() };
    setRoll(type === 'roll');
    const who = G.cfg.pass ? `${esc(p.name)}, ` : '';
    $('#g-hint').textContent = type === 'roll' ? `${who}tap ROLL or swipe up on the board` : type === 'move' ? `${who}tap a glowing token to move it` : 'No moves. Use your Reroll card or wait.';
    if (type === 'roll') { A.sfx.yourTurn(); vib(25); }
    updateCardBtn();
    const limit = g.cfg.mode === 'quick' ? 15000 : type === 'noMove' ? 6000 : 0;
    const t0 = Date.now();
    clearInterval(g.timer);
    g.timer = setInterval(() => {
      if (G !== g || g.paused) return;
      const el = Date.now() - t0;
      if (type === 'roll' && el > 7000) $('#g-roll').classList.add('nudge');
      if (!limit) return;
      setTimerRing(p.id, el / limit);
      if (limit - el < 4000 && Math.floor(el / 1000) !== g._lastTick) { g._lastTick = Math.floor(el / 1000); A.sfx.tick(); }
      if (el >= limit) {
        if (type === 'roll') done({ power: 1 });
        else if (type === 'move') { const s = g.s; const save0 = E.current(s).level; E.current(s).level = 'hard'; const m = E.botChooseMove(s); E.current(s).level = save0; done(m ? { ti: m.ti } : 'refresh'); }
        else done('skip');
      }
    }, 200);
  });
}
function setRoll(on) {
  const b = $('#g-roll'); b.disabled = !on; b.classList.toggle('ready', on); b.classList.remove('nudge');
  if (G) { const p = E.current(G.s); $('#g-roll-t').textContent = on && G.cfg.pass ? CNAME[p.color].toUpperCase() : 'ROLL'; }
}

function onTokenTap(t) {
  if (!G) return;
  if (G.picking) { G.picking(t); return; }
  if (G.wait?.type === 'move') {
    const ok = E.legalMoves(G.s).some((m) => m.pi === t.pi && (m.ti === t.ti || m.from === E.controlled(G.s).tokens[t.ti]));
    if (ok) { A.sfx.click(); G.wait.resolve({ ti: t.ti }); }
    else if (t.pi === E.controlled(G.s).id) { toast('That token cannot move with this roll'); A.sfx.bad(); }
  } else if (G.wait?.type === 'roll' && t.pi === E.controlled(G.s).id) {
    $('#g-hint').textContent = 'Roll the dice first';
  }
}

// ---- turn loop ----
const alive = (g, id) => G === g && g.loopId === id;
async function runGame(g) {
  const id = ++g.loopId;
  try {
    while (alive(g, id) && !g.s.over) {
      if (g.paused) { await wait(150); continue; }
      g.lastProgress = Date.now();
      const s = g.s; const p = E.current(s);
      updatePanels();
      if (s.phase === 'roll') {
        if (p.kind === 'bot') {
          $('#g-hint').textContent = `${p.name} is rolling…`;
          await wait(650 / speed()); if (!alive(g, id) || g.paused) continue;
          const plan = E.botCardPlan(s, 'before');
          if (plan) { await playEvents(g, E.useCard(s, plan)); continue; }
          await doRoll(g, id, 0.8 + Math.random() * 0.5);
        } else {
          const r = await humanWait(g, 'roll');
          if (!alive(g, id) || r === 'refresh' || s.phase !== 'roll') continue;
          await doRoll(g, id, r.power);
        }
      } else if (s.phase === 'move') {
        const moves = E.legalMoves(s);
        if (p.kind === 'bot') {
          await wait(420 / speed()); if (!alive(g, id) || g.paused) continue;
          const plan = E.botCardPlan(s, 'after');
          if (plan) { await playEvents(g, E.useCard(s, plan)); continue; }
          if (!moves.length) { await playEvents(g, E.passTurn(s)); continue; }
          const m = E.botChooseMove(s);
          await doMove(g, m.ti);
        } else {
          if (!moves.length) {
            const r = await humanWait(g, 'noMove');
            if (!alive(g, id) || r === 'refresh' || s.phase !== 'move') continue;
            await playEvents(g, E.passTurn(s)); continue;
          }
          const canReroll = p.card === 'reroll' && E.canUseCard(s);
          if (moves.length === 1 && save.settings.autoMove && !canReroll) {
            stage.setMovable(moves); $('#g-hint').textContent = 'Moving your only token…';
            await wait(420 / speed()); stage.setMovable([]);
            if (!alive(g, id) || g.paused) continue;
            await doMove(g, moves[0].ti); continue;
          }
          stage.setMovable(moves);
          const r = await humanWait(g, 'move');
          stage.setMovable([]);
          if (!alive(g, id) || r === 'refresh' || s.phase !== 'move') continue;
          await doMove(g, r.ti);
        }
      }
    }
  } catch (e) {
    console.error(e);
    if (alive(g, id) && !g.s.over) { toast('Recovered from a hiccup'); await wait(400); if (alive(g, id)) runGame(g); }
    return;
  }
  if (alive(g, id) && g.s.over) { persistGame(); await wait(900); if (G === g) showResults(g); }
}

async function doRoll(g, id, power) {
  const s = g.s; const p = E.current(s);
  g.lastProgress = Date.now();
  setRoll(false); $('#g-roll').classList.remove('nudge');
  stage.avatarAct(p.id, 'throw'); A.sfx.shake();
  const value = forced != null ? forced : E.rollValue(s); forced = null;
  await stage.throwDice(E.controlled(s).color, value, power);
  if (!alive(g, id)) return;
  showDie(p.id, value);
  if (value === 6) A.sfx.six();
  await playEvents(g, E.applyRoll(s, value));
}

async function doMove(g, ti) {
  const ev = E.applyMove(g.s, ti);
  stage.parkDice();
  await playEvents(g, ev);
}

function isMe(pi) { const p = G.s.players[pi]; return p && p.kind === 'human' && !G.cfg.pass; }
function botSay(pi, list, chance) { const p = G.s.players[pi]; if (p?.kind === 'bot' && Math.random() < chance) setTimeout(() => G && bubble(pi, list[Math.floor(Math.random() * list.length)]), 350); }

async function playEvents(g, events) {
  const s = g.s;
  for (const e of events) {
    if (G !== g) return;
    g.lastProgress = Date.now();
    switch (e.type) {
      case 'roll':
        if (isMe(e.pi) && e.value === 6) { save.stats.sixes++; celebrate(ST.progress('six6')); vib(20); }
        if (e.value === 6) botSay(e.pi, ['🔥', '😎'], 0.15);
        break;
      case 'threeSixes': toast(`Three sixes! ${nameOf(e.pi)} loses the turn`); A.sfx.bad(); break;
      case 'noMove': if (s.players[e.pi].kind === 'human') toast('No moves possible'); await wait(450 / speed()); break;
      case 'noMoveCanReroll': toast('No moves. You can use your Reroll card!', 'purple'); break;
      case 'move':
        if (e.from < 0) A.sfx.leaveBase();
        await stage.animateMove(e, s);
        break;
      case 'capture': {
        A.sfx.capture(); vib(60);
        stage.avatarAct(e.by, 'cheer'); stage.avatarAct(e.pi, 'sad');
        const byMe = isMe(e.by) || (G.s.mode === 'team' && s.players[e.by].team === s.players[G.viewerId].team && !G.cfg.pass && isMe(G.viewerId) && s.players[e.by].id === E.controlled(s, G.viewerId).id);
        if (isMe(e.pi)) { toast(`${nameOf(e.by)} captured your token!`); setTimeout(() => A.sfx.captured(), 300); }
        else if (isMe(e.by) || byMe) { save.stats.captures++; G.myStats.captures++; celebrate(ST.progress('cap5')); bigCall('Captured!'); }
        else toast(`${nameOf(e.by)} captured ${nameOf(e.pi)}`);
        botSay(e.by, ['😎', '😂', '👍'], 0.4); botSay(e.pi, ['😭', '😡', 'Oops!'], 0.4);
        await stage.animateCapture(e, s);
        break;
      }
      case 'home':
        A.sfx.home(); stage.homeSparkle(e.pi, e.ti); vib(30);
        if (isMe(e.pi) || (s.mode === 'team' && isMe(G.viewerId) && e.pi !== G.viewerId && E.finishedAll(s.players[G.viewerId]))) { save.stats.home++; celebrate(ST.progress('home4')); }
        await wait(250 / speed());
        break;
      case 'card':
        A.sfx.card(); stage.updateOrbs(s);
        toast(`${isMe(e.pi) ? 'You' : nameOf(e.pi)} found a ${E.CARD_INFO[e.card].name} card ${CARD_ICON[e.card]}`, 'purple');
        break;
      case 'power':
        if (e.card === 'freeze') A.sfx.freeze(); else A.sfx.power();
        if (isMe(e.pi)) { save.stats.powers++; celebrate(ST.progress('power3')); }
        toast(powerText(e), 'purple');
        stage.layoutTokens(s, false);
        await wait(350 / speed());
        break;
      case 'swap': await stage.animateSwap(e, s); break;
      case 'finish':
        if (s.mode !== 'team') toast(`${nameOf(e.pi)} finished ${ord(e.rank)}!`, 'gold');
        else toast(`${nameOf(e.pi)} brought every token home!`, 'gold');
        stage.avatarAct(e.pi, 'cheer');
        break;
      case 'extraTurn': {
        const p = s.players[e.pi];
        if (p.kind === 'human') $('#g-hint').textContent = 'Bonus roll!';
        break;
      }
      case 'frozenSkip': toast(`${nameOf(e.pi)} is frozen and skips a turn ❄️`); await wait(500 / speed()); break;
      case 'turn': stage.parkDice(); break;
      default: break;
    }
    updatePanels();
  }
  stage.layoutTokens(s, false);
  persistGame();
}
function nameOf(pi) { const p = G.s.players[pi]; return p ? (isMe(pi) ? 'You' : p.name) : ''; }
function powerText(e) {
  const by = isMe(e.pi) ? 'You' : nameOf(e.pi);
  if (e.card === 'freeze') return `${by} froze ${nameOf(e.target.pi)} ❄️`;
  if (e.card === 'shield') return `${by} shielded a token 🛡️`;
  if (e.card === 'swap') return `${by} swapped places with ${nameOf(e.target.pi)} 🔄`;
  if (e.card === 'boost') return `${by} boosted 3 squares 🚀`;
  return `${by} rerolled 🎲`;
}

function persistGame() {
  if (!G) return;
  if (G.s.over) save.game = null; else save.game = { cfg: G.cfg, s: G.s };
  ST.save();
}

// ---- power cards (human) ----
function updateCardBtn() {
  const b = $('#g-card'); if (!G) { b.hidden = true; return; }
  const s = G.s; const p = E.current(s);
  const holder = G.cfg.pass ? p : s.players[G.viewerId];
  if (!holder || !holder.card || holder.kind !== 'human') { b.hidden = true; return; }
  b.hidden = false;
  $('#g-card-i').textContent = CARD_ICON[holder.card]; $('#g-card-n').textContent = E.CARD_INFO[holder.card].name;
  const usable = holder.id === p.id && E.canUseCard(s) && !!G.wait;
  b.classList.toggle('dim', !usable);
  $('#g-card-s').textContent = G.picking ? 'Tap to cancel' : usable ? 'Tap to use' : E.CARD_INFO[holder.card].when === 'after' ? 'Use after rolling' : 'Use on your turn';
}

async function cardFlow() {
  const g = G; if (!g) return;
  if (g.picking) { g.picking(null); return; }
  const s = g.s; const p = E.current(s);
  if (p.kind !== 'human' || !p.card) return;
  const info = E.CARD_INFO[p.card];
  if (!E.canUseCard(s) || !g.wait) { toast(info.when === 'after' ? 'Roll first, then use Reroll' : 'Use this card at the start of your turn, before rolling'); return; }
  const card = p.card; const t = E.cardTargets(s, card);
  let args = null;
  if (card === 'reroll') args = {};
  else if (card === 'freeze') {
    args = await new Promise((res) => {
      modal(`<h2>${CARD_ICON.freeze} Freeze</h2><p class="muted">${info.text}</p><div class="cardtgt">${t.players.map((id) => { const q = s.players[id]; return `<button data-a="${id}"><i class="c-${q.color}"></i><b>${esc(q.name)}</b></button>`; }).join('')}</div><div class="acts"><button class="btn ghost" data-a="x">Cancel</button></div>`,
        { onAction: (a, close) => { res(a === 'x' ? null : { target: +a }); close(); }, onClose: () => res(null) });
    });
  } else if (card === 'shield' || card === 'boost') {
    toast(`${CARD_ICON[card]} ${info.text} Tap one of your glowing tokens.`, 'purple');
    const tk = await pick(g, t.mine.map((x) => ({ pi: x.pi, ti: x.ti })));
    args = tk ? { ti: tk.ti } : null;
  } else if (card === 'swap') {
    const mineList = []; const seen = new Set();
    for (const pr of t.pairs) { const k = pr.a.pi + ':' + pr.a.ti; if (!seen.has(k)) { seen.add(k); mineList.push({ pi: pr.a.pi, ti: pr.a.ti }); } }
    toast('🔄 Swap: tap your token first', 'purple');
    const a = await pick(g, mineList);
    if (a) {
      toast('Now tap the rival token to swap with', 'purple');
      const b = await pick(g, t.pairs.filter((x) => x.a.ti === a.ti).map((x) => ({ pi: x.b.pi, ti: x.b.ti })));
      if (b) args = { ti: a.ti, target: b.pi, tti: b.ti };
    }
  }
  if (!args || G !== g) { updateCardBtn(); if (g.wait?.type === 'move') stage.setMovable(E.legalMoves(s)); return; }
  const ev = E.useCard(s, args);
  if (!ev.length) { toast('That card cannot be used there'); return; }
  const w = g.wait;
  await playEvents(g, ev);
  if (w && g.wait === w) w.resolve('refresh');
}
function pick(g, list) {
  return new Promise((res) => {
    const prev = [...stage.movable].map((k) => { const [pi, ti] = k.split(':').map(Number); return { pi, ti }; });
    stage.setMovable(list);
    g.picking = (t) => {
      if (t && !list.some((x) => x.pi === t.pi && x.ti === t.ti)) { A.sfx.bad(); return; }
      g.picking = null; stage.setMovable(prev); updateCardBtn(); res(t);
    };
    updateCardBtn();
  });
}

// ---- game HUD wiring ----
function wireGame() {
  $('#g-roll').onclick = () => { if (G?.wait?.type === 'roll') G.wait.resolve({ power: 0.9 + Math.random() * 0.4 }); };
  $('#g-card').onclick = () => { A.sfx.click(); cardFlow(); };
  $('#g-pause').onclick = () => { A.sfx.click(); openPause(); };
  $('#g-view').onclick = () => { A.sfx.click(); stage.seatView(stage.viewKind === 'seat' ? 'top' : 'seat'); toast(stage.viewKind === 'top' ? 'Top view' : 'Seat view'); };
  $('#g-sound').onclick = () => { const on = !(save.settings.sfx || save.settings.music); save.settings.sfx = on; save.settings.music = on; A.initAudio(); A.setSfx(on); A.setMusic(on); ST.save(); updateSoundBtn(); };
  const ep = $('#emoji-pick');
  ep.innerHTML = EMOJIS.map((e) => `<button>${e}</button>`).join('') + PHRASES.map((t) => `<button class="txt">${t}</button>`).join('');
  $('#g-emoji').onclick = (e) => { e.stopPropagation(); A.sfx.click(); ep.hidden = !ep.hidden; };
  ep.onclick = (e) => {
    const b = e.target.closest('button'); if (!b || !G) return;
    ep.hidden = true; A.sfx.emoji();
    const me = G.cfg.pass ? E.current(G.s).id : G.viewerId;
    bubble(me, b.textContent);
    const bots = G.s.players.filter((p) => p.kind === 'bot');
    if (bots.length && Math.random() < 0.45) { const r = bots[Math.floor(Math.random() * bots.length)]; setTimeout(() => G && bubble(r.id, ['😂', '😎', '👍', '🙏', 'Good game!', 'Watch this!'][Math.floor(Math.random() * 6)]), 1100); }
  };
  document.addEventListener('pointerdown', (e) => { if (!ep.hidden && !e.target.closest('#emoji-pick') && !e.target.closest('#g-emoji')) ep.hidden = true; });
  // shake to roll
  let lastShake = 0;
  window.addEventListener('devicemotion', (e) => {
    if (!save.settings.shake || G?.wait?.type !== 'roll') return;
    const a = e.accelerationIncludingGravity; if (!a) return;
    const m = Math.hypot(a.x || 0, a.y || 0, a.z || 0);
    if (m > 22 && Date.now() - lastShake > 1200) { lastShake = Date.now(); G.wait.resolve({ power: 1.3 }); }
  });
  document.addEventListener('visibilitychange', () => { A.suspend(document.hidden); if (document.hidden) persistGame(); });
  window.addEventListener('pagehide', () => { persistGame(); ST.save(true); });
  // keyboard: space/enter to roll, 1-4 to pick token, Esc to pause
  window.addEventListener('keydown', (e) => {
    if (e.target.closest && e.target.closest('input')) return;
    if (!G) return;
    if ((e.code === 'Space' || e.code === 'Enter') && G.wait?.type === 'roll') { e.preventDefault(); G.wait.resolve({ power: 1 }); }
    if (/^Digit[1-4]$/.test(e.code) && G.wait?.type === 'move') { const ti = +e.code.slice(5) - 1; const pl = E.controlled(G.s); onTokenTap({ pi: pl.id, ti }); }
    if (e.code === 'Escape' && !modals.length) openPause();
  });
  // watchdog: a turn that stalls without waiting for the player is restarted
  setInterval(() => {
    if (G && !G.paused && !G.wait && !G.picking && !G.s.over && !modals.length && !stage.diePlay && !stage.tweens.length && Date.now() - G.lastProgress > 20000) { G.lastProgress = Date.now(); console.warn('watchdog restart'); runGame(G); }
  }, 3000);
}
function updateSoundBtn() { const on = save.settings.sfx || save.settings.music; $('#g-sound use').setAttribute('href', on ? '#i-sound' : '#i-mute'); }

function openPause() {
  if (!G || G.s.over) return;
  G.paused = true;
  modal(`<p class="kicker">Paused</p><h2>Take a breath</h2><p class="muted">Your game is saved automatically, even if you close the app.</p>
    <div class="menu-list"><button class="btn gold big" data-a="resume">Resume</button><button class="btn ghost" data-a="rules">How to play</button><button class="btn ghost" data-a="settings">Settings</button><button class="btn ghost" data-a="restart">Restart table</button><button class="btn ghost" data-a="leave">Leave table</button></div>`, {
    onAction: (a, close) => {
      if (a === 'resume') close();
      if (a === 'rules') rulesModal();
      if (a === 'settings') settingsModal();
      if (a === 'restart') confirmModal('Restart this table?', 'The current game will be lost.', 'Restart', () => { close(); const cfg = G.cfg; leaveTable(false); startTable(cfg); });
      if (a === 'leave') { close(); leaveTable(true); }
    },
    onClose: () => { if (G) { G.paused = false; G.lastProgress = Date.now(); } },
  });
}

function leaveTable(keep) {
  if (!G) return;
  const g = G;
  if (keep && !g.s.over) persistGame(); else { save.game = null; ST.save(); }
  clearInterval(g.timer);
  g.wait?.resolve('refresh'); g.picking?.(null);
  G = null;
  stage.endGame(); stage.overview(false);
  $('#emoji-pick').hidden = true;
  showHall();
  if (keep && save.game) toast('Game saved. Tap Resume to continue.');
}

// ================= results =================
function showResults(g) {
  const s = g.s; const me = s.players[g.viewerId];
  const human = !g.cfg.pass;
  let title; let won = false; let coins = 0;
  const lvls = s.players.filter((p) => p.kind === 'bot').map((p) => LEVEL_X[p.level] || 1);
  const lx = lvls.length ? Math.max(...lvls) : 1;
  if (s.mode === 'team') { won = s.winnerTeam === me.team; title = won ? 'Your team wins!' : 'Your team lost'; }
  else { won = me.rank === 1; title = g.cfg.pass ? `${s.players[s.ranking[0]].name} wins!` : won ? 'Victory!' : `You finished ${ord(me.rank)}`; }
  save.stats.games++;
  const done = [...ST.progress('play2')];
  if (human) {
    const base = s.mode === 'team' ? (won ? 150 : 30) : [0, 150, 60, 30, 15][me.rank] || 15;
    coins = Math.round(base * lx) + g.myStats.captures * 5;
    if (won) {
      save.stats.wins++; save.stats.streak++; save.stats.bestStreak = Math.max(save.stats.bestStreak, save.stats.streak);
      done.push(...ST.progress('win1'));
      if (s.mode === 'quick') done.push(...ST.progress('quickwin'));
      if (s.mode === 'team') done.push(...ST.progress('teamwin'));
      if (s.players.some((p) => p.kind === 'bot' && p.level === 'hard')) done.push(...ST.progress('hardwin'));
    } else save.stats.streak = 0;
    save.coins += coins;
  }
  save.game = null; ST.save(true);
  if (won || g.cfg.pass) { A.sfx.win(); confetti(); } else A.sfx.lose();
  const order = s.mode === 'team' ? s.players.slice().sort((a, b) => a.rank - b.rank) : s.ranking.map((id) => s.players[id]);
  const rows = order.map((p, i) => `<div class="row ${p.id === g.viewerId && human ? 'me' : ''}" style="animation-delay:${i * 0.08}s"><div class="pos">${s.mode === 'team' ? (p.rank === 1 ? '★' : '·') : i + 1}</div><span class="em">${p.avatar || '🙂'}</span><div class="nm"><b>${esc(p.name)}</b><small>${CNAME[p.color]} · ${p.stats.captures} captures · ${p.stats.sixes} sixes</small></div></div>`).join('');
  const dtxt = done.length ? `<p class="muted" style="text-align:center;margin-top:10px">Challenge complete: ${done.map((c) => ST.CHALLENGES[c.id].text).join(', ')}. Claim it in Challenges.</p>` : '';
  modal(`<div class="result-title"><span class="crown">${won || g.cfg.pass ? '👑' : '🎲'}</span><h2>${esc(title)}</h2></div><div class="podium">${rows}</div>
    ${human ? `<div class="earn"><span class="coin"></span>+<span id="earn">0</span></div>` : ''}${dtxt}
    <div class="acts"><button class="btn ghost" data-a="hall">Back to hall</button><button class="btn gold" data-a="again">Play again</button></div>`, {
    noClose: true,
    onAction: (a, close) => { close(); const cfg = g.cfg; leaveTable(false); if (a === 'again') startTable(cfg); },
  });
  if (human && coins) countUp($('#earn'), coins);
}
function countUp(el, n) { let v = 0; const step = Math.max(1, Math.round(n / 30)); A.sfx.coins(); const t = setInterval(() => { v = Math.min(n, v + step); if (el) el.textContent = v; if (v >= n) clearInterval(t); }, 30); }

// ================= modals =================
const modals = [];
function modal(html, opts = {}) {
  const back = document.createElement('div'); back.className = 'mback';
  back.innerHTML = `<div class="modal" role="dialog" aria-modal="true">${opts.noClose ? '' : '<button class="ibtn x" data-a="__x" aria-label="Close"><svg><use href="#i-close"/></svg></button>'}${html}</div>`;
  $('#modal-root').appendChild(back);
  const m = { back, opts, closed: false };
  const close = () => { if (m.closed) return; m.closed = true; back.remove(); const i = modals.indexOf(m); if (i >= 0) modals.splice(i, 1); opts.onClose?.(); syncGuard(); };
  m.close = close;
  back.addEventListener('click', (e) => {
    const b = e.target.closest('[data-a]');
    if (b) { if (b.dataset.a === '__x') { A.sfx.click(); close(); return; } A.sfx.click(); opts.onAction?.(b.dataset.a, close, b); return; }
    if (e.target === back && !opts.noClose) close();
  });
  modals.push(m); syncGuard();
  return m;
}
function confirmModal(title, text, yes, fn) {
  modal(`<h2>${title}</h2><p class="muted">${text}</p><div class="acts"><button class="btn ghost" data-a="no">Cancel</button><button class="btn gold" data-a="yes">${yes}</button></div>`, { onAction: (a, close) => { close(); if (a === 'yes') fn(); } });
}

function rulesModal() {
  modal(`<p class="kicker">How to play</p><h2>Ludo Royale</h2><div class="rules">
  <h3>Goal</h3><p>Move all your tokens around the board and into the centre before your rivals.</p>
  <h3>Your turn</h3><ul><li>Tap <b>ROLL</b> or swipe up on the board to throw the dice.</li><li>You need a <b>6</b> to bring a token out of your base.</li><li>Tap a glowing token to move it. With one choice, it moves on its own.</li><li>A <b>6</b>, a capture or reaching home gives you another roll. Three 6s in a row ends your turn.</li></ul>
  <h3>Capturing</h3><p>Land on a rival token to send it back to its base. Tokens on star squares and start squares are safe.</p>
  <h3>Getting home</h3><p>After one lap, tokens turn into your coloured home lane. You need the exact number to reach the centre.</p>
  <h3>Tables</h3><ul><li><b>Quick Ludo</b>: 2 tokens each, one already out, 15 seconds per turn.</li><li><b>Team 2v2</b>: partners sit opposite. When you finish, you roll for your partner.</li><li><b>Pass & Play</b>: everyone shares this device.</li></ul>
  <h3>Power cards</h3><ul><li>🛡️ <b>Shield</b>: a token cannot be captured for 2 of your turns.</li><li>🚀 <b>Boost</b>: move a token 3 squares, then roll.</li><li>🔄 <b>Swap</b>: trade places with a rival token on the track.</li><li>❄️ <b>Freeze</b>: a rival skips their next turn.</li><li>🎲 <b>Reroll</b>: throw the dice again after rolling.</li></ul>
  <h3>Controls</h3><p>Use the eye button to switch between seat view and top view. On a keyboard: Space rolls, 1–4 picks a token, Esc pauses.</p>
  </div><div class="acts"><button class="btn gold" data-a="ok">Got it</button></div>`, { onAction: (a, close) => close() });
}

function settingsModal() {
  const st = save.settings;
  const render = () => `<p class="kicker">Settings</p><h2>Preferences</h2>
    ${tog('sfx', 'Sound effects', 'Dice, tokens and table sounds.', st.sfx)}
    ${tog('music', 'Music', 'Soft lounge music in the hall.', st.music)}
    ${tog('vibrate', 'Vibration', 'Feel captures and sixes.', st.vibrate)}
    ${tog('autoMove', 'Auto-move', 'Move automatically when only one token can move.', st.autoMove)}
    ${tog('shake', 'Shake to roll', 'Shake your phone to throw the dice.', st.shake)}
    <div class="field"><label>Game speed</label>${seg('speed', [['normal', 'Normal'], ['fast', 'Fast']], st.speed)}</div>
    <div class="field"><label>Graphics</label>${seg('quality', [['auto', 'Auto'], ['high', 'High'], ['medium', 'Medium'], ['low', 'Low']], st.quality)}</div>
    <div class="acts"><button class="btn ghost" data-a="profile">Edit profile</button><button class="btn ghost" data-a="reset">Reset progress</button></div>
    <div class="acts"><button class="btn gold" data-a="done">Done</button></div>`;
  const m = modal(render(), {
    onAction: (a, close) => {
      if (a === 'done') close();
      if (a === 'profile') profileModal(false);
      if (a === 'reset') confirmModal('Reset all progress?', 'Coins, skins, stats and challenges will be cleared.', 'Reset', () => { const s2 = ST.reset(); Object.assign(save, s2); if (!G) renderHall(); toast('Progress reset'); close(); });
    },
  });
  const bind = () => {
    const card = $('.modal', m.back);
    $$('.sw', card).forEach((b) => b.onclick = async () => {
      const k = b.dataset.t; st[k] = !st[k];
      if (k === 'sfx') A.setSfx(st.sfx);
      if (k === 'music') { A.initAudio(); A.setMusic(st.music); }
      if (k === 'shake' && st.shake && typeof DeviceMotionEvent !== 'undefined' && DeviceMotionEvent.requestPermission) { try { await DeviceMotionEvent.requestPermission(); } catch (e) { /* denied */ } }
      ST.save(); A.sfx.click(); refresh();
    });
    $$('.seg', card).forEach((sg) => sg.onclick = (e) => {
      const b = e.target.closest('button'); if (!b) return; st[sg.dataset.k] = b.dataset.v; ST.save(); A.sfx.click();
      if (sg.dataset.k === 'speed') stage.speed = speed();
      if (sg.dataset.k === 'quality') { stage.autoQuality = st.quality === 'auto'; stage.applyQuality(st.quality === 'auto' ? initialQuality() : st.quality); if (G) relayout(); }
      refresh();
    });
  };
  const refresh = () => { $('.modal', m.back).innerHTML = '<button class="ibtn x" data-a="__x" aria-label="Close"><svg><use href="#i-close"/></svg></button>' + render(); bind(); if (G) updateSoundBtn(); };
  bind();
}

function profileModal(first) {
  let av = save.profile.avatar;
  const m = modal(`<p class="kicker">${first ? 'Welcome to the hall' : 'Profile'}</p><h2>${first ? 'What should we call you?' : 'Your profile'}</h2>
    <div class="field"><label>Name</label><input class="inp" id="pf-name" maxlength="14" placeholder="Your name" value="${esc(save.profile.name)}"></div>
    <div class="field"><label>Avatar</label><div class="avs">${AVATARS.map((a) => `<button data-v="${a}" class="${a === av ? 'on' : ''}">${a}</button>`).join('')}</div></div>
    <div class="acts"><button class="btn gold" data-a="save">${first ? 'Enter the hall' : 'Save'}</button></div>`, {
    noClose: first,
    onAction: (a, close) => {
      if (a !== 'save') return;
      const n = $('#pf-name').value.trim().slice(0, 14);
      save.profile.name = n || 'Player'; save.profile.avatar = av; ST.save(); renderHall(); close();
      if (first) toast('Tap any table to take a seat, or press Quick Play', 'gold');
    },
  });
  $$('.avs button', m.back).forEach((b) => b.onclick = () => { av = b.dataset.v; $$('.avs button', m.back).forEach((x) => x.classList.toggle('on', x === b)); A.sfx.click(); });
  if (!first) setTimeout(() => $('#pf-name')?.focus(), 50);
}

function shopModal() {
  let tab = 'dice';
  const swatch = (kind, id, it) => {
    if (kind === 'dice') return `<div class="sw8" style="background:${it.body};color:${it.pip}">⚅</div>`;
    if (kind === 'felt') return `<div class="sw8" style="background:${it.hex}"></div>`;
    return `<div class="sw8" style="background:radial-gradient(circle at 35% 30%,#ff7a7f,#b3122b)">${{ pawn: '♟', crown: '👑', gem: '💎' }[id]}</div>`;
  };
  const render = () => {
    const items = SKINS[tab];
    return `<p class="kicker">Royal shop</p><h2>Make it yours</h2><p class="muted">Coins come from playing. Nothing here costs real money.</p>
    <div class="coins" style="display:inline-flex"><span class="coin"></span><b>${save.coins.toLocaleString()}</b></div>
    <div class="seg tabs">${[['dice', 'Dice'], ['tokens', 'Tokens'], ['felt', 'Table']].map(([k, l]) => `<button data-tab="${k}" class="${tab === k ? 'on' : ''}">${l}</button>`).join('')}</div>
    <div class="grid-items">${Object.entries(items).map(([id, it]) => {
      const own = save.owned[tab].includes(id); const eq = save.equip[tab] === id;
      const btn = eq ? '<button class="btn ghost small" disabled>Equipped</button>' : own ? `<button class="btn ghost small" data-a="eq:${id}">Equip</button>` : `<button class="btn gold small" data-a="buy:${id}" ${save.coins < it.price ? 'disabled' : ''}>${it.price} coins</button>`;
      return `<div class="item ${eq ? 'eq' : ''}">${swatch(tab, id, it)}<b>${it.name}</b>${btn}</div>`;
    }).join('')}</div><p class="muted" style="margin-top:12px">New skins show at your next table.</p>`;
  };
  const m = modal(render(), {
    onAction: (a) => {
      const [op, id] = a.split(':');
      if (op === 'buy') { const it = SKINS[tab][id]; if (save.coins < it.price) return; save.coins -= it.price; save.owned[tab].push(id); save.equip[tab] = id; A.sfx.coins(); toast(`${it.name} unlocked!`, 'gold'); }
      if (op === 'eq') save.equip[tab] = id;
      ST.save(); renderHall(); refresh();
    },
  });
  const refresh = () => { $('.modal', m.back).innerHTML = '<button class="ibtn x" data-a="__x" aria-label="Close"><svg><use href="#i-close"/></svg></button>' + render(); bindTabs(); };
  const bindTabs = () => $$('[data-tab]', m.back).forEach((b) => b.onclick = () => { tab = b.dataset.tab; A.sfx.click(); refresh(); });
  bindTabs();
}

function dailyModal() {
  const render = () => {
    const d = ST.rollDaily(); const s = save.stats;
    const now = new Date(); const mid = new Date(now); mid.setHours(24, 0, 0, 0); const left = Math.max(0, mid - now);
    const hh = Math.floor(left / 3600000); const mm = Math.floor((left % 3600000) / 60000);
    return `<p class="kicker">Daily challenges</p><h2>Today’s tasks</h2><p class="muted">New challenges in ${hh}h ${mm}m.</p>
    ${d.list.map((c) => { const def = ST.CHALLENGES[c.id]; const pct = Math.round((c.progress / def.goal) * 100); const can = !c.claimed && c.progress >= def.goal;
      return `<div class="ch"><div class="top"><b>${def.text}</b><span class="rw"><span class="coin"></span>${def.reward}</span></div><div class="bar"><i style="width:${pct}%"></i></div>
      <div class="top" style="margin-top:8px"><small class="muted" style="margin:0">${c.progress}/${def.goal}</small>${c.claimed ? '<small style="color:var(--gold2)">Claimed ✓</small>' : can ? `<button class="btn gold small" data-a="claim:${c.id}">Claim</button>` : ''}</div></div>`; }).join('')}
    <h2 style="font-size:18px;margin-top:18px">Your record</h2>
    <div class="stats"><div><b>${s.games}</b><small>Games</small></div><div><b>${s.wins}</b><small>Wins</small></div><div><b>${s.games ? Math.round((s.wins / s.games) * 100) : 0}%</b><small>Win rate</small></div>
    <div><b>${s.captures}</b><small>Captures</small></div><div><b>${s.sixes}</b><small>Sixes</small></div><div><b>${s.bestStreak}</b><small>Best streak</small></div></div>`;
  };
  const m = modal(render(), {
    onAction: (a) => {
      const [op, id] = a.split(':');
      if (op === 'claim') { const n = ST.claim(id); if (n) { A.sfx.coins(); toast(`+${n} coins`, 'gold'); renderHall(); } $('.modal', m.back).innerHTML = '<button class="ibtn x" data-a="__x" aria-label="Close"><svg><use href="#i-close"/></svg></button>' + render(); }
    },
  });
}

function celebrate(done) { for (const c of done) { toast(`Challenge complete: ${ST.CHALLENGES[c.id].text}`, 'gold'); A.sfx.coins(); } }

// ================= toasts, calls, confetti =================
function toast(text, kind = '') {
  const root = $('#toasts');
  while (root.children.length > 2) root.firstChild.remove();
  const t = document.createElement('div'); t.className = 'toast ' + kind; t.textContent = text; root.appendChild(t);
  setTimeout(() => { t.classList.add('out'); setTimeout(() => t.remove(), 320); }, 2600);
}
function bigCall(text) { const d = document.createElement('div'); d.className = 'bigcall'; d.textContent = text; document.body.appendChild(d); setTimeout(() => d.remove(), 1250); }
function confetti() {
  const cv = $('#confetti'); const ctx = cv.getContext('2d'); const dpr = Math.min(2, devicePixelRatio || 1);
  cv.width = innerWidth * dpr; cv.height = innerHeight * dpr; ctx.scale(dpr, dpr);
  const cols = ['#e4b75a', '#fff0bf', '#e0393f', '#22b062', '#f5bb12', '#2f7fe6'];
  const P = Array.from({ length: 160 }, () => ({ x: Math.random() * innerWidth, y: -20 - Math.random() * innerHeight * 0.5, vx: (Math.random() - 0.5) * 2, vy: 2 + Math.random() * 3, r: Math.random() * 6, s: 4 + Math.random() * 6, c: cols[Math.floor(Math.random() * cols.length)] }));
  const t0 = performance.now();
  const step = (t) => {
    ctx.clearRect(0, 0, innerWidth, innerHeight);
    for (const p of P) { p.x += p.vx; p.y += p.vy; p.r += 0.1; ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.r); ctx.fillStyle = p.c; ctx.fillRect(-p.s / 2, -p.s / 4, p.s, p.s / 2); ctx.restore(); }
    if (t - t0 < 4200) requestAnimationFrame(step); else ctx.clearRect(0, 0, innerWidth, innerHeight);
  };
  requestAnimationFrame(step);
}

// ================= back button (Android / browser) =================
// One guard entry is kept in history while anything can be "backed out of" (a game, a sheet, a modal).
// It is never removed by script (that raced with new entries); at the hall root a back press simply exits.
let guard = false;
function needGuard() { return !!(G || modals.length || !$('#sheet').hidden); }
function syncGuard() { if (needGuard() && !guard) { history.pushState({ guard: 1 }, ''); guard = true; } }
window.addEventListener('popstate', () => {
  guard = false;
  const top = modals[modals.length - 1];
  if (top) { if (!top.opts.noClose) top.close(); }
  else if (!$('#sheet').hidden) closeSetup();
  else if (G) openPause();
  else { history.back(); return; } // nothing to close: leave like a normal back press
  syncGuard();
});

// ================= errors =================
window.addEventListener('error', (e) => console.error('error', e.message));
window.addEventListener('unhandledrejection', (e) => console.error('rejection', e.reason));

// Debug hooks for automated tests
window.LR = { E, get G() { return G; }, get stage() { return stage; }, save, startTable, leaveTable, toast, force: (v) => (forced = v) };

if ('serviceWorker' in navigator && location.protocol === 'https:' && !/claude|usercontent/.test(location.host)) {
  window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
}

boot();
