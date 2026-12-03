// Ludo Royale — pure rules engine (no DOM). Used by the game and by the tests.
// Progress per token: -1 = in base, 0..50 = main track, 51..55 = home column, 56 = home (finished).

export const COLORS = ['red', 'green', 'yellow', 'blue'];
export const START = { red: 0, green: 13, yellow: 26, blue: 39 };
export const SAFE_CELLS = [0, 8, 13, 21, 26, 34, 39, 47];
export const HOME = 56;
export const LAST_TRACK = 50;
export const CARDS = ['shield', 'boost', 'swap', 'freeze', 'reroll'];
export const CARD_INFO = {
  shield: { name: 'Shield', text: 'Protect one of your tokens on the track. Nobody can capture or swap it for 2 of your turns.', when: 'before' },
  boost: { name: 'Boost', text: 'Move one of your tokens 3 squares forward, then roll as normal.', when: 'before' },
  swap: { name: 'Swap', text: 'Swap places between one of your tokens and an opponent token on the track.', when: 'before' },
  freeze: { name: 'Freeze', text: 'Freeze an opponent. They skip their next turn.', when: 'before' },
  reroll: { name: 'Reroll', text: 'Did not like the roll? Throw the dice again.', when: 'after' },
};

// 15x15 grid path (x right, y down). Index 0 = red start square.
export const TRACK = [
  [1, 6], [2, 6], [3, 6], [4, 6], [5, 6], [6, 5], [6, 4], [6, 3], [6, 2], [6, 1], [6, 0], [7, 0], [8, 0],
  [8, 1], [8, 2], [8, 3], [8, 4], [8, 5], [9, 6], [10, 6], [11, 6], [12, 6], [13, 6], [14, 6], [14, 7], [14, 8],
  [13, 8], [12, 8], [11, 8], [10, 8], [9, 8], [8, 9], [8, 10], [8, 11], [8, 12], [8, 13], [8, 14], [7, 14], [6, 14],
  [6, 13], [6, 12], [6, 11], [6, 10], [6, 9], [5, 8], [4, 8], [3, 8], [2, 8], [1, 8], [0, 8], [0, 7], [0, 6],
];
export const HOME_COL = {
  red: [[1, 7], [2, 7], [3, 7], [4, 7], [5, 7]],
  green: [[7, 1], [7, 2], [7, 3], [7, 4], [7, 5]],
  yellow: [[13, 7], [12, 7], [11, 7], [10, 7], [9, 7]],
  blue: [[7, 13], [7, 12], [7, 11], [7, 10], [7, 9]],
};
export const HOME_SPOT = { red: [6.05, 7], green: [7, 6.05], yellow: [7.95, 7], blue: [7, 7.95] };
export const BASE_SPOTS = {
  red: [[1.8, 1.8], [4.2, 1.8], [1.8, 4.2], [4.2, 4.2]],
  green: [[10.8, 1.8], [13.2, 1.8], [10.8, 4.2], [13.2, 4.2]],
  yellow: [[10.8, 10.8], [13.2, 10.8], [10.8, 13.2], [13.2, 13.2]],
  blue: [[1.8, 10.8], [4.2, 10.8], [1.8, 13.2], [4.2, 13.2]],
};

export function cellOf(color, p) { return p >= 0 && p <= LAST_TRACK ? (START[color] + p) % 52 : -1; }

// Grid coordinate (cell centre, in cell units) for a token, before stacking offsets.
export function gridPos(color, p, ti) {
  if (p < 0) { const b = BASE_SPOTS[color][ti % 4]; return [b[0], b[1]]; }
  if (p <= LAST_TRACK) { const c = TRACK[cellOf(color, p)]; return [c[0] + 0.5, c[1] + 0.5]; }
  if (p < HOME) { const c = HOME_COL[color][p - 51]; return [c[0] + 0.5, c[1] + 0.5]; }
  const h = HOME_SPOT[color]; return [h[0] + 0.5, h[1] + 0.5];
}

export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a = (a + 0x6d2b79f5) >>> 0; let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const SEATS_FOR = { 2: [0, 2], 3: [0, 1, 2], 4: [0, 1, 2, 3] };

/**
 * opts: { mode: 'classic'|'quick'|'team', power: bool, fairDice: bool, threeSixes: bool,
 *         players: [{ color, name, kind: 'human'|'bot', level, avatar }] (2-4, any colours) }
 */
export function newGame(opts) {
  const mode = opts.mode || 'classic';
  const list = opts.players.slice(0, 4);
  if (mode === 'team' && list.length !== 4) throw new Error('Team mode needs 4 players');
  const per = mode === 'quick' ? 2 : 4;
  const players = list
    .map((p, i) => ({
      id: i, color: p.color || COLORS[SEATS_FOR[list.length][i]], name: p.name || 'Player ' + (i + 1),
      kind: p.kind || 'bot', level: p.level || 'normal', avatar: p.avatar || null,
      tokens: Array.from({ length: per }, (_, t) => (mode === 'quick' && t === 0 ? 0 : -1)),
      rank: 0, card: null, frozen: 0, dry: 0,
      stats: { captures: 0, captured: 0, sixes: 0, powers: 0, home: 0, rolls: 0 },
    }))
    .sort((a, b) => COLORS.indexOf(a.color) - COLORS.indexOf(b.color));
  players.forEach((p, i) => (p.id = i));
  const s = {
    v: 1, mode, power: !!opts.power, fairDice: opts.fairDice !== false, threeSixes: opts.threeSixes !== false,
    per, players, turn: 0, phase: 'roll', roll: null, sixes: 0, rerolled: false, boosted: false,
    ranking: [], orbs: [], shields: {}, over: false, winnerTeam: null, moves: 0, startedAt: Date.now(),
  };
  if (s.mode === 'team') players.forEach((p) => (p.team = COLORS.indexOf(p.color) % 2));
  else players.forEach((p) => (p.team = p.id + 10));
  if (s.power) { for (let i = 0; i < 4; i++) spawnOrb(s, Math.random); }
  return s;
}

export function clone(s) { return JSON.parse(JSON.stringify(s)); }

export function current(s) { return s.players[s.turn]; }
export function finishedAll(p) { return p.tokens.every((t) => t === HOME); }

// The player whose tokens the current player moves (team mode: partner once you are done).
export function controlled(s, pi = s.turn) {
  const p = s.players[pi];
  if (s.mode === 'team' && finishedAll(p)) {
    const mate = s.players.find((q) => q.team === p.team && q.id !== p.id);
    if (mate && !finishedAll(mate)) return mate;
  }
  return p;
}

function shieldKey(pi, ti) { return pi + ':' + ti; }
export function isShielded(s, pi, ti) { return (s.shields[shieldKey(pi, ti)] || 0) > 0; }

export function occupants(s, cell) {
  const out = [];
  if (cell < 0) return out;
  s.players.forEach((p) => p.tokens.forEach((t, ti) => { if (cellOf(p.color, t) === cell) out.push({ pi: p.id, ti }); }));
  return out;
}

export function legalMoves(s, roll = s.roll, who = controlled(s)) {
  const moves = [];
  if (roll == null) return moves;
  const seen = new Set();
  who.tokens.forEach((p, ti) => {
    let to;
    if (p === HOME) return;
    if (p < 0) { if (roll !== 6) return; to = 0; } else { to = p + roll; if (to > HOME) return; }
    // Two tokens on the same spot give the same move; offer it once.
    const sig = p + '>' + to;
    if (seen.has(sig)) return;
    seen.add(sig);
    const cell = cellOf(who.color, to);
    const captures = [];
    if (cell >= 0 && !SAFE_CELLS.includes(cell)) {
      for (const o of occupants(s, cell)) {
        const op = s.players[o.pi];
        if (op.team === who.team) continue;
        if (isShielded(s, o.pi, o.ti)) continue;
        captures.push(o);
      }
    }
    moves.push({ pi: who.id, ti, from: p, to, captures, cell, orb: s.power && cell >= 0 && s.orbs.includes(cell) });
  });
  return moves;
}

// Dice with optional bad-luck protection: after 3 dry turns stuck in base, a six is far more likely.
export function rollValue(s, rng = Math.random) {
  const p = controlled(s);
  const stuck = p.tokens.every((t) => t < 0 || t === HOME);
  if (s.fairDice && stuck) {
    if (p.dry >= 5) return 6;
    if (p.dry >= 3 && rng() < 0.5) return 6;
  }
  return 1 + Math.floor(rng() * 6);
}

function ev(list, e) { list.push(e); return e; }

export function applyRoll(s, value) {
  const events = [];
  if (s.over || s.phase !== 'roll') return events;
  const me = current(s);
  const who = controlled(s);
  s.roll = value; me.stats.rolls++;
  if (value === 6) { s.sixes++; me.stats.sixes++; } else s.sixes = s.sixes;
  const stuck = who.tokens.every((t) => t < 0 || t === HOME);
  if (stuck && value !== 6) who.dry++; else if (value === 6) who.dry = 0;
  ev(events, { type: 'roll', pi: me.id, value });
  if (value === 6 && s.sixes >= 3 && s.threeSixes) {
    ev(events, { type: 'threeSixes', pi: me.id });
    endTurn(s, events, false);
    return events;
  }
  const moves = legalMoves(s);
  s.phase = 'move';
  if (!moves.length) {
    // A reroll card can still save the turn.
    if (me.card === 'reroll' && !s.rerolled) { ev(events, { type: 'noMoveCanReroll', pi: me.id }); return events; }
    ev(events, { type: 'noMove', pi: me.id });
    endTurn(s, events, value === 6 && !stuck);
  }
  return events;
}

export function applyMove(s, ti, rng = Math.random) {
  const events = [];
  if (s.over || s.phase !== 'move') return events;
  let m = legalMoves(s).find((x) => x.ti === ti);
  if (!m) { // an equivalent token (same square, or another token in base): move the one that was chosen
    const eq = legalMoves(s).find((x) => x.from === controlled(s).tokens[ti]);
    if (eq) m = { ...eq, ti };
  }
  if (!m) return events;
  const extra = moveToken(s, m, events, rng);
  if (s.over) return events;
  endTurn(s, events, s.roll === 6 || extra);
  return events;
}

// Moves a token and resolves captures, orbs and finishing. Returns true if it earns an extra turn.
function moveToken(s, m, events, rng) {
  const who = s.players[m.pi];
  const me = current(s);
  const path = [];
  if (m.from < 0) path.push(0); else for (let p = m.from + 1; p <= m.to; p++) path.push(p);
  who.tokens[m.ti] = m.to;
  s.moves++;
  ev(events, { type: 'move', pi: who.id, ti: m.ti, from: m.from, to: m.to, path });
  let extra = false;
  for (const c of m.captures) {
    const victim = s.players[c.pi];
    const from = victim.tokens[c.ti];
    victim.tokens[c.ti] = -1;
    delete s.shields[shieldKey(c.pi, c.ti)];
    victim.stats.captured++; me.stats.captures++;
    ev(events, { type: 'capture', pi: c.pi, ti: c.ti, from, by: who.id });
    extra = true;
  }
  if (m.to === HOME) {
    who.stats.home++;
    ev(events, { type: 'home', pi: who.id, ti: m.ti });
    extra = true;
    checkFinish(s, who, events);
  }
  if (s.power && m.orb && s.orbs.includes(m.cell)) {
    s.orbs = s.orbs.filter((c) => c !== m.cell);
    if (!me.card) {
      me.card = CARDS[Math.floor(rng() * CARDS.length)];
      ev(events, { type: 'card', pi: me.id, card: me.card });
    }
    spawnOrb(s, rng);
  }
  return extra;
}

function checkFinish(s, p, events) {
  if (!finishedAll(p) || p.rank) return;
  if (s.mode === 'team') {
    const mate = s.players.find((q) => q.team === p.team && q.id !== p.id);
    p.rank = -1; // finished, waiting on partner
    ev(events, { type: 'finish', pi: p.id, rank: 0 });
    if (mate && finishedAll(mate)) { s.winnerTeam = p.team; finishGame(s, events); }
    return;
  }
  s.ranking.push(p.id);
  p.rank = s.ranking.length;
  ev(events, { type: 'finish', pi: p.id, rank: p.rank });
  const left = s.players.filter((q) => !q.rank);
  const humansLeft = left.filter((q) => q.kind === 'human');
  if (left.length <= 1 || (humansLeft.length === 0 && s.players.some((q) => q.kind === 'human'))) finishGame(s, events);
}

export function progressScore(p) { return p.tokens.reduce((a, t) => a + (t < 0 ? 0 : t + 4), 0); }

function finishGame(s, events) {
  if (s.mode === 'team') {
    s.players.forEach((p) => (p.rank = p.team === s.winnerTeam ? 1 : 2));
  } else {
    const rest = s.players.filter((q) => !q.rank).sort((a, b) => progressScore(b) - progressScore(a));
    for (const q of rest) { s.ranking.push(q.id); q.rank = s.ranking.length; }
  }
  s.over = true; s.phase = 'over';
  ev(events, { type: 'over', ranking: s.ranking.slice(), winnerTeam: s.winnerTeam });
}

function tickShields(s, pi) {
  for (const k of Object.keys(s.shields)) {
    if (+k.split(':')[0] === pi) { s.shields[k]--; if (s.shields[k] <= 0) delete s.shields[k]; }
  }
}

function endTurn(s, events, again) {
  const me = current(s);
  s.roll = null; s.rerolled = false; s.boosted = false;
  if (again && !s.over && !(me.rank > 0)) {
    s.phase = 'roll';
    ev(events, { type: 'extraTurn', pi: me.id });
    return;
  }
  tickShields(s, me.id);
  s.sixes = 0;
  let n = s.turn;
  for (let guard = 0; guard < 12; guard++) {
    n = (n + 1) % s.players.length;
    const q = s.players[n];
    if (q.rank > 0) continue;
    if (s.mode === 'team' && finishedAll(q) && finishedAll(controlled(s, n))) continue;
    if (q.frozen > 0) { q.frozen--; ev(events, { type: 'frozenSkip', pi: q.id }); continue; }
    break;
  }
  s.turn = n; s.phase = 'roll';
  ev(events, { type: 'turn', pi: n });
}

// Ends the turn when the player has no legal move (e.g. declined a reroll).
export function passTurn(s) {
  const events = [];
  if (s.over || s.phase !== 'move' || legalMoves(s).length) return events;
  const who = controlled(s);
  const stuck = who.tokens.every((t) => t < 0 || t === HOME);
  ev(events, { type: 'noMove', pi: current(s).id });
  endTurn(s, events, s.roll === 6 && !stuck);
  return events;
}

// ---------- Power-ups ----------
export function spawnOrb(s, rng = Math.random) {
  const used = new Set(s.orbs);
  const occupied = new Set();
  s.players.forEach((p) => p.tokens.forEach((t) => { const c = cellOf(p.color, t); if (c >= 0) occupied.add(c); }));
  const free = [];
  for (let c = 0; c < 52; c++) if (!SAFE_CELLS.includes(c) && !used.has(c) && !occupied.has(c)) free.push(c);
  if (free.length) s.orbs.push(free[Math.floor(rng() * free.length)]);
}

export function cardTargets(s, card) {
  const me = current(s);
  const who = controlled(s);
  const onTrack = (p) => p.tokens.map((t, ti) => ({ pi: p.id, ti, t })).filter((x) => x.t >= 0 && x.t <= LAST_TRACK);
  if (card === 'shield') return { mine: onTrack(who).filter((x) => !isShielded(s, x.pi, x.ti)) };
  if (card === 'boost') return { mine: who.tokens.map((t, ti) => ({ pi: who.id, ti, t })).filter((x) => x.t >= 0 && x.t + 3 <= HOME) };
  if (card === 'freeze') return { players: s.players.filter((q) => q.team !== me.team && !q.rank && !q.frozen).map((q) => q.id) };
  if (card === 'swap') {
    const mine = onTrack(who);
    const theirs = [];
    s.players.forEach((q) => { if (q.team !== who.team) onTrack(q).forEach((x) => { if (!isShielded(s, x.pi, x.ti)) theirs.push(x); }); });
    const pairs = [];
    for (const a of mine) for (const b of theirs) {
      const ca = cellOf(who.color, a.t); const cb = cellOf(s.players[b.pi].color, b.t);
      const newA = (cb - START[who.color] + 52) % 52; const newB = (ca - START[s.players[b.pi].color] + 52) % 52;
      if (newA <= LAST_TRACK && newB <= LAST_TRACK && ca !== cb) pairs.push({ a, b, newA, newB });
    }
    return { pairs };
  }
  if (card === 'reroll') return {};
  return {};
}

export function canUseCard(s) {
  const me = current(s);
  if (!s.power || !me.card || s.over) return false;
  const info = CARD_INFO[me.card];
  if (info.when === 'after') return s.phase === 'move' && !s.rerolled && s.roll != null;
  if (s.phase !== 'roll') return false;
  const t = cardTargets(s, me.card);
  if (me.card === 'shield' || me.card === 'boost') return t.mine.length > 0;
  if (me.card === 'freeze') return t.players.length > 0;
  if (me.card === 'swap') return t.pairs.length > 0;
  return false;
}

/** args: shield/boost {ti}; freeze {target}; swap {ti, target, tti}; reroll {value} */
export function useCard(s, args = {}, rng = Math.random) {
  const events = [];
  const me = current(s);
  const who = controlled(s);
  const card = me.card;
  if (!canUseCard(s)) return events;
  if (card === 'shield') {
    if (!cardTargets(s, 'shield').mine.some((x) => x.ti === args.ti)) return events;
    s.shields[shieldKey(who.id, args.ti)] = 2;
    ev(events, { type: 'power', card, pi: me.id, target: { pi: who.id, ti: args.ti } });
  } else if (card === 'freeze') {
    const q = s.players[args.target];
    if (!q || !cardTargets(s, 'freeze').players.includes(q.id)) return events;
    q.frozen = 1;
    ev(events, { type: 'power', card, pi: me.id, target: { pi: q.id } });
  } else if (card === 'swap') {
    const pair = cardTargets(s, 'swap').pairs.find((x) => x.a.ti === args.ti && x.b.pi === args.target && x.b.ti === args.tti);
    if (!pair) return events;
    const fromA = who.tokens[args.ti]; const fromB = s.players[args.target].tokens[args.tti];
    who.tokens[args.ti] = pair.newA; s.players[args.target].tokens[args.tti] = pair.newB;
    ev(events, { type: 'power', card, pi: me.id, target: { pi: args.target, ti: args.tti } });
    ev(events, { type: 'swap', a: { pi: who.id, ti: args.ti, from: fromA, to: pair.newA }, b: { pi: args.target, ti: args.tti, from: fromB, to: pair.newB } });
  } else if (card === 'boost') {
    const from = who.tokens[args.ti];
    if (!(from >= 0 && from + 3 <= HOME)) return events;
    const save = s.roll; s.roll = 3;
    const m = legalMoves(s, 3).find((x) => x.ti === args.ti) || legalMoves(s, 3).find((x) => x.from === from);
    s.roll = save;
    if (!m) return events;
    ev(events, { type: 'power', card, pi: me.id, target: { pi: who.id, ti: args.ti } });
    me.card = null; me.stats.powers++;
    moveToken(s, m, events, rng);
    s.boosted = true;
    return events;
  } else if (card === 'reroll') {
    s.rerolled = true; me.card = null; me.stats.powers++;
    ev(events, { type: 'power', card, pi: me.id });
    if (s.roll === 6 && s.sixes > 0) s.sixes--;
    s.phase = 'roll'; s.roll = null;
    return events;
  }
  me.card = null; me.stats.powers++;
  return events;
}

// ---------- Bot AI ----------
function threatsAt(s, cell, team) {
  // Number of enemy tokens 1..6 squares behind a track cell (they could land on it next roll).
  if (cell < 0 || SAFE_CELLS.includes(cell)) return 0;
  let n = 0;
  for (const q of s.players) {
    if (q.team === team) continue;
    q.tokens.forEach((t) => {
      if (t < 0) {
        if (START[q.color] === cell) n += 0.35; // could come out onto it on a six
        return;
      }
      if (t > LAST_TRACK) return;
      for (let d = 1; d <= 6; d++) if (t + d <= LAST_TRACK && cellOf(q.color, t + d) === cell) { n += 1; break; }
    });
  }
  return n;
}

export function scoreMove(s, m) {
  const who = s.players[m.pi];
  let sc = 0;
  if (m.from < 0) sc += 42;
  for (const c of m.captures) sc += 70 + s.players[c.pi].tokens[c.ti] * 0.9;
  if (m.to === HOME) sc += 55;
  else if (m.to > LAST_TRACK && m.from <= LAST_TRACK) sc += 38;
  if (m.cell >= 0 && SAFE_CELLS.includes(m.cell)) sc += 16;
  if (m.orb && !current(s).card) sc += 14;
  const fromCell = cellOf(who.color, m.from);
  const dangerNow = m.from >= 0 ? threatsAt(s, fromCell, who.team) : 0;
  const dangerNext = m.cell >= 0 ? threatsAt(s, m.cell, who.team) : 0;
  sc += dangerNow * (18 + m.from * 0.4);
  sc -= dangerNext * (22 + m.to * 0.45);
  sc += (m.to - Math.max(m.from, 0)) * 0.25 + m.to * 0.08;
  return sc;
}

export function botChooseMove(s, rng = Math.random) {
  const moves = legalMoves(s);
  if (!moves.length) return null;
  const lvl = current(s).level;
  if (lvl === 'easy' && rng() < 0.55) return moves[Math.floor(rng() * moves.length)];
  if (lvl === 'normal' && rng() < 0.12) return moves[Math.floor(rng() * moves.length)];
  const noise = lvl === 'hard' ? 2 : lvl === 'easy' ? 25 : 12;
  let best = null; let bs = -Infinity;
  for (const m of moves) { const v = scoreMove(s, m) + rng() * noise; if (v > bs) { bs = v; best = m; } }
  return best;
}

// Decide whether the bot plays its card now. Returns args for useCard or null.
export function botCardPlan(s, phase, rng = Math.random) {
  const me = current(s);
  if (!me.card || !canUseCard(s)) return null;
  if (me.level === 'easy' && rng() < 0.5) return null;
  const who = controlled(s);
  const card = me.card;
  if (phase === 'after' && card === 'reroll') {
    const moves = legalMoves(s);
    const best = moves.length ? Math.max(...moves.map((m) => scoreMove(s, m))) : -99;
    return best < 12 ? { prev: s.roll } : null;
  }
  if (phase !== 'before') return null;
  const t = cardTargets(s, card);
  if (card === 'freeze') {
    const ids = t.players.slice().sort((a, b) => progressScore(s.players[b]) - progressScore(s.players[a]));
    return ids.length ? { target: ids[0] } : null;
  }
  if (card === 'shield') {
    let best = null; let bv = 0.5;
    for (const x of t.mine) { const v = threatsAt(s, cellOf(who.color, x.t), who.team) * (1 + x.t / 30); if (v > bv) { bv = v; best = x; } }
    return best ? { ti: best.ti } : null;
  }
  if (card === 'boost') {
    const save = s.roll;
    const moves = legalMoves(s, 3);
    s.roll = save;
    let best = null; let bv = 20;
    for (const m of moves) { if (m.from < 0) continue; const v = scoreMove(s, m); if (v > bv) { bv = v; best = m; } }
    return best ? { ti: best.ti } : null;
  }
  if (card === 'swap') {
    let best = null; let bv = 14;
    for (const pr of t.pairs) {
      const gain = pr.newA - pr.a.t;
      const theirLoss = s.players[pr.b.pi].tokens[pr.b.ti] - pr.newB;
      const v = gain * 0.7 + theirLoss * 0.5 - threatsAt(s, cellOf(who.color, pr.newA), who.team) * 10;
      if (v > bv) { bv = v; best = pr; }
    }
    return best ? { ti: best.a.ti, target: best.b.pi, tti: best.b.ti } : null;
  }
  return null;
}
