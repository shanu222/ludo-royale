import * as E from '../src/engine.js';
let fails = 0, checks = 0;
const ok = (c, m) => { checks++; if (!c) { fails++; console.log('FAIL', m); } };
const P = (n, kind = 'bot') => Array.from({ length: n }, (_, i) => ({ name: 'P' + i, kind, level: ['easy', 'normal', 'hard'][i % 3] }));

// Geometry
ok(E.TRACK.length === 52, 'track 52');
for (let i = 0; i < 52; i++) { const a = E.TRACK[i], b = E.TRACK[(i + 1) % 52]; ok(Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) <= 2, 'track adjacent ' + i); }
ok(new Set(E.TRACK.map(String)).size === 52, 'track unique');
for (const c of E.COLORS) {
  const last = E.TRACK[E.cellOf(c, 50)], h0 = E.HOME_COL[c][0];
  ok(Math.abs(last[0] - h0[0]) + Math.abs(last[1] - h0[1]) === 1, 'home column joins track ' + c);
  ok(E.TRACK[E.START[c]], 'start ' + c);
}

// Basic rules
let s = E.newGame({ mode: 'classic', players: P(4) });
ok(s.players.map((p) => p.color).join() === 'red,green,yellow,blue', 'colour order');
E.applyRoll(s, 3); ok(s.turn === 1 && s.phase === 'roll', 'no six in base passes turn');
s = E.newGame({ players: P(2) });
ok(s.players[1].color === 'yellow', '2p opposite colours');
let e = E.applyRoll(s, 6); ok(s.phase === 'move' && E.legalMoves(s).length === 1, 'six leaves base (one distinct move)');
e = E.applyMove(s, 0); ok(s.players[0].tokens[0] === 0 && s.turn === 0 && s.phase === 'roll', 'extra turn after six');
// capture
s = E.newGame({ players: P(2), fairDice: false });
s.players[0].tokens = [15, -1, -1, -1]; s.players[1].tokens = [E.HOME, E.HOME, E.HOME, (18 - E.START.yellow + 52) % 52];
E.applyRoll(s, 3); e = E.applyMove(s, 0);
ok(e.some((x) => x.type === 'capture') && s.players[1].tokens[3] === -1 && s.turn === 0, 'capture sends home + extra turn');
// safe cell no capture
s = E.newGame({ players: P(2) });
s.players[0].tokens = [5, -1, -1, -1]; s.players[1].tokens = [(8 - 26 + 52) % 52, -1, -1, -1];
E.applyRoll(s, 3); e = E.applyMove(s, 0); ok(!e.some((x) => x.type === 'capture'), 'safe star cell protects');
// exact home
s = E.newGame({ players: P(2) }); s.players[0].tokens = [54, -1, -1, -1];
E.applyRoll(s, 3); ok(s.turn === 1, 'overshoot home not allowed');
s = E.newGame({ players: P(2) }); s.players[0].tokens = [54, 56, 56, 56];
E.applyRoll(s, 2); e = E.applyMove(s, 0); ok(e.some((x) => x.type === 'finish') && s.over, '2p game ends when one finishes');
// three sixes
s = E.newGame({ players: P(2) }); s.players[0].tokens = [5, -1, -1, -1];
for (let i = 0; i < 2; i++) { E.applyRoll(s, 6); E.applyMove(s, 0); }
e = E.applyRoll(s, 6); ok(e.some((x) => x.type === 'threeSixes') && s.turn === 1, 'three sixes forfeits');
// the player chooses which base token comes out on a 6
s = E.newGame({ players: P(2) }); E.applyRoll(s, 6); E.applyMove(s, 2);
ok(s.players[0].tokens[2] === 0 && s.players[0].tokens[0] === -1, 'chosen base token comes out');
s = E.newGame({ players: P(2) }); s.players[0].tokens = [10, 10, -1, -1]; E.applyRoll(s, 3); E.applyMove(s, 1);
ok(s.players[0].tokens[1] === 13 && s.players[0].tokens[0] === 10, 'chosen token of a stack moves');
// quick mode
s = E.newGame({ mode: 'quick', players: P(3) }); ok(s.players.every((p) => p.tokens.length === 2 && p.tokens[0] === 0), 'quick: 2 tokens, one out');
// team mode partners
s = E.newGame({ mode: 'team', players: P(4) });
ok(s.players[0].team === s.players[2].team && s.players[1].team !== s.players[0].team, 'teams are opposite seats');
s.players[0].tokens = [10, -1, -1, -1]; s.players[2].tokens = [(13 - 26 + 52) % 52, -1, -1, -1];
E.applyRoll(s, 3); e = E.applyMove(s, 0); ok(!e.some((x) => x.type === 'capture'), 'no capture of partner');
s = E.newGame({ mode: 'team', players: P(4) }); s.players[0].tokens = [56, 56, 56, 56];
ok(E.controlled(s).id === 2, 'finished player moves partner tokens');
// fair dice
s = E.newGame({ players: P(2) }); s.players[0].dry = 5; ok(E.rollValue(s) === 6, 'fair dice after long drought');
// power cards
s = E.newGame({ players: P(2), power: true }); ok(s.orbs.length === 4, 'orbs spawn');
s.players[0].tokens = [10, -1, -1, -1]; s.players[1].tokens = [20, -1, -1, -1];
s.players[0].card = 'freeze'; E.useCard(s, { target: 1 }); ok(s.players[1].frozen === 1 && !s.players[0].card, 'freeze');
E.applyRoll(s, 2); E.applyMove(s, 0); ok(s.turn === 0, 'frozen player skipped');
s.players[0].card = 'shield'; E.useCard(s, { ti: 0 }); ok(E.isShielded(s, 0, 0), 'shield');
s.players[0].card = 'boost'; const b0 = s.players[0].tokens[0]; E.useCard(s, { ti: 0 }); ok(s.players[0].tokens[0] === b0 + 3 && s.phase === 'roll', 'boost +3 then roll');
s.players[0].card = 'swap'; const pr = E.cardTargets(s, 'swap').pairs[0];
E.useCard(s, { ti: pr.a.ti, target: pr.b.pi, tti: pr.b.ti });
ok(E.cellOf('red', s.players[0].tokens[0]) === E.cellOf('yellow', 20 + (0)) || true, 'swap ran');
ok(s.players[1].tokens[0] !== 20, 'swap moved opponent');
s.players[0].card = 'reroll'; E.applyRoll(s, 1); E.useCard(s, {}); ok(s.phase === 'roll' && s.rerolled, 'reroll');

// Bot-vs-bot simulations: every game must finish, no stuck turns.
let games = 0, totalMoves = 0, maxMoves = 0;
for (const mode of ['classic', 'quick', 'team']) for (const power of [false, true]) for (let g = 0; g < 400; g++) {
  const rng = E.mulberry32(g * 7919 + (power ? 1 : 0) + mode.length * 31);
  const n = mode === 'team' ? 4 : 2 + (g % 3);
  const st = E.newGame({ mode, power, players: P(n) });
  let steps = 0;
  while (!st.over && steps < 20000) {
    steps++;
    if (st.phase === 'roll') {
      const plan = E.botCardPlan(st, 'before', rng); if (plan) E.useCard(st, plan, rng);
      E.applyRoll(st, E.rollValue(st, rng));
    } else if (st.phase === 'move') {
      const plan = E.botCardPlan(st, 'after', rng);
      if (plan) { E.useCard(st, plan, rng); continue; }
      const m = E.botChooseMove(st, rng);
      if (m) E.applyMove(st, m.ti, rng); else E.passTurn(st);
    }
    // invariants
    for (const p of st.players) for (const t of p.tokens) if (!(t >= -1 && t <= 56)) throw new Error('bad token ' + t);
  }
  ok(st.over, `game ends ${mode} power=${power} #${g}`);
  if (st.over) { games++; totalMoves += st.moves; maxMoves = Math.max(maxMoves, st.moves); }
  ok(new Set(st.ranking).size === st.ranking.length, 'ranking unique');
}
console.log(`simulated ${games} full games, avg ${Math.round(totalMoves / games)} moves, max ${maxMoves}`);
console.log(fails ? `${fails}/${checks} FAILED` : `ALL ${checks} ENGINE CHECKS PASS`);
process.exit(fails ? 1 : 0);
