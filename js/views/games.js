// Jogos: tradução rápida, montar frases, pares, completar, identificar o erro, sons parecidos e ortografia.
import { app, save, addXP, answer, addTime, bump, achievements, activity } from '../state.js';
import { C, extra, ensureItems, loadModule, loadDict, nextStep, glossFocus, currentLevel } from '../content.js';
import { LEVELS } from '../core/stats.js';
import { esc, shuffle, sample, pick } from '../core/util.js';
import { normalize, words, findFocus, checkAnswer, lookup } from '../core/text.js';
import { icon, glyph, noEmoji } from '../ui/icons.js';
import { bar } from '../ui/dom.js';
import { sent, sayBtn } from '../ui/widgets.js';
import { say, stopSpeech } from '../media/tts.js';
import { sfx } from '../media/sfx.js';
import { go } from '../app.js';

const GAMES = [
  { id: 'flash', ic: '⚡', t: 'Tradução rápida', d: 'Acerte o máximo de traduções em 60 segundos' },
  { id: 'build', ic: '🧩', t: 'Montar frases', d: 'Monte 6 frases no menor tempo possível' },
  { id: 'pairs', ic: '🃏', t: 'Pares', d: 'Associe cada palavra à sua tradução' },
  { id: 'gap', ic: '✏️', t: 'Completar a frase', d: 'Escolha a palavra que falta' },
  { id: 'errors', ic: '🔎', t: 'Identifique o erro', d: 'Encontre erros comuns de falantes de português' },
  { id: 'ear', ic: '👂', t: 'Sons parecidos', d: 'Diferencie palavras como ship e sheep' },
  { id: 'spell', ic: '🔤', t: 'Ortografia', d: 'Ouça a palavra e escreva corretamente' }
];

async function pool() {
  const s = app.s;
  await ensureItems(Object.keys(s.cards));
  await loadDict();
  let items = Object.keys(s.cards).map(id => C.items[id]).filter(x => x && x.en && x.pt);
  if (items.length < 12) {
    const st = nextStep(s);
    const mids = new Set(C.modList.slice(0, 2).map(m => m.id));
    if (st) mids.add(st.type === 'lesson' ? st.lesson.mod : st.mod.id);
    for (const mid of mids) { await loadModule(mid); C.mods[mid].lessons.forEach(l => items.push(...(C.lessons[l.id].items || []))); }
  }
  const u = new Map();
  for (const i of items) { glossFocus(i); u.set(i.id, i); }
  return [...u.values()];
}
const best = id => (app.s.stats.gameBest || {})[id] || 0;
function end(el, g, score, label, t0) {
  const s = app.s;
  const rec = score > best(g.id);
  s.stats.gameBest = s.stats.gameBest || {};
  if (rec) s.stats.gameBest[g.id] = score;
  s.stats.games++;
  const gain = Math.min(40, 8 + score * 2);
  addXP(gain); bump('games'); activity(); addTime((Date.now() - t0) / 1000); achievements(); save(true); sfx.done();
  el.innerHTML = `<a class="back" href="#/games">${icon('left', 'sm')} Minijogos</a><div class="card center stack" style="align-items:center;margin-top:16px">
    <div class="result-hero"><div class="e">${glyph(g.ic, 'gamepad')}</div></div><h2>${esc(g.t)}</h2><div class="score-big">${score}</div><p class="muted">${esc(label)}${rec ? ' · Novo recorde!' : ` · Recorde: ${best(g.id)}`} · +${gain} XP</p>
    <div class="row"><button class="btn" type="button" data-again>Jogar de novo</button><a class="btn primary" href="#/games">Outros jogos</a></div></div>`;
  el.querySelector('[data-again]').addEventListener('click', () => go('#/games/' + g.id));
}
const head = (g, extraHtml = '') => `<a class="back" href="#/games">${icon('left', 'sm')} Jogos</a><div class="game-top"><b class="grow">${esc(g.t)}</b>${extraHtml}</div>`;

export async function render(el, [id]) {
  const g = GAMES.find(x => x.id === id);
  if (!g) {
    el.innerHTML = `<a class="back" href="#/practice">${icon('left', 'sm')} Praticar</a><div class="page-head"><h1>Minijogos</h1><p>Partidas rápidas que treinam o que você já aprendeu.</p></div>
      <div class="list">${GAMES.map(x => `<a class="li click" href="#/games/${x.id}" style="text-decoration:none;color:inherit"><span class="emo">${glyph(x.ic, 'gamepad')}</span><div class="grow"><b>${x.t}</b><div class="sub">${x.d}${best(x.id) ? ` · recorde ${best(x.id)}` : ''}</div></div>${icon('right')}</a>`).join('')}</div>`;
    return;
  }
  el.innerHTML = '<div class="empty">Carregando…</div>';
  const t0 = Date.now();
  let timers = [];
  const clear = () => { timers.forEach(clearInterval); timers = []; stopSpeech(); };
  const ctx = { el, g, t0, timers };
  const run = { flash, build, pairs, gap, errors, ear, spell }[g.id];
  await run(ctx);
  return clear;
}

async function flash({ el, g, t0, timers }) {
  const items = (await pool()).filter(i => i.nw <= 8);
  let left = 60, score = 0, combo = 0, cur = null, done = false;
  const next = () => {
    cur = pick(items);
    const wrong = pick(items.filter(x => normalize(x.pt) !== normalize(cur.pt)));
    const opts = shuffle([cur.pt, wrong ? wrong.pt : '—']);
    el.innerHTML = `${head(g, `<span class="combo">${combo >= 2 ? icon('flame', 'sm') + combo : ''}</span><span class="timer ${left <= 10 ? 'low' : ''}" id="tm">${left}s</span>`)}${bar(left / 60, 'gold')}
      <div class="card" style="margin:18px 0;text-align:center;font-size:24px;font-weight:750">${esc(cur.en)}</div>
      <div class="opts">${opts.map(o => `<button class="opt" type="button" data-v="${esc(o)}">${esc(o)}</button>`).join('')}</div><p class="center score-big" style="font-size:36px;margin-top:14px">${score}</p>`;
  };
  el.addEventListener('click', e => {
    const b = e.target.closest('.opt');
    if (!b || done) return;
    const ok = b.dataset.v === cur.pt;
    answer({ ok, type: 'read_pick', level: cur.lv, skills: ['vocab', 'read'] });
    if (ok) { score++; combo++; sfx.ok(); } else { combo = 0; left = Math.max(0, left - 3); sfx.bad(); }
    next();
  });
  timers.push(setInterval(() => {
    left--;
    const tm = el.querySelector('#tm');
    if (tm) { tm.textContent = left + 's'; tm.classList.toggle('low', left <= 10); }
    const bi = el.querySelector('.bar i'); if (bi) bi.style.width = (left / 60 * 100) + '%';
    if (left <= 0 && !done) { done = true; timers.forEach(clearInterval); end(el, g, score, 'acertos em 60 segundos', t0); }
  }, 1000));
  next();
}

async function build({ el, g, t0 }) {
  const items = sample((await pool()).filter(i => i.nw >= 3 && i.nw <= 9), 6);
  let k = 0, score = 0, picked = [], tiles = [], start = Date.now();
  const draw = () => {
    if (k >= items.length) return end(el, g, score, `pontos · ${Math.round((Date.now() - start) / 1000)}s`, t0);
    const it = items[k];
    tiles = shuffle(words(it.en)); picked = [];
    el.innerHTML = `${head(g, `<span class="chip">${k + 1}/${items.length}</span>`)}<div class="big-pt" style="margin-bottom:8px">${esc(it.pt)}</div><div class="answer-line" id="ln"></div><div class="bank">${tiles.map((w, i) => `<button class="wt" type="button" data-w="${i}">${esc(w)}</button>`).join('')}</div>`;
  };
  el.addEventListener('click', e => {
    const b = e.target.closest('.wt');
    if (!b) return;
    const it = items[k];
    if (b.closest('#ln')) { picked.splice(+b.dataset.k, 1); }
    else if (!b.classList.contains('used')) { picked.push(+b.dataset.w); sfx.tap(); }
    el.querySelector('#ln').innerHTML = picked.map((i, j) => `<button class="wt" type="button" data-k="${j}">${esc(tiles[i])}</button>`).join('');
    el.querySelectorAll('.bank .wt').forEach(x => x.classList.toggle('used', picked.includes(+x.dataset.w)));
    if (picked.length === tiles.length) {
      const ok = [it.en, ...it.alt].some(a => normalize(a) === normalize(picked.map(i => tiles[i]).join(' ')));
      answer({ ok, type: 'build', level: it.lv });
      if (ok) { score += 10; sfx.ok(); say(it.en, { rate: app.s.settings.rate }); k++; setTimeout(draw, 700); }
      else { sfx.bad(); el.querySelector('#ln').style.animation = 'shake .4s'; setTimeout(() => { picked = []; el.querySelector('#ln').innerHTML = ''; el.querySelector('#ln').style.animation = ''; el.querySelectorAll('.bank .wt').forEach(x => x.classList.remove('used')); score = Math.max(0, score - 3); }, 500); }
    }
  });
  draw();
}

async function pairs({ el, g, t0, timers }) {
  const all = (await pool()).filter(i => i.mf);
  const seen = new Set(), ps = [];
  for (const i of shuffle(all)) {
    const pt = i.fpt.split(/[;,(]/)[0].trim(), en = findFocus(i.en, i.f).text;
    const k1 = pt.toLowerCase(), k2 = en.toLowerCase();
    if (seen.has(k1) || seen.has(k2)) continue;
    seen.add(k1); seen.add(k2); ps.push({ en: findFocus(i.en, i.f).start === 0 && !/^I\b/.test(en) ? en[0].toLowerCase() + en.slice(1) : en, pt });
    if (ps.length === 6) break;
  }
  if (ps.length < 3) { el.innerHTML = `${head(g)}<div class="empty">Aprenda mais algumas frases na jornada para liberar este jogo.</div>`; return; }
  const L = shuffle(ps.map((_, i) => i)), Rr = shuffle(ps.map((_, i) => i));
  let sel = null, matched = 0, mistakes = 0, sec = 0;
  el.innerHTML = `${head(g, '<span class="timer" id="tm">0s</span>')}<div class="match">
    <div class="stack" style="gap:10px">${L.map(i => `<button class="opt" type="button" data-s="l" data-p="${i}">${esc(ps[i].en)}</button>`).join('')}</div>
    <div class="stack" style="gap:10px">${Rr.map(i => `<button class="opt" type="button" data-s="r" data-p="${i}">${esc(ps[i].pt)}</button>`).join('')}</div></div>`;
  timers.push(setInterval(() => { sec++; const tm = el.querySelector('#tm'); if (tm) tm.textContent = sec + 's'; }, 1000));
  el.addEventListener('click', e => {
    const b = e.target.closest('.opt');
    if (!b || b.classList.contains('gone')) return;
    if (!sel || sel.dataset.s === b.dataset.s) { if (sel) sel.classList.remove('sel'); sel = b; b.classList.add('sel'); return; }
    const a = sel; sel = null; a.classList.remove('sel');
    if (a.dataset.p === b.dataset.p) {
      [a, b].forEach(x => x.classList.add('ok')); sfx.tap();
      setTimeout(() => [a, b].forEach(x => x.classList.add('gone')), 250);
      if (++matched === ps.length) { timers.forEach(clearInterval); setTimeout(() => end(el, g, Math.max(1, 60 - sec - mistakes * 3), `pontos · ${sec}s e ${mistakes} erros`, t0), 400); }
    } else { mistakes++; sfx.bad(); [a, b].forEach(x => x.classList.add('bad')); setTimeout(() => [a, b].forEach(x => x.classList.remove('bad')), 420); }
  });
}

async function gap({ el, g, t0 }) {
  const all = (await pool()).filter(i => i.gap);
  const rounds = sample(all, Math.min(10, all.length));
  if (rounds.length < 3) { el.innerHTML = `${head(g)}<div class="empty">Aprenda mais algumas frases na jornada para liberar este jogo.</div>`; return; }
  let k = 0, score = 0;
  const draw = () => {
    if (k >= rounds.length) return end(el, g, score, `de ${rounds.length} certas`, t0);
    const it = rounds[k], f = findFocus(it.en, it.f);
    const group = (C.lessons[it.lesson] && C.lessons[it.lesson].opts || []).find(gg => gg.some(o => o.toLowerCase() === it.f.toLowerCase()));
    let others = group ? group.filter(o => o.toLowerCase() !== it.f.toLowerCase()) : [];
    if (others.length < 2) others = others.concat(shuffle(all.filter(x => x.f.toLowerCase() !== it.f.toLowerCase()).map(x => findFocus(x.en, x.f).text)).filter((v, i, a) => a.indexOf(v) === i && v.toLowerCase() !== f.text.toLowerCase()).slice(0, 3 - others.length));
    const opts = shuffle([f.text, ...others.slice(0, 3)]);
    el.innerHTML = `${head(g, `<span class="chip">${k + 1}/${rounds.length}</span>`)}<div class="gap-sent">${esc(it.en.slice(0, f.start))}<span class="gap-blank">?</span>${esc(it.en.slice(f.end))}</div><div class="ex-pt" style="margin:8px 0 20px">${esc(it.pt)}</div>
      <div class="opts">${opts.map(o => `<button class="opt" type="button" data-v="${esc(o)}">${esc(o)}</button>`).join('')}</div>`;
    el.querySelectorAll('.opt').forEach(b => b.addEventListener('click', () => {
      const ok = b.dataset.v === f.text;
      el.querySelectorAll('.opt').forEach(x => { x.disabled = true; x.classList.add(x.dataset.v === f.text ? 'ok' : x === b ? 'bad' : 'dim'); });
      answer({ ok, type: 'gap', level: it.lv });
      if (ok) { score++; sfx.ok(); } else sfx.bad();
      setTimeout(() => { k++; draw(); }, 850);
    }));
  };
  draw();
}

async function errors({ el, g, t0 }) {
  const all = await extra('errors');
  const lv = LEVELS.indexOf(currentLevel(app.s));
  const avail = all.filter(e => LEVELS.indexOf(e.level) <= Math.max(1, lv + 1));
  const rounds = sample(avail.length >= 8 ? avail : all, 8);
  let k = 0, score = 0;
  const draw = () => {
    if (k >= rounds.length) return end(el, g, score, `de ${rounds.length} erros encontrados`, t0);
    const r = rounds[k];
    const parts = [];
    r.s.split(/(\*[^*]+\*)/).forEach(seg => {
      if (!seg) return;
      const bad = seg.startsWith('*');
      seg.replace(/\*/g, '').split(/\s+/).filter(Boolean).forEach(w => parts.push({ w, bad }));
    });
    el.innerHTML = `${head(g, `<span class="chip">${k + 1}/${rounds.length}</span>`)}<p class="muted center" style="margin-bottom:14px">Toque na palavra errada</p><div class="err-sent">${parts.map((p, i) => `<button type="button" data-i="${i}">${esc(p.w)}</button>`).join('')}</div><div id="fb" style="margin-top:20px"></div>`;
    el.querySelectorAll('.err-sent button').forEach(b => b.addEventListener('click', () => {
      const ok = parts[+b.dataset.i].bad;
      el.querySelectorAll('.err-sent button').forEach(x => { x.disabled = true; if (parts[+x.dataset.i].bad) x.classList.add('ok'); });
      if (!ok) b.classList.add('bad');
      answer({ ok, type: 'gap', level: r.level, skills: ['grammar'] });
      if (ok) { score++; sfx.ok(); } else sfx.bad();
      el.querySelector('#fb').innerHTML = `<div class="card stack"><div class="ans" style="font-weight:700">${sayBtn(r.right, { sm: true })}<span>${sent(r.right)}</span></div><p class="small">${esc(r.why)}</p><button class="btn primary block" type="button" data-n>Próxima</button></div>`;
      el.querySelector('[data-n]').addEventListener('click', () => { k++; draw(); });
    }));
  };
  draw();
}

async function ear({ el, g, t0 }) {
  const units = await extra('pron');
  const pairsAll = units.flatMap(u => u.pairs.map(p => ({ p, u: u.title })));
  const rounds = sample(pairsAll, 10);
  let k = 0, score = 0;
  const draw = () => {
    if (k >= rounds.length) return end(el, g, score, `de ${rounds.length} sons certos`, t0);
    const { p, u } = rounds[k];
    const target = pick([0, 1]);
    el.innerHTML = `${head(g, `<span class="chip">${k + 1}/${rounds.length}</span>`)}<p class="muted center">${esc(u)}</p><div class="listen-hero"><button class="say-btn" type="button" data-hear aria-label="Ouvir">${icon('vol')}</button></div><p class="center ex-q">Qual palavra você ouviu?</p>
      <div class="grid2">${p.map((w, i) => `<button class="opt" type="button" style="justify-content:center;font-size:22px" data-i="${i}">${esc(w)}</button>`).join('')}</div>`;
    const play = () => say(p[target], { rate: 0.9 * (app.s.settings.rate || 1), accent: app.s.settings.accent });
    play();
    el.querySelector('[data-hear]').addEventListener('click', play);
    el.querySelectorAll('[data-i]').forEach(b => b.addEventListener('click', () => {
      const ok = +b.dataset.i === target;
      el.querySelectorAll('[data-i]').forEach(x => { x.disabled = true; x.classList.add(+x.dataset.i === target ? 'ok' : x === b ? 'bad' : 'dim'); });
      answer({ ok, type: 'listen_pick', level: 'A1', skills: ['listen'] });
      if (ok) { score++; sfx.ok(); } else sfx.bad();
      setTimeout(() => { k++; draw(); }, 900);
    }));
  };
  draw();
}

async function spell({ el, g, t0 }) {
  const its = await pool();
  const dict = C.dict;
  const bag = new Set();
  for (const i of its) words(i.en).forEach(w => { if (w.length >= 4 && !/\d|'/.test(w) && !/^\p{Lu}/u.test(w.slice(1)) && lookup(dict, w)) bag.add(w.toLowerCase()); });
  const rounds = sample([...bag], 8);
  if (rounds.length < 3) { el.innerHTML = `${head(g)}<div class="empty">Aprenda mais algumas frases na jornada para liberar este jogo.</div>`; return; }
  let k = 0, score = 0;
  const draw = () => {
    if (k >= rounds.length) return end(el, g, score, `de ${rounds.length} palavras certas`, t0);
    const w = rounds[k];
    el.innerHTML = `${head(g, `<span class="chip">${k + 1}/${rounds.length}</span>`)}<div class="listen-hero"><button class="say-btn" type="button" data-hear aria-label="Ouvir">${icon('vol')}</button>${sayBtn(w, { slow: true })}</div>
      <p class="center muted">Dica: ${esc((lookup(dict, w) || {}).pt || '')}</p>
      <input class="input" id="sp" lang="en" autocomplete="off" autocorrect="off" autocapitalize="none" spellcheck="false" placeholder="Escreva a palavra" style="margin-top:14px;text-align:center;font-size:22px">
      <button class="btn primary lg block" type="button" id="ok" style="margin-top:12px">Verificar</button><div id="fb" class="center" style="margin-top:14px"></div>`;
    const inp = el.querySelector('#sp');
    const play = () => say(w, { rate: 0.85 * (app.s.settings.rate || 1), accent: app.s.settings.accent });
    play();
    el.querySelector('[data-hear]').addEventListener('click', play);
    const check = () => {
      if (!inp.value.trim() || inp.disabled) return;
      const ok = checkAnswer(inp.value, [w], { typos: false }).ok;
      inp.disabled = true;
      answer({ ok, type: 'dictation', level: 'A1', skills: ['write', 'listen'] });
      if (ok) { score++; sfx.ok(); } else sfx.bad();
      el.querySelector('#fb').innerHTML = `<p style="font-size:20px" class="${ok ? 'ok-text' : 'bad-text'}">${icon(ok ? 'check' : 'x', 'sm')} <b>${esc(w)}</b></p>`;
      const nb = el.querySelector('#ok');
      nb.textContent = 'Próxima';
      nb.onclick = () => { k++; draw(); };
      nb.focus();
    };
    el.querySelector('#ok').onclick = check;
    inp.addEventListener('keydown', e => { if (e.key === 'Enter') { if (inp.disabled) { k++; draw(); } else check(); } });
    if (matchMedia('(pointer: fine)').matches) setTimeout(() => inp.focus(), 50);
  };
  draw();
}
