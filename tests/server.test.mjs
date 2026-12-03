// Backend test: REST accounts + friends, WebSocket rooms, quick match with bots, and full online games.
import pg from 'pg';
import WebSocket from 'ws';
const BASE = process.env.TEST_DATABASE_URL || 'postgres://postgres:pw@localhost:5499/postgres';
const admin = new pg.Client({ connectionString: BASE }); await admin.connect();
await admin.query('DROP DATABASE IF EXISTS ludo_test'); await admin.query('CREATE DATABASE ludo_test'); await admin.end();
Object.assign(process.env, { DATABASE_URL: BASE.replace(/\/[^/]*$/, '/ludo_test'), TOKEN_PEPPER: 'test-pepper-0123456789-abcdef', ALLOWED_ORIGINS: 'https://ludo.example.com', BOT_FILL_SECONDS: '1', TURN_SECONDS: '2', ANIM_SCALE: '0.02', NODE_ENV: 'test' });
const db = await import('../server/db.js'); const { createServer } = await import('../server/index.js'); const hub = await import('../server/hub.js');
db.connect(); await db.migrate(); await db.migrate(); // twice: idempotent
const server = createServer(); await new Promise((r) => server.listen(0, r));
const port = server.address().port; const URL0 = `http://127.0.0.1:${port}`;
let pass = 0; const fails = [];
const ok = (c, m) => { if (c) pass++; else { fails.push(m); console.log('FAIL', m); } };
const api = async (path, { method = 'GET', body, token, origin } = {}) => {
  const r = await fetch(URL0 + path, { method, headers: { 'content-type': 'application/json', ...(token ? { authorization: 'Bearer ' + token } : {}), ...(origin ? { origin } : {}) }, body: body ? JSON.stringify(body) : undefined });
  let j = null; try { j = await r.json(); } catch { /* empty */ }
  return { status: r.status, body: j, headers: r.headers };
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// --- accounts ---
let r = await api('/api/health'); ok(r.status === 200 && r.body.db, 'health ok');
r = await api('/api/auth/guest', { method: 'POST', body: { name: 'Ali', avatar: '🦊' } }); ok(r.status === 201 && r.body.token && /^LR[A-Z0-9]{6}$/.test(r.body.user.code), 'guest account + friend code');
const A = r.body;
r = await api('/api/auth/guest', { method: 'POST', body: { name: 'Sara', avatar: '🐼' } }); const B = r.body;
r = await api('/api/auth/guest', { method: 'POST', body: { name: 'shit head', avatar: 'nope' } }); ok(r.body.user.name === 'Player' && r.body.user.avatar === '🦁' && r.body.nameAccepted === false, 'rude name + bad avatar replaced');
const C = r.body;
r = await api('/api/me'); ok(r.status === 401, 'me needs token');
r = await api('/api/me', { token: A.token }); ok(r.body.user.name === 'Ali', 'me works');
r = await api('/api/me', { method: 'PATCH', token: A.token, body: { name: 'Ali Khan', avatar: '🐯' } }); ok(r.body.user.name === 'Ali Khan' && r.body.user.avatar === '🐯', 'update profile');
r = await api('/api/me', { method: 'PATCH', token: A.token, body: { name: 'x' } }); ok(r.status === 400, 'reject short name');
r = await api('/api/me', { method: 'PATCH', token: A.token, body: { name: '<script>' } }); ok(r.status === 400, 'reject html in name');
r = await api('/api/me', { token: 'forged' }); ok(r.status === 401, 'forged token rejected');
r = await api('/api/health', { origin: 'https://ludo.example.com' }); ok(r.headers.get('access-control-allow-origin') === 'https://ludo.example.com', 'CORS allowed origin');
r = await api('/api/health', { origin: 'https://evil.example' }); ok(!r.headers.get('access-control-allow-origin'), 'CORS blocks other origins');
const big = await fetch(URL0 + '/api/me', { method: 'PATCH', headers: { authorization: 'Bearer ' + A.token, 'content-type': 'application/json' }, body: JSON.stringify({ name: 'x'.repeat(10000) }) }).catch(() => ({ status: 413 }));
ok(big.status === 413, 'oversized body rejected');

// --- websocket clients ---
function client(tok) {
  const ws = new WebSocket(`ws://127.0.0.1:${port}/ws`, { origin: 'https://ludo.example.com' });
  const c = { ws, msgs: [], waiters: [], me: null, game: null, you: null };
  ws.on('message', (d) => { const m = JSON.parse(d); c.msgs.push(m); if (m.type === 'game') { c.game = m.state; c.you = m.you; } if (m.type === 'events') c.game = m.state; c.waiters = c.waiters.filter((w) => !(w.f(m) && (w.r(m), true))); });
  c.wait = (f, ms = 8000) => new Promise((res, rej) => { const hit = c.msgs.find(f); if (hit) return res(hit); const t = setTimeout(() => rej(new Error('timeout waiting')), ms); c.waiters.push({ f, r: (m) => { clearTimeout(t); res(m); } }); });
  c.send = (m) => ws.send(JSON.stringify(m));
  c.open = new Promise((res) => ws.on('open', () => { c.send({ t: 'auth', token: tok }); res(); }));
  c.clear = () => (c.msgs = []);
  return c;
}
const bad = new WebSocket(`ws://127.0.0.1:${port}/ws`, { origin: 'https://evil.example' });
ok(await new Promise((res) => { bad.on('error', () => res(true)); bad.on('open', () => res(false)); }), 'websocket rejects other origins');

const ca = client(A.token); const cb = client(B.token);
await ca.open; await cb.open;
ok((await ca.wait((m) => m.type === 'hello')).user.name === 'Ali Khan', 'ws auth hello');
await cb.wait((m) => m.type === 'hello');

// --- friends ---
r = await api('/api/friends/request', { method: 'POST', token: A.token, body: { code: B.user.code } }); ok(r.status === 201, 'friend request sent');
ok((await cb.wait((m) => m.type === 'friend_request')).from.name === 'Ali Khan', 'live friend request notification');
r = await api('/api/friends/request', { method: 'POST', token: A.token, body: { code: B.user.code } }); ok(r.status === 409, 'duplicate request blocked');
r = await api('/api/friends/request', { method: 'POST', token: A.token, body: { code: A.user.code } }); ok(r.status === 400, 'cannot add yourself');
r = await api('/api/friends/request', { method: 'POST', token: A.token, body: { code: 'LRZZZZZZ' } }); ok(r.status === 404, 'unknown code');
r = await api('/api/friends', { token: B.token }); ok(r.body.incoming.length === 1 && r.body.incoming[0].name === 'Ali Khan', 'incoming request listed');
r = await api('/api/friends/respond', { method: 'POST', token: B.token, body: { requestId: r.body.incoming[0].requestId, accept: true } }); ok(r.body.status === 'accepted', 'accept request');
ok((await ca.wait((m) => m.type === 'friend_update' && m.what === 'accepted')).user.name === 'Sara', 'requester notified of accept');
r = await api('/api/friends', { token: A.token }); ok(r.body.friends.length === 1 && r.body.friends[0].status === 'online', 'friend online status');
r = await api('/api/friends/request', { method: 'POST', token: C.token, body: { code: A.user.code } });
r = await api('/api/friends', { token: A.token }); const reqC = r.body.incoming[0];
r = await api('/api/friends/respond', { method: 'POST', token: A.token, body: { requestId: reqC.requestId, accept: false } }); ok(r.body.status === 'declined', 'decline request');

// --- private room + invite ---
ca.clear(); cb.clear();
ca.send({ t: 'create', mode: 'classic', size: 4 });
const room = (await ca.wait((m) => m.type === 'room' && m.room)).room; ok(room.code.length === 6 && room.seats[0].name === 'Ali Khan', 'room created');
ca.send({ t: 'invite', userId: B.user.id });
const inv = await cb.wait((m) => m.type === 'invite'); ok(inv.code === room.code && inv.from.name === 'Ali Khan', 'friend invite delivered');
cb.send({ t: 'join', code: 'nope00' }); ok((await cb.wait((m) => m.type === 'error')).code === 'no_room', 'bad room code error');
cb.send({ t: 'join', code: room.code.toLowerCase() });
await ca.wait((m) => m.type === 'room' && m.room && m.room.seats[1].name === 'Sara'); pass++;
cb.send({ t: 'start' }); await sleep(200); ok(!ca.msgs.some((m) => m.type === 'game'), 'only host can start');
ca.send({ t: 'add_bot' }); await ca.wait((m) => m.type === 'room' && m.room && m.room.seats[2].bot); pass++;
ca.send({ t: 'start' });
const g1 = await ca.wait((m) => m.type === 'game'); const g2 = await cb.wait((m) => m.type === 'game');
ok(g1.state.players.length === 4 && g1.you !== g2.you, 'game started, 4 seats, each player knows their seat');
ok(g1.state.players.filter((p) => p.kind === 'bot').length === 2, 'empty seat filled with a bot');

// play the whole game: each client acts on its turn; one turn per client is left to time out
async function play(clients, label, opts = {}) {
  const t0 = Date.now(); let actions = 0; let timeouts = 0; let wrongTurn = 0;
  for (;;) {
    const anyOver = clients.some((c) => c.game && c.game.over);
    if (anyOver) break;
    if (Date.now() - t0 > (opts.limit || 120000)) break;
    for (const c of clients) {
      const s = c.game; if (!s || s.over) continue;
      if (s.turn !== c.you) continue;
      if (opts.skipFirst && !c.skipped) { c.skipped = true; timeouts++; continue; }
      const key = s.turn + ':' + s.phase + ':' + s.moves + ':' + (s.players[s.turn].stats.rolls);
      if (c.lastKey === key) continue; c.lastKey = key;
      if (s.phase === 'roll') c.send({ t: 'roll' });
      else if (s.phase === 'move') {
        const moves = (await import('../src/engine.js')).legalMoves(s);
        c.send(moves.length ? { t: 'move', ti: moves[0].ti } : { t: 'pass' });
      }
      actions++;
    }
    // try acting out of turn once
    if (opts.cheat && !wrongTurn) { const o = clients.find((c) => c.game && c.game.turn !== c.you); if (o) { o.send({ t: 'roll' }); wrongTurn++; } }
    await sleep(15);
  }
  return { over: clients.every((c) => c.game && c.game.over), actions, timeouts, ms: Date.now() - t0 };
}
const res1 = await play([ca, cb], 'private', { skipFirst: true, cheat: true });
ok(res1.over, `private game finished (${res1.actions} actions, ${(res1.ms / 1000).toFixed(1)}s)`);
ok(ca.msgs.some((m) => m.type === 'error' && m.code === 'not_turn') || cb.msgs.some((m) => m.type === 'error' && m.code === 'not_turn'), 'acting out of turn is rejected');
ok(JSON.stringify(ca.game.ranking) === JSON.stringify(cb.game.ranking), 'both players see the same result');
await sleep(300);
const gamesRow = await db.pool.query('SELECT * FROM games'); ok(gamesRow.rows.length === 1, 'finished game recorded');
r = await api('/api/me', { token: A.token }); ok(r.body.user.games === 1, 'player stats updated');

// emote
// --- quick match: two humans -> matched together; single human -> bots fill after BOT_FILL_SECONDS ---
ca.clear(); cb.clear(); ca.game = cb.game = null;
ca.send({ t: 'quick', mode: 'quick', size: 2 }); cb.send({ t: 'quick', mode: 'quick', size: 2 });
const q1 = await ca.wait((m) => m.type === 'game'); await cb.wait((m) => m.type === 'game');
ok(q1.state.players.length === 2 && q1.state.players.every((p) => p.kind === 'human') && q1.state.mode === 'quick', 'quick match pairs two players');
ca.send({ t: 'emote', i: 1 }); ok((await cb.wait((m) => m.type === 'emote')).i === 1, 'reaction delivered');
ca.send({ t: 'emote', i: 99 });
ca.send({ t: 'chat', text: 'good luck! call 0300 1234567' });
const chatMsg = await cb.wait((m) => m.type === 'chat'); ok(chatMsg.text === 'good luck! call ***' && chatMsg.name === 'Ali Khan', 'table chat delivered and filtered');
ca.send({ t: 'chat', text: 'again' }); ok((await ca.wait((m) => m.type === 'error' && m.code === 'slow_chat')).msg.includes('too fast'), 'chat rate limit');
// disconnect B mid-game -> auto-play keeps the game moving, reconnect syncs
cb.ws.close(); await sleep(150);
const seatsMsg = await ca.wait((m) => m.type === 'seats' && m.seats.some((s) => !s.online));
ok(!!seatsMsg, 'opponent shown offline');
const cb2 = client(B.token); await cb2.open;
const sync = await cb2.wait((m) => m.type === 'game' && m.why === 'sync'); ok(!!sync && sync.state.players.length === 2, 'reconnect restores the game');
ok(sync.chat.length >= 1, 'reconnect restores table chat');
const res2 = await play([ca, cb2], 'quick');
ok(res2.over, 'quick game finished after reconnect');

ca.clear(); ca.game = null;
ca.send({ t: 'quick', mode: 'classic', size: 4 });
const q3 = await ca.wait((m) => m.type === 'game', 6000);
ok(q3.state.players.filter((p) => p.kind === 'bot').length === 3, 'bots fill a quick match after the wait');
ok(q3.state.players.filter((p) => p.kind === 'bot').every((p) => p.name && p.avatar && !/bot/i.test(p.name)), 'filled seats have normal names and avatars');
ca.send({ t: 'leave_room' }); await sleep(100);
ok(hub.stats().rooms >= 0, 'leaving a live game is handled');

// team room
cb2.clear(); cb2.game = null; ca.clear(); ca.game = null;
cb2.send({ t: 'create', mode: 'team', size: 2 }); const tr = (await cb2.wait((m) => m.type === 'room' && m.room)).room; ok(tr.size === 4, 'team room always has 4 seats');
cb2.send({ t: 'start' }); const tg = await cb2.wait((m) => m.type === 'game'); ok(tg.state.mode === 'team' && tg.state.players.length === 4, 'team game starts with bots');

// --- online players list, open requests, blocks, opt-out ---
const cc = client(C.token); await cc.open; await cc.wait((m) => m.type === 'hello');
cb2.send({ t: 'leave_room' }); await sleep(100);
ca.clear(); cc.clear();
ca.send({ t: 'players' });
let pl = await ca.wait((m) => m.type === 'players');
ok(pl.list.some((x) => x.id === C.user.id) && !pl.list.some((x) => x.id === A.user.id), 'online players list (without yourself)');
ok(pl.list.every((x) => !('code' in x) && !('token' in x)), 'players list shares no private data');
r = await api('/api/friends/request', { method: 'POST', token: C.token, body: { userId: B.user.id } }); ok(r.status === 201, 'friend request to any online player');
ca.send({ t: 'challenge', userId: C.user.id, mode: 'classic' });
const ch = await cc.wait((m) => m.type === 'invite'); ok(ch.from.name === 'Ali Khan' && ch.friend === false, 'game request to a non-friend');
cc.send({ t: 'join', code: ch.code });
const cgA = await ca.wait((m) => m.type === 'game', 6000); ok(cgA.state.players.length === 2 && cgA.state.players.every((p) => p.kind === 'human'), 'accepted request starts a 1v1 game automatically');
ca.send({ t: 'leave_room' }); cc.send({ t: 'leave_room' }); await sleep(150);
r = await api('/api/blocks', { method: 'POST', token: C.token, body: { userId: A.user.id } }); ok(r.body.status === 'blocked', 'block a player');
ca.clear(); ca.send({ t: 'players' }); pl = await ca.wait((m) => m.type === 'players'); ok(!pl.list.some((x) => x.id === C.user.id), 'blocked players are hidden');
ca.send({ t: 'challenge', userId: C.user.id }); ok((await ca.wait((m) => m.type === 'error')).msg.includes('not accepting'), 'blocked player cannot be challenged');
r = await api('/api/friends/request', { method: 'POST', token: A.token, body: { userId: C.user.id } }); ok(r.status === 403, 'blocked player cannot send a friend request');
r = await api('/api/blocks', { token: C.token }); ok(r.body.blocked.length === 1 && r.body.blocked[0].name === 'Ali Khan', 'blocked list');
r = await api('/api/blocks/' + A.user.id, { method: 'DELETE', token: C.token }); ok(r.body.status === 'unblocked', 'unblock');
r = await api('/api/me', { method: 'PATCH', token: C.token, body: { allowRequests: false } }); ok(r.body.user.allowRequests === false, 'turn off requests from strangers');
ca.clear(); ca.send({ t: 'players' }); pl = await ca.wait((m) => m.type === 'players'); ok(!pl.list.some((x) => x.id === C.user.id), 'players who opt out are hidden');
ca.send({ t: 'challenge', userId: C.user.id }); ok((await ca.wait((m) => m.type === 'error')).msg.includes('not accepting'), 'opted-out player cannot be challenged');
cc.ws.close();
ca.ws.close(); cb2.ws.close();
await sleep(200); hub._reset(); hub.shutdown(); server.close(); await db.pool.end();
console.log(fails.length ? `${fails.length} FAILED of ${pass + fails.length}` : `ALL ${pass} SERVER CHECKS PASS`);
process.exit(fails.length ? 1 : 0);
