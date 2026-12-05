// Ludo Royale online server: REST API (accounts, friends) + WebSocket hub (rooms, games).
import http from 'node:http';
import { config, checkConfig, originAllowed } from './config.js';
import * as db from './db.js';
import * as hub from './hub.js';
import { AVATARS, cleanName } from '../src/online-shared.js';

// ---------- helpers ----------
const limits = new Map();
function limited(key, max, windowMs) {
  const now = Date.now(); const e = limits.get(key);
  if (!e || now - e.t > windowMs) { limits.set(key, { t: now, n: 1 }); return false; }
  e.n++; return e.n > max;
}
setInterval(() => { const now = Date.now(); for (const [k, v] of limits) if (now - v.t > 3600000) limits.delete(k); }, 600000).unref();

function ipOf(req) { return (config.trustProxy && String(req.headers['x-forwarded-for'] || '').split(',')[0].trim()) || req.socket.remoteAddress || '?'; }

function cors(req, res) {
  const origin = req.headers.origin;
  if (origin && originAllowed(origin)) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PATCH, DELETE, OPTIONS');
    res.setHeader('Access-Control-Max-Age', '600');
  }
}

function json(res, status, body) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' });
  res.end(JSON.stringify(body));
}
const fail = (res, status, code, msg) => json(res, status, { error: code, message: msg });

function readBody(req, limit = 4096) {
  return new Promise((resolve, reject) => {
    let size = 0; const chunks = [];
    req.on('data', (c) => { size += c.length; if (size > limit) { reject(Object.assign(new Error('too large'), { status: 413 })); req.resume(); return; } chunks.push(c); });
    req.on('end', () => { if (size > limit) return; try { resolve(chunks.length ? JSON.parse(Buffer.concat(chunks).toString('utf8')) : {}); } catch { reject(Object.assign(new Error('bad json'), { status: 400 })); } });
    req.on('error', reject);
  });
}

async function authed(req) {
  const h = req.headers.authorization || '';
  const token = h.startsWith('Bearer ') ? h.slice(7) : '';
  return token ? db.userByToken(token) : null;
}

function friendView(r, me) {
  const u = db.publicUser(r);
  return { ...u, requestId: String(r.fid), status: hub.statusOf(r.id), since: r.fcreated, incoming: r.status === 'pending' && String(r.requester_id) !== String(me) };
}

// ---------- routes ----------
async function route(req, res, url) {
  const p = url.pathname; const m = req.method;
  if (p === '/' || p === '/api/health') {
    let dbOk = false; try { await db.pool.query('SELECT 1'); dbOk = true; } catch { /* reported below */ }
    return json(res, dbOk ? 200 : 503, { ok: dbOk, service: 'ludo-royale', db: dbOk, ...hub.stats() });
  }

  if (p === '/api/auth/guest' && m === 'POST') {
    if (limited('guest:' + ipOf(req), 40, 3600000)) return fail(res, 429, 'rate_limited', 'Too many new accounts from this network. Try again later.');
    const b = await readBody(req);
    const name = cleanName(b.name) || 'Player';
    const avatar = AVATARS.includes(b.avatar) ? b.avatar : AVATARS[0];
    const { token, user } = await db.createGuest(name, avatar);
    return json(res, 201, { token, user: db.publicUser(user), nameAccepted: !!cleanName(b.name) });
  }

  if (!p.startsWith('/api/')) return fail(res, 404, 'not_found', 'Not found');
  if (limited('api:' + ipOf(req), 240, 60000)) return fail(res, 429, 'rate_limited', 'Too many requests. Slow down a little.');
  const me = await authed(req);
  if (!me) return fail(res, 401, 'unauthorized', 'Please sign in again.');
  const meId = String(me.id);

  if (p === '/api/me' && m === 'GET') return json(res, 200, { user: db.publicUser(me) });
  if (p === '/api/me' && m === 'PATCH') {
    const b = await readBody(req);
    let name;
    if (b.name !== undefined) { name = cleanName(b.name); if (!name) return fail(res, 400, 'bad_name', 'Names need 2 to 16 letters or numbers, and must be friendly.'); }
    const avatar = b.avatar !== undefined ? (AVATARS.includes(b.avatar) ? b.avatar : null) : undefined;
    if (b.avatar !== undefined && !avatar) return fail(res, 400, 'bad_avatar', 'Unknown avatar.');
    const allowRequests = typeof b.allowRequests === 'boolean' ? b.allowRequests : undefined;
    const u = await db.updateUser(me.id, { name, avatar, allowRequests });
    hub.updateUserCache(u);
    return json(res, 200, { user: db.publicUser(u) });
  }

  if (p === '/api/me' && m === 'DELETE') {
    const friends = await db.friendIds(me.id).catch(() => []);
    hub.removeUser(meId);
    await db.deleteUser(me.id);
    for (const f of friends) hub.sendTo(f, { type: 'friend_update', what: 'removed', userId: meId });
    return json(res, 200, { status: 'deleted' });
  }

  if (p === '/api/reports' && m === 'POST') {
    if (limited('report:' + meId, 20, 3600000) || (await db.recentReportCount(me.id)) >= 50) return fail(res, 429, 'rate_limited', 'You have sent a lot of reports. Try again later.');
    const b = await readBody(req);
    const other = String(b.userId || '').replace(/\D/g, '');
    if (!other || other === meId) return fail(res, 400, 'bad_request', 'Choose a player to report.');
    const target = await db.userById(other);
    if (!target) return fail(res, 404, 'no_player', 'That player is no longer available.');
    const reason = db.REPORT_REASONS.includes(b.reason) ? b.reason : 'other';
    const details = String(b.details || '').replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, 500);
    const r = await db.createReport({ reporterId: me.id, reportedId: target.id, reportedName: target.name, reason, details, chat: hub.chatEvidence(meId, other) });
    console.log('player report', r.id, reason, 'against', other);
    return json(res, 201, { status: 'reported', id: String(r.id) });
  }

  if (p === '/api/friends' && m === 'GET') {
    const rows = await db.friendsOf(me.id);
    const friends = []; const incoming = []; const outgoing = [];
    for (const r of rows) {
      const v = friendView(r, meId);
      if (r.status === 'accepted') friends.push(v); else if (v.incoming) incoming.push(v); else outgoing.push(v);
    }
    const order = { playing: 0, online: 0, offline: 1 };
    friends.sort((a, b) => order[a.status] - order[b.status] || a.name.localeCompare(b.name));
    return json(res, 200, { friends, incoming, outgoing });
  }

  if (p === '/api/friends/request' && m === 'POST') {
    if (limited('freq:' + meId, 30, 3600000)) return fail(res, 429, 'rate_limited', 'You have sent a lot of requests. Try again later.');
    const b = await readBody(req);
    let target = null;
    if (b.userId) target = await db.userById(String(b.userId).replace(/\D/g, '') || '0');
    else { const code = String(b.code || '').toUpperCase().replace(/[^A-Z0-9]/g, ''); target = code.length >= 6 ? await db.userByCode(code.startsWith('LR') ? code : 'LR' + code) : null; }
    if (!target) return fail(res, 404, 'no_player', b.userId ? 'That player is no longer available.' : 'No player has that friend code.');
    if (String(target.id) === meId) return fail(res, 400, 'self', 'That is your own friend code.');
    if (await db.blockedEither(me.id, target.id)) return fail(res, 403, 'unavailable', 'This player is not accepting requests.');
    const existing = await db.friendshipBetween(me.id, target.id);
    if (!existing && b.userId && target.allow_requests === false) return fail(res, 403, 'unavailable', 'This player is not accepting requests right now.');
    if (existing) {
      if (existing.status === 'accepted') return fail(res, 409, 'already_friends', `You are already friends with ${target.name}.`);
      if (String(existing.requester_id) === meId) return fail(res, 409, 'already_sent', `Request already sent to ${target.name}.`);
      // they already asked us: accept
      await db.acceptRequest(existing.id, me.id);
      hub.sendTo(target.id, { type: 'friend_update', what: 'accepted', user: db.publicUser(me) });
      return json(res, 200, { status: 'accepted', user: db.publicUser(target) });
    }
    await db.createRequest(me.id, target.id);
    hub.sendTo(target.id, { type: 'friend_request', from: db.publicUser(me) });
    return json(res, 201, { status: 'sent', user: db.publicUser(target) });
  }

  if (p === '/api/friends/respond' && m === 'POST') {
    const b = await readBody(req);
    const id = String(b.requestId || '').replace(/\D/g, '');
    if (!id) return fail(res, 400, 'bad_request', 'Missing request.');
    if (b.accept) {
      const f = await db.acceptRequest(id, me.id);
      if (!f) return fail(res, 404, 'no_request', 'That request is no longer available.');
      hub.sendTo(f.requester_id, { type: 'friend_update', what: 'accepted', user: db.publicUser(me) });
      return json(res, 200, { status: 'accepted' });
    }
    const f = await db.declineRequest(id, me.id);
    if (!f) return fail(res, 404, 'no_request', 'That request is no longer available.');
    return json(res, 200, { status: 'declined' });
  }

  if (p === '/api/blocks' && m === 'GET') return json(res, 200, { blocked: (await db.blockedList(me.id)).map(db.publicUser) });
  if (p === '/api/blocks' && m === 'POST') {
    const b = await readBody(req); const other = String(b.userId || '').replace(/\D/g, '');
    if (!other || other === meId) return fail(res, 400, 'bad_request', 'Choose a player to block.');
    if (!(await db.userById(other))) return fail(res, 404, 'no_player', 'That player is no longer available.');
    await db.block(me.id, other); hub.addBlock(meId, other);
    hub.sendTo(other, { type: 'friend_update', what: 'removed', userId: meId });
    return json(res, 200, { status: 'blocked' });
  }
  const unb = p.match(/^\/api\/blocks\/(\d+)$/);
  if (unb && m === 'DELETE') { await db.unblock(me.id, unb[1]); hub.removeBlock(meId, unb[1]); return json(res, 200, { status: 'unblocked' }); }

  const del = p.match(/^\/api\/friends\/(\d+)$/);
  if (del && m === 'DELETE') {
    const f = await db.removeFriend(me.id, del[1]);
    if (!f) return fail(res, 404, 'not_friends', 'Not in your friends list.');
    hub.sendTo(del[1], { type: 'friend_update', what: 'removed', userId: meId });
    return json(res, 200, { status: 'removed' });
  }

  return fail(res, 404, 'not_found', 'Not found');
}

export function createServer() {
  const server = http.createServer(async (req, res) => {
    cors(req, res);
    if (req.method === 'OPTIONS') { res.writeHead(204); return res.end(); }
    const url = new URL(req.url, 'http://x');
    try { await route(req, res, url); } catch (e) {
      if (e.status === 413) { res.setHeader('Connection', 'close'); return fail(res, 413, 'too_large', 'Request too large.'); }
      if (e.status === 400) return fail(res, 400, 'bad_json', 'Invalid request.');
      console.error('route error', e); return fail(res, 500, 'server_error', 'Something went wrong on our side.');
    }
  });
  hub.attach(server);
  return server;
}

// ---------- start ----------
if (process.argv[1] && import.meta.url.endsWith(process.argv[1].split('/').pop())) {
  checkConfig();
  db.connect();
  await db.migrate();
  const server = createServer();
  // Retention: player reports are kept for 12 months (see privacy policy).
  const prune = () => db.pool.query("DELETE FROM reports WHERE created_at < now() - interval '12 months'").catch((e) => console.error('prune reports', e.message));
  prune(); setInterval(prune, 86400000).unref();
  server.listen(config.port, () => console.log(`Ludo Royale server on :${config.port}`));
  const stop = () => { console.log('shutting down'); hub.shutdown(); server.close(() => process.exit(0)); setTimeout(() => process.exit(0), 5000).unref(); };
  process.on('SIGTERM', stop); process.on('SIGINT', stop);
}
