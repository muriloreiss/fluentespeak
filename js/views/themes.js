// Vocabulário por tema: pacotes de frases ligados aos interesses de cada pessoa.
import { backTo } from './practice.js';
import { app } from '../state.js';
import { extra, currentLevel } from '../content.js';
import { LEVELS } from '../core/stats.js';
import { esc } from '../core/util.js';
import { icon, glyph, noEmoji } from '../ui/icons.js';
import { bar } from '../ui/dom.js';
import { startPack } from './run.js';
import { INTERESTS } from './onboarding.js';

export const themeOf = p => p.id.split('-')[0];
// Pacotes essenciais para a fluência: aparecem para todo mundo, antes dos temas de interesse.
export const ESSENTIAL = ['smalltalk', 'natural', 'cognatos', 'phrasal', 'opiniao', 'saude', 'compras', 'idioms', 'nativo'];
// Pacote sugerido: do interesse da pessoa, no nível dela ou abaixo, ainda não concluído.
export function suggestPack(s, packs) {
  const lv = LEVELS.indexOf(currentLevel(s));
  const ok = p => LEVELS.indexOf(p.level) <= Math.max(1, lv) && p.items.some(i => !s.cards[i.id]);
  for (const k of s.profile.interests) { const p = packs.find(x => themeOf(x) === k && ok(x)); if (p) return p; }
  return null;
}

export async function render(el) {
  const s = app.s, packs = await extra('packs');
  const order = [...s.profile.interests, ...INTERESTS.map(i => i[0]).filter(k => !s.profile.interests.includes(k))];
  const groups = order.map(k => [k, packs.filter(p => themeOf(p) === k)]).filter(([, a]) => a.length);
  const ess = ESSENTIAL.flatMap(k => packs.filter(p => themeOf(p) === k));
  const packRow = p => {
    const n = p.items.filter(i => s.cards[i.id]).length;
    return `<button class="li click" type="button" data-pack="${esc(p.id)}"><span class="emo">${glyph(p.icon, 'sparkles')}</span><div class="grow"><b>${esc(p.title)} · ${p.level}</b><div class="sub">${n === p.items.length ? 'Concluído · toque para praticar' : `${n} de ${p.items.length} frases`}</div><div style="margin-top:6px">${bar(n / p.items.length, n === p.items.length ? 'ok thin' : 'thin')}</div></div>${icon('right')}</button>`;
  };
  el.innerHTML = `${backTo('vocabulario')}
    <div class="page-head"><h1>Palavras por tema</h1><p>Frases reais do assunto de que você gosta. Os seus interesses aparecem primeiro (dá para mudar em Configurações).</p></div>
    ${ess.length ? `<div class="sec-title"><h2>Essenciais para falar fluente</h2><span class="chip new">para todos</span></div><div class="list">${ess.map(packRow).join('')}</div>` : ''}
    ${groups.map(([k, ps]) => {
      const meta = INTERESTS.find(i => i[0] === k);
      return `<div class="sec-title"><h2>${meta ? esc(meta[2]) : esc(k)}</h2>${s.profile.interests.includes(k) ? '<span class="chip new">seu interesse</span>' : ''}</div>
      <div class="list">${ps.map(p => {
        const n = p.items.filter(i => s.cards[i.id]).length;
        return `<button class="li click" type="button" data-pack="${esc(p.id)}"><span class="emo">${glyph(p.icon, 'sparkles')}</span><div class="grow"><b>${esc(p.title)} · ${p.level}</b><div class="sub">${n === p.items.length ? 'Concluído · toque para praticar' : `${n} de ${p.items.length} frases`}</div><div style="margin-top:6px">${bar(n / p.items.length, n === p.items.length ? 'ok thin' : 'thin')}</div></div>${icon('right')}</button>`;
      }).join('')}</div>`;
    }).join('')}`;
  el.addEventListener('click', e => { const b = e.target.closest('[data-pack]'); if (b) startPack(b.dataset.pack); });
}
