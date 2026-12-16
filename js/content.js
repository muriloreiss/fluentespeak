// Carrega o conteúdo (JSON) e calcula a situação da trilha.
import { words, findFocus, lookup, lookupPhrase } from './core/text.js';
import { LEVELS, coverage, cumCoverage } from './core/stats.js';

export const C = { course: null, levels: [], mods: {}, modList: [], lessons: {}, items: {}, loaded: new Set(), extra: {}, dict: null, rank: null };
const cache = {};
export function getJSON(path) {
  if (!cache[path]) {
    cache[path] = fetch(path, { cache: 'no-cache' })
      .then(r => { if (!r.ok) throw new Error(`Falha ao carregar ${path} (${r.status})`); return r.json(); })
      .catch(e => { delete cache[path]; throw e; });
  }
  return cache[path];
}

export async function initContent() {
  const course = await getJSON('data/course.json');
  C.course = course; C.levels = course.levels; C.modList = [];
  for (const L of course.levels) {
    for (const m of L.modules) {
      m.level = L.id; C.mods[m.id] = m; C.modList.push(m);
      m.lessons.forEach((l, i) => { l.mod = m.id; l.level = L.id; l.idx = i; C.lessons[l.id] = l; });
    }
  }
}

function prep(it, extra) {
  const item = { ...it, ...extra, alt: it.alt || [], nw: words(it.en).length };
  item.gap = !!(it.f && findFocus(it.en, it.f));
  C.items[item.id] = item;
  return item;
}
export async function loadModule(mid) {
  if (C.loaded.has(mid) || !C.mods[mid]) return;
  const data = await getJSON(`data/m/${mid}.json`);
  for (const ld of data.lessons) {
    const l = C.lessons[ld.id];
    if (!l) continue;
    l.g = ld.g; l.opts = ld.opts;
    l.items = ld.items.map(it => prep(it, { lesson: l.id, mod: l.mod, lv: l.level }));
  }
  C.loaded.add(mid);
}
export async function loadDict() { if (!C.dict) C.dict = await getJSON('data/dict.json'); return C.dict; }
export async function loadFreq() {
  if (!C.rank) { const f = await getJSON('data/freq.json'); C.rank = new Map(f.map((w, i) => [w, i + 1])); }
  return C.rank;
}
export async function extra(name) {
  if (!C.extra[name]) { C.extra[name] = await getJSON(`data/${name}.json`); indexExtra(name); }
  return C.extra[name];
}
function indexExtra(name) {
  const data = C.extra[name];
  if (name === 'dialogs') for (const d of data) for (const n of Object.values(d.nodes)) {
    prep(n, { lv: d.level, src: 'dialog' });
    for (const o of n.opts) prep(o, { lv: d.level, src: 'dialog' });
  }
  if (name === 'readings') for (const r of data) for (const p of r.paras) for (const s of p) prep(s, { lv: r.level, src: 'reading' });
  if (name === 'listening') for (const l of data) for (const s of l.lines) prep(s, { lv: l.level, src: 'listening' });
  if (name === 'packs') for (const p of data) for (const it of p.items) prep(it, { lv: p.level, src: 'pack', pack: p.id });
}
// Frases do modo YouTube (conteúdo do próprio aluno) viram itens de revisão.
export function userItems(s) {
  for (const id of Object.keys(C.items)) if (id.startsWith('yt:') || id.startsWith('sv:')) delete C.items[id];
  for (const w of s.saved || []) if (w.en && w.pt) prep({ id: w.id, en: w.en, pt: w.pt }, { lv: 'A2', src: 'sv' });
  for (const p of s.yt || []) p.lines.forEach((ln, i) => {
    if (ln.en && ln.pt) prep({ id: `yt:${p.id}.${i}`, en: ln.en, pt: ln.pt }, { lv: 'B1', src: 'yt' });
  });
}
export async function ensureItems(ids) {
  const mods = new Set(), kinds = new Set();
  for (const id of ids) {
    if (C.items[id]) continue;
    const m = /^([abc][12]m\d\d)l\d+\./.exec(id);
    if (m) mods.add(m[1]);
    else if (id.startsWith('dl:')) kinds.add('dialogs');
    else if (id.startsWith('rd:')) kinds.add('readings');
    else if (id.startsWith('ls:')) kinds.add('listening');
    else if (id.startsWith('pk:')) kinds.add('packs');
  }
  await Promise.all([...mods].map(loadModule));
  await Promise.all([...kinds].map(extra));
}
export const itemExists = id => !!C.items[id];

// Tradução do foco (para o jogo de pares).
export function glossFocus(item) {
  if (item.fpt !== undefined || !C.dict) return item.fpt;
  let g = null;
  if (item.f) {
    g = C.dict[item.f.toLowerCase()] || null;
    if (!g) {
      const ws = words(item.f);
      if (ws.length === 1) { const r = lookup(C.dict, ws[0]); g = r ? r.pt : null; }
      else { const r = lookupPhrase(C.dict, ws, 0, ws.length); g = r && r.start === 0 && r.end === ws.length - 1 ? r.pt : null; }
    }
  }
  item.fpt = g;
  item.mf = !!g && item.f.length <= 22;
  return g;
}

// ---------- situação da trilha ----------
const lvIdx = L => LEVELS.indexOf(L);
export const bossWon = (s, m) => !!s.progress.bosses[m.id];
export const lessonDone = (s, l) => !!(s.progress.lessons[l.id] && s.progress.lessons[l.id].done);
export const lessonLearned = (s, l) => (s.progress.lessons[l.id] && s.progress.lessons[l.id].n) || 0;
export function moduleSkipped(s, m) { return !!s.profile.placed && lvIdx(m.level) <= lvIdx(s.profile.placed); }
export function moduleOpen(s, m) {
  const i = C.modList.indexOf(m);
  if (i <= 0 || moduleSkipped(s, m)) return true;
  const prev = C.modList[i - 1];
  return bossWon(s, prev) || moduleSkipped(s, prev);
}
export function lessonStatus(s, l) {
  if (lessonDone(s, l)) return 'done';
  const m = C.mods[l.mod];
  if (!moduleOpen(s, m)) return 'locked';
  if (moduleSkipped(s, m) || l.idx === 0) return 'open';
  return lessonDone(s, m.lessons[l.idx - 1]) ? 'open' : 'locked';
}
export function bossStatus(s, m) {
  if (bossWon(s, m)) return 'done';
  if (!moduleOpen(s, m)) return 'locked';
  if (moduleSkipped(s, m)) return 'open';
  return m.lessons.every(l => lessonDone(s, l)) ? 'open' : 'locked';
}
// Próximo passo da trilha: lição, chefão ou nada.
export function nextStep(s) {
  for (const m of C.modList) {
    if (!moduleOpen(s, m) || moduleSkipped(s, m) || bossWon(s, m)) continue;
    const l = m.lessons.find(x => !lessonDone(s, x));
    return l ? { type: 'lesson', lesson: l, mod: m } : { type: 'boss', mod: m };
  }
  for (const m of C.modList) {
    if (!moduleSkipped(s, m)) continue;
    const l = m.lessons.find(x => !lessonDone(s, x));
    if (l) return { type: 'lesson', lesson: l, mod: m, optional: true };
  }
  return null;
}
export function currentLevel(s) {
  const st = nextStep(s);
  if (st) return st.mod.level;
  if (s.profile.placed) return LEVELS[Math.min(5, lvIdx(s.profile.placed) + 1)];
  return C.modList.length ? C.modList[C.modList.length - 1].level : 'A1';
}
// Fração concluída de cada nível (para o cronograma).
export function levelFractions(s) {
  const out = {};
  for (const L of LEVELS) {
    if (s.profile.placed && lvIdx(L) <= lvIdx(s.profile.placed)) { out[L] = 1; continue; }
    const mods = C.modList.filter(m => m.level === L);
    out[L] = mods.filter(m => bossWon(s, m)).length / 8;
  }
  return out;
}

// Palavras conhecidas e compreensão estimada.
export async function knownStats(s) {
  await ensureItems(Object.keys(s.cards));
  const dict = await loadDict(), rank = await loadFreq();
  const lem = new Set();
  for (const [id, c] of Object.entries(s.cards)) {
    if (c[1] < 2.5 && c[3] < 2) continue;
    const it = C.items[id];
    if (!it) continue;
    for (const w of words(it.en)) {
      if (/\d/.test(w)) continue;
      const r = lookup(dict, w);
      lem.add(r ? r.lemma : w.toLowerCase());
    }
  }
  const ranks = [];
  let unknown = 0;
  for (const l of lem) { const r = rank.get(l); if (r) ranks.push(r); else unknown++; }
  const cov = coverage(ranks) + unknown * (cumCoverage(6000) - cumCoverage(5999));
  return { words: lem.size, coverage: Math.min(0.99, cov) };
}
