// Efeitos sonoros sintetizados (sem arquivos).
let ctx = null, on = true, vol = 0.7;
export function setSfx(enabled, volume) { on = !!enabled; vol = Math.max(0, Math.min(1, Number(volume) || 0)); }
function ac() {
  if (!ctx) {
    const A = window.AudioContext || window.webkitAudioContext;
    if (!A) return null;
    try { ctx = new A(); } catch { return null; }
  }
  if (ctx.state === 'suspended') ctx.resume().catch(() => {});
  return ctx;
}
export function unlockAudio() {
  const c = ac();
  if (!c) return;
  try { const b = c.createBuffer(1, 1, 22050); const s = c.createBufferSource(); s.buffer = b; s.connect(c.destination); s.start(0); } catch { /* ok */ }
}
function tone(f, t, d, type = 'sine', g = 0.18) {
  if (!on || vol <= 0) return;
  const c = ac();
  if (!c) return;
  try {
    const o = c.createOscillator(), gn = c.createGain(), now = c.currentTime + t;
    o.type = type; o.frequency.setValueAtTime(f, now);
    gn.gain.setValueAtTime(0.0001, now);
    gn.gain.exponentialRampToValueAtTime(Math.max(0.0002, g * vol), now + 0.015);
    gn.gain.exponentialRampToValueAtTime(0.0001, now + d);
    o.connect(gn); gn.connect(c.destination);
    o.start(now); o.stop(now + d + 0.05);
  } catch { /* sem som */ }
}
export const sfx = {
  ok() { tone(784, 0, 0.12, 'sine', 0.2); tone(1175, 0.09, 0.22, 'sine', 0.18); },
  bad() { tone(233, 0, 0.16, 'triangle', 0.2); tone(185, 0.11, 0.24, 'triangle', 0.16); },
  tap() { tone(620, 0, 0.05, 'sine', 0.08); },
  combo() { [880, 1108, 1318].forEach((f, i) => tone(f, i * 0.07, 0.16, 'sine', 0.14)); },
  done() { [523, 659, 784, 1046].forEach((f, i) => tone(f, i * 0.1, 0.32, 'triangle', 0.16)); },
  level() { [523, 659, 784, 1046, 1318].forEach((f, i) => tone(f, i * 0.08, 0.36, 'sine', 0.15)); },
  unlock() { [988, 1318].forEach((f, i) => tone(f, i * 0.1, 0.26, 'sine', 0.15)); },
  hit() { tone(150, 0, 0.14, 'square', 0.09); tone(95, 0.05, 0.2, 'sawtooth', 0.07); },
  tick() { tone(1400, 0, 0.03, 'sine', 0.05); }
};
