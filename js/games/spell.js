// Ortografia: ouça a palavra e escreva; os quadrinhos mostram quantas letras ela tem.
import { C } from '../content.js';
import { answer } from '../state.js';
import { esc, shuffle } from '../core/util.js';
import { words, lookup } from '../core/text.js';
import { icon } from '../ui/icons.js';
import { sfx } from '../media/sfx.js';
import { pool, intro, sayEn, starsByLives } from './engine.js';

export default async function spell(x) {
  const its = await pool();
  const bag = new Map();
  for (const i of its) for (const w0 of words(i.en)) {
    const w = w0.toLowerCase();
    if (/^[a-z]{3,}$/.test(w) && !bag.has(w)) { const e = lookup(C.dict, w); if (e && e.pt) bag.set(w, e.pt); }
  }
  let lo = 3 + Math.round(x.d * 4), hi = 5 + Math.round(x.d * 6);
  let cand = [...bag.keys()].filter(w => w.length >= lo && w.length <= hi);
  while (cand.length < 10 && (lo > 3 || hi < 16)) { lo = Math.max(3, lo - 1); hi++; cand = [...bag.keys()].filter(w => w.length >= lo && w.length <= hi); }
  const R = 8, rounds = shuffle(cand).slice(0, R);
  if (rounds.length < 4) return x.empty();
  const showPt = x.d < 0.5;
  x.lives(3); x.goal(`${rounds.length} palavras`);
  await intro(x, { goal: `Escreva ${rounds.length} palavras. Cada erro custa uma vida.` });
  let k = 0;
  const draw = () => {
    if (!x.alive) return;
    if (k >= rounds.length) return x.done({ score: x.score, stars: starsByLives(x.left), label: `pontos · ${rounds.length} palavras` });
    const w = rounds[k], pt = bag.get(w);
    let hints = 0, open = true, ptShown = showPt;
    x.body.innerHTML = `<div class="sp">
      <div class="sp-top"><button class="sp-hear" type="button" data-hear aria-label="Ouvir">${icon('vol')}</button><button class="btn ghost sm" type="button" data-slow>${icon('repeat', 'sm')} Devagar</button></div>
      <p class="sp-pt" data-pt>${showPt ? `Significa: <b>${esc(pt)}</b>` : `<button class="btn ghost sm" type="button" data-showpt>${icon('eye', 'sm')} Ver o significado (−2)</button>`}</p>
      <label class="sp-box">
        <span class="sp-slots">${[...w].map(() => '<span class="sp-s"></span>').join('')}</span>
        <input class="sp-in" lang="en" inputmode="text" autocomplete="off" autocorrect="off" autocapitalize="none" spellcheck="false" maxlength="${w.length}" aria-label="Escreva a palavra (${w.length} letras)">
      </label>
      <div class="sp-acts"><button class="btn ghost" type="button" data-letter>${icon('bulb', 'sm')} Revelar letra (−3)</button><button class="btn primary" type="button" data-ok>Verificar</button></div>
      <span class="chip">${k + 1}/${rounds.length}</span></div>`;
    const inp = x.body.querySelector('.sp-in'), slots = [...x.body.querySelectorAll('.sp-s')];
    const paint = () => {
      const v = inp.value.toLowerCase().replace(/[^a-z]/g, '').slice(0, w.length);
      if (inp.value !== v) inp.value = v;
      slots.forEach((s, i) => { s.textContent = v[i] || ''; s.classList.toggle('on', i === v.length); s.classList.toggle('hint', i < hints); });
      return v;
    };
    const check = () => {
      if (!open) return;
      const v = paint();
      if (!v) return;
      open = false; inp.disabled = true;
      const ok = v === w;
      answer({ ok, type: 'dictation', level: 'A1', skills: ['write', 'listen'] });
      slots.forEach((s, i) => { s.textContent = w[i]; s.classList.add(v[i] === w[i] ? 'ok' : 'bad'); });
      let rest = x.left;
      if (ok) { x.add(Math.max(2, 10 - hints * 3 - (ptShown && !showPt ? 2 : 0)), x.body.querySelector('.sp-slots')); sfx.ok(); sayEn(w); }
      else { rest = x.hurt(); sayEn(w, 0.8); }
      x.later(() => { if (!rest) x.done({ score: x.score, stars: 0, label: `pontos · ${k} de ${rounds.length} palavras` }); else { k++; draw(); } }, ok ? 900 : 1900);
    };
    inp.addEventListener('input', () => { if (paint().length === w.length) check(); });
    inp.addEventListener('keydown', e => { if (e.key === 'Enter') check(); });
    x.body.querySelector('[data-hear]').addEventListener('click', () => { sayEn(w, 0.9); inp.focus(); });
    x.body.querySelector('[data-slow]').addEventListener('click', () => { sayEn(w, 0.6); inp.focus(); });
    x.body.querySelector('[data-ok]').addEventListener('click', check);
    x.body.querySelector('[data-letter]').addEventListener('click', e => {
      if (!open || hints >= Math.max(1, w.length - 2)) return;
      hints++; inp.value = w.slice(0, hints) + inp.value.slice(hints).replace(/[^a-z]/gi, ''); paint(); sfx.tap();
      if (hints >= Math.max(1, w.length - 2)) e.currentTarget.disabled = true;
      inp.focus();
    });
    const sp = x.body.querySelector('[data-showpt]');
    if (sp) sp.addEventListener('click', () => { ptShown = true; x.body.querySelector('[data-pt]').innerHTML = `Significa: <b>${esc(pt)}</b>`; inp.focus(); });
    paint();
    sayEn(w, 0.9);
    setTimeout(() => { if (x.alive && open) inp.focus(); }, 60);
  };
  draw();
}
