// Progresso de cada área (Leitura, Escuta, Diálogos, Redação): quanto já foi feito, estrelas de cada
// item, abas por nível (abre no nível da pessoa) e o próximo item recomendado.
import { LEVELS } from '../core/stats.js';
import { esc } from '../core/util.js';
import { icon } from './icons.js';

export const starsHtml = (n, cls = 'sm') => `<span class="stars3 ${cls}" aria-label="${n} ${n === 1 ? 'estrela' : 'estrelas'}">${[1, 2, 3].map(i => `<i class="${i <= n ? 'on' : ''}">${icon('star')}</i>`).join('')}</span>`;
// Estrelas por acertos: tudo certo = 3; 60% ou mais = 2; o resto = 1 (fez, mas pode melhorar).
export const starsByScore = (score, total) => (!total ? 3 : score >= total ? 3 : score / total >= 0.6 ? 2 : 1);

// Próximo recomendado: o primeiro ainda não feito no nível da pessoa; depois os níveis acima; depois os abaixo.
export function nextItem(items, cur) {
  const ci = Math.max(0, LEVELS.indexOf(cur));
  const order = [...LEVELS.slice(ci), ...LEVELS.slice(0, ci).reverse()];
  for (const L of order) { const it = items.find(i => i.level === L && !i.stars); if (it) return it; }
  return null;
}

// items: [{ id, level, title, sub (html já escapado), ic (html), href, stars (0 = não feito; 1 a 3) }]
// flat: sem abas de nível (lista tudo de uma vez).
export function areaList(el, { head = '', items, cur, noun = ['item', 'itens'], flat = false }) {
  if (flat) items = items.map(i => ({ ...i, level: i.level || 'A1' }));
  const levels = LEVELS.filter(L => items.some(i => i.level === L));
  let lv = levels.includes(cur) ? cur : levels[0];
  const doneN = items.filter(i => i.stars > 0).length, pct = items.length ? Math.round((doneN / items.length) * 100) : 0;
  const stars = items.reduce((t, i) => t + (i.stars || 0), 0);
  const next = nextItem(items, cur);
  el.insertAdjacentHTML('beforeend', `${head}
    <div class="ap">
      <div class="ap-top">
        <div><small>Seu progresso</small><b>${doneN} de ${items.length} ${items.length === 1 ? noun[0] : noun[1]}</b></div>
        <span class="ap-st">${icon('star', 'sm')} ${stars}<small>/${items.length * 3}</small></span>
      </div>
      <div class="ap-bar" role="progressbar" aria-valuenow="${pct}" aria-valuemin="0" aria-valuemax="100"><i style="width:${pct}%"></i></div>
      ${next
        ? `<a class="ap-next" href="${next.href}"><span class="ap-nic">${icon('play', 'sm')}</span><span class="grow"><small>${doneN ? 'Próximo recomendado' : 'Comece por aqui'}</small><b>${esc(next.title)}</b></span>${flat ? '' : `<span class="chip">${next.level}</span>`}</a>`
        : `<p class="ap-all">${icon('trophy', 'sm')} Você concluiu tudo! Refaça os que têm menos estrelas para melhorar.</p>`}
    </div>
    <div class="ap-tabs" role="tablist" aria-label="Níveis"${flat ? ' hidden' : ''}>${levels.map(L => {
      const its = items.filter(i => i.level === L), d = its.filter(i => i.stars).length;
      return `<button type="button" role="tab" class="ap-tab${d === its.length ? ' full' : ''}" data-lv="${L}"><b>${L}</b><small>${d}/${its.length}</small>${L === cur ? '<i class="ap-me" aria-label="seu nível"></i>' : ''}</button>`;
    }).join('')}</div>
    <div class="list ap-list"></div>`);
  const draw = () => {
    el.querySelectorAll('.ap-tab').forEach(b => { const on = b.dataset.lv === lv; b.classList.toggle('on', on); b.setAttribute('aria-selected', String(on)); });
    el.querySelector('.ap-list').innerHTML = items.filter(i => i.level === lv).map((i, k) => `<a class="li click ap-row${i.stars ? ' is-done' : ''}" href="${i.href}" style="--i:${k}">
      <span class="emo">${i.ic}</span><div class="grow"><b>${esc(i.title)}</b><div class="sub">${i.sub}</div></div>
      ${i.stars ? starsHtml(i.stars) : icon('right')}</a>`).join('');
  };
  el.querySelector('.ap-tabs').addEventListener('click', e => { const b = e.target.closest('[data-lv]'); if (b) { lv = b.dataset.lv; draw(); } });
  draw();
}
