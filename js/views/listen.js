// Escuta: ditado, compreensão com vozes diferentes, treino de velocidade e sotaques.
import { backTo } from './practice.js';
import { app, save, today, addXP, answer, addTime, bump, achievements, activity } from '../state.js';
import { C, extra, ensureItems, loadModule, nextStep, currentLevel } from '../content.js';
import { LEVELS } from '../core/stats.js';
import { esc, shuffle, sample } from '../core/util.js';
import { normalize } from '../core/text.js';
import { icon, glyph, noEmoji } from '../ui/icons.js';
import { areaList, starsByScore } from '../ui/progress.js';
import { toast, bar } from '../ui/dom.js';
import { sent } from '../ui/widgets.js';
import { say, stopSpeech, availableAccents } from '../media/tts.js';
import { sfx } from '../media/sfx.js';
import { startDrill } from './run.js';
import { go } from '../app.js';

export async function render(el, [mode, id]) {
  if (mode === 'speed') return speed(el);
  if (mode === 'c') { const all = await extra('listening'); const p = all.find(x => x.id === id); if (p) return passage(el, p); location.hash = '#/listen'; return; }
  return hub(el);
}

const accentChips = cur => {
  const acc = availableAccents();
  if (acc.length < 2) return '';
  return `<div class="field"><label>Sotaque</label><div class="chips" data-acc>${acc.map(a => `<button type="button" class="chip ${a.id === cur ? 'on' : ''}" data-v="${a.id}">${a.label}</button>`).join('')}</div></div>`;
};

async function hub(el) {
  const s = app.s, all = await extra('listening'), cur = currentLevel(s);
  el.innerHTML = '';
  areaList(el, {
    cur, noun: ['áudio', 'áudios'],
    items: all.map(p => { const d = s.done.listens[p.id]; return { id: p.id, level: p.level, title: p.title, href: `#/listen/c/${p.id}`, ic: icon('headphones'), sub: `${esc(p.ctx)}${d ? ` · ${d.score}/${p.q.length} acertos` : ''}`, stars: d ? starsByScore(d.score, p.q.length) : 0 }; }),
    head: `${backTo('escuta')}
    <div class="page-head"><h1>Ouvir e entender</h1><p>Do inglês lento ao nativo rápido, com sotaques diferentes.</p></div>
    <div class="grid2 md3">
      <button class="tile" type="button" data-act="dict"><span class="t-ic c5">${icon('pen')}</span><b>Ditado</b><span>Ouça e escreva o que entendeu</span></button>
      <button class="tile" type="button" data-act="speed"><span class="t-ic c8">${icon('zap')}</span><b>Velocidade</b><span>Entenda o inglês rápido</span></button>
      <button class="tile" type="button" data-act="build"><span class="t-ic c1">${icon('blocks')}</span><b>Ouvir e montar</b><span>Monte a frase que ouviu</span></button>
    </div>
    <div class="sec-title"><h2>Compreensão</h2><span class="small muted">seu nível: ${cur}</span></div>`
  });
  el.addEventListener('click', e => {
    const a = e.target.closest('[data-act]');
    if (!a) return;
    if (a.dataset.act === 'dict') startDrill('dictation', 'Ditado');
    if (a.dataset.act === 'build') startDrill('listen_build', 'Ouvir e montar');
    if (a.dataset.act === 'speed') location.hash = '#/listen/speed';
  });
}

function passage(el, p) {
  const s = app.s, t0 = Date.now();
  let accent = s.settings.accent, playing = false, showText = false, qi = 0, score = 0;
  const speakers = [...new Set(p.lines.map(l => l.s))];
  el.innerHTML = `<a class="back" href="#/listen">${icon('left', 'sm')} Ouvir e entender</a>
    <span class="chip">${p.level}</span><h1 style="margin:8px 0 4px">${esc(p.title)}</h1><p class="muted">${esc(p.ctx)}</p>
    <div class="card stack" style="margin-top:14px">
      
      <div class="row wrap"><button class="btn primary" type="button" data-play="1">${icon('play', 'sm')} Ouvir</button><button class="btn" type="button" data-play="0.75">Devagar</button><button class="btn" type="button" data-play="1.3">Rápido</button><button class="chip" type="button" data-text>Mostrar texto</button></div>
      ${accentChips(accent)}
      <div id="tx" class="hidden stack">${p.lines.map((l, i) => `<div class="small" data-ln="${i}"><b>${esc(l.s)}:</b> ${sent(l.en, { id: l.id })} <span class="muted">— ${esc(l.pt)}</span></div>`).join('')}</div>
    </div>
    <div class="sec-title"><h2>Perguntas</h2></div><div id="qs"></div>`;
  const qBox = el.querySelector('#qs');
  const drawQ = () => {
    if (qi >= p.q.length) {
      const first = !s.done.listens[p.id];
      s.done.listens[p.id] = { score, d: today() };
      addXP(15 + score * 5); bump('extra'); activity(); addTime((Date.now() - t0) / 1000); achievements(); save(true); sfx.done();
      qBox.innerHTML = `<div class="card center stack" style="align-items:center"><div class="big-ic">${icon(score === p.q.length ? 'trophy' : 'headphones')}</div><h2>${score} de ${p.q.length} certas</h2><p class="muted">+${15 + score * 5} XP${first ? '' : ' · treino repetido'}</p><a class="btn primary" href="#/listen">Voltar à escuta</a></div>`;
      return;
    }
    const q = p.q[qi], order = shuffle(q.o.map((_, i) => i));
    qBox.innerHTML = `<div class="card stack"><div class="tiny muted">Pergunta ${qi + 1} de ${p.q.length}</div><b style="font-size:18px">${esc(q.q)}</b><div class="small muted">${esc(q.qpt)}</div><div class="opts">${order.map(i => `<button class="opt" type="button" data-a="${i}">${esc(q.o[i])}</button>`).join('')}</div></div>`;
  };
  let playBtn = null, playHtml = '', run = 0;
  const endPlay = () => { if (playBtn) { playBtn.innerHTML = playHtml; playBtn.classList.remove('playing'); playBtn = null; } };
  const play = async (rate, btn) => {
    if (playing) { playing = false; stopSpeech(); endPlay(); return; }
    playing = true;
    const my = ++run; // parar e tocar de novo rápido não deixa duas leituras ao mesmo tempo
    // Enquanto toca, o botão vira "Parar" (tocar de novo para o áudio).
    if (btn) { playBtn = btn; playHtml = btn.innerHTML; btn.innerHTML = `${icon('stop', 'sm')} Parar`; btn.classList.add('playing'); }
    for (let i = 0; i < p.lines.length && playing && my === run; i++) {
      const l = p.lines[i];
      el.querySelectorAll('[data-ln]').forEach(x => x.style.background = +x.dataset.ln === i ? 'color-mix(in srgb, var(--gold) 20%, transparent)' : '');
      await say(l.en, { rate: rate * (s.settings.rate || 1), accent, voice: speakers.indexOf(l.s), pitch: speakers.indexOf(l.s) % 2 ? 0.9 : 1.05 });
    }
    if (my !== run) return;
    el.querySelectorAll('[data-ln]').forEach(x => { x.style.background = ''; });
    playing = false;
    endPlay();
  };
  el.addEventListener('click', e => {
    const t = e.target;
    const pb = t.closest('[data-play]');
    if (pb) return play(+pb.dataset.play, pb);
    if (t.closest('[data-text]')) { showText = !showText; el.querySelector('#tx').classList.toggle('hidden', !showText); t.closest('[data-text]').classList.toggle('on', showText); return; }
    const ac = t.closest('[data-acc] [data-v]');
    if (ac) { accent = ac.dataset.v; el.querySelectorAll('[data-acc] .chip').forEach(c => c.classList.toggle('on', c === ac)); return; }
    const ab = t.closest('[data-a]');
    if (ab && !ab.disabled) {
      const q = p.q[qi], ok = +ab.dataset.a === q.a;
      qBox.querySelectorAll('[data-a]').forEach(b => { b.disabled = true; b.classList.add(+b.dataset.a === q.a ? 'ok' : b === ab ? 'bad' : 'dim'); });
      answer({ ok, type: 'listen_pick', level: p.level, skills: ['listen'] });
      if (ok) { score++; sfx.ok(); } else sfx.bad();
      setTimeout(() => { qi++; drawQ(); }, 900);
    }
  });
  drawQ();
  return () => { playing = false; stopSpeech(); };
}

async function speed(el) {
  const s = app.s, t0 = Date.now();
  await ensureItems(Object.keys(s.cards));
  let pool = Object.keys(s.cards).map(id => C.items[id]).filter(Boolean);
  if (pool.length < 8) {
    const st = nextStep(s);
    const mid = st ? (st.type === 'lesson' ? st.lesson.mod : st.mod.id) : C.modList[0] && C.modList[0].id;
    if (mid) { await loadModule(mid); pool = pool.concat(C.modList.find(m => m.id === mid).lessons.flatMap(l => C.lessons[l.id].items || [])); }
  }
  const uniq = new Map(pool.map(i => [normalize(i.pt), i]));
  pool = [...uniq.values()];
  if (pool.length < 3) { el.innerHTML = '<div class="empty">Aprenda algumas frases nas Lições para liberar este treino.</div>'; return; }
  const rounds = sample(pool, Math.min(10, pool.length));
  let i = 0, score = 0, accent = s.settings.accent;
  const rateFor = k => 1.15 + Math.min(0.45, k * 0.05);
  const draw = () => {
    // Saiu da tela no meio (ex.: durante o áudio lento depois de um erro): não toca nada em outra tela.
    if (!el.isConnected) return;
    if (i >= rounds.length) {
      addXP(10 + score * 3); bump('extra'); activity(); addTime((Date.now() - t0) / 1000); achievements(); save(true); sfx.done();
      el.innerHTML = `<a class="back" href="#/listen">${icon('left', 'sm')} Ouvir e entender</a><div class="card center stack" style="align-items:center;margin-top:20px"><div class="big-ic">${icon('zap')}</div><h2>${score} de ${rounds.length}</h2><p class="muted">Velocidade final: ${rateFor(rounds.length - 1).toFixed(2)}× · +${10 + score * 3} XP</p><div class="row"><button class="btn" type="button" data-again>De novo</button><a class="btn primary" href="#/listen">Voltar</a></div></div>`;
      return;
    }
    const it = rounds[i];
    const opts = shuffle([it, ...sample(pool.filter(x => x !== it), 2)]);
    el.innerHTML = `<a class="back" href="#/listen">${icon('left', 'sm')} Ouvir e entender</a>
      <div class="game-top">${bar(i / rounds.length)}<span class="chip">${rateFor(i).toFixed(2)}×</span></div>
      <div class="ex-q">O que foi dito, na velocidade nativa?</div>
      <div class="listen-hero"><button class="say-btn" type="button" data-hear aria-label="Ouvir de novo">${icon('vol')}</button></div>
      ${accentChips(accent)}
      <div class="opts" style="margin-top:14px">${opts.map(o => `<button class="opt" type="button" data-id="${esc(o.id)}">${esc(o.pt)}</button>`).join('')}</div>`;
    say(it.en, { rate: rateFor(i), accent });
  };
  el.addEventListener('click', e => {
    const t = e.target;
    if (t.closest('[data-again]')) return go('#/listen/speed');
    const it = rounds[i];
    if (t.closest('[data-hear]')) return say(it.en, { rate: rateFor(i), accent });
    const ac = t.closest('[data-acc] [data-v]');
    if (ac) { accent = ac.dataset.v; el.querySelectorAll('[data-acc] .chip').forEach(c => c.classList.toggle('on', c === ac)); return say(it.en, { rate: rateFor(i), accent }); }
    const b = t.closest('.opt');
    if (b && !b.disabled) {
      const ok = b.dataset.id === it.id;
      el.querySelectorAll('.opt').forEach(x => { x.disabled = true; x.classList.add(x.dataset.id === it.id ? 'ok' : x === b ? 'bad' : 'dim'); });
      answer({ ok, type: 'listen_pick', level: it.lv, skills: ['listen'] });
      if (ok) { score++; sfx.ok(); setTimeout(() => { i++; draw(); }, 800); }
      else { sfx.bad(); toast('Ouça em velocidade reduzida:', { emoji: '🐢', ms: 1800 }); say(it.en, { rate: 0.8, accent }).then(() => setTimeout(() => { i++; draw(); }, 400)); }
    }
  });
  draw();
  return () => stopSpeech();
}
