// Tradução rápida: a tradução do cartão está certa ou errada? Acertos dão tempo; erros tiram.
import { esc, pick } from '../core/util.js';
import { answer } from '../state.js';
import { icon } from '../ui/icons.js';
import { sfx } from '../media/sfx.js';
import { pool, byLen, other, intro, starsByGoal } from './engine.js';

export default async function flash(x) {
  const items = byLen(await pool(), x.d * 0.6, { need: 16 });
  if (items.length < 6) return x.empty();
  const goal = Math.round(10 + x.d * 14);
  const drain = (1 + x.d * 0.7) / 30; // parte da barra gasta por segundo
  x.goal(`${goal} pontos`);
  const fine = matchMedia('(pointer: fine)').matches;
  await intro(x, { goal: `Meta: ${goal} pontos para 3 estrelas` });
  let time = 1, combo = 0, n = 0, cur = null, truth = true, lock = true, last = null;
  const card = () => x.body.querySelector('.ff-card');
  const next = () => {
    do cur = pick(items); while (items.length > 3 && cur === last);
    last = cur;
    const o = Math.random() < 0.5 ? other(items, cur) : null;
    truth = !o;
    x.body.innerHTML = `<div class="ff">
      <div class="ff-card" role="group" aria-label="Cartão">
        <small>Em inglês</small><b class="ff-en" lang="en">${esc(cur.en)}</b>
        <span class="ff-eq">quer dizer</span><b class="ff-pt">${esc(truth ? cur.pt : o.pt)}</b>
      </div>
      <div class="ff-btns">
        <button class="ff-b no" type="button" data-a="0">${icon('x')}<span>Errado</span></button>
        <button class="ff-b yes" type="button" data-a="1">${icon('check')}<span>Certo</span></button>
      </div>
      <p class="gm-hint">${fine ? 'Use as setas ← e → do teclado' : 'Você também pode arrastar o cartão'}</p></div>`;
    lock = false;
  };
  const reply = a => {
    if (lock || !x.alive) return;
    lock = true; n++;
    const ok = a === truth, c = card();
    answer({ ok, type: 'read_pick', level: cur.lv, skills: ['vocab', 'read'] });
    if (ok) {
      combo++;
      const pts = 1 + (combo >= 5 ? 1 : 0) + (combo >= 10 ? 1 : 0);
      c.classList.add(a ? 'go-r' : 'go-l');
      x.add(pts, c); time = Math.min(1, time + 0.07 - x.d * 0.03); sfx.ok(); x.combo(combo);
      x.later(next, 260);
    } else {
      combo = 0; x.combo(0); time -= 0.1; sfx.bad();
      c.classList.add('bad'); x.shake(c);
      c.insertAdjacentHTML('beforeend', `<span class="ff-fix">${truth ? 'A tradução estava certa!' : `Certo: ${esc(cur.pt)}`}</span>`);
      x.later(next, 1300);
    }
  };
  x.body.addEventListener('click', e => { const b = e.target.closest('[data-a]'); if (b) reply(b.dataset.a === '1'); });
  x.on(document, 'keydown', e => { if (e.key === 'ArrowRight') reply(true); else if (e.key === 'ArrowLeft') reply(false); });
  // Arrastar o cartão: direita = certo, esquerda = errado.
  let sx = null;
  x.body.addEventListener('pointerdown', e => { if (!lock && e.target.closest('.ff-card')) { sx = e.clientX; e.target.closest('.ff-card').setPointerCapture(e.pointerId); } });
  x.body.addEventListener('pointermove', e => { const c = card(); if (sx === null || !c) return; const dx = e.clientX - sx; c.style.transform = `translateX(${dx}px) rotate(${dx / 18}deg)`; c.dataset.lean = dx > 30 ? 'r' : dx < -30 ? 'l' : ''; });
  const up = e => { const c = card(); if (sx === null) return; const dx = e.clientX - sx; sx = null; if (c) { c.style.transform = ''; c.dataset.lean = ''; } if (Math.abs(dx) > 70) reply(dx > 0); };
  x.body.addEventListener('pointerup', up);
  x.body.addEventListener('pointercancel', () => { sx = null; const c = card(); if (c) c.style.transform = ''; });
  next();
  x.every(() => {
    time -= drain / 10; x.bar(time);
    if (time <= 0) x.done({ score: x.score, stars: starsByGoal(x.score, goal), label: `pontos em ${n} respostas` });
  }, 100);
}
