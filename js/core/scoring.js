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

// Palavras com o mesmo som: o reconhecedor de voz não tem como saber qual foi dita.
const HOMO = [
  ['to', 'too', 'two'], ['for', 'four', 'fore'], ['i', 'eye', 'aye'], ['no', 'know'], ['right', 'write', 'rite'], ['there', 'their'],
  ['here', 'hear'], ['by', 'buy', 'bye'], ['see', 'sea'], ['week', 'weak'], ['would', 'wood'], ['one', 'won'], ['our', 'hour'],
  ['son', 'sun'], ['meet', 'meat'], ['weather', 'whether'], ['which', 'witch'], ['new', 'knew'], ['whole', 'hole'], ['piece', 'peace'],
  ['mail', 'male'], ['read', 'red'], ['eight', 'ate'], ['wait', 'weight'], ['flower', 'flour'], ['passed', 'past'], ['allowed', 'aloud'],
  ['be', 'bee'], ['dear', 'deer'], ['knight', 'night'], ['not', 'knot'], ['plane', 'plain'], ['sale', 'sail'], ['tail', 'tale'],
  ['way', 'weigh'], ['wear', 'where'], ['its', 'it is'], ['your', 'you are'], ['whose', 'who is'], ['cent', 'sent', 'scent'],
  ['break', 'brake'], ['steal', 'steel'], ['stair', 'stare'], ['fair', 'fare'], ['hair', 'hare'], ['pair', 'pear'], ['bear', 'bare'],
  ['some', 'sum'], ['so', 'sew'], ['blue', 'blew'], ['through', 'threw'], ['made', 'maid'], ['missed', 'mist'], ['guessed', 'guest'],
  ['heard', 'herd'], ['higher', 'hire'], ['in', 'inn'], ['jeans', 'genes'], ['nose', 'knows'], ['rain', 'reign'], ['road', 'rode'],
  ['role', 'roll'], ['seen', 'scene'], ['tea', 'tee'], ['toe', 'tow'], ['wine', 'whine'], ['won t', 'wont'], ['okay', 'ok', 'k'],
  ['mr', 'mister'], ['mrs', 'missus'], ['ms', 'miss'], ['dr', 'doctor'], ['tv', 'television']
];
const HOMO_MAP = new Map();
HOMO.forEach((g, k) => g.forEach(w => { if (!w.includes(' ')) HOMO_MAP.set(w, k); }));
const homophones = (a, b) => HOMO_MAP.has(a) && HOMO_MAP.get(a) === HOMO_MAP.get(b);
// Palavras curtas e átonas que o reconhecedor costuma engolir: pesam menos na nota.
const LIGHT = new Set(['a', 'an', 'the', 'to', 'of', 'in', 'on', 'at', 'for', 'and', 'or', 'is', 'are', 'am', 'it', 'do', 'does', 'be', 'that', 'than', 'with', 'from', 'by', 'as', 'so', 'but', 'if', 'some', 'any']);
// Ruídos e hesitações que não fazem parte da frase.
const FILLER = new Set(['uh', 'um', 'uhm', 'umm', 'hmm', 'hm', 'er', 'erm', 'ah', 'eh', 'mm', 'mhm']);

export function wordSim(a, b) {
  if (a === b) return 1;
  if (!a || !b) return 0;
  if (homophones(a, b)) return 1;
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

// Ajusta o que foi ouvido às palavras da frase: tira hesitações ("uh", "um"), junta palavras que o
// reconhecedor separou ("every day" → "everyday") e separa as que ele juntou ("alot" → "a lot").
export function reconcile(T, H) {
  const tset = new Set(T);
  const out = [];
  for (let j = 0; j < H.length; j++) {
    const h = H[j];
    if (FILLER.has(h) && !tset.has(h)) continue;
    if (j + 1 < H.length && !tset.has(h) && tset.has(h + H[j + 1])) { out.push(h + H[j + 1]); j++; continue; }
    let split = null;
    if (!tset.has(h)) for (let i = 0; i + 1 < T.length; i++) if (T[i] + T[i + 1] === h) { split = [T[i], T[i + 1]]; break; }
    if (split) out.push(...split); else out.push(h);
  }
  return out;
}

// heard = [{ text, conf }] (alternativas do reconhecedor). Retorna { score 0–100, words:[{w, s}], heard }
export function scoreSpeech(target, heard) {
  const disp = words(target);
  const parts = disp.map(w => normalize(w).split(' ').filter(Boolean));
  const flat = [];
  parts.forEach((p, i) => p.forEach(t => flat.push({ t, i })));
  const T = flat.map(f => f.t);
  const weight = parts.map(p => (p.length === 1 && LIGHT.has(p[0]) ? 0.5 : 1));
  let best = null;
  for (const h of heard || []) {
    const H = reconcile(T, normalize(h.text).split(' ').filter(Boolean));
    if (!H.length) continue;
    const ws = align(T, H);
    const per = disp.map((_, i) => {
      const idx = [];
      flat.forEach((f, k) => { if (f.i === i) idx.push(k); });
      return idx.length ? idx.reduce((s, k) => s + ws[k], 0) / idx.length : 1;
    });
    const wsum = weight.reduce((a, b) => a + b, 0);
    const total = per.length ? per.reduce((a, b, i) => a + b * weight[i], 0) / wsum : 0;
    let score = Math.round(total * 100);
    if (h.conf > 0 && h.conf < 1) score = Math.round(score * (0.95 + 0.05 * h.conf));
    // Trocar ou pular uma palavra importante numa frase curta não pode passar.
    const content = per.filter((_, i) => weight[i] === 1);
    const missed = content.filter(x => x < 0.5).length;
    if (missed && missed / Math.max(1, content.length) > 0.2) score = Math.min(score, 65);
    if (!best || score > best.score) best = { score, words: disp.map((w, i) => ({ w, s: per[i] })), heard: h.text };
  }
  return best || { score: 0, words: disp.map(w => ({ w, s: 0 })), heard: '' };
}
export const wordClass = s => s >= 0.9 ? 'good' : s >= 0.6 ? 'ok' : 'bad';

// Semelhança entre o que a pessoa disse e uma opção de resposta (conversas).
export function matchScore(heard, target, keys = []) {
  const t = normalize(target).split(' ').filter(Boolean);
  const h = reconcile(t, normalize(heard).split(' ').filter(Boolean));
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
