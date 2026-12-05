// Online connection: guest account, REST calls and a self-healing WebSocket.
const KEY = 'ludoroyale.online';
export const API = String(window.LR_API || '').replace(/\/+$/, '');
export const enabled = () => !!API;

const st = { token: null, user: null, ws: null, open: false, authed: false, retry: 0, timer: null, handlers: new Set(), wantOpen: false };
try { const s = JSON.parse(localStorage.getItem(KEY) || 'null'); if (s && s.token) { st.token = s.token; st.user = s.user || null; } } catch (e) { /* storage blocked */ }
const persist = () => { try { localStorage.setItem(KEY, JSON.stringify({ token: st.token, user: st.user })); } catch (e) { /* ignore */ } };

export const user = () => st.user;
export const connected = () => st.authed;
export const hasAccount = () => !!st.token;
export function on(fn) { st.handlers.add(fn); return () => st.handlers.delete(fn); }
const emit = (m) => st.handlers.forEach((f) => { try { f(m); } catch (e) { console.error(e); } });

export async function request(path, { method = 'GET', body } = {}) {
  let res;
  try {
    res = await fetch(API + path, { method, headers: { 'Content-Type': 'application/json', ...(st.token ? { Authorization: 'Bearer ' + st.token } : {}) }, body: body ? JSON.stringify(body) : undefined });
  } catch (e) { throw Object.assign(new Error('Cannot reach the game server. Check your internet connection.'), { status: 0 }); }
  let j = {}; try { j = await res.json(); } catch (e) { /* empty */ }
  if (!res.ok) throw Object.assign(new Error(j.message || 'Something went wrong.'), { status: res.status, code: j.error });
  return j;
}

export async function ensureAccount(name, avatar) {
  if (st.token) return st.user;
  const j = await request('/api/auth/guest', { method: 'POST', body: { name, avatar } });
  st.token = j.token; st.user = j.user; persist();
  return st.user;
}
export function setUser(u) { st.user = u; persist(); }

// Permanently delete the online account on the server, then forget it on this device.
export async function deleteAccount() {
  await request('/api/me', { method: 'DELETE' });
  st.wantOpen = false; clearTimeout(st.timer);
  st.token = null; st.user = null;
  try { localStorage.removeItem(KEY); } catch (e) { /* ignore */ }
  if (st.ws) { try { st.ws.close(); } catch (e) { /* ignore */ } }
  emit({ type: 'account_deleted' });
}

export function connect() {
  if (!enabled() || !st.token) return;
  st.wantOpen = true;
  if (st.ws && (st.ws.readyState === 0 || st.ws.readyState === 1)) return;
  clearTimeout(st.timer);
  let ws;
  try { ws = new WebSocket(API.replace(/^http/, 'ws') + '/ws'); } catch (e) { schedule(); return; }
  st.ws = ws;
  ws.onopen = () => { st.open = true; ws.send(JSON.stringify({ t: 'auth', token: st.token })); };
  ws.onmessage = (ev) => {
    let m; try { m = JSON.parse(ev.data); } catch (e) { return; }
    if (m.type === 'hello') { st.authed = true; st.retry = 0; st.user = m.user; persist(); emit({ type: 'status', online: true }); }
    if (m.type === 'auth_failed') { st.token = null; st.user = null; persist(); st.wantOpen = false; emit({ type: 'account_reset' }); }
    emit(m);
  };
  ws.onclose = () => {
    const was = st.authed; st.open = false; st.authed = false; st.ws = null;
    if (was) emit({ type: 'status', online: false });
    if (st.wantOpen) schedule();
  };
  ws.onerror = () => { /* onclose follows */ };
}
function schedule() { clearTimeout(st.timer); const d = Math.min(15000, 800 * 2 ** st.retry++); st.timer = setTimeout(connect, d); }
export function disconnect() { st.wantOpen = false; clearTimeout(st.timer); if (st.ws) st.ws.close(); }
export function send(m) { if (st.ws && st.authed && st.ws.readyState === 1) { st.ws.send(JSON.stringify(m)); return true; } connect(); return false; }

// Reconnect quickly when the app comes back to the foreground or the network returns.
window.addEventListener('online', () => { if (st.wantOpen) { st.retry = 0; connect(); } });
document.addEventListener('visibilitychange', () => { if (!document.hidden && st.wantOpen && !st.authed) { st.retry = 0; connect(); } });
