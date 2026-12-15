// Caça ao erro: toque na palavra errada da frase antes do tempo acabar.
import { answer } from '../state.js';
import { extra } from '../content.js';
import { LEVELS } from '../core/stats.js';
import { esc, sample } from '../core/util.js';
import { icon } from '../ui/icons.js';
import { sent, sayBtn } from '../ui/widgets.js';
import { sfx } from '../media/sfx.js';
import { intro, starsByLives } from './engine.js';

export const splitErr = s => {
  const parts = [];
  s.split(/(\*[^*]+\*)/).forEach(seg => {
    if (!seg) return;
    const bad = seg.startsWith('*');
    seg.replace(/\*/g, '').split(/\s+/).filter(Boolean).forEach(w => parts.push({ w, bad }));
  });
  return parts;
};

export default async function errors(x) {
  const all = await extra('errors');
  const target = Math.min(LEVELS.length - 1, Math.floor(x.d * LEVELS.length));
  let avail = all.filter(e => Math.abs(LEVELS.indexOf(e.level) - target) <= 1);
  if (avail.length < 8) avail = all;
  const R = 8, T = 22 - x.d * 9;
  const rounds = sample(avail, R);
  x.lives(3); x.goal(`${R} frases`);
  await intro(x, { goal: `Ache o erro em ${R} frases. Cada erro custa uma vida.` });
  let k = 0;
  const draw = () => {
    if (!x.alive) return;
    if (k >= R) return x.done({ score: x.score, stars: starsByLives(x.left), label: `pontos · ${R} frases` });
    const r = rounds[k], parts = splitErr(r.s);
    x.body.innerHTML = `<div class="ce"><p class="ce-hint">${icon('search', 'sm')} Toque na palavra errada</p>
      <div class="err-sent ce-sent" lang="en">${parts.map((p, i) => `<button type="button" data-i="${i}">${esc(p.w)}</button>`).join('')}</div>
      <div class="ce-fb"></div><span class="chip ce-n">${k + 1}/${R}</span></div>`;
    let left = T, open = true;
    const resolve = btn => {
      if (!open) return; open = false; x.stop(t);
      const ok = !!btn && parts[+btn.dataset.i].bad;
      x.body.querySelectorAll('.ce-sent button').forEach(b => { b.disabled = true; if (parts[+b.dataset.i].bad) b.classList.add('ok'); });
      answer({ ok, type: 'gap', level: r.level, skills: ['grammar'] });
      let rest = x.left;
      if (ok) { x.add(10 + Math.round((left / T) * 5), btn); sfx.ok(); }
      else { if (btn) btn.classList.add('bad'); rest = x.hurt(); }
      const fb = x.body.querySelector('.ce-fb');
      fb.innerHTML = `<div class="ce-card ${ok ? 'ok' : 'bad'}"><b>${ok ? 'Achou!' : btn ? 'Não era essa.' : 'O tempo acabou.'}</b>
        <div class="ans">${sayBtn(r.right, { sm: true })}<span>${sent(r.right)}</span></div><p class="small">${esc(r.why)}</p>
        <button class="btn primary block" type="button" data-n>${rest ? 'Próxima' : 'Ver resultado'}</button></div>`;
      fb.querySelector('[data-n]').addEventListener('click', () => { if (!rest) x.done({ score: x.score, stars: 0, label: `pontos · ${k} de ${R} frases` }); else { k++; draw(); } });
      fb.querySelector('[data-n]').focus();
    };
    x.body.querySelector('.ce-sent').addEventListener('click', e => { const b = e.target.closest('button'); if (b) resolve(b); });
    const t = x.every(() => { if (!open) return; left -= 0.1; x.bar(left / T); if (left <= 0) resolve(null); }, 100);
  };
  draw();
}
