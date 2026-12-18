// Leitura: textos por nível, tradução ao tocar na palavra, áudio e perguntas.
import { backTo } from './practice.js';
import { app, save, today, addXP, answer, addTime, bump, grade, achievements, activity } from '../state.js';
import { extra, currentLevel } from '../content.js';
import { LEVELS } from '../core/stats.js';
import { esc, shuffle } from '../core/util.js';
import { icon, glyph, noEmoji } from '../ui/icons.js';
import { toast } from '../ui/dom.js';
import { sent } from '../ui/widgets.js';
import { areaList, starsByScore } from '../ui/progress.js';
import { say, stopSpeech } from '../media/tts.js';
import { sfx } from '../media/sfx.js';

export async function render(el, [id]) {
  const texts = await extra('readings');
  if (!id) return list(el, texts);
  const r = texts.find(x => x.id === id);
  if (!r) { location.hash = '#/read'; return; }
  return reader(el, r);
}

function list(el, texts) {
  const s = app.s, cur = currentLevel(s);
  el.innerHTML = '';
  areaList(el, {
    head: `${backTo('leitura')}<div class="page-head"><h1>Textos para ler</h1><p>Toque em qualquer palavra para ver a tradução. Seu nível: ${cur}.</p></div>`,
    cur, noun: ['texto', 'textos'],
    items: texts.map(t => {
      const done = s.done.reads[t.id], n = t.paras.reduce((a, p) => a + p.length, 0);
      return { id: t.id, level: t.level, title: t.title, href: `#/read/${t.id}`, ic: icon('book'),
        sub: `${t.topic ? `${esc(t.topic)} · ` : ''}${n} frases${done ? ` · ${done.score}/${t.q.length} acertos` : ` · ${t.q.length} perguntas`}`,
        stars: done ? starsByScore(done.score, t.q.length) : 0 };
    })
  });
}

function reader(el, r) {
  const s = app.s, t0 = Date.now();
  let showPt = false, playing = false, run = 0, rate = s.settings.rate || 1;
  const touched = new Set();
  const all = r.paras.flat();
  el.innerHTML = `<a class="back" href="#/read">${icon('left', 'sm')} Textos para ler</a>
    <div class="row between wrap" style="gap:8px;margin-bottom:14px"><div><span class="chip">${r.level}</span><h1 style="margin-top:8px">${esc(r.title)}</h1></div></div>
    <div class="row wrap" style="margin-bottom:16px;gap:8px">
      <button class="btn sm primary" type="button" data-play>${icon('play', 'sm')} Ouvir o texto</button>
      <div class="seg" data-rate><button type="button" data-v="0.8">0.8×</button><button type="button" data-v="1" class="on">1×</button><button type="button" data-v="1.2">1.2×</button></div>
      <button class="chip" type="button" data-pt>Mostrar tradução</button>
    </div>
    <div class="card reader">${r.paras.map(p => `<p>${p.map(x => `${sent(x.en, { id: x.id, cls: 'reading' })} <span class="tr hidden">${esc(x.pt)}</span>`).join(' ')}</p>`).join('')}</div>
    <div class="sec-title"><h2>Perguntas</h2></div><div id="qs" class="stack"></div>`;
  const qBox = el.querySelector('#qs');
  let qi = 0, score = 0;
  const drawQ = () => {
    if (qi >= r.q.length) return done();
    const q = r.q[qi], order = shuffle(q.o.map((_, i) => i));
    qBox.innerHTML = `<div class="card stack"><div class="tiny muted">Pergunta ${qi + 1} de ${r.q.length}</div><b style="font-size:18px">${esc(q.q)}</b><div class="small muted">${esc(q.qpt)}</div>
      <div class="opts">${order.map(i => `<button class="opt" type="button" data-a="${i}">${esc(q.o[i])}</button>`).join('')}</div></div>`;
  };
  const done = () => {
    const first = !s.done.reads[r.id];
    s.done.reads[r.id] = { score, d: today() };
    s.stats.reads++;
    addXP(20 + score * 5); bump('extra'); activity();
    addTime((Date.now() - t0) / 1000);
    achievements(); save(true);
    sfx.done();
    qBox.innerHTML = `<div class="card center stack" style="align-items:center"><div class="big-ic">${icon(score === r.q.length ? 'trophy' : 'book')}</div><h2>${score} de ${r.q.length} certas</h2><p class="muted">+${20 + score * 5} XP${first ? ' · texto concluído' : ''}</p>
      ${touched.size ? `<button class="btn" type="button" data-add>Adicionar à revisão as ${touched.size} frases em que você consultou palavras</button>` : ''}<a class="btn primary" href="#/read">Outros textos</a></div>`;
  };
  el.addEventListener('click', async e => {
    const t = e.target;
    const w = t.closest('.sent .w');
    if (w) { const sp = w.closest('.sent'); if (sp.dataset.id) touched.add(sp.dataset.id); return; }
    if (t.closest('[data-pt]')) { showPt = !showPt; t.closest('[data-pt]').classList.toggle('on', showPt); t.closest('[data-pt]').textContent = showPt ? 'Esconder tradução' : 'Mostrar tradução'; el.querySelectorAll('.tr').forEach(x => x.classList.toggle('hidden', !showPt)); return; }
    const rb = t.closest('[data-rate] button');
    if (rb) { rate = +rb.dataset.v; rb.parentElement.querySelectorAll('button').forEach(b => b.classList.toggle('on', b === rb)); return; }
    const pb = t.closest('[data-play]');
    if (pb) {
      const spans = [...el.querySelectorAll('.sent.reading')];
      if (playing) { playing = false; run++; stopSpeech(); spans.forEach(x => x.classList.remove('cur')); pb.innerHTML = `${icon('play', 'sm')} Ouvir o texto`; return; }
      playing = true;
      const my = ++run; // parar e tocar de novo rápido não deixa duas leituras ao mesmo tempo
      pb.innerHTML = `${icon('stop', 'sm')} Parar`;
      for (let k = 0; k < all.length && playing && my === run; k++) {
        spans.forEach(x => x.classList.toggle('cur', x === spans[k]));
        await say(all[k].en, { rate, accent: s.settings.accent });
      }
      if (my !== run) return;
      spans.forEach(x => x.classList.remove('cur'));
      playing = false;
      pb.innerHTML = `${icon('play', 'sm')} Ouvir o texto`;
      return;
    }
    const ab = t.closest('[data-a]');
    if (ab && !ab.disabled) {
      const q = r.q[qi], ok = +ab.dataset.a === q.a;
      qBox.querySelectorAll('[data-a]').forEach(b => { b.disabled = true; b.classList.add(+b.dataset.a === q.a ? 'ok' : b === ab ? 'bad' : 'dim'); });
      answer({ ok, type: 'read_pick', level: r.level, skills: ['read'] });
      if (ok) { score++; sfx.ok(); } else sfx.bad();
      setTimeout(() => { qi++; drawQ(); }, 900);
      return;
    }
    if (t.closest('[data-add]')) { let n = 0; for (const id of touched) if (!s.cards[id]) { grade(id, 2); n++; } save(); toast(n ? `${n} frases adicionadas à revisão.` : 'Essas frases já estão na sua revisão.', { emoji: '🧠' }); t.closest('[data-add]').remove(); }
  });
  drawQ();
  return () => { playing = false; stopSpeech(); };
}
