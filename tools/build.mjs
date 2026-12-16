// Compila content/*.txt → data/*.json, valida todo o conteúdo e gera o sw.js.
// Uso: node tools/build.mjs        (compila)
//      node tools/build.mjs --all  (lista todos os avisos)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { hash } from '../js/core/util.js';
import { findFocus, tokens, lookup, lookupPhrase } from '../js/core/text.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const P = (...a) => path.join(ROOT, ...a);
const SHOW_ALL = process.argv.includes('--all');
const errors = [], warns = [];
const E = (f, n, m) => errors.push(`${f}:${n} ${m}`);
const Wn = (f, n, m) => warns.push(`${f}:${n} ${m}`);
const split = s => s.split('|').map(x => x.trim());
const readLines = file => fs.readFileSync(file, 'utf8').replace(/^﻿/, '').split(/\r?\n/).map((t, i) => ({ t: t.trim(), n: i + 1 }));
const writeJSON = (rel, obj) => { fs.mkdirSync(path.dirname(P(rel)), { recursive: true }); fs.writeFileSync(P(rel), JSON.stringify(obj)); };
const LEVELS = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'];
const idOf = (prefix, en) => `${prefix}.${hash(en).slice(0, 6)}`;
const allEN = [];

function checkEN(en, f, n) {
  if (!en) return;
  if (/\s{2,}/.test(en)) Wn(f, n, `espaço duplo: ${en}`);
  if (/\s[,.!?;:]/.test(en)) Wn(f, n, `espaço antes de pontuação: ${en}`);
  if (!/^[A-Z0-9"“'(¿¡]/.test(en)) Wn(f, n, `não começa com maiúscula: ${en}`);
  if (!/[.!?…"”')]$/.test(en)) Wn(f, n, `sem pontuação final: ${en}`);
  if (/(^|[^\w'])i([^\w'.]|$)/.test(en)) Wn(f, n, `"i" minúsculo: ${en}`);
  const AN_OK = /^(hour|honest|honor|honour|heir|mba|fbi|mp3|x-ray|sos|fyi|8|11|18|nba|nfl|ngo|mri|lgbt|rsvp|faq)/i;
  const A_OK = /^(uni|use|usu|uk\b|us\b|eu|euro|one|once|ufo|ewe|ubiq|utop|uter|uten|ure|u-)/i;
  for (const m of en.matchAll(/\b(a|an)\s+([A-Za-z0-9][\w-]*)/gi)) {
    const art = m[1].toLowerCase(), w = m[2];
    if (m[1] === 'A' && m.index > 0 && /[A-Za-z]/.test(en[m.index - 1] || '')) continue;
    const vowel = /^[aeiou]/i.test(w);
    if (art === 'a' && vowel && !A_OK.test(w)) Wn(f, n, `"a ${w}" → "an"? ${en}`);
    if (art === 'an' && !vowel && !AN_OK.test(w)) Wn(f, n, `"an ${w}" → "a"? ${en}`);
  }
  allEN.push({ en, f, n });
}
function checkPT(pt, f, n) {
  if (!pt) return;
  if (/\b(voce|nao|tambem|entao|ate amanha|esta bem|ola)\b/i.test(pt)) Wn(f, n, `acento faltando? ${pt}`);
  if (/\s{2,}/.test(pt)) Wn(f, n, `espaço duplo: ${pt}`);
}
function parseItem(t, f, n) {
  const [en, pt, focus, alts] = split(t);
  if (!en || !pt) { E(f, n, 'item precisa de "inglês | português"'); return null; }
  checkEN(en, f, n); checkPT(pt, f, n);
  const it = { en, pt };
  if (focus) {
    it.f = focus;
    if (!findFocus(en, focus)) E(f, n, `foco "${focus}" não aparece em: ${en}`);
  }
  if (alts) { it.alt = alts.split(';').map(x => x.trim()).filter(Boolean); it.alt.forEach(a => checkEN(a, f, n)); }
  return it;
}
const parsePattern = p => !p ? null : p.split(/\s+/).filter(Boolean).map(tok => {
  const m = tok.match(/^([SVANCTQDX]):(.+)$/);
  return m ? [m[1], m[2].replace(/_/g, ' ')] : ['X', tok.replace(/_/g, ' ')];
});
const parseEx = (e, f, n) => !e ? [] : e.split(';').map(x => x.split('=').map(y => y.trim())).filter(x => {
  if (!x[0] || !x[1]) return false;
  checkEN(x[0], f, n); checkPT(x[1], f, n);
  return true;
});

// ---------------- Trilha ----------------
function parseModule(file) {
  const f = path.basename(file);
  let mod = null, lesson = null;
  for (const { t, n } of readLines(file)) {
    if (!t || t.startsWith('#')) continue;
    if (t.startsWith('@module')) { const [id, title, icon, desc] = split(t.slice(7)); mod = { id, title, icon, desc, boss: null, lessons: [] }; continue; }
    if (!mod) { E(f, n, 'conteúdo antes de @module'); continue; }
    if (t.startsWith('@boss')) { const [name, icon] = split(t.slice(5)); mod.boss = { name, icon }; continue; }
    if (t.startsWith('@lesson')) {
      const [title, goal] = split(t.slice(7));
      lesson = { id: `${mod.id}l${mod.lessons.length + 1}`, title, goal, items: [] };
      mod.lessons.push(lesson); continue;
    }
    if (!lesson) { E(f, n, 'conteúdo antes de @lesson'); continue; }
    if (t.startsWith('!g')) { const [title, text, pat, ex] = split(t.slice(2)); lesson.g = { t: title, x: text, p: parsePattern(pat), e: parseEx(ex, f, n) }; continue; }
    if (t.startsWith('!opts')) { (lesson.opts ||= []).push(t.slice(5).split(',').map(x => x.trim()).filter(Boolean)); continue; }
    const it = parseItem(t, f, n);
    if (it) { it.id = idOf(lesson.id, it.en); lesson.items.push(it); }
  }
  if (mod) {
    if (!mod.boss) E(f, 0, 'módulo sem @boss');
    const ids = new Set();
    for (const l of mod.lessons) {
      if (l.items.length < 4) E(f, 0, `lição "${l.title}" com menos de 4 frases`);
      for (const it of l.items) { if (ids.has(it.id)) E(f, 0, `frase repetida: ${it.en}`); ids.add(it.id); }
    }
  }
  return mod;
}

const course = { levels: [] };
let nItems = 0, nLessons = 0;
const modFiles = fs.readdirSync(P('content', 'course')).filter(x => x.endsWith('.txt')).sort();
const seenMod = new Set();
for (const file of modFiles) {
  const mod = parseModule(P('content', 'course', file));
  if (!mod) continue;
  if (seenMod.has(mod.id)) E(file, 0, `módulo duplicado ${mod.id}`);
  seenMod.add(mod.id);
  const level = mod.id.slice(0, 2).toUpperCase();
  if (!LEVELS.includes(level)) { E(file, 0, `nível inválido em ${mod.id}`); continue; }
  let lv = course.levels.find(l => l.id === level);
  if (!lv) { lv = { id: level, modules: [] }; course.levels.push(lv); }
  lv.modules.push({ id: mod.id, title: mod.title, icon: mod.icon, desc: mod.desc, boss: mod.boss, lessons: mod.lessons.map(l => ({ id: l.id, title: l.title, goal: l.goal, n: l.items.length })) });
  writeJSON(`data/m/${mod.id}.json`, { id: mod.id, lessons: mod.lessons.map(l => ({ id: l.id, g: l.g || null, opts: l.opts || null, items: l.items })) });
  nLessons += mod.lessons.length;
  nItems += mod.lessons.reduce((s, l) => s + l.items.length, 0);
}
course.levels.sort((a, b) => LEVELS.indexOf(a.id) - LEVELS.indexOf(b.id));

// ---------------- Extras ----------------
const X = name => P('content', 'extra', name);
// Cada tipo pode ter vários arquivos: dialogs.txt, dialogs-a2b1.txt, dialogs-b2c2.txt...
const extraFiles = base => fs.readdirSync(P('content', 'extra')).filter(f => f.endsWith('.txt') && (f === base + '.txt' || f.startsWith(base + '-'))).sort();

function parseQ(t, f, n) {
  const [q, qpt, ...opts] = split(t.slice(1));
  const a = opts.findIndex(o => o.startsWith('*'));
  if (a < 0 || opts.length < 2) { E(f, n, 'pergunta precisa de opções e uma correta marcada com *'); return null; }
  return { q, qpt, o: opts.map(o => o.replace(/^\*/, '')), a };
}

function parseDialogs() {
  const out = [];
  for (const f of extraFiles('dialogs')) {
  let d = null, node = null;
  for (const { t, n } of readLines(X(f))) {
    if (!t || t.startsWith('#')) continue;
    if (t.startsWith('@dialog')) {
      const [id, level, title, icon, scene] = split(t.slice(7));
      d = { id, level, title, icon, scene, npc: 'NPC', start: null, nodes: {}, _n: n, _f: f };
      out.push(d); node = null; continue;
    }
    if (!d) { E(f, n, 'conteúdo antes de @dialog'); continue; }
    if (t.startsWith('@npc')) { d.npc = t.slice(4).trim(); continue; }
    const m = t.match(/^\[([\w-]+)\]\s*(.+)$/);
    if (m) {
      const [en, pt, end] = split(m[2]);
      checkEN(en, f, n); checkPT(pt, f, n);
      node = { en, pt, id: idOf('dl:' + d.id, en), opts: [] };
      if (end && end.startsWith('=')) node.end = end.slice(1);
      if (d.nodes[m[1]]) E(f, n, `nó repetido [${m[1]}]`);
      d.nodes[m[1]] = node;
      if (!d.start) d.start = m[1];
      continue;
    }
    if (t.startsWith('>')) {
      if (!node) { E(f, n, 'opção antes de um nó'); continue; }
      const [en, pt, keys, next] = split(t.slice(1));
      checkEN(en, f, n); checkPT(pt, f, n);
      node.opts.push({ en, pt, id: idOf('dl:' + d.id, en), k: keys ? keys.split(',').map(x => x.trim()).filter(Boolean) : [], next });
      continue;
    }
    E(f, n, 'linha não reconhecida: ' + t);
  }
  }
  const seenD = new Set();
  for (const d of out) {
    const f = d._f;
    if (seenD.has(d.id)) E(f, d._n, `conversa repetida: ${d.id}`);
    seenD.add(d.id);
    const ids = Object.keys(d.nodes);
    if (!LEVELS.includes(d.level)) E(f, d._n, `nível inválido em ${d.id}`);
    for (const [k, nd] of Object.entries(d.nodes)) {
      if (!nd.end && !nd.opts.length) E(f, d._n, `${d.id}: nó [${k}] sem opções e sem fim`);
      for (const o of nd.opts) if (!d.nodes[o.next]) E(f, d._n, `${d.id}: [${k}] aponta para nó inexistente "${o.next}"`);
    }
    const reach = new Set([d.start]), stack = [d.start];
    while (stack.length) { const k = stack.pop(); for (const o of d.nodes[k]?.opts || []) if (d.nodes[o.next] && !reach.has(o.next)) { reach.add(o.next); stack.push(o.next); } }
    for (const k of ids) if (!reach.has(k)) Wn(f, d._n, `${d.id}: nó [${k}] inalcançável`);
    const canEnd = new Set(ids.filter(k => d.nodes[k].end));
    let changed = true;
    while (changed) { changed = false; for (const k of ids) if (!canEnd.has(k) && d.nodes[k].opts.some(o => canEnd.has(o.next))) { canEnd.add(k); changed = true; } }
    for (const k of ids) if (!canEnd.has(k)) E(f, d._n, `${d.id}: do nó [${k}] não dá para chegar a um fim`);
    delete d._n; delete d._f;
  }
  return out;
}

function parseBlocks(file, tag, onLine) {
  const out = [];
  for (const fname of extraFiles(file.replace(/\.txt$/, ''))) {
    let cur = null;
    for (const { t, n } of readLines(X(fname))) {
      if (t.startsWith('#')) continue;
      if (t.startsWith('@' + tag)) { cur = { head: split(t.slice(tag.length + 1)), n }; out.push(cur); cur.data = onLine(cur, null, n, true); continue; }
      if (!cur) { if (t) E(fname, n, `conteúdo antes de @${tag}`); continue; }
      onLine(cur, t, n, false);
    }
  }
  const ids = new Set();
  for (const b of out) { if (b.data && b.data.id) { if (ids.has(b.data.id)) E(file, b.n, `id repetido: ${b.data.id}`); ids.add(b.data.id); } }
  return out.map(b => b.data);
}

function parseReadings() {
  const f = 'readings.txt';
  return parseBlocks(f, 'reading', (b, t, n, head) => {
    if (head) { const [id, level, title, topic] = b.head; return { id, level, title, topic: topic || '', paras: [[]], q: [] }; }
    const d = b.data;
    if (!t) { if (d.paras[d.paras.length - 1].length) d.paras.push([]); return; }
    if (t.startsWith('?')) { const q = parseQ(t, f, n); if (q) d.q.push(q); return; }
    const [en, pt] = split(t);
    if (!en || !pt) { E(f, n, 'frase precisa de "inglês | português"'); return; }
    checkEN(en, f, n); checkPT(pt, f, n);
    d.paras[d.paras.length - 1].push({ en, pt, id: idOf('rd:' + d.id, en) });
  }).map(d => { d.paras = d.paras.filter(p => p.length); return d; });
}
function parseListening() {
  const f = 'listening.txt';
  return parseBlocks(f, 'listen', (b, t, n, head) => {
    if (head) { const [id, level, title, ctx] = b.head; return { id, level, title, ctx: ctx || '', lines: [], q: [] }; }
    const d = b.data;
    if (!t) return;
    if (t.startsWith('?')) { const q = parseQ(t, f, n); if (q) d.q.push(q); return; }
    const m = t.match(/^([A-Z]):\s*(.+)$/);
    if (!m) { E(f, n, 'fala precisa de "A: inglês | português"'); return; }
    const [en, pt] = split(m[2]);
    checkEN(en, f, n); checkPT(pt, f, n);
    d.lines.push({ s: m[1], en, pt, id: idOf('ls:' + d.id, en) });
  });
}
function parseWriting() {
  const f = 'writing.txt';
  return parseBlocks(f, 'write', (b, t, n, head) => {
    if (head) { const [id, level, title, prompt] = b.head; return { id, level, title, prompt, use: [], model: '', modelpt: '' }; }
    const d = b.data;
    if (!t) return;
    const m = t.match(/^(use|model|modelpt):\s*(.+)$/);
    if (!m) { E(f, n, 'linha deve começar com use:, model: ou modelpt:'); return; }
    if (m[1] === 'use') d.use = m[2].split(';').map(x => x.trim()).filter(Boolean);
    else d[m[1]] = m[2];
    if (m[1] === 'model') checkEN(m[2], f, n);
  });
}
function parsePron() {
  const f = 'pron.txt';
  return parseBlocks(f, 'pron', (b, t, n, head) => {
    if (head) { const [id, title, icon, desc] = b.head; return { id, title, icon, desc, tip: '', pairs: [], say: [], sentences: [] }; }
    const d = b.data;
    if (!t) return;
    const m = t.match(/^(tip|pairs|say|sentences):\s*(.+)$/);
    if (!m) { E(f, n, 'linha deve começar com tip:, pairs:, say: ou sentences:'); return; }
    if (m[1] === 'tip') d.tip = m[2];
    if (m[1] === 'pairs') d.pairs = m[2].split(',').map(x => x.trim().split('/').map(y => y.trim())).filter(p => p.length === 2 && p[0] && p[1]);
    if (m[1] === 'say') d.say = m[2].split(';').map(x => x.trim()).filter(Boolean);
    if (m[1] === 'sentences') d.sentences = m[2].split(';').map(x => x.split('=').map(y => y.trim())).filter(x => x[0] && x[1]).map(([en, pt]) => { checkEN(en, f, n); return { en, pt }; });
  });
}
function parseSimple(file, fn) {
  const out = [];
  for (const fname of extraFiles(file.replace(/\.txt$/, ''))) {
    for (const { t, n } of readLines(X(fname))) { if (!t || t.startsWith('#')) continue; const r = fn(split(t), n); if (r) out.push(r); }
  }
  return out;
}
const placement = {};
parseSimple('placement.txt', (p, n) => {
  const m = p[0].match(/^(A1|A2|B1|B2|C1|C2)(\s+L)?$/);
  if (!m) { E('placement.txt', n, 'nível inválido'); return null; }
  const listen = !!m[2];
  const audio = listen ? p[1] : null;
  const prompt = listen ? p[2] : p[1];
  const opts = p.slice(listen ? 3 : 2);
  const a = opts.findIndex(o => o.startsWith('*'));
  if (a < 0 || opts.length < 3) { E('placement.txt', n, 'precisa de 3+ opções com uma marcada *'); return null; }
  if (audio) checkEN(audio, 'placement.txt', n);
  (placement[m[1]] ||= []).push({ p: prompt, audio, o: opts.map(o => o.replace(/^\*/, '')), a });
  return 1;
});
for (const L of LEVELS) if ((placement[L] || []).length < 3) E('placement.txt', 0, `nível ${L} com menos de 3 perguntas`);

const errorsGame = parseSimple('errors.txt', (p, n) => {
  const [level, wrong, right, why] = p;
  const m = wrong && wrong.match(/\*(.+?)\*/);
  if (!m || !right || !why) { E('errors.txt', n, 'formato: nível | frase com *erro* | frase certa | explicação'); return null; }
  checkEN(right, 'errors.txt', n);
  return { level, s: wrong, right, why };
});
const diary = parseSimple('diary.txt', (p, n) => {
  const [level, prompt, help] = p;
  if (!LEVELS.includes(level) || !prompt) { E('diary.txt', n, 'formato: nível | proposta | frases de apoio'); return null; }
  return { level, prompt, help: (help || '').split(';').map(x => x.trim()).filter(Boolean) };
});

function parsePacks() {
  const f = 'packs.txt';
  return parseBlocks(f, 'pack', (b, t, n, head) => {
    if (head) { const [id, level, title, icon] = b.head; return { id, level, title, icon, items: [] }; }
    if (!t) return;
    const it = parseItem(t, f, n);
    if (it) { it.id = idOf('pk:' + b.data.id, it.en); b.data.items.push(it); }
  });
}

const dialogs = parseDialogs(), readings = parseReadings(), listening = parseListening(), writing = parseWriting();
const pron = parsePron(), packs = parsePacks();

// ---------------- Dicionário e frequência ----------------
const dict = {}, names = new Set();
for (const df of fs.readdirSync(P('content')).filter(x => /^dict.*\.txt$/.test(x)).sort()) {
  for (const { t, n } of readLines(P('content', df))) {
    if (!t || t.startsWith('#')) continue;
    if (t.startsWith('~')) { t.slice(1).split(/[\s,]+/).filter(Boolean).forEach(x => names.add(x.toLowerCase())); continue; }
    const i = t.indexOf('=');
    if (i < 1) { E(df, n, 'formato: palavra = tradução'); continue; }
    const k = t.slice(0, i).trim().toLowerCase(), v = t.slice(i + 1).trim();
    if (dict[k] && dict[k] !== v) Wn(df, n, `entrada repetida: ${k}`);
    dict[k] = v;
  }
}
const freq = [...new Set(fs.readdirSync(P('content')).filter(x => /^freq.*\.txt$/.test(x)).sort()
  .flatMap(f => fs.readFileSync(P('content', f), 'utf8').split(/\r?\n/).filter(l => !l.trim().startsWith('#')).join(' ').split(/\s+/))
  .map(x => x.trim().toLowerCase()).filter(Boolean))];

// Toda palavra em inglês precisa de tradução ao tocar.
const missing = new Map();
for (const { en, f, n } of allEN) {
  const toks = tokens(en);
  const ws = toks.filter(x => x.w).map(x => x.t);
  ws.forEach((w, i) => {
    if (/\d/.test(w)) return;
    if (lookup(dict, w) || lookupPhrase(dict, ws, i)) return;
    if (/^\p{Lu}/u.test(w) && w !== 'I' && (i > 0 || names.has(w.toLowerCase()))) return;
    if (names.has(w.toLowerCase())) return;
    const k = w.toLowerCase();
    if (!missing.has(k)) missing.set(k, `${f}:${n}`);
  });
}

// ---------------- Saída ----------------
writeJSON('data/course.json', { built: new Date().toISOString(), stats: { lessons: nLessons, items: nItems }, levels: course.levels });
writeJSON('data/dialogs.json', dialogs);
writeJSON('data/readings.json', readings);
writeJSON('data/listening.json', listening);
writeJSON('data/writing.json', writing);
writeJSON('data/placement.json', placement);
writeJSON('data/pron.json', pron);
writeJSON('data/errors.json', errorsGame);
writeJSON('data/diary.json', diary);
writeJSON('data/packs.json', packs);
writeJSON('data/dict.json', dict);
writeJSON('data/freq.json', freq);

// Service worker com a lista de arquivos para funcionar offline.
function walk(dir) {
  const out = [];
  if (!fs.existsSync(P(dir))) return out;
  for (const e of fs.readdirSync(P(dir), { withFileTypes: true })) {
    const rel = dir + '/' + e.name;
    if (e.isDirectory()) out.push(...walk(rel)); else out.push(rel);
  }
  return out;
}
const assets = ['index.html', 'manifest.webmanifest', 'privacidade.html', 'termos.html', ...walk('css'), ...walk('js'), ...walk('data'), ...walk('icons')]
  .filter(a => fs.existsSync(P(a)) && !a.endsWith('.map'));
// (a linha da versão no index.html não entra na conta, senão cada build mudaria a versão)
const version = hash(assets.map(a => a + ':' + hash(fs.readFileSync(P(a)).toString('latin1').replace(/<meta name="app-version" content="[^"]*">/, ''))).join('|'));
const tpl = fs.readFileSync(P('tools', 'sw-template.js'), 'utf8');
fs.writeFileSync(P('index.html'), fs.readFileSync(P('index.html'), 'utf8').replace(/<meta name="app-version" content="[^"]*">/, `<meta name="app-version" content="${version}">`));
fs.writeFileSync(P('sw.js'), tpl.replace('__VERSION__', version).replace('__ASSETS__', JSON.stringify(['./', ...assets])));

console.log(`Módulos ${seenMod.size} · Lições ${nLessons} · Frases ${nItems} · Conversas ${dialogs.length} · Leituras ${readings.length} · Escuta ${listening.length} · Escrita ${writing.length} · Pronúncia ${pron.length} · Caça ao erro ${errorsGame.length} · Diário ${diary.length} · Pacotes ${packs.length} · Dicionário ${Object.keys(dict).length} · Frequência ${freq.length} · versão ${version}`);
if (missing.size) console.log(`SEM TRADUÇÃO (${missing.size}): ${[...missing.keys()].sort().join(' ')}`);
if (warns.length) { console.log(`AVISOS (${warns.length}):`); console.log(warns.slice(0, SHOW_ALL ? 9999 : 40).join('\n')); }
if (errors.length) { console.log(`ERROS (${errors.length}):`); console.log(errors.join('\n')); process.exit(1); }
