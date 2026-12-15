// Sons parecidos: ouça e escolha a palavra; a cada rodada o áudio fica mais rápido.
import { answer } from '../state.js';
import { extra } from '../content.js';
import { esc, shuffle } from '../core/util.js';
import { icon } from '../ui/icons.js';
import { sfx } from '../media/sfx.js';
import { intro, sayEn, starsByLives } from './engine.js';

export async function soundPairs() {
  const units = await extra('pron');
  return shuffle(units.flatMap(u => u.pairs.map(p => ({ p, u: u.title }))));
}

export default async function ear(x) {
  const pairsAll = await soundPairs();
  const R = 12, win = 6 - x.d * 2.5, base = 0.8 + x.d * 0.3;
  x.lives(3); x.goal(`${R} rodadas`);
  await intro(x, { goal: `Acerte as ${R} rodadas. O áudio acelera a cada uma.` });
  let k = 0;
  const draw = () => {
    if (!x.alive) return;
    if (k >= R) return x.done({ score: x.score, stars: starsByLives(x.left), label: `pontos · ${R} rodadas` });
    const { p, u } = pairsAll[k % pairsAll.length];
    const target = Math.random() < 0.5 ? 0 : 1, rate = Math.min(1.6, base + k * 0.04);
    // O tempo para responder só começa depois que a palavra termina de tocar (uns 0,7 s).
    let replays = x.d < 0.5 ? 1 : 0, left = win, open = true, wait = 7;
    x.body.innerHTML = `<div class="er"><p class="er-u">${esc(u)}</p>
      <button class="er-play" type="button" data-hear aria-label="Ouvir de novo">${icon('vol')}</button>
      <p class="er-rate">${icon('gauge', 'sm')} velocidade ${rate.toFixed(1).replace('.', ',')}x${replays ? ' · toque para ouvir de novo' : ''}</p>
      <div class="er-opts">${p.map((w, i) => `<button class="er-o" type="button" data-i="${i}" lang="en">${esc(w)}</button>`).join('')}</div>
      <span class="chip">${k + 1}/${R}</span></div>`;
    const pb = x.body.querySelector('[data-hear]');
    const play = () => { sayEn(p[target], rate); pb.classList.remove('gm-ring'); void pb.offsetWidth; pb.classList.add('gm-ring'); };
    pb.addEventListener('click', () => { if (open && replays > 0) { replays--; play(); if (!replays) pb.classList.add('spent'); } });
    const resolve = b => {
      if (!open) return; open = false; x.stop(t);
      const ok = !!b && +b.dataset.i === target;
      x.body.querySelectorAll('.er-o').forEach(o => { o.disabled = true; o.classList.add(+o.dataset.i === target ? 'ok' : o === b ? 'bad' : 'dim'); });
      answer({ ok, type: 'listen_pick', level: 'A1', skills: ['listen'] });
      let rest = x.left;
      if (ok) { x.add(10 + Math.round((left / win) * 5), b); sfx.ok(); } else rest = x.hurt();
      x.later(() => { if (!rest) x.done({ score: x.score, stars: 0, label: `pontos · ${k} de ${R} rodadas` }); else { k++; draw(); } }, ok ? 700 : 1300);
    };
    x.body.querySelectorAll('.er-o').forEach(b => b.addEventListener('click', () => resolve(b)));
    play();
    const t = x.every(() => {
      if (wait-- > 0) return;
      left -= 0.1; x.bar(left / win);
      if (left <= 0) resolve(null);
    }, 100);
  };
  draw();
}
