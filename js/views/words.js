// Minhas frases: cada frase aprendida, onde foi aprendida, o áudio e a força na memória.
// Dá para buscar, filtrar (para revisar / fracas) e revisar na hora.
import { app, today } from '../state.js';
import { C, ensureItems, extra } from '../content.js';
import { cardR } from '../core/fsrs.js';
import { esc, nf } from '../core/util.js';
import { icon } from '../ui/icons.js';
import { say } from '../media/tts.js';
import { startReview } from './run.js';

const norm = t => String(t || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
const KIND = { rd: ['readings', 'Leitura', 'book', '#/read/'], ls: ['listening', 'Escuta', 'headphones', '#/listen/c/'], dl: ['dialogs', 'Diálogo', 'chat', '#/talk/'], pk: ['packs', 'Tema', 'sparkles', ''] };

// Onde a frase foi aprendida: { key, title, sub, ic, href }
function sourceOf(id, it) {
  if (it && it.lesson && C.lessons[it.lesson]) {
    const l = C.lessons[it.lesson], m = C.mods[l.mod];
    return { key: 'l:' + l.id, title: l.title, sub: `${l.level} · ${m ? m.title : ''} · Lição ${l.idx + 1}`, ic: 'book', href: '#/path', order: C.modList.indexOf(m) * 100 + l.idx };
  }
  const k = /^(\w+):(.+)$/.exec(id);
  if (k && KIND[k[1]]) {
    const [name, label, ic, base] = KIND[k[1]], list = C.extra[name] || [], x = list.find(e => k[2].startsWith(e.id + '.'));
    return { key: k[1] + ':' + (x ? x.id : ''), title: x ? x.title : label, sub: `${label}${x && x.level ? ' · ' + x.level : ''}`, ic, href: x && base ? base + x.id : '#/practice', order: 1e6 };
  }
  if (id.startsWith('sv:')) return { key: 'sv', title: 'Palavras salvas', sub: 'Tocando numa palavra', ic: 'save', href: '#/words', order: 1.9e6 };
  if (id.startsWith('yt:')) {
    const p = (app.s.yt || []).find(v => id.startsWith('yt:' + v.id + '.'));
    return { key: 'yt:' + (p ? p.id : ''), title: p ? p.title : 'Música ou vídeo', sub: 'YouTube', ic: 'youtube', href: '#/yt', order: 2e6 };
  }
  return { key: 'outros', title: 'Outras atividades', sub: '', ic: 'layers', href: '#/practice', order: 3e6 };
}
const strength = r => (r >= 0.9 ? ['forte', 'ok'] : r >= 0.75 ? ['média', 'mid'] : ['fraca', 'weak']);

export async function render(el, [filter] = []) {
  const s = app.s, d = today(), ids = Object.keys(s.cards);
  el.innerHTML = `<a class="back" href="#/progress">${icon('left', 'sm')} Meu progresso</a>
    <div class="page-head"><h1>Minhas frases</h1><p>Carregando…</p></div>`;
  if (!ids.length) {
    el.querySelector('.page-head p').textContent = 'Você ainda não aprendeu nenhuma frase.';
    el.insertAdjacentHTML('beforeend', `<div class="empty-state card stack" style="align-items:center;text-align:center"><div class="big-ic">${icon('book')}</div><b>As frases aparecem aqui assim que você faz uma lição.</b><a class="btn primary" href="#/path">Ir para as Lições</a></div>`);
    return;
  }
  await ensureItems(ids).catch(() => {});
  await Promise.all(['readings', 'listening', 'dialogs', 'packs'].filter(n => ids.some(i => i.startsWith(Object.keys(KIND).find(k => KIND[k][0] === n) + ':'))).map(n => extra(n).catch(() => null)));
  if (!el.isConnected) return;
  const rows = ids.map(id => {
    const it = C.items[id], c = s.cards[id], r = cardR(c, d);
    return { id, it, c, r, due: c[0] <= d && c[5] !== d, src: sourceOf(id, it) };
  }).filter(x => x.it);
  const nDue = rows.filter(x => x.due).length, nWeak = rows.filter(x => x.r < 0.75).length;
  const groups = new Map();
  for (const x of rows) { if (!groups.has(x.src.key)) groups.set(x.src.key, { src: x.src, list: [] }); groups.get(x.src.key).list.push(x); }
  const sorted = [...groups.values()].sort((a, b) => a.src.order - b.src.order);
  el.innerHTML = `<a class="back" href="#/progress">${icon('left', 'sm')} Meu progresso</a>
    <div class="page-head"><h1>Minhas frases</h1><p>${nf(rows.length)} frases aprendidas em ${sorted.length} ${sorted.length === 1 ? 'lugar' : 'lugares'}. Toque numa frase para ouvir.</p></div>
    <div class="wd-sum">
      <button type="button" class="wd-f on" data-f="all"><b>${nf(rows.length)}</b><small>todas</small></button>
      <button type="button" class="wd-f" data-f="due"><b>${nf(nDue)}</b><small>para revisar</small></button>
      <button type="button" class="wd-f" data-f="weak"><b>${nf(nWeak)}</b><small>fracas na memória</small></button>
    </div>
    <label class="tr-search">${icon('search', 'sm')}<input type="search" id="wd-q" placeholder="Procurar em inglês ou português" autocomplete="off" aria-label="Procurar frase"></label>
    ${nDue ? `<button class="btn primary block" type="button" data-rev style="margin-bottom:6px">${icon('refresh', 'sm')} Revisar ${nf(nDue)} ${nDue === 1 ? 'frase' : 'frases'} agora</button>` : ''}
    <div id="wd-list">${sorted.map(g => `<section class="wd-g">
      <a class="wd-gh" href="${g.src.href}"><span class="fn-ic">${icon(g.src.ic, 'sm')}</span><span class="grow"><b>${esc(g.src.title)}</b><small>${esc(g.src.sub)}${g.src.sub ? ' · ' : ''}${g.list.length} ${g.list.length === 1 ? 'frase' : 'frases'}</small></span>${icon('right', 'sm')}</a>
      ${g.list.map(x => { const [w, cls] = strength(x.r); return `<button type="button" class="wd-row" data-say="${esc(x.id)}" data-due="${x.due ? 1 : 0}" data-weak="${x.r < 0.75 ? 1 : 0}" data-q="${esc(norm(x.it.en + ' ' + x.it.pt))}">
        <span class="wd-play">${icon('vol', 'sm')}</span><span class="grow"><b>${esc(x.it.en)}</b><span>${esc(x.it.pt)}</span></span>
        <span class="wd-st ${cls}" title="Força na memória: ${w}"><i style="width:${Math.round(Math.max(.08, x.r) * 100)}%"></i><small>${w}</small></span></button>`; }).join('')}
    </section>`).join('')}</div>
    <div class="empty" id="wd-none" hidden>Nenhuma frase encontrada.</div>`;

  let f = ['due', 'weak'].includes(filter) ? filter : 'all';
  const apply = () => {
    const q = norm(el.querySelector('#wd-q').value).split(/\s+/).filter(Boolean);
    let shown = 0;
    for (const r of el.querySelectorAll('.wd-row')) {
      const ok = (f === 'all' || r.dataset[f] === '1') && q.every(w => r.dataset.q.includes(w));
      r.hidden = !ok; if (ok) shown++;
    }
    for (const g of el.querySelectorAll('.wd-g')) g.hidden = !g.querySelector('.wd-row:not([hidden])');
    el.querySelector('#wd-none').hidden = shown > 0;
    for (const b of el.querySelectorAll('.wd-f')) b.classList.toggle('on', b.dataset.f === f);
  };
  apply();
  el.querySelector('#wd-q').addEventListener('input', apply);
  el.addEventListener('click', e => {
    const fb = e.target.closest('[data-f]');
    if (fb) { f = fb.dataset.f; apply(); return; }
    if (e.target.closest('[data-rev]')) { startReview(); return; }
    const row = e.target.closest('[data-say]');
    if (row) {
      const it = C.items[row.dataset.say];
      if (!it) return;
      for (const r of el.querySelectorAll('.wd-row.playing')) r.classList.remove('playing');
      row.classList.add('playing');
      Promise.resolve(say(it.en, { id: it.id })).catch(() => {}).finally(() => row.classList.remove('playing'));
    }
  });
}
