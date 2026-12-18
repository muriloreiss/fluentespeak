// Dificuldade do robô escolhida pela pessoa (contra robô e amigos x robôs).
// Na fila da ranqueada não tem escolha: o robô é sempre o médio.
import { icon } from './icons.js';
import { BOT_LABEL, botLevel } from '../online/logic.js';

const KEY = 'fluente2027.botlv';
export const LEVELS = ['f', 'm', 'd'];
export const BOT_INFO = { f: 'Mais devagar e erra mais. Bom para começar.', m: 'Joga no ritmo de uma pessoa comum.', d: 'Rápido e quase não erra. Para quem quer desafio.' };
export const BOT_IC = { f: 'leaf', m: 'gauge', d: 'flame' };
export const lastLv = () => { try { return botLevel(localStorage.getItem(KEY)); } catch { return 'm'; } };
export const keepLv = d => { try { localStorage.setItem(KEY, botLevel(d)); } catch { /* ok */ } };

// Cartões grandes (cada um é um link ou botão com data-lv).
export const lvCards = (cur, href = null) => `<div class="pl-lv">${LEVELS.map(d => {
  const inner = `<span class="pl-lvi">${icon(BOT_IC[d])}</span><span class="grow"><b>${BOT_LABEL[d]}</b><small>${BOT_INFO[d]}</small></span>${icon('right', 'sm')}`;
  return href ? `<a class="pl-lvb lv-${d}${d === cur ? ' on' : ''}" href="${href(d)}" data-lv="${d}">${inner}</a>`
    : `<button type="button" class="pl-lvb lv-${d}${d === cur ? ' on' : ''}" data-lv="${d}">${inner}</button>`;
}).join('')}</div>`;

// Seletor compacto (salas com amigos).
export const lvSeg = cur => `<div class="seg pl-lvseg" role="group" aria-label="Dificuldade dos robôs">${LEVELS.map(d => `<button type="button" class="${d === cur ? 'on' : ''}" data-blv="${d}" aria-pressed="${d === cur}">${icon(BOT_IC[d], 'sm')} ${BOT_LABEL[d]}</button>`).join('')}</div>`;

// Janela para escolher (devolve 'f' | 'm' | 'd', ou '' se fechou).
export async function askLevel(modal) {
  const v = await modal({
    title: 'Dificuldade dos robôs', body: lvCards(lastLv()),
    actions: [{ label: 'Cancelar', kind: 'ghost', value: '' }],
    onMount: (w, close) => w.addEventListener('click', e => { const b = e.target.closest('[data-lv]'); if (b) close(b.dataset.lv); })
  });
  if (!v) return '';
  keepLv(v);
  return botLevel(v);
}
