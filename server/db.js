// PostgreSQL pool, migrations and data access.
import pg from 'pg';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { config } from './config.js';

export let pool = null;

export function connect(url = config.databaseUrl) {
  pool = new pg.Pool({ connectionString: url, max: 10, ssl: config.dbSsl ? { rejectUnauthorized: false } : undefined, idleTimeoutMillis: 30000 });
  pool.on('error', (e) => console.error('pg pool error', e.message));
  return pool;
}

export async function migrate() {
  const dir = path.join(path.dirname(new URL(import.meta.url).pathname), 'migrations');
  const client = await pool.connect();
  try {
    await client.query('SELECT pg_advisory_lock(424242)');
    await client.query('CREATE TABLE IF NOT EXISTS schema_migrations (name TEXT PRIMARY KEY, applied_at TIMESTAMPTZ NOT NULL DEFAULT now())');
    const done = new Set((await client.query('SELECT name FROM schema_migrations')).rows.map((r) => r.name));
    for (const f of fs.readdirSync(dir).filter((x) => x.endsWith('.sql')).sort()) {
      if (done.has(f)) continue;
      await client.query('BEGIN');
      try {
        await client.query(fs.readFileSync(path.join(dir, f), 'utf8'));
        await client.query('INSERT INTO schema_migrations(name) VALUES ($1)', [f]);
        await client.query('COMMIT');
        console.log('migrated', f);
      } catch (e) { await client.query('ROLLBACK'); throw e; }
    }
  } finally {
    await client.query('SELECT pg_advisory_unlock(424242)').catch(() => {});
    client.release();
  }
}

// ---------- users ----------
export const hashToken = (t) => crypto.createHash('sha256').update(config.tokenPepper + ':' + t).digest('hex');
const CODE_ALPHA = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
export function randomCode(n) { let s = ''; for (let i = 0; i < n; i++) s += CODE_ALPHA[crypto.randomInt(CODE_ALPHA.length)]; return s; }

export function publicUser(r) {
  if (!r) return null;
  return { id: String(r.id), name: r.name, avatar: r.avatar, code: r.friend_code, games: r.games, wins: r.wins, allowRequests: r.allow_requests !== false };
}

export async function createGuest(name, avatar) {
  const token = crypto.randomBytes(32).toString('base64url');
  for (let i = 0; i < 6; i++) {
    try {
      const { rows } = await pool.query('INSERT INTO users (token_hash, name, avatar, friend_code) VALUES ($1,$2,$3,$4) RETURNING *', [hashToken(token), name, avatar, 'LR' + randomCode(6)]);
      return { token, user: rows[0] };
    } catch (e) { if (e.code !== '23505') throw e; }
  }
  throw new Error('could not allocate friend code');
}

export async function userByToken(token) {
  if (!token || typeof token !== 'string' || token.length > 100) return null;
  const { rows } = await pool.query('UPDATE users SET last_seen = now() WHERE token_hash = $1 RETURNING *', [hashToken(token)]);
  return rows[0] || null;
}
export async function userById(id) { const { rows } = await pool.query('SELECT * FROM users WHERE id = $1', [id]); return rows[0] || null; }
export async function userByCode(code) { const { rows } = await pool.query('SELECT * FROM users WHERE friend_code = $1', [code]); return rows[0] || null; }
export async function updateUser(id, { name, avatar, allowRequests }) {
  const { rows } = await pool.query('UPDATE users SET name = COALESCE($2, name), avatar = COALESCE($3, avatar), allow_requests = COALESCE($4, allow_requests) WHERE id = $1 RETURNING *', [id, name ?? null, avatar ?? null, allowRequests ?? null]);
  return rows[0];
}

// Delete an account and everything tied to it. Friendships, blocks and pending requests go with the
// user row (ON DELETE CASCADE). Finished-game records keep only an anonymous "Deleted player".
export async function deleteUser(id) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query(`UPDATE games SET players = (
        SELECT jsonb_agg(CASE WHEN p->>'userId' = $1 THEN (p - 'userId') || '{"name":"Deleted player"}'::jsonb ELSE p END)
        FROM jsonb_array_elements(players) p),
      winner_ids = array_remove(winner_ids, $1::bigint)
      WHERE players @> jsonb_build_array(jsonb_build_object('userId', $1::text))`, [String(id)]);
    await client.query("UPDATE reports SET reported_name = 'Deleted player' WHERE reported_id = $1", [id]);
    const { rowCount } = await client.query('DELETE FROM users WHERE id = $1', [id]);
    await client.query('COMMIT');
    return rowCount > 0;
  } catch (e) { await client.query('ROLLBACK'); throw e; } finally { client.release(); }
}

// ---------- reports ----------
export const REPORT_REASONS = ['offensive_chat', 'offensive_name', 'harassment', 'cheating', 'spam', 'other'];
export async function createReport({ reporterId, reportedId, reportedName, reason, details, chat }) {
  const { rows } = await pool.query('INSERT INTO reports (reporter_id, reported_id, reported_name, reason, details, chat) VALUES ($1,$2,$3,$4,$5,$6) RETURNING id', [reporterId, reportedId, reportedName || '', reason, details || '', JSON.stringify(chat || [])]);
  return rows[0];
}
export async function recentReportCount(reporterId) {
  const { rows } = await pool.query("SELECT count(*)::int AS n FROM reports WHERE reporter_id = $1 AND created_at > now() - interval '1 day'", [reporterId]);
  return rows[0].n;
}

// ---------- blocks ----------
export async function block(blocker, blocked) {
  await pool.query('INSERT INTO blocks (blocker_id, blocked_id) VALUES ($1,$2) ON CONFLICT DO NOTHING', [blocker, blocked]);
  await removeFriend(blocker, blocked);
}
export async function unblock(blocker, blocked) { await pool.query('DELETE FROM blocks WHERE blocker_id=$1 AND blocked_id=$2', [blocker, blocked]); }
export async function blockedEither(a, b) {
  const { rows } = await pool.query('SELECT 1 FROM blocks WHERE (blocker_id=$1 AND blocked_id=$2) OR (blocker_id=$2 AND blocked_id=$1) LIMIT 1', [a, b]);
  return rows.length > 0;
}
export async function blockSets(userId) {
  const { rows } = await pool.query('SELECT blocker_id, blocked_id FROM blocks WHERE blocker_id=$1 OR blocked_id=$1', [userId]);
  const out = new Set(); for (const r of rows) out.add(String(String(r.blocker_id) === String(userId) ? r.blocked_id : r.blocker_id));
  return out;
}
export async function blockedList(userId) {
  const { rows } = await pool.query('SELECT u.* FROM blocks b JOIN users u ON u.id = b.blocked_id WHERE b.blocker_id=$1 ORDER BY b.created_at DESC', [userId]);
  return rows;
}

// ---------- friendships ----------
export async function friendshipBetween(a, b) {
  const { rows } = await pool.query('SELECT * FROM friendships WHERE LEAST(requester_id,addressee_id) = LEAST($1::bigint,$2::bigint) AND GREATEST(requester_id,addressee_id) = GREATEST($1::bigint,$2::bigint)', [a, b]);
  return rows[0] || null;
}
export async function createRequest(from, to) {
  const { rows } = await pool.query("INSERT INTO friendships (requester_id, addressee_id, status) VALUES ($1,$2,'pending') RETURNING *", [from, to]);
  return rows[0];
}
export async function acceptRequest(id, userId) {
  const { rows } = await pool.query("UPDATE friendships SET status='accepted', responded_at=now() WHERE id=$1 AND addressee_id=$2 AND status='pending' RETURNING *", [id, userId]);
  return rows[0] || null;
}
export async function deleteFriendship(id) { await pool.query('DELETE FROM friendships WHERE id = $1', [id]); }
export async function declineRequest(id, userId) {
  const { rows } = await pool.query("DELETE FROM friendships WHERE id=$1 AND addressee_id=$2 AND status='pending' RETURNING *", [id, userId]);
  return rows[0] || null;
}
export async function removeFriend(userId, otherId) {
  const { rows } = await pool.query('DELETE FROM friendships WHERE LEAST(requester_id,addressee_id) = LEAST($1::bigint,$2::bigint) AND GREATEST(requester_id,addressee_id) = GREATEST($1::bigint,$2::bigint) RETURNING *', [userId, otherId]);
  return rows[0] || null;
}
export async function friendsOf(userId) {
  const { rows } = await pool.query(`
    SELECT f.id AS fid, f.status, f.requester_id, f.created_at AS fcreated, u.*
    FROM friendships f JOIN users u ON u.id = CASE WHEN f.requester_id = $1 THEN f.addressee_id ELSE f.requester_id END
    WHERE (f.requester_id = $1 OR f.addressee_id = $1) ORDER BY u.name`, [userId]);
  return rows;
}
export async function friendIds(userId) {
  const { rows } = await pool.query("SELECT CASE WHEN requester_id = $1 THEN addressee_id ELSE requester_id END AS id FROM friendships WHERE status='accepted' AND (requester_id = $1 OR addressee_id = $1)", [userId]);
  return rows.map((r) => String(r.id));
}
export async function areFriends(a, b) { const f = await friendshipBetween(a, b); return !!f && f.status === 'accepted'; }

// ---------- games ----------
export async function recordGame({ kind, mode, power, players, winners, moves, startedAt }) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query('INSERT INTO games (room_kind, mode, power, players, winner_ids, moves, started_at) VALUES ($1,$2,$3,$4,$5,$6,$7)', [kind, mode, power, JSON.stringify(players), winners, moves, new Date(startedAt)]);
    const humans = players.filter((p) => p.userId).map((p) => p.userId);
    if (humans.length) await client.query('UPDATE users SET games = games + 1 WHERE id = ANY($1::bigint[])', [humans]);
    if (winners.length) await client.query('UPDATE users SET wins = wins + 1 WHERE id = ANY($1::bigint[])', [winners]);
    await client.query('COMMIT');
  } catch (e) { await client.query('ROLLBACK'); throw e; } finally { client.release(); }
}
