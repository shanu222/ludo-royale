// Real-time hub: WebSocket connections, presence, friends notifications, rooms,
// quick matchmaking and server-authoritative games (the server rolls every die).
import { WebSocketServer } from 'ws';
import crypto from 'node:crypto';
import * as E from '../src/engine.js';
import { EMOTES, AVATARS, seatColors, ONLINE_MODES, cleanChat } from '../src/online-shared.js';
import { config, originAllowed } from './config.js';
import * as db from './db.js';

const BOT_NAMES = ['Ayesha', 'Bilal', 'Zara', 'Hamza', 'Sana', 'Omar', 'Hira', 'Danish', 'Mahnoor', 'Fahad', 'Iqra', 'Usman', 'Noor', 'Ali', 'Areeba', 'Saad', 'Mehwish', 'Taha', 'Laiba', 'Rayan', 'Anaya', 'Zain', 'Hania', 'Arham', 'Emaan', 'Shayan', 'Maryam', 'Abdullah', 'Fatima', 'Haris', 'Ahmed', 'Rimsha', 'Talha', 'Kinza', 'Daniyal'];
const rng = () => crypto.randomInt(0, 2 ** 31) / 2 ** 31; // fair, unpredictable dice

const conns = new Map(); // userId -> Set<ws>
const users = new Map(); // userId -> { id, name, avatar, code }
const userRoom = new Map(); // userId -> room code
const rooms = new Map(); // code -> room
const queues = new Map(); // "mode:size" -> [{ userId, at }]
let wss = null;

export const stats = () => ({ online: conns.size, rooms: rooms.size, playing: [...rooms.values()].filter((r) => r.status === 'playing').length, queued: [...queues.values()].reduce((a, q) => a + q.length, 0) });
export const isOnline = (id) => conns.has(String(id));
export const statusOf = (id) => { id = String(id); if (!conns.has(id)) return 'offline'; const r = rooms.get(userRoom.get(id)); return r && r.status === 'playing' ? 'playing' : 'online'; };

function send(ws, msg) { if (ws.readyState === 1) ws.send(JSON.stringify(msg)); }
export function sendTo(userId, msg) { const set = conns.get(String(userId)); if (set) for (const ws of set) send(ws, msg); }

// ---------------- connection lifecycle ----------------
export function attach(server) {
  wss = new WebSocketServer({ server, path: '/ws', maxPayload: 8 * 1024, verifyClient: ({ origin }) => originAllowed(origin) });
  wss.on('connection', (ws) => {
    ws.alive = true; ws.user = null; ws.bucket = { t: Date.now(), n: 0 };
    ws.on('pong', () => (ws.alive = true));
    const authTimer = setTimeout(() => { if (!ws.user) ws.close(4001, 'auth timeout'); }, 10000);
    ws.on('message', async (raw) => {
      let m; try { m = JSON.parse(raw); } catch { return; }
      if (!m || typeof m.t !== 'string') return;
      // simple flood protection: 30 messages per 5 s
      const now = Date.now(); if (now - ws.bucket.t > 5000) ws.bucket = { t: now, n: 0 };
      if (++ws.bucket.n > 30) return send(ws, { type: 'error', code: 'slow_down', msg: 'Too many actions, slow down a little.' });
      try {
        if (!ws.user) {
          if (m.t !== 'auth') return;
          const u = await db.userByToken(m.token);
          if (!u) { send(ws, { type: 'auth_failed' }); return ws.close(4003, 'bad token'); }
          clearTimeout(authTimer); login(ws, u); return;
        }
        await handle(ws, m);
      } catch (e) { console.error('ws handler', e); send(ws, { type: 'error', msg: 'Something went wrong. Please try again.' }); }
    });
    ws.on('close', () => { clearTimeout(authTimer); if (ws.user) logout(ws); });
  });
  const ping = setInterval(() => { for (const ws of wss.clients) { if (!ws.alive) { ws.terminate(); continue; } ws.alive = false; ws.ping(); } }, 25000);
  const tick = setInterval(matchmake, 2000);
  wss.on('close', () => { clearInterval(ping); clearInterval(tick); });
  return wss;
}

async function login(ws, u) {
  const id = String(u.id);
  ws.user = id;
  const prev = users.get(id);
  users.set(id, { id, name: u.name, avatar: u.avatar, code: u.friend_code, allow: u.allow_requests !== false, blocks: prev?.blocks || new Set(), challengeT: prev?.challengeT || [] });
  db.blockSets(id).then((set) => { const e = users.get(id); if (e) e.blocks = set; }).catch(() => {});
  const first = !conns.has(id);
  if (first) conns.set(id, new Set());
  conns.get(id).add(ws);
  send(ws, { type: 'hello', user: db.publicUser(u), stats: stats() });
  const room = rooms.get(userRoom.get(id));
  if (room) {
    const seat = room.seats.find((s) => s.userId === id);
    if (seat && !seat.left) { seat.online = true; seat.auto = false; seat.timeouts = 0; }
    send(ws, { type: 'room', room: roomView(room) });
    if (room.status === 'playing') { sendGame(room, id, 'sync'); broadcastSeats(room); schedule(room); }
  }
  if (first) notifyFriends(id, { type: 'presence', userId: id, status: statusOf(id) });
}

function logout(ws) {
  const id = ws.user; const set = conns.get(id);
  if (set) { set.delete(ws); if (set.size) return; conns.delete(id); }
  dequeue(id);
  const room = rooms.get(userRoom.get(id));
  if (room) {
    if (room.status === 'lobby') leaveRoom(id);
    else if (room.status === 'playing') {
      const seat = room.seats.find((s) => s.userId === id);
      if (seat) { seat.online = false; broadcastSeats(room); schedule(room); }
      maybeAbandon(room);
    }
  }
  notifyFriends(id, { type: 'presence', userId: id, status: 'offline' });
}

async function notifyFriends(id, msg) {
  try { for (const f of await db.friendIds(id)) sendTo(f, msg); } catch (e) { /* db hiccup: presence is best effort */ }
}

// ---------------- message handling ----------------
async function handle(ws, m) {
  const uid = ws.user;
  switch (m.t) {
    case 'profile': return undefined; // profile changes arrive through the REST API (validated there)
    case 'players': return sendPlayers(ws, uid);
    case 'challenge': return challenge(ws, uid, String(m.userId || ''), m.mode);
    case 'quick': return enqueue(ws, uid, m);
    case 'cancel_quick': dequeue(uid); return send(ws, { type: 'queue', state: 'idle' });
    case 'create': return createRoom(ws, uid, m);
    case 'join': return joinRoom(ws, uid, String(m.code || '').toUpperCase().replace(/[^A-Z0-9]/g, ''));
    case 'leave_room': leaveRoom(uid, true); return send(ws, { type: 'room', room: null });
    case 'add_bot': return hostAction(uid, (room) => { const s = room.seats.find((x) => !x.userId && !x.bot); if (s) Object.assign(s, botSeat(room)); });
    case 'remove_seat': return hostAction(uid, (room) => { const s = room.seats[m.seat | 0]; if (s && s.bot) Object.assign(s, emptySeat()); else if (s && s.userId && s.userId !== uid) { const kicked = s.userId; userRoom.delete(kicked); Object.assign(s, emptySeat()); sendTo(kicked, { type: 'room', room: null, notice: 'You were removed from the room.' }); } });
    case 'start': return startFromLobby(uid);
    case 'invite': return invite(ws, uid, String(m.userId || ''));
    case 'roll': case 'move': case 'card': case 'pass': return gameAction(uid, m);
    case 'emote': return emote(uid, m.i | 0);
    case 'chat': return chat(ws, uid, m.text);
    default: return undefined;
  }
}

// ---------------- rooms ----------------
function emptySeat() { return { userId: null, name: null, avatar: null, bot: false, level: null, online: false, auto: false, left: false, timeouts: 0 }; }
function botSeat(room) {
  const used = new Set(room.seats.map((s) => s.name));
  const name = BOT_NAMES.filter((n) => !used.has(n))[crypto.randomInt(BOT_NAMES.length - used.size || 1)] || 'Bot';
  const level = ['easy', 'normal', 'normal', 'hard'][crypto.randomInt(4)];
  return { userId: null, name, avatar: AVATARS[crypto.randomInt(AVATARS.length)], bot: true, level, online: true, auto: false, left: false, timeouts: 0 };
}
function humanSeat(uid) { const u = users.get(uid); return { userId: uid, name: u.name, avatar: u.avatar, bot: false, level: null, online: isOnline(uid), auto: false, left: false, timeouts: 0 }; }

function newCode() { let c; do c = db.randomCode(6); while (rooms.has(c)); return c; }

function makeRoom({ kind, mode, size, hostId }) {
  const engineMode = mode === 'power' ? 'classic' : mode;
  const n = mode === 'team' ? 4 : Math.max(2, Math.min(4, size | 0 || 4));
  const room = { code: newCode(), kind, mode, engineMode, power: mode === 'power', size: n, hostId, seats: Array.from({ length: n }, emptySeat), status: 'lobby', game: null, timer: null, deadline: 0, startedAt: 0, createdAt: Date.now(), seq: 0 };
  rooms.set(room.code, room);
  return room;
}

function roomView(room) {
  const colors = seatColors(room.size);
  return {
    code: room.code, kind: room.kind, mode: room.mode, size: room.size, hostId: room.hostId, status: room.status,
    seats: room.seats.map((s, i) => ({ seat: i, color: colors[i], userId: s.userId, name: s.name, avatar: s.avatar, bot: s.bot, online: s.online, auto: s.auto, left: s.left })),
  };
}
function broadcastRoom(room) { for (const s of room.seats) if (s.userId && !s.left) sendTo(s.userId, { type: 'room', room: roomView(room) }); }

function createRoom(ws, uid, m) {
  if (!ONLINE_MODES.includes(m.mode)) return send(ws, { type: 'error', msg: 'Unknown table.' });
  const cur = rooms.get(userRoom.get(uid));
  if (cur && cur.status === 'playing') return send(ws, { type: 'error', msg: 'Finish or leave your current game first.' });
  leaveRoom(uid); dequeue(uid);
  const room = makeRoom({ kind: 'private', mode: m.mode, size: m.size, hostId: uid });
  room.seats[0] = humanSeat(uid); userRoom.set(uid, room.code);
  broadcastRoom(room);
}

function joinRoom(ws, uid, code) {
  const room = rooms.get(code);
  if (!room) return send(ws, { type: 'error', code: 'no_room', msg: 'No room with that code. Check the code and try again.' });
  if (room.seats.some((s) => s.userId === uid)) { userRoom.set(uid, code); send(ws, { type: 'room', room: roomView(room) }); if (room.status === 'playing') sendGame(room, uid, 'sync'); return; }
  if (room.status !== 'lobby') return send(ws, { type: 'error', msg: 'That game has already started.' });
  const seat = room.seats.findIndex((s) => !s.userId && !s.bot);
  if (seat < 0) return send(ws, { type: 'error', msg: 'That room is full.' });
  const cur = rooms.get(userRoom.get(uid));
  if (cur && cur.status === 'playing') return send(ws, { type: 'error', msg: 'Finish or leave your current game first.' });
  leaveRoom(uid); dequeue(uid);
  room.seats[seat] = humanSeat(uid); userRoom.set(uid, code);
  broadcastRoom(room);
  if (room.autoStart && room.seats.every((x) => x.userId || x.bot)) setTimeout(() => { if (room.status === 'lobby' && rooms.has(room.code)) startGame(room); }, 1200);
}

function leaveRoom(uid, explicit = false) {
  const code = userRoom.get(uid); const room = rooms.get(code);
  userRoom.delete(uid);
  if (!room) return;
  const seat = room.seats.find((s) => s.userId === uid);
  if (!seat) return;
  if (room.status === 'playing') {
    seat.left = true; seat.online = false; seat.auto = true;
    broadcastSeats(room); schedule(room); maybeAbandon(room);
    return;
  }
  Object.assign(seat, emptySeat());
  if (room.status === 'over' || !room.seats.some((s) => s.userId)) { closeRoom(room); return; }
  if (room.hostId === uid) room.hostId = room.seats.find((s) => s.userId).userId;
  broadcastRoom(room);
  void explicit;
}

function closeRoom(room) {
  clearTimeout(room.timer);
  for (const s of room.seats) if (s.userId && userRoom.get(s.userId) === room.code) userRoom.delete(s.userId);
  rooms.delete(room.code);
}

function hostAction(uid, fn) {
  const room = rooms.get(userRoom.get(uid));
  if (!room || room.status !== 'lobby' || room.hostId !== uid) return;
  fn(room); broadcastRoom(room);
}

async function invite(ws, uid, friendId) {
  const room = rooms.get(userRoom.get(uid));
  if (!room || room.status !== 'lobby') return send(ws, { type: 'error', msg: 'Create a room first, then invite friends.' });
  if (!(await db.areFriends(uid, friendId))) return challenge(ws, uid, friendId, room.mode);
  if (!isOnline(friendId)) return send(ws, { type: 'error', msg: 'Your friend is offline right now.' });
  const u = users.get(uid);
  sendTo(friendId, { type: 'invite', from: { id: uid, name: u.name, avatar: u.avatar }, code: room.code, mode: room.mode });
  send(ws, { type: 'invited', userId: friendId });
}

// ---------------- online players, open requests, blocks ----------------
export function updateUserCache(u) { const e = users.get(String(u.id)); if (e) { e.name = u.name; e.avatar = u.avatar; e.allow = u.allow_requests !== false; } }
export function addBlock(a, b) { users.get(a)?.blocks.add(b); users.get(b)?.blocks.add(a); }
export function removeBlock(a, b) { users.get(a)?.blocks.delete(b); users.get(b)?.blocks.delete(a); }

async function sendPlayers(ws, uid) {
  const me = users.get(uid); if (!me) return;
  let friends = new Set(); try { friends = new Set(await db.friendIds(uid)); } catch (e) { /* best effort */ }
  const list = [];
  for (const id of conns.keys()) {
    if (id === uid) continue;
    const u = users.get(id); if (!u || me.blocks.has(id) || u.blocks.has(uid)) continue;
    const friend = friends.has(id);
    if (!u.allow && !friend) continue;
    list.push({ id, name: u.name, avatar: u.avatar, status: statusOf(id), friend });
    if (list.length >= 80) break;
  }
  list.sort((a, b) => (a.status === 'playing') - (b.status === 'playing') || b.friend - a.friend || a.name.localeCompare(b.name));
  send(ws, { type: 'players', list, online: conns.size });
}

async function challenge(ws, uid, targetId, mode) {
  const me = users.get(uid); const target = users.get(targetId);
  if (!target || !isOnline(targetId)) return send(ws, { type: 'error', msg: 'That player just went offline.' });
  if (targetId === uid) return;
  const now = Date.now(); me.challengeT = me.challengeT.filter((t) => now - t < 60000);
  if (me.challengeT.length >= 6) return send(ws, { type: 'error', msg: 'You have sent a lot of requests. Wait a minute and try again.' });
  if (me.blocks.has(targetId) || target.blocks.has(uid)) return send(ws, { type: 'error', msg: 'This player is not accepting requests.' });
  const friends = await db.areFriends(uid, targetId);
  if (!target.allow && !friends) return send(ws, { type: 'error', msg: 'This player is not accepting requests right now.' });
  if (statusOf(targetId) === 'playing') return send(ws, { type: 'error', msg: `${target.name} is in a game right now. Try again soon.` });
  me.challengeT.push(now);
  let room = rooms.get(userRoom.get(uid));
  if (!room || room.status !== 'lobby') {
    if (room && room.status === 'playing') return send(ws, { type: 'error', msg: 'Finish or leave your current game first.' });
    dequeue(uid);
    room = makeRoom({ kind: 'private', mode: ONLINE_MODES.includes(mode) ? mode : 'classic', size: mode === 'team' ? 4 : 2, hostId: uid });
    room.autoStart = true; // a 1-to-1 request starts as soon as it is accepted
    room.seats[0] = humanSeat(uid); userRoom.set(uid, room.code);
    broadcastRoom(room);
  }
  sendTo(targetId, { type: 'invite', from: { id: uid, name: me.name, avatar: me.avatar }, code: room.code, mode: room.mode, friend: friends });
  send(ws, { type: 'invited', userId: targetId, name: target.name });
}

// ---------------- quick match ----------------
function enqueue(ws, uid, m) {
  const mode = m.mode === 'quick' ? 'quick' : 'classic'; const size = m.size === 2 ? 2 : 4;
  const cur = rooms.get(userRoom.get(uid));
  if (cur && cur.status === 'playing') return send(ws, { type: 'error', msg: 'Finish or leave your current game first.' });
  leaveRoom(uid); dequeue(uid);
  const key = mode + ':' + size;
  if (!queues.has(key)) queues.set(key, []);
  queues.get(key).push({ userId: uid, at: Date.now() });
  matchmake();
}
function dequeue(uid) {
  for (const [k, q] of queues) {
    const i = q.findIndex((e) => e.userId === uid);
    if (i >= 0) { q.splice(i, 1); if (!q.length) queues.delete(k); }
  }
}
function matchmake() {
  const now = Date.now();
  for (const [key, q] of queues) {
    const [mode, sizeS] = key.split(':'); const size = +sizeS;
    for (let i = q.length - 1; i >= 0; i--) if (!isOnline(q[i].userId)) q.splice(i, 1);
    while (q.length >= size || (q.length && now - q[0].at >= config.botFillSeconds * 1000)) {
      const take = q.splice(0, Math.min(size, q.length));
      const room = makeRoom({ kind: 'quick', mode, size, hostId: take[0].userId });
      take.forEach((e, i) => { room.seats[i] = humanSeat(e.userId); userRoom.set(e.userId, room.code); });
      for (let i = take.length; i < size; i++) room.seats[i] = botSeat(room);
      startGame(room);
    }
    if (!q.length) { queues.delete(key); continue; }
    q.forEach((e) => sendTo(e.userId, { type: 'queue', state: 'searching', mode, size, waiting: q.length, fillIn: Math.max(0, Math.ceil((config.botFillSeconds * 1000 - (now - q[0].at)) / 1000)) }));
  }
}

// ---------------- games ----------------
function startFromLobby(uid) {
  const room = rooms.get(userRoom.get(uid));
  if (!room || room.status !== 'lobby' || room.hostId !== uid) return;
  if (room.seats.filter((s) => s.userId).length < 1) return;
  for (const s of room.seats) if (!s.userId && !s.bot) Object.assign(s, botSeat(room));
  startGame(room);
}

function startGame(room) {
  const colors = seatColors(room.size);
  const players = room.seats.map((s, i) => ({ color: colors[i], name: s.name, avatar: s.avatar, kind: s.bot ? 'bot' : 'human', level: s.bot ? s.level : 'normal' }));
  room.game = E.newGame({ mode: room.engineMode, power: room.power, fairDice: true, threeSixes: true, players });
  room.seatOf = {}; // engine player id -> seat index
  room.game.players.forEach((p) => { room.seatOf[p.id] = colors.indexOf(p.color); });
  room.status = 'playing'; room.startedAt = Date.now();
  broadcastRoom(room);
  for (const s of room.seats) if (s.userId) sendGame(room, s.userId, 'start');
  schedule(room, Math.round(1200 * config.animScale));
}

function seatViews(room) {
  return room.game.players.map((p) => { const s = room.seats[room.seatOf[p.id]]; return { pi: p.id, userId: s.userId, bot: s.bot, online: s.online, auto: s.auto, left: s.left }; });
}
function playerOf(room, uid) { const si = room.seats.findIndex((s) => s.userId === uid); return room.game.players.find((p) => room.seatOf[p.id] === si); }

function sendGame(room, uid, why) {
  const p = playerOf(room, uid); if (!p) return;
  sendTo(uid, { type: 'game', why, code: room.code, mode: room.mode, kind: room.kind, state: room.game, you: p.id, seats: seatViews(room), deadline: room.deadline, chat: room.chat || [] });
}
function broadcastSeats(room) { if (!room.game) return; const seats = seatViews(room); for (const s of room.seats) if (s.userId && !s.left) sendTo(s.userId, { type: 'seats', seats }); }

function broadcastEvents(room, events, by) {
  room.seq++;
  for (const s of room.seats) if (s.userId && !s.left) sendTo(s.userId, { type: 'events', seq: room.seq, events, state: room.game, deadline: room.deadline, by });
}

// How long clients need to animate these events before the next automatic action.
function animTime(events) {
  let t = 350;
  for (const e of events) {
    if (e.type === 'roll') t += 1500;
    else if (e.type === 'move') t += 250 + (e.from < 0 ? 400 : e.path.length * 170);
    else if (e.type === 'capture') t += 700;
    else if (e.type === 'swap') t += 750;
    else if (e.type === 'power' || e.type === 'card') t += 450;
    else if (e.type === 'noMove' || e.type === 'frozenSkip') t += 500;
  }
  return t;
}

function currentSeat(room) { const p = E.current(room.game); return room.seats[room.seatOf[p.id]]; }

// Decide who acts next: a human gets a turn timer; bots, absent players and timed-out players are played automatically.
function schedule(room, delay = 0) {
  clearTimeout(room.timer);
  if (room.status !== 'playing') return;
  const s = room.game;
  if (s.over) return finish(room);
  const seat = currentSeat(room);
  const autoPlay = seat.bot || seat.auto || !seat.online;
  if (autoPlay) {
    room.deadline = 0;
    // Computer players take a human-like, varying amount of time to act.
    const think = s.phase === 'roll' ? 700 + crypto.randomInt(1600) : 500 + crypto.randomInt(1300);
    const wait = delay + Math.round((seat.bot ? think : seat.online ? 300 : 1500) * config.animScale);
    room.timer = setTimeout(() => autoAct(room, seat.bot ? 'bot' : 'auto'), wait);
  } else {
    room.deadline = Date.now() + delay + config.turnSeconds * 1000;
    room.timer = setTimeout(() => { seat.timeouts++; if (seat.timeouts >= 3) { seat.auto = true; broadcastSeats(room); } autoAct(room, 'timeout'); }, delay + config.turnSeconds * 1000);
  }
}

function autoAct(room, why) {
  if (room.status !== 'playing') return;
  const s = room.game; let events = [];
  const me = E.current(s);
  const saved = me.level; if (why !== 'bot') me.level = 'normal';
  try {
    if (s.phase === 'roll') {
      const plan = E.botCardPlan(s, 'before', rng);
      if (plan) events = E.useCard(s, plan, rng);
      else events = E.applyRoll(s, E.rollValue(s, rng));
    } else if (s.phase === 'move') {
      const plan = E.botCardPlan(s, 'after', rng);
      if (plan) events = E.useCard(s, plan, rng);
      else { const m = E.botChooseMove(s, rng); events = m ? E.applyMove(s, m.ti, rng) : E.passTurn(s); }
    }
  } finally { me.level = saved; }
  if (!events.length) events = E.passTurn(s);
  after(room, events, why);
}

function gameAction(uid, m) {
  const room = rooms.get(userRoom.get(uid));
  if (!room || room.status !== 'playing') return;
  const s = room.game; const seat = currentSeat(room);
  if (seat.userId !== uid) return sendTo(uid, { type: 'error', code: 'not_turn', msg: 'Wait for your turn.' });
  let events = [];
  if (m.t === 'roll' && s.phase === 'roll') events = E.applyRoll(s, E.rollValue(s, rng));
  else if (m.t === 'move' && s.phase === 'move') events = E.applyMove(s, m.ti | 0, rng);
  else if (m.t === 'pass' && s.phase === 'move') events = E.passTurn(s);
  else if (m.t === 'card' && m.args && typeof m.args === 'object') {
    const args = { ti: m.args.ti | 0, target: m.args.target | 0, tti: m.args.tti | 0 };
    if (E.current(s).card === 'freeze') delete args.ti;
    events = E.useCard(s, args, rng);
  }
  if (!events.length) return sendTo(uid, { type: 'error', code: 'bad_move', msg: 'That move is not allowed.' });
  seat.timeouts = 0; if (seat.auto && seat.online && !seat.left) { seat.auto = false; broadcastSeats(room); }
  after(room, events, 'player');
}

function after(room, events, by) {
  const d = Math.round(animTime(events) * config.animScale);
  room.deadline = 0;
  const s = room.game;
  if (!s.over) {
    const seat = currentSeat(room);
    if (!(seat.bot || seat.auto || !seat.online)) room.deadline = Date.now() + d + config.turnSeconds * 1000;
  }
  broadcastEvents(room, events, by);
  botReactions(room, events, d);
  schedule(room, d);
}

// Computer players sometimes react, like people do.
function botReactions(room, events, delay) {
  const s = room.game; const say = (pi, list, chance) => {
    const seat = room.seats[room.seatOf[pi]];
    if (!seat || !seat.bot || crypto.randomInt(100) >= chance) return;
    const i = list[crypto.randomInt(list.length)];
    setTimeout(() => { if (room.status === 'playing') for (const st of room.seats) if (st.userId && !st.left) sendTo(st.userId, { type: 'emote', pi, i }); }, Math.round((delay * 0.6 + 300) * config.animScale));
  };
  for (const e of events) {
    if (e.type === 'capture') { say(e.by, [1, 2, 6], 30); say(e.pi, [3, 4, 11], 25); }
    if (e.type === 'roll' && e.value === 6) say(e.pi, [6, 2], 8);
    if (e.type === 'finish') say(e.pi, [5, 8, 2], 50);
  }
  void s;
}

function emote(uid, i) {
  const room = rooms.get(userRoom.get(uid));
  if (!room || room.status !== 'playing' || i < 0 || i >= EMOTES.length) return;
  const seat = room.seats.find((s) => s.userId === uid);
  const now = Date.now(); if (seat.lastEmote && now - seat.lastEmote < 1200) return; seat.lastEmote = now;
  const p = playerOf(room, uid);
  for (const s of room.seats) if (s.userId && !s.left) sendTo(s.userId, { type: 'emote', pi: p.id, i });
}

// Table chat: only players at the same table, filtered, rate-limited; last 40 messages kept for reconnects.
function chat(ws, uid, raw) {
  const room = rooms.get(userRoom.get(uid));
  if (!room || (room.status !== 'playing' && room.status !== 'lobby')) return;
  const seat = room.seats.find((s) => s.userId === uid); if (!seat || seat.left) return;
  const now = Date.now();
  seat.chatT = (seat.chatT || []).filter((t) => now - t < 30000);
  if (seat.chatT.length >= 8 || (seat.lastChat && now - seat.lastChat < 1200)) return send(ws, { type: 'error', code: 'slow_chat', msg: 'You are sending messages too fast.' });
  const text = cleanChat(raw); if (!text) return;
  seat.chatT.push(now); seat.lastChat = now;
  const p = room.game ? playerOf(room, uid) : null;
  const msg = { type: 'chat', id: ++room.seq, userId: uid, pi: p ? p.id : null, name: seat.name, avatar: seat.avatar, text, at: now };
  room.chat = (room.chat || []).concat([msg]).slice(-40);
  for (const s of room.seats) if (s.userId && !s.left) sendTo(s.userId, msg);
}

// If every human has left (or stayed away for 2 minutes), the game is closed.
function maybeAbandon(room) {
  if (room.status !== 'playing') return;
  const humans = room.seats.filter((s) => s.userId);
  if (humans.every((s) => s.left)) { room.status = 'over'; clearTimeout(room.timer); closeRoom(room); return; }
  clearTimeout(room.abandonTimer);
  if (humans.every((s) => s.left || !s.online)) room.abandonTimer = setTimeout(() => { if (room.status === 'playing' && room.seats.filter((s) => s.userId).every((s) => s.left || !s.online)) { room.status = 'over'; clearTimeout(room.timer); closeRoom(room); } }, 120000);
}

async function finish(room) {
  if (room.status !== 'playing') return;
  room.status = 'over'; clearTimeout(room.timer);
  const s = room.game;
  const winnersPi = s.mode === 'team' ? s.players.filter((p) => p.team === s.winnerTeam).map((p) => p.id) : [s.ranking[0]];
  const players = s.players.map((p) => { const seat = room.seats[room.seatOf[p.id]]; return { userId: seat.userId, name: p.name, color: p.color, bot: seat.bot, rank: p.rank }; });
  const winners = winnersPi.map((pi) => room.seats[room.seatOf[pi]].userId).filter(Boolean);
  try { await db.recordGame({ kind: room.kind, mode: room.mode, power: room.power, players, winners, moves: s.moves, startedAt: room.startedAt }); } catch (e) { console.error('record game', e.message); }
  for (const seat of room.seats) if (seat.userId && userRoom.get(seat.userId) === room.code) userRoom.delete(seat.userId);
  setTimeout(() => rooms.delete(room.code), 60000);
}

// Chat lines a reported player sent at the reporter's current table (evidence for moderators).
export function chatEvidence(reporterId, reportedId) {
  const room = rooms.get(userRoom.get(String(reporterId)));
  if (!room || !room.chat) return [];
  return room.chat.filter((m) => m.userId === String(reportedId)).slice(-15).map((m) => ({ text: m.text, name: m.name, at: m.at }));
}

// Account deleted: leave any room or queue and close every connection of this user.
export function removeUser(uid) {
  uid = String(uid);
  dequeue(uid); leaveRoom(uid, true);
  const set = conns.get(uid);
  if (set) for (const ws of [...set]) { ws.user = null; ws.close(4004, 'account deleted'); }
  conns.delete(uid); users.delete(uid);
  for (const u of users.values()) u.blocks.delete(uid);
}

// For tests and graceful shutdown.
export function _reset() { for (const r of rooms.values()) clearTimeout(r.timer); rooms.clear(); queues.clear(); userRoom.clear(); }
export function shutdown() { if (wss) { for (const ws of wss.clients) ws.close(1012, 'server restarting'); wss.close(); } }
