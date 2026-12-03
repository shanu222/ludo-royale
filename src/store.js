// Local progress: profile, coins, skins, stats, settings, daily challenges, saved game.
const KEY = 'ludoroyale.v1';

export const CHALLENGES = {
  win1: { text: 'Win a game', goal: 1, reward: 120 },
  cap5: { text: 'Capture 5 tokens', goal: 5, reward: 100 },
  six6: { text: 'Roll 6 sixes', goal: 6, reward: 80 },
  home4: { text: 'Bring 4 tokens home', goal: 4, reward: 100 },
  power3: { text: 'Use 3 power cards', goal: 3, reward: 120 },
  play2: { text: 'Play 2 games to the end', goal: 2, reward: 80 },
  quickwin: { text: 'Win a Quick Ludo game', goal: 1, reward: 150 },
  hardwin: { text: 'Win against a Hard bot', goal: 1, reward: 200 },
  teamwin: { text: 'Win a Team 2v2 game', goal: 1, reward: 150 },
};

const DEFAULT = () => ({
  v: 1,
  profile: { name: '', avatar: '🦁', hair: 0 },
  coins: 200,
  owned: { dice: ['ivory'], felt: ['emerald'], tokens: ['pawn'] },
  equip: { dice: 'ivory', felt: 'emerald', tokens: 'pawn' },
  settings: { sfx: true, music: true, vibrate: true, quality: 'auto', speed: 'normal', autoMove: false, shake: false, hints: true, chat: true },
  stats: { games: 0, wins: 0, captures: 0, sixes: 0, home: 0, powers: 0, streak: 0, bestStreak: 0 },
  daily: null,
  game: null,
  last: { players: 4, level: 'normal', color: 'red' },
});

let mem = null;
export function load() {
  if (mem) return mem;
  let s = null;
  try { s = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) { s = null; }
  const d = DEFAULT();
  if (!s || s.v !== 1) s = d;
  // merge new defaults into old saves
  for (const k of Object.keys(d)) if (s[k] === undefined) s[k] = d[k];
  for (const k of ['profile', 'settings', 'stats', 'owned', 'equip', 'last']) s[k] = { ...d[k], ...s[k] };
  if (s.settings.autoMoveV !== 2) { s.settings.autoMove = false; s.settings.autoMoveV = 2; }
  mem = s; rollDaily();
  return mem;
}

let saveTimer = null;
export function save(now = false) {
  const write = () => { try { localStorage.setItem(KEY, JSON.stringify(mem)); } catch (e) { /* storage full or blocked: keep playing */ } };
  clearTimeout(saveTimer);
  if (now) write(); else saveTimer = setTimeout(write, 120);
}

export function today() { const d = new Date(); return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`; }

export function rollDaily() {
  const t = today();
  if (mem.daily && mem.daily.date === t) return mem.daily;
  let h = 0; for (const c of t) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  const ids = Object.keys(CHALLENGES); const pick = [];
  while (pick.length < 3) { h = (h * 1103515245 + 12345) >>> 0; const id = ids[h % ids.length]; if (!pick.includes(id)) pick.push(id); }
  mem.daily = { date: t, list: pick.map((id) => ({ id, progress: 0, claimed: false })) };
  save();
  return mem.daily;
}

// Returns list of challenges that just completed.
export function progress(id, n = 1) {
  rollDaily();
  const done = [];
  for (const c of mem.daily.list) {
    if (c.id !== id || c.claimed) continue;
    const goal = CHALLENGES[id].goal; const before = c.progress;
    c.progress = Math.min(goal, c.progress + n);
    if (before < goal && c.progress >= goal) done.push(c);
  }
  save();
  return done;
}

export function claim(id) {
  const c = mem.daily.list.find((x) => x.id === id);
  if (!c || c.claimed || c.progress < CHALLENGES[id].goal) return 0;
  c.claimed = true; mem.coins += CHALLENGES[id].reward; save();
  return CHALLENGES[id].reward;
}

export function reset() { mem = DEFAULT(); rollDaily(); save(true); return mem; }
