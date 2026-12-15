// Corrida das frases: cada frase completada leva o seu foguete adiante; o rival anda sozinho.
import { C } from '../content.js';
import { esc, shuffle } from '../core/util.js';
import { findFocus } from '../core/text.js';
import { answer } from '../state.js';
import { icon } from '../ui/icons.js';
import { sfx } from '../media/sfx.js';
import { pool, byLen, intro } from './engine.js';

// Pergunta de completar: a frase com lacuna e 3 ou 4 opções (a certa + palavras do mesmo grupo).
export function gapQuestion(it, all, nOpts = 4) {
  const f = findFocus(it.en, it.f);
  const group = (C.lessons[it.lesson] && C.lessons[it.lesson].opts || []).find(g => g.some(o => o.toLowerCase() === it.f.toLowerCase()));
  let others = group ? group.filter(o => o.toLowerCase() !== it.f.toLowerCase() && o.toLowerCase() !== f.text.toLowerCase()) : [];
  if (others.length < nOpts - 1) {
    // Distratores parecidos com a resposta (mesmo número de palavras, mesmo módulo, mesma maiúscula),
    // para a resposta certa não ficar óbvia só pela forma.
    const nw = f.text.split(/\s+/).length, mod = String(it.lesson || '').replace(/l\d+$/, ''), cap = /^[A-Z]/.test(f.text);
    const cands = shuffle(all.filter(x => x !== it && x.f && x.f.toLowerCase() !== it.f.toLowerCase()))
      .map(x => { const t = findFocus(x.en, x.f).text; return { t, sc: (t.split(/\s+/).length === nw ? 3 : 0) + (String(x.lesson || '').startsWith(mod) ? 1 : 0) + (/^[A-Z]/.test(t) === cap ? 2 : 0) }; })
      .sort((a, b) => b.sc - a.sc);
    for (const { t } of cands) {
      if (others.length >= nOpts - 1) break;
      if (t && !others.some(o => o.toLowerCase() === t.toLowerCase()) && t.toLowerCase() !== f.text.toLowerCase()) others.push(t);
    }
  }
  return { before: it.en.slice(0, f.start), after: it.en.slice(f.end), right: f.text, opts: shuffle([f.text, ...shuffle(others).slice(0, nOpts - 1)]) };
}

export default async function gap(x) {
  const all = (await pool()).filter(i => i.gap && i.f);
  if (all.length < 6) return x.empty();
  const R = 8;
  const queue = shuffle(byLen(all, x.d, { need: R + 6 }));
  const T = R * (9 - x.d * 4.5); // segundos que o rival leva até a chegada
  x.goal(`${R} frases`);
  await intro(x, { goal: `Complete ${R} frases antes do rival chegar` });
  x.body.innerHTML = `<div class="rc">
    <div class="rc-track" aria-hidden="true">
      <div class="rc-lane me"><span class="rc-lbl">Você</span><span class="rc-car" data-me>${icon('rocket')}</span></div>
      <div class="rc-lane rv"><span class="rc-lbl">Rival</span><span class="rc-car" data-rv>${icon('rocket')}</span></div>
      <span class="rc-flag">${icon('flag')}</span>
    </div>
    <div class="rc-q"></div></div>`;
  const me = x.body.querySelector('[data-me]'), rvEl = x.body.querySelector('[data-rv]'), q = x.body.querySelector('.rc-q');
  let got = 0, rv = 0, k = 0, over = false;
  const place = () => { me.style.setProperty('--p', Math.min(1, got / R)); rvEl.style.setProperty('--p', Math.min(1, rv)); };
  x.frame(dt => {
    if (over) return false;
    rv += dt / T; place(); x.bar(1 - rv, 0.2);
    if (rv >= 1) { over = true; x.done({ score: got * 10, stars: 0, label: `O rival chegou antes · ${got} de ${R} frases` }); return false; }
  });
  const ask = () => {
    if (over || !x.alive) return;
    const it = queue[k++ % queue.length], gq = gapQuestion(it, all, x.d < 0.35 ? 3 : 4);
    q.innerHTML = `<div class="gap-sent" lang="en">${esc(gq.before)}<span class="gap-blank">?</span>${esc(gq.after)}</div><div class="ex-pt">${esc(it.pt)}</div>
      <div class="opts">${gq.opts.map(o => `<button class="opt" type="button" data-v="${esc(o)}">${esc(o)}</button>`).join('')}</div>`;
    q.querySelectorAll('.opt').forEach(b => b.addEventListener('click', () => {
      if (over) return;
      const ok = b.dataset.v === gq.right;
      q.querySelectorAll('.opt').forEach(o => { o.disabled = true; o.classList.add(o.dataset.v === gq.right ? 'ok' : o === b ? 'bad' : 'dim'); });
      answer({ ok, type: 'gap', level: it.lv });
      if (ok) {
        got++; place(); x.add(10, b); sfx.ok();
        me.classList.remove('boost'); void me.offsetWidth; me.classList.add('boost');
        if (got >= R) {
          over = true;
          const stars = rv < 0.6 ? 3 : rv < 0.85 ? 2 : 1;
          x.later(() => x.done({ score: got * 10 + Math.round((1 - rv) * 60), stars, label: `pontos · chegou com ${Math.round((1 - rv) * 100)}% de vantagem` }), 500);
        } else x.later(ask, 450);
      } else { sfx.bad(); x.shake(q); x.later(ask, 1100); }
    }));
  };
  ask();
}
