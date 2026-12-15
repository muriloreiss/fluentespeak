// Blocos de palavras: usado por "Montar frases" (vê a tradução) e "Ditado relâmpago" (só ouve).
import { esc, shuffle } from '../core/util.js';
import { normalize, words } from '../core/text.js';
import { answer } from '../state.js';
import { icon } from '../ui/icons.js';
import { sfx } from '../media/sfx.js';
import { pool, byLen, intro, sayEn, starsByLives } from './engine.js';

export async function tileGame(x, { audio = false } = {}) {
  const d = x.d;
  const all = await pool();
  const items = byLen(all.filter(i => i.nw >= 3), d, { min: 3, need: 10 });
  const seen = new Set();
  const rounds = shuffle(items).filter(i => { const k = normalize(i.en); if (seen.has(k)) return false; seen.add(k); return true; }).slice(0, 5 + Math.round(d * 2));
  if (rounds.length < 3) return x.empty();
  const R = rounds.length;
  const extra = d < 0.25 ? 0 : d < 0.6 ? 1 : 2;
  const T = (audio ? 42 : 34) - d * 12;
  const rate = 0.85 + d * 0.35;
  const replays = d < 0.5 ? 3 : d < 0.8 ? 2 : 1;
  const bank = [...new Set(all.flatMap(i => words(i.en)).filter(w => /^[a-z']+$/i.test(w)))];
  x.lives(3); x.goal(`${R} frases`);
  await intro(x, { goal: `Monte ${R} frases. Cada erro custa uma vida.` });
  let k = 0;
  const round = () => {
    if (!x.alive) return;
    if (k >= R) return x.done({ score: x.score, stars: starsByLives(x.left), label: `pontos · ${R} frases montadas` });
    const it = rounds[k];
    const ws = words(it.en);
    const has = new Set(ws.map(w => w.toLowerCase()));
    const decoys = shuffle(bank.filter(w => !has.has(w.toLowerCase()))).slice(0, extra);
    const tiles = shuffle([...ws, ...decoys]);
    let picked = [], left = T, plays = 0, open = true;
    x.body.innerHTML = `<div class="bd">
      <div class="bd-q">${audio
        ? `<button class="bd-hear" type="button" data-hear aria-label="Ouvir a frase">${icon('vol')}</button><small data-pl></small>`
        : `<small>Monte em inglês</small><b>${esc(it.pt)}</b>`}</div>
      <div class="bd-line" data-line aria-label="Sua frase"></div>
      <div class="bd-bank">${tiles.map((w, i) => `<button class="bd-t" type="button" data-w="${i}">${esc(w)}</button>`).join('')}</div>
      <div class="bd-foot"><button class="btn ghost sm" type="button" data-clear>${icon('undo', 'sm')} Limpar</button><span class="chip">${k + 1}/${R}</span></div>
    </div>`;
    const line = x.body.querySelector('[data-line]');
    const paint = () => {
      line.innerHTML = picked.map((ti, j) => `<button class="bd-t in" type="button" data-k="${j}">${esc(tiles[ti])}</button>`).join('');
      x.body.querySelectorAll('.bd-bank .bd-t').forEach(b => b.classList.toggle('used', picked.includes(+b.dataset.w)));
    };
    const play = () => {
      if (!audio) return;
      const pl = x.body.querySelector('[data-pl]'), hb = x.body.querySelector('[data-hear]');
      if (plays > replays) return;
      plays++;
      sayEn(it.en, rate);
      hb.classList.remove('gm-ring'); void hb.offsetWidth; hb.classList.add('gm-ring');
      const rest = replays + 1 - plays;
      pl.textContent = rest > 0 ? `Pode ouvir mais ${rest} ${rest === 1 ? 'vez' : 'vezes'}` : 'Sem mais repetições';
      hb.disabled = rest <= 0;
    };
    const finishRound = ok => {
      if (!open) return; open = false; x.stop(t);
      answer({ ok, type: audio ? 'dictation' : 'build', level: it.lv, skills: audio ? ['listen', 'write'] : undefined });
      x.body.querySelectorAll('.bd-t').forEach(b => { b.disabled = true; });
      if (ok) {
        line.classList.add('ok'); x.add(10 + Math.round((left / T) * 5), line); sfx.ok();
        sayEn(it.en);
        x.later(() => { k++; round(); }, 1100);
      } else {
        line.classList.add('bad');
        line.insertAdjacentHTML('afterend', `<div class="bd-fix">${icon('check', 'sm')} <span>${esc(it.en)}</span>${audio ? `<small>${esc(it.pt)}</small>` : ''}</div>`);
        sayEn(it.en);
        const rest = x.hurt();
        x.later(() => { if (!rest) x.done({ score: x.score, stars: 0, label: `pontos · ${k} de ${R} frases` }); else { k++; round(); } }, 2200);
      }
    };
    x.body.querySelector('.bd').addEventListener('click', e => {
      if (!open) return;
      if (e.target.closest('[data-hear]')) return play();
      if (e.target.closest('[data-clear]')) { picked = []; return paint(); }
      const b = e.target.closest('.bd-t');
      if (!b) return;
      if (b.dataset.k !== undefined) picked.splice(+b.dataset.k, 1);
      else if (!b.classList.contains('used')) { picked.push(+b.dataset.w); sfx.tap(); }
      paint();
      if (picked.length === ws.length) {
        const said = picked.map(i => tiles[i]).join(' ');
        finishRound([it.en, ...(it.alt || [])].some(a => normalize(a) === normalize(said)));
      }
    });
    const t = x.every(() => {
      left -= 0.1; x.bar(left / T);
      if (left <= 0) finishRound(false);
    }, 100);
    if (audio) x.later(play, 250);
  };
  round();
}
