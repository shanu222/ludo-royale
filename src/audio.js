// Generated sound effects and a soft lounge music loop (Web Audio, no files).
let ctx = null; let master; let sfxBus; let musicBus; let noiseBuf;
const state = { sfx: true, music: true, musicOn: false, timer: null };

export function initAudio() {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume().catch(() => {}); return; }
  try {
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
    ctx = new AC();
    master = ctx.createGain(); master.gain.value = 0.9; master.connect(ctx.destination);
    sfxBus = ctx.createGain(); sfxBus.gain.value = state.sfx ? 0.8 : 0; sfxBus.connect(master);
    musicBus = ctx.createGain(); musicBus.gain.value = 0; musicBus.connect(master);
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    if (state.music) startMusic();
  } catch (e) { ctx = null; }
}

export function setSfx(on) { state.sfx = on; if (sfxBus) sfxBus.gain.value = on ? 0.8 : 0; }
export function setMusic(on) { state.music = on; if (!ctx) return; if (on) startMusic(); else stopMusic(); }
export function suspend(on) { if (!ctx) return; if (on) ctx.suspend().catch(() => {}); else ctx.resume().catch(() => {}); }

function env(g, t, a, peak, d) { g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + d); }
function tone(freq, { type = 'sine', at = 0, a = 0.005, d = 0.2, vol = 0.3, bus = sfxBus, glide = 0 } = {}) {
  if (!ctx) return; const t = ctx.currentTime + at;
  const o = ctx.createOscillator(); o.type = type; o.frequency.setValueAtTime(freq, t);
  if (glide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq * glide), t + a + d);
  const g = ctx.createGain(); env(g, t, a, vol, d); o.connect(g).connect(bus); o.start(t); o.stop(t + a + d + 0.05);
}
function noise({ at = 0, d = 0.05, vol = 0.3, f = 2000, q = 1, type = 'bandpass' } = {}) {
  if (!ctx) return; const t = ctx.currentTime + at;
  const s = ctx.createBufferSource(); s.buffer = noiseBuf; const fl = ctx.createBiquadFilter(); fl.type = type; fl.frequency.value = f; fl.Q.value = q;
  const g = ctx.createGain(); env(g, t, 0.002, vol, d); s.connect(fl).connect(g).connect(sfxBus); s.start(t, Math.random() * 0.5); s.stop(t + d + 0.05);
}

export const sfx = {
  click() { tone(880, { type: 'triangle', d: 0.06, vol: 0.12 }); },
  diceHit(v) { const k = Math.min(1, v / 1.6); noise({ d: 0.04, vol: 0.12 + k * 0.4, f: 2600 + Math.random() * 1500, q: 2.5 }); tone(420 + Math.random() * 200, { type: 'triangle', d: 0.03, vol: 0.05 + k * 0.1 }); },
  shake() { for (let i = 0; i < 6; i++) noise({ at: i * 0.045, d: 0.03, vol: 0.12, f: 3200, q: 3 }); },
  hop(i = 0) { tone(520 + (i % 6) * 40, { type: 'sine', d: 0.07, vol: 0.18, glide: 0.6 }); noise({ d: 0.02, vol: 0.15, f: 1800, q: 4 }); },
  land() { tone(300, { type: 'sine', d: 0.12, vol: 0.22, glide: 0.5 }); noise({ d: 0.03, vol: 0.2, f: 1200, q: 3 }); },
  leaveBase() { [392, 523, 659].forEach((f, i) => tone(f, { type: 'triangle', at: i * 0.06, d: 0.16, vol: 0.14 })); },
  capture() { noise({ d: 0.35, vol: 0.35, f: 900, q: 0.7, type: 'lowpass' }); tone(180, { type: 'sawtooth', d: 0.35, vol: 0.12, glide: 0.4 }); tone(90, { type: 'sine', at: 0.05, d: 0.3, vol: 0.35 }); },
  captured() { tone(330, { type: 'triangle', d: 0.25, vol: 0.15, glide: 0.5 }); tone(247, { type: 'triangle', at: 0.18, d: 0.35, vol: 0.15, glide: 0.5 }); },
  home() { [523, 659, 784, 1047].forEach((f, i) => tone(f, { type: 'triangle', at: i * 0.08, d: 0.35, vol: 0.16 })); [1568, 2093].forEach((f, i) => tone(f, { at: 0.3 + i * 0.05, d: 0.5, vol: 0.05 })); },
  six() { [784, 988, 1175].forEach((f, i) => tone(f, { type: 'sine', at: i * 0.05, d: 0.25, vol: 0.1 })); },
  card() { for (let i = 0; i < 7; i++) tone(900 + i * 180, { type: 'sine', at: i * 0.035, d: 0.25, vol: 0.06 }); },
  power() { tone(220, { type: 'sawtooth', d: 0.5, vol: 0.08, glide: 4 }); noise({ d: 0.4, vol: 0.12, f: 3000, q: 0.8 }); },
  freeze() { for (let i = 0; i < 5; i++) tone(1800 - i * 200, { type: 'sine', at: i * 0.04, d: 0.3, vol: 0.06 }); noise({ d: 0.5, vol: 0.1, f: 6000, q: 1, type: 'highpass' }); },
  yourTurn() { tone(659, { type: 'sine', d: 0.15, vol: 0.12 }); tone(988, { type: 'sine', at: 0.09, d: 0.25, vol: 0.1 }); },
  tick() { tone(1200, { type: 'square', d: 0.03, vol: 0.05 }); },
  bad() { tone(200, { type: 'triangle', d: 0.3, vol: 0.15, glide: 0.6 }); },
  win() { const n = [523, 659, 784, 1047, 784, 1047, 1319]; n.forEach((f, i) => { tone(f, { type: 'triangle', at: i * 0.12, d: 0.4, vol: 0.15 }); tone(f / 2, { at: i * 0.12, d: 0.4, vol: 0.08 }); }); },
  lose() { [392, 349, 330, 262].forEach((f, i) => tone(f, { type: 'triangle', at: i * 0.18, d: 0.4, vol: 0.12 })); },
  coins() { for (let i = 0; i < 8; i++) tone(1400 + Math.random() * 600, { type: 'square', at: i * 0.05, d: 0.06, vol: 0.04 }); },
  emoji() { tone(700, { type: 'sine', d: 0.08, vol: 0.1, glide: 1.5 }); },
};

// ---- Music: slow jazz-lounge progression, electric-piano voicings + soft bass ----
const PROG = [
  [[55, 62, 65, 69, 72], 43], // Dm9
  [[55, 59, 62, 65, 69], 43], // G13-ish
  [[52, 55, 59, 64, 67], 48], // Cmaj7
  [[52, 57, 60, 64, 69], 45], // Am7
];
const midi = (n) => 440 * Math.pow(2, (n - 69) / 12);
function epiano(freq, t, dur, vol) {
  const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.value = freq;
  const m = ctx.createOscillator(); m.type = 'sine'; m.frequency.value = freq * 2;
  const mg = ctx.createGain(); mg.gain.setValueAtTime(freq * 1.2, t); mg.gain.exponentialRampToValueAtTime(freq * 0.05, t + 1.2);
  m.connect(mg).connect(o.frequency);
  const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(musicBus); o.start(t); m.start(t); o.stop(t + dur + 0.1); m.stop(t + dur + 0.1);
}
function startMusic() {
  if (!ctx || state.musicOn) return; state.musicOn = true;
  musicBus.gain.cancelScheduledValues(ctx.currentTime); musicBus.gain.setTargetAtTime(0.32, ctx.currentTime, 1.5);
  let bar = 0; let next = ctx.currentTime + 0.2; const beat = 60 / 72;
  const sched = () => {
    if (!state.musicOn) return;
    while (next < ctx.currentTime + 1.5) {
      const [chord, bass] = PROG[bar % PROG.length];
      chord.forEach((n, i) => epiano(midi(n), next + i * 0.012, beat * 3.6, 0.035));
      epiano(midi(chord[2 + (bar % 3)] + 12), next + beat * 2.5, beat * 1.2, 0.025);
      const b = ctx.createOscillator(); b.type = 'triangle'; b.frequency.value = midi(bass - 12);
      const bg = ctx.createGain(); env(bg, next, 0.03, 0.09, beat * 3.5); b.connect(bg).connect(musicBus); b.start(next); b.stop(next + beat * 4);
      const b2 = ctx.createOscillator(); b2.type = 'triangle'; b2.frequency.value = midi(bass - 5);
      const bg2 = ctx.createGain(); env(bg2, next + beat * 2, 0.03, 0.06, beat * 1.6); b2.connect(bg2).connect(musicBus); b2.start(next + beat * 2); b2.stop(next + beat * 4);
      for (let i = 0; i < 4; i++) {
        const t = next + i * beat + (i % 2 ? beat * 0.1 : 0);
        const s = ctx.createBufferSource(); s.buffer = noiseBuf; const f = ctx.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = 7000;
        const g = ctx.createGain(); env(g, t, 0.003, 0.018, 0.09); s.connect(f).connect(g).connect(musicBus); s.start(t, Math.random()); s.stop(t + 0.15);
      }
      next += beat * 4; bar++;
    }
    state.timer = setTimeout(sched, 400);
  };
  sched();
}
function stopMusic() {
  state.musicOn = false; clearTimeout(state.timer);
  if (musicBus) { musicBus.gain.cancelScheduledValues(ctx.currentTime); musicBus.gain.setTargetAtTime(0, ctx.currentTime, 0.3); }
}
export function duck(on) { if (!musicBus || !state.musicOn) return; musicBus.gain.setTargetAtTime(on ? 0.12 : 0.32, ctx.currentTime, 0.2); }
