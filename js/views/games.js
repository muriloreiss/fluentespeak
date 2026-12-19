// Jogos: lista com o desafio do dia e o mapa de fases de cada jogo. A partida em si fica em game.js.
import { app } from '../state.js';
import { esc } from '../core/util.js';
import { icon } from '../ui/icons.js';
import { toast } from '../ui/dom.js';
import { GAMES, gameOf, starsAt, unlocked, totalStars, allStars, maxStars, daily, DAILY_XP } from '../games/list.js';

const best = id => (app.s.stats.gameBest || {})[id] || 0;
const starRow = (n, cls = '') => `<span class="stars3 ${cls}">${[1, 2, 3].map(i => `<i class="${i <= n ? 'on' : ''}">${icon('star')}</i>`).join('')}</span>`;

export async function render(el, [id]) {
  const g = id && gameOf(id);
  if (g && g.lv > 1) return levels(el, g);
  if (g) { location.replace(`#/game/${g.id}/1`); return; }
  const s = app.s, dy = daily(s, app.today);
  el.innerHTML = `<div class="page-head gh-head"><div><h1>Jogos</h1><p>Partidas rápidas com o que você já aprendeu. Cada fase vale até 3 estrelas.</p></div>
      <span class="gh-total" title="Estrelas conquistadas">${icon('star', 'sm')}<b>${allStars(s)}</b><small>/${maxStars()}</small></span></div>
    <a class="gh-daily gc-${dy.g.c}${dy.done ? ' done' : ''}" href="${dy.done ? `#/games/${dy.g.id}` : '#/game/daily'}">
      <span class="gh-dic">${icon(dy.g.ic)}</span>
      <span class="grow"><small>${icon('calendar', 'sm')} Desafio do dia</small><b>${esc(dy.g.t)} · Fase ${dy.n}</b>
        <span>${dy.done ? `Feito ${starRow(dy.stars, 'sm')} Amanhã tem outro.` : `Ganhe +${DAILY_XP} XP de bônus com pelo menos 1 estrela`}</span></span>
      <span class="gh-go">${icon(dy.done ? 'check' : 'play')}</span></a>
    <div class="gh-grid">${GAMES.map((x, i) => {
      const tot = totalStars(s, x.id), max = x.lv * 3;
      return `<a class="gh-card gc-${x.c}" href="${x.lv > 1 ? `#/games/${x.id}` : `#/game/${x.id}/1`}" style="--i:${i}">
        <span class="gh-ic">${icon(x.ic)}</span>${x.novo && !tot && !best(x.id) ? '<span class="gh-new">Novo</span>' : ''}
        <b>${esc(x.t)}</b><span class="gh-d">${esc(x.d)}</span>
        <span class="gh-prog">${x.lv > 1
          ? `<span>${icon('star', 'sm')} ${tot}/${max}</span><span class="gh-bar"><i style="width:${Math.round((tot / max) * 100)}%"></i></span>`
          : `<span>${icon('trophy', 'sm')} Recorde: ${best(x.id) || '—'}</span>`}</span></a>`;
    }).join('')}</div>`;
}

function levels(el, g) {
  const s = app.s, open = unlocked(s, g.id), tot = totalStars(s, g.id);
  el.innerHTML = `<a class="back" href="#/games">${icon('left', 'sm')} Jogos</a>
    <div class="lm-hero gc-${g.c}"><span class="lm-ic">${icon(g.ic)}</span><div class="grow"><h1>${esc(g.t)}</h1><p>${esc(g.how)}</p></div></div>
    <div class="lm-stats"><span>${icon('star', 'sm')} <b>${tot}</b> de ${g.lv * 3} estrelas</span><span>${icon('trophy', 'sm')} Recorde: <b>${best(g.id) || 0}</b></span></div>
    <a class="btn primary lg block lm-play" href="#/game/${g.id}/${open}">${icon('play', 'sm')} ${starsAt(s, g.id, open) ? 'Jogar de novo a fase' : 'Jogar a fase'} ${open}</a>
    <div class="lm-grid gc-${g.c}">${Array.from({ length: g.lv }, (_, k) => {
      const n = k + 1, st = starsAt(s, g.id, n);
      return n > open
        ? `<button type="button" class="lm-n lock" data-lock="${n}" aria-label="Fase ${n} bloqueada">${icon('lock', 'sm')}<small>${n}</small></button>`
        : `<a class="lm-n${n === open && !st ? ' cur' : ''}${st === 3 ? ' full' : ''}" href="#/game/${g.id}/${n}" aria-label="Fase ${n}: ${st} ${st === 1 ? 'estrela' : 'estrelas'}"><b>${n}</b>${starRow(st)}</a>`;
    }).join('')}</div>
    <p class="small muted center lm-foot">Conquiste pelo menos 1 estrela para liberar a próxima fase. As fases mais altas têm frases mais longas e menos tempo.</p>`;
  // Fase trancada: tocar explica o que falta (antes não acontecia nada).
  el.addEventListener('click', e => {
    const b = e.target.closest('[data-lock]');
    if (b) toast(`Ganhe pelo menos 1 estrela na fase ${open} para liberar a próxima.`, { emoji: '🔒' });
  });
}
