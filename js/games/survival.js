// Sobrevivência: perguntas de todos os tipos, sem fim, com 3 vidas e cada vez menos tempo.
import { answer } from '../state.js';
import { esc, shuffle, pick } from '../core/util.js';
import { normalize } from '../core/text.js';
import { icon } from '../ui/icons.js';
import { sfx } from '../media/sfx.js';
import { pool, other, intro, sayEn } from './engine.js';
import { gapQuestion } from './gap.js';
import { soundPairs } from './ear.js';
import { shortPairs } from './rain.js';

export const survivalStars = n => (n >= 40 ? 3 : n >= 25 ? 2 : n >= 12 ? 1 : 0);

export default async function survival(x) {
  const all = await pool();
  const gaps = all.filter(i => i.gap && i.f && i.nw <= 9), words = await shortPairs(), sounds = await soundPairs();
  const items = all.filter(i => i.nw <= 7);
  if (items.length < 8 || words.length < 6) return x.empty();
  x.lives(3); x.goal('3 estrelas: 40 acertos');
  await intro(x, { goal: '1 estrela com 12 acertos, 2 com 25 e 3 com 40' });
  let n = 0, combo = 0;
  // Cada tipo devolve { html, right, en? (falar), level, type }.
  const kinds = {
    pick() {
      const w = pick(words), wrong = shuffle(words.filter(o => normalize(o.pt) !== normalize(w.pt))).slice(0, 2);
      return { q: `<small>Qual é a tradução?</small><b lang="en">${esc(w.en)}</b>`, opts: shuffle([w.pt, ...wrong.map(o => o.pt)]), right: w.pt, type: 'read_pick', skills: ['vocab'] };
    },
    tf() {
      const it = pick(items), o = Math.random() < 0.5 ? other(items, it) : null;
      return { q: `<small>A tradução está certa?</small><b lang="en">${esc(it.en)}</b><span class="sv-pt">${esc(o ? o.pt : it.pt)}</span>`, opts: ['Certo', 'Errado'], right: o ? 'Errado' : 'Certo', type: 'read_pick', level: it.lv, skills: ['read'] };
    },
    gap() {
      if (gaps.length < 4) return kinds.pick();
      const it = pick(gaps), gq = gapQuestion(it, gaps, 3);
      return { q: `<small>Complete</small><b lang="en">${esc(gq.before)}<span class="gap-blank">?</span>${esc(gq.after)}</b>`, opts: gq.opts, right: gq.right, type: 'gap', level: it.lv };
    },
    ear() {
      const { p } = pick(sounds), t = Math.random() < 0.5 ? 0 : 1;
      return { q: `<small>Qual palavra você ouviu?</small><button class="sv-hear" type="button" data-hear aria-label="Ouvir de novo">${icon('vol')}</button>`, opts: p, right: p[t], say: p[t], type: 'listen_pick', skills: ['listen'] };
    }
  };
  const order = ['pick', 'tf', 'gap', 'ear'];
  const ask = () => {
    if (!x.alive) return;
    const lim = Math.max(3.5, 10 - n * 0.15);
    const qq = kinds[n < 3 ? order[n] : pick(order)]();
    let left = lim, open = true;
    x.body.innerHTML = `<div class="sv"><div class="sv-q">${qq.q}</div>
      <div class="opts sv-opts${qq.opts.length === 2 ? ' two' : ''}">${qq.opts.map(o => `<button class="opt" type="button" data-v="${esc(o)}">${esc(o)}</button>`).join('')}</div>
      <p class="sv-n">${icon('flame', 'sm')} ${n} ${n === 1 ? 'acerto' : 'acertos'}</p></div>`;
    if (qq.say) { const say = () => sayEn(qq.say, 0.95); say(); x.body.querySelector('[data-hear]').addEventListener('click', say); }
    const resolve = b => {
      if (!open) return; open = false; x.stop(t);
      const ok = !!b && b.dataset.v === qq.right;
      x.body.querySelectorAll('.opt').forEach(o => { o.disabled = true; o.classList.add(o.dataset.v === qq.right ? 'ok' : o === b ? 'bad' : 'dim'); });
      answer({ ok, type: qq.type, level: qq.level || 'A1', skills: qq.skills });
      if (ok) { n++; combo++; x.add(1 + (combo >= 5 ? 1 : 0), b); x.combo(combo); sfx.ok(); x.later(ask, 380); return; }
      combo = 0; x.combo(0);
      if (!x.hurt()) return x.later(() => x.done({ score: x.score, stars: survivalStars(n), label: `pontos · ${n} acertos` }), 900);
      x.later(ask, 1100);
    };
    x.body.querySelectorAll('.opt').forEach(b => b.addEventListener('click', () => resolve(b)));
    const t = x.every(() => { left -= 0.1; x.bar(left / lim, 0.3); if (left <= 0) resolve(null); }, 100);
  };
  ask();
}
