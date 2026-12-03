// Shared by the browser and the server: avatars, safe reactions, name rules, table colours.
export const AVATARS = ['🦁', '🐯', '🦊', '🐼', '🦉', '🐺', '🦅', '🐻', '🐨', '🐸', '🦄', '🐲', '👑', '⭐', '🌙', '🔥'];
export const BOT_AVATARS = ['🦊', '🐯', '🐼', '🦉', '🐨', '🐸', '🦄', '🐻', '🐺', '🦅'];
// Reactions are picked from this fixed list: there is no free-text chat (safe for all ages).
export const EMOTES = ['😀', '😂', '😎', '😡', '😭', '👍', '🔥', '🙏', 'Well played!', 'Hurry up!', 'Nice six!', 'Oops!'];
export const ONLINE_MODES = ['classic', 'quick', 'power', 'team'];

const BLOCK = ['fuck', 'shit', 'bitch', 'cunt', 'dick', 'pussy', 'nigg', 'fag', 'rape', 'nazi', 'porn', 'sex', 'whore', 'slut', 'bastard', 'asshole', 'chutiya', 'madarchod', 'behenchod', 'bhenchod', 'gandu', 'randi', 'harami', 'kutta', 'kutti'];

/** Returns a clean display name or null if it is not allowed. */
export function cleanName(raw) {
  if (typeof raw !== 'string') return null;
  const n = raw.normalize('NFKC').replace(/\s+/g, ' ').trim();
  if (n.length < 2 || n.length > 16) return null;
  if (!/^[\p{L}\p{N} ._-]+$/u.test(n)) return null;
  const flat = n.toLowerCase().replace(/[^a-z\p{L}]/gu, '').replace(/0/g, 'o').replace(/1/g, 'i').replace(/3/g, 'e').replace(/4/g, 'a').replace(/5/g, 's');
  if (BLOCK.some((w) => flat.includes(w))) return null;
  return n;
}

export function seatColors(n) {
  return n === 2 ? ['red', 'yellow'] : n === 3 ? ['red', 'green', 'yellow'] : ['red', 'green', 'yellow', 'blue'];
}

// Table chat: short messages, bad words masked, no links / phone numbers / emails (keeps players safe).
export function cleanChat(raw) {
  if (typeof raw !== 'string') return null;
  let t = raw.normalize('NFKC').replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202e]/g, '').replace(/\s+/g, ' ').trim();
  if (!t) return null;
  t = t.slice(0, 80);
  t = t.replace(/\b(?:https?:\/\/|www\.)\S+/gi, '***').replace(/\b[\w.-]+\.(?:com|net|org|pk|io|me|app|ly|gg|link|xyz|co)\b\S*/gi, '***');
  t = t.replace(/\S+@\S+\.\S+/g, '***');
  t = t.replace(/(?:\+?\d[\s().-]*){7,}/g, '***');
  t = t.replace(/@\w{3,}/g, '***');
  for (const w of BLOCK) t = t.replace(new RegExp('(?<![a-z])' + w.split('').join('[^a-z]*'), 'gi'), (m) => '*'.repeat(Math.min(m.length, 6)));
  return t.trim() || null;
}
