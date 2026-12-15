// Jogo da memória: cartas viradas para baixo; ache cada palavra em inglês e a sua tradução.
import { esc, shuffle } from '../core/util.js';
import { findFocus } from '../core/text.js';
import { icon } from '../ui/icons.js';
import { sfx } from '../media/sfx.js';
import { pool, intro, sayEn } from './engine.js';

export function wordPairs(all, max) {
  const seen = new Set(), ps = [];
  for (const i of shuffle(all.filter(i => i.mf))) {
    const pt = i.fpt.split(/[;,(]/)[0].trim(), f = findFocus(i.en, i.f), en0 = f.text;
    if (!pt || !en0 || en0.split(' ').length > 3) continue;
    const en = f.start === 0 && !/^I\b/.test(en0) ? en0[0].toLowerCase() + en0.slice(1) : en0;
    const k1 = pt.toLowerCase(), k2 = en.toLowerCase();
    if (seen.has(k1) || seen.has(k2)) continue;
    seen.add(k1); seen.add(k2); ps.push({ en, pt });
    if (ps.length === max) break;
  }
  return ps;
}

export default async function pairs(x) {
  const ps = wordPairs(await pool(), 3 + Math.round(x.d * 5));
  if (ps.length < 3) return x.empty();
  const P = ps.length, good = Math.ceil(P * 1.75), fair = Math.ceil(P * 2.5);
  const limit = Math.round(25 + P * 9 - x.d * 10);
  x.goal(`meta: ${good} jogadas`);
  await intro(x, { goal: `3 estrelas: achar os ${P} pares em até ${good} jogadas` });
  const cards = shuffle(ps.flatMap((p, i) => [{ i, t: p.en, en: true }, { i, t: p.pt, en: false }]));
  const cols = cards.length <= 6 ? 3 : 4;
  x.body.innerHTML = `<div class="mm" style="--cols:${cols}">${cards.map((c, k) => `<button class="mm-c" type="button" data-k="${k}" aria-label="Carta ${k + 1}, virada para baixo">
    <span class="mm-in"><span class="mm-f">${icon(x.g.ic)}</span><span class="mm-b ${c.en ? 'en' : 'pt'}"><small>${c.en ? 'inglês' : 'português'}</small><span${c.en ? ' lang="en"' : ''}>${esc(c.t)}</span></span></span></button>`).join('')}</div>`;
  let open = [], moves = 0, found = 0, sec = 0, busy = false;
  const end = () => x.done({
    score: found * 10 + Math.max(0, fair - moves) * 5 + Math.max(0, limit - sec),
    stars: moves <= good ? 3 : moves <= fair ? 2 : 1,
    label: `pontos · ${moves} jogadas em ${sec}s`
  });
  x.every(() => {
    sec++; x.bar(1 - sec / limit);
    if (sec >= limit) x.done({ score: found * 10, stars: 0, label: `O tempo acabou · ${found} de ${P} pares` });
  }, 1000);
  x.body.addEventListener('click', e => {
    const b = e.target.closest('.mm-c');
    if (!b || busy || b.classList.contains('up')) return;
    const c = cards[+b.dataset.k];
    b.classList.add('up'); b.setAttribute('aria-label', c.t); sfx.tap();
    if (c.en) sayEn(c.t);
    open.push(b);
    if (open.length < 2) return;
    moves++;
    const [a, z] = open; open = [];
    if (cards[+a.dataset.k].i === cards[+z.dataset.k].i) {
      a.classList.add('ok'); z.classList.add('ok'); found++;
      x.add(10, z); x.burst(z, 8); sfx.ok();
      if (found === P) x.later(end, 650);
    } else {
      busy = true; sfx.bad();
      x.later(() => { a.classList.remove('up'); z.classList.remove('up'); a.setAttribute('aria-label', 'Carta virada para baixo'); z.setAttribute('aria-label', 'Carta virada para baixo'); busy = false; }, 900);
    }
    x.goal(`${moves} ${moves === 1 ? 'jogada' : 'jogadas'} · meta ${good}`);
  });
}
