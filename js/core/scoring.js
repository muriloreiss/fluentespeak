// Nota de pronúncia palavra por palavra e reconhecimento tolerante de respostas faladas.
import { normalize, lev, words } from './text.js';

// Chave fonética simplificada (aproxima homófonos: there/their, two/too, write/right).
export function phoneKey(w) {
  let s = String(w).toLowerCase().replace(/[^a-z]/g, '');
  if (!s) return '';
  s = s.replace(/^(kn|gn|pn|wr|ps)/, m => m[1]).replace(/^x/, 's').replace(/^wh/, 'w').replace(/mb$/, 'm')
    .replace(/x/g, 'ks').replace(/ph/g, 'f').replace(/gh(?=[^aeiou]|$)/g, '').replace(/ck/g, 'k')
    .replace(/tch/g, 'X').replace(/sh|ch/g, 'X').replace(/th/g, '0')
    .replace(/dg(?=[eiy])/g, 'J').replace(/g(?=[eiy])/g, 'J').replace(/j/g, 'J')
    .replace(/c(?=[eiy])/g, 's').replace(/[cq]/g, 'k').replace(/z/g, 's')
    .replace(/(.)\1+/g, '$1');
  const first = /[aeiouy]/.test(s[0]) ? 'A' : s[0];
  return first + s.slice(1).replace(/[aeiouywh]/g, '');
}

export function wordSim(a, b) {
  if (a === b) return 1;
  if (!a || !b) return 0;
  const c = 1 - lev(a, b) / Math.max(a.length, b.length);
  const ka = phoneKey(a), kb = phoneKey(b);
  const k = ka === kb ? 1 : 1 - lev(ka, kb) / Math.max(ka.length, kb.length, 1);
  const s = Math.max(c, k * 0.92);
  return s >= 0.5 ? Math.min(0.95, s) : 0;
}

// Alinha palavras-alvo (T) com palavras ouvidas (H) maximizando a semelhança.
function align(T, H) {
  const n = T.length, m = H.length;
  const D = [], B = [];
  for (let i = 0; i <= n; i++) { D.push(new Float64Array(m + 1)); B.push(new Uint8Array(m + 1)); }
  for (let i = 1; i <= n; i++) B[i][0] = 2;
  for (let j = 1; j <= m; j++) { B[0][j] = 3; D[0][j] = -0.02 * j; }
  for (let i = 1; i <= n; i++) {
    for (let j = 1; j <= m; j++) {
      const d = D[i - 1][j - 1] + wordSim(T[i - 1], H[j - 1]);
      const u = D[i - 1][j];
      const l = D[i][j - 1] - 0.02;
      if (d >= u && d >= l) { D[i][j] = d; B[i][j] = 1; }
      else if (u >= l) { D[i][j] = u; B[i][j] = 2; }
      else { D[i][j] = l; B[i][j] = 3; }
    }
  }
  const res = new Array(n).fill(0);
  let i = n, j = m;
  while (i > 0 && j > 0) {
    if (B[i][j] === 1) { res[i - 1] = wordSim(T[i - 1], H[j - 1]); i--; j--; }
    else if (B[i][j] === 2) i--;
    else j--;
  }
  return res;
}

// heard = [{ text, conf }] (alternativas do reconhecedor). Retorna { score 0–100, words:[{w, s}], heard }
export function scoreSpeech(target, heard) {
  const disp = words(target);
  const parts = disp.map(w => normalize(w).split(' ').filter(Boolean));
  const flat = [];
  parts.forEach((p, i) => p.forEach(t => flat.push({ t, i })));
  let best = null;
  for (const h of heard || []) {
    const H = normalize(h.text).split(' ').filter(Boolean);
    if (!H.length) continue;
    const ws = align(flat.map(f => f.t), H);
    const per = disp.map((_, i) => {
      const idx = [];
      flat.forEach((f, k) => { if (f.i === i) idx.push(k); });
      return idx.length ? idx.reduce((s, k) => s + ws[k], 0) / idx.length : 1;
    });
    const total = per.length ? per.reduce((a, b) => a + b, 0) / per.length : 0;
    let score = Math.round(total * 100);
    if (h.conf > 0 && h.conf < 1) score = Math.round(score * (0.9 + 0.1 * h.conf));
    if (!best || score > best.score) best = { score, words: disp.map((w, i) => ({ w, s: per[i] })), heard: h.text };
  }
  return best || { score: 0, words: disp.map(w => ({ w, s: 0 })), heard: '' };
}
export const wordClass = s => s >= 0.9 ? 'good' : s >= 0.6 ? 'ok' : 'bad';

// Semelhança entre o que a pessoa disse e uma opção de resposta (conversas).
export function matchScore(heard, target, keys = []) {
  const h = normalize(heard).split(' ').filter(Boolean);
  const t = normalize(target).split(' ').filter(Boolean);
  if (!h.length || !t.length) return 0;
  let hit = 0;
  const used = new Set();
  for (const w of t) {
    let bk = -1, bs = 0;
    h.forEach((x, k) => { if (used.has(k)) return; const s = wordSim(w, x); if (s > bs) { bs = s; bk = k; } });
    if (bs >= 0.75) { hit += bs; used.add(bk); }
  }
  const dice = 2 * hit / (t.length + h.length);
  const keyHit = keys.some(k => {
    const kw = normalize(k).split(' ').filter(Boolean);
    return kw.length && kw.every(x => h.some(y => wordSim(x, y) >= 0.8));
  });
  return keyHit ? Math.max(dice, 0.7 + 0.3 * dice) : dice;
}
// Escolhe a melhor opção para o que foi dito; null se nenhuma for parecida o bastante.
export function bestOption(heardList, options, threshold = 0.5) {
  let best = null;
  for (const h of heardList) {
    options.forEach((o, i) => {
      const s = matchScore(h.text, o.en, o.k || []);
      if (!best || s > best.s) best = { i, s };
    });
  }
  return best && best.s >= threshold ? best : null;
}
