// Chuva de palavras: palavras em inglês caem; toque na tradução da mais baixa antes que ela chegue ao chão.
import { answer } from '../state.js';
import { esc, shuffle } from '../core/util.js';
import { normalize } from '../core/text.js';
import { sfx } from '../media/sfx.js';
import { pool, intro, starsByLives } from './engine.js';
import { wordPairs } from './pairs.js';

export async function shortPairs() {
  const all = await pool();
  const out = wordPairs(all, 200);
  const seenEn = new Set(out.map(p => normalize(p.en))), seenPt = new Set(out.map(p => normalize(p.pt)));
  for (const i of shuffle(all.filter(i => i.nw <= 3))) {
    const en = i.en.replace(/[.!?]+$/, ''), pt = i.pt.replace(/[.!?]+$/, '');
    if (seenEn.has(normalize(en)) || seenPt.has(normalize(pt))) continue;
    seenEn.add(normalize(en)); seenPt.add(normalize(pt)); out.push({ en, pt, lv: i.lv });
  }
  return out;
}

export default async function rain(x) {
  const cand = await shortPairs();
  if (cand.length < 8) return x.empty();
  const W = 12 + Math.round(x.d * 10), fall = 9 - x.d * 4.5, multi = x.d >= 0.45 ? 2 : 1;
  x.lives(3); x.goal(`${W} palavras`);
  await intro(x, { goal: `Destrua ${W} palavras sem perder as 3 vidas` });
  x.body.innerHTML = `<div class="rn"><div class="rn-sky" aria-live="polite"></div><div class="rn-ground"></div><div class="rn-opts"></div></div>`;
  const sky = x.body.querySelector('.rn-sky'), opts = x.body.querySelector('.rn-opts');
  const bag = shuffle(cand);
  let drops = [], cleared = 0, bi = 0, target = null, wait = 0, over = false, combo = 0;
  const spawn = () => {
    const w = bag[bi++ % bag.length];
    const el = document.createElement('span');
    el.className = 'rn-w'; el.lang = 'en'; el.textContent = w.en;
    sky.appendChild(el);
    // Posição sorteada sem deixar a palavra sair pela lateral.
    el.style.left = (6 + Math.random() * Math.max(0, sky.clientWidth - el.offsetWidth - 12)) + 'px';
    drops.push({ w, el, y: 0, v: 1 / (fall * (1 - Math.min(0.35, cleared * 0.015))) });
  };
  const aim = () => {
    const t = drops.reduce((a, b) => (!a || b.y > a.y ? b : a), null);
    if (t === target) return;
    if (target && target.el) target.el.classList.remove('tg');
    target = t;
    if (!t) { opts.innerHTML = ''; return; }
    t.el.classList.add('tg');
    const wrong = shuffle(cand.filter(c => normalize(c.pt) !== normalize(t.w.pt))).slice(0, 3);
    opts.innerHTML = shuffle([t.w, ...wrong]).map(o => `<button class="rn-o" type="button" data-pt="${esc(o.pt)}">${esc(o.pt)}</button>`).join('');
  };
  const end = res => { if (over) return; over = true; x.done(res); };
  x.frame(dt => {
    if (over) return false;
    const H = Math.max(120, sky.clientHeight - 34);
    wait -= dt;
    if ((drops.length === 0 || (drops.length < multi && wait <= 0)) && cleared + drops.length < W) { spawn(); wait = 1.6; }
    for (const dr of drops) { dr.y += dr.v * dt; dr.el.style.transform = `translateY(${Math.min(1, dr.y) * H}px)`; }
    for (const dr of drops.filter(z => z.y >= 1)) {
      drops = drops.filter(z => z !== dr);
      if (dr === target) target = null;
      x.pop(dr.w.pt, dr.el, 'miss');
      dr.el.classList.add('splash'); setTimeout(() => dr.el.remove(), 450);
      answer({ ok: false, type: 'read_pick', level: dr.w.lv || 'A1', skills: ['vocab'] });
      combo = 0; x.combo(0);
      if (!x.hurt()) { end({ score: x.score, stars: 0, label: `pontos · ${cleared} de ${W} palavras` }); return false; }
    }
    aim();
    if (cleared >= W) { end({ score: x.score, stars: starsByLives(x.left), label: `pontos · ${W} palavras destruídas` }); return false; }
  });
  opts.addEventListener('click', e => {
    const b = e.target.closest('.rn-o');
    if (!b || !target || over) return;
    if (b.dataset.pt === target.w.pt) {
      const t = target;
      drops = drops.filter(z => z !== t); target = null; cleared++; combo++;
      answer({ ok: true, type: 'read_pick', level: t.w.lv || 'A1', skills: ['vocab'] });
      x.add(5 + Math.round((1 - t.y) * 10) + (combo >= 5 ? 5 : 0), t.el); x.burst(t.el, 10); x.combo(combo);
      t.el.remove(); sfx.ok();
      x.bar(1 - cleared / W, -1);
      aim();
    } else {
      // Erro: a palavra acelera e os botões travam um instante (apertar todos sem pensar não compensa).
      b.classList.add('bad'); sfx.bad();
      combo = 0; x.combo(0); x.score = x.score - 2;
      target.v *= 1.6; target.el.classList.add('fast');
      const bs = [...opts.querySelectorAll('.rn-o')];
      bs.forEach(o => { o.disabled = true; });
      x.later(() => bs.forEach(o => { if (o.isConnected && !o.classList.contains('bad')) o.disabled = false; }), 700);
    }
  });
}
