// Partida de um jogo em tela cheia: #/game/<jogo>/<fase> ou #/game/daily (desafio do dia).
import { app } from '../state.js';
import { gameOf, unlocked, daily } from '../games/list.js';
import { mount } from '../games/engine.js';
import { report } from '../app.js';

export const meta = { full: true };

export async function render(el, [id, nn]) {
  const s = app.s;
  let g, n, isDaily = false;
  if (id === 'daily') { const dy = daily(s, app.today); g = dy.g; n = dy.n; isDaily = true; }
  else {
    g = gameOf(id);
    // Não dá para pular fases: no máximo a primeira ainda sem estrela.
    if (g) n = Math.max(1, Math.min(unlocked(s, g.id), parseInt(nn, 10) || 1));
  }
  if (!g) { location.replace('#/games'); return; }
  const x = mount(el, g, n, { isDaily });
  try {
    const mod = await import(`../games/${g.id}.js`);
    Promise.resolve(mod.default(x)).catch(e => { report(e); if (x.alive) x.empty('Não foi possível abrir este jogo agora. Tente de novo.'); });
  } catch (e) { report(e); x.empty('Não foi possível abrir este jogo agora. Tente de novo.'); }
  return () => x.cleanup(true);
}
