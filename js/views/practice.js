// Praticar (aba Aprender): todos os treinos numa tela só, em prateleiras por habilidade.
// A rota #/practice/<área> abre a mesma tela já rolada até a área.
import { app, today } from '../state.js';
import { dueList } from '../core/session.js';
import { icon, glyph } from '../ui/icons.js';
import { esc } from '../core/util.js';
import { startReview, startDrill, startPack, startErrors, errorCount } from './run.js';
import { aiPossible } from '../media/ai.js';
import { cloudAIPossible } from '../media/cloudai.js';
import { extra } from '../content.js';
import { suggestPack } from './themes.js';
import { learnSeg } from '../ui/nav.js';

// Cada treino: [destino ou act:ação, ícone, nome curto, etiqueta (IA, Novo…)]
export function areas() {
  const cloud = cloudAIPossible(), pc = !cloud && aiPossible();
  return [
    { id: 'conversa', name: 'Conversar', ic: 'chat', c: 'c3', items: [
      cloud ? ['#/ai/talk', 'sparkles', 'Conversar com IA', 'IA'] : pc ? ['#/ai', 'sparkles', 'Conversar com IA', 'IA'] : null,
      ['#/talk', 'chat', 'Diálogos']
    ] },
    { id: 'pronuncia', name: 'Falar', ic: 'mic', c: 'c6', items: [
      ['act:speak', 'mic', 'Ler em voz alta'],
      ['#/pron/shadow', 'repeat', 'Repetir'],
      ['#/pron', 'wave', 'Sons difíceis'],
      ['#/pron/diary', 'calendar', 'Diário de voz']
    ] },
    { id: 'escuta', name: 'Ouvir', ic: 'headphones', c: 'c5', items: [
      ['#/listen', 'headphones', 'Áudios'],
      cloud ? ['#/ai/audio', 'sparkles', 'Áudios com IA', 'IA'] : null,
      ['#/yt', 'youtube', 'Músicas e vídeos'],
      ['#/free', 'ear', 'Modo podcast']
    ] },
    { id: 'leitura', name: 'Ler', ic: 'book', c: 'c1', items: [
      ['#/read', 'book', 'Textos'],
      cloud ? ['#/ai/text', 'sparkles', 'Textos com IA', 'IA'] : null
    ] },
    { id: 'escrita', name: 'Escrever', ic: 'pen', c: 'c4', items: [
      ['act:type', 'type', 'Traduzir'],
      ['#/write', 'pen', 'Redação'],
      cloud ? ['#/ai/fix', 'check', 'Corrigir texto', 'IA'] : null
    ] },
    { id: 'vocabulario', name: 'Palavras', ic: 'layers', c: 'c2', items: [
      ['act:review', 'refresh', 'Revisão'],
      ['act:errors', 'target', 'Meus erros'],
      ['#/themes', 'sparkles', 'Temas'],
      ['#/words', 'book', 'Minhas frases']
    ] }
  ].map(a => ({ ...a, items: a.items.filter(Boolean) }));
}export const areaOf = id => areas().find(a => a.id === id);
// Link "voltar" das telas de treino: volta para Treinar, já na área de onde o treino faz parte.
export const backTo = id => `<a class="back" href="#/practice/${id}">${icon('left', 'sm')} Praticar</a>`;

const tile = ([to, ic, t, tag = ''], c, badge = '') => {
  const act = to.startsWith('act:');
  const attrs = act ? `button type="button" data-act="${to.slice(4)}"` : `a href="${to}"`;
  return `<${attrs} class="tr-tile ${c}"><span class="tr-ic">${icon(ic)}</span>${tag ? `<span class="tr-tag">${tag}</span>` : ''}${badge ? `<span class="tile-badge">${badge}</span>` : ''}<div class="grow"><b>${esc(t)}</b></div></${act ? 'button' : 'a'}>`;
};
// Barrinha de progresso em cada treino que tem uma lista para completar ("8/66").
const PROG = { '#/read': ['readings', 'reads'], '#/listen': ['listening', 'listens'], '#/talk': ['dialogs', 'talks'], '#/write': ['writing', 'writes'], '#/pron': ['pron', 'pron'] };
function showProgress(el, s) {
  const put = (a, done, total) => {
    const g = a.querySelector('.grow');
    if (!g || !total || g.querySelector('.fn-prog')) return;
    g.insertAdjacentHTML('beforeend', `<span class="fn-prog" title="${done} de ${total}"><span class="fn-bar"><i style="width:${Math.round((done / total) * 100)}%"></i></span><small>${done}/${total}</small></span>`);
  };
  for (const a of el.querySelectorAll('.tr-sec a.tr-tile[href]')) {
    const href = a.getAttribute('href');
    const p = PROG[href];
    if (!p) continue;
    extra(p[0]).then(list => {
      const ids = new Set(list.map(x => x.id)), done = Object.keys(s.done[p[1]] || {}).filter(k => ids.has(k)).length;
      if (a.isConnected) put(a, done, list.length);
    }).catch(() => {});
  }
}

export function render(el, [id] = []) {
  const s = app.s, due = dueList(s.cards, today()).length, nErr = errorCount();
  const all = areas(), area = all.find(a => a.id === id);
  el.innerHTML = `${learnSeg('practice')}
    <nav class="area-tabs" aria-label="Habilidades">${all.map(a => `<a href="#/practice/${a.id}" class="chip ${a === area ? 'on' : ''}" data-jump="${a.id}"${a === area ? ' aria-current="true"' : ''}>${icon(a.ic, 'sm')} ${a.name}</a>`).join('')}</nav>
    ${all.map(a => `<section class="tr-sec${a === area ? ' flash' : ''}" id="tr-${a.id}" data-area="${a.id}">
      <h2 class="tr-h">${a.name}</h2>
      <div class="tr-grid">${a.items.map(it => tile(it, a.c, it[0] === 'act:review' && due ? String(due) : it[0] === 'act:errors' && nErr ? String(nErr) : '')).join('')}</div>
    </section>`).join('')}
    <div id="foryou"></div>`;
  showProgress(el, s);
  if (area) {
    const sec = el.querySelector('#tr-' + area.id);
    requestAnimationFrame(() => { if (sec && sec.scrollIntoView) sec.scrollIntoView({ block: 'start' }); });
    setTimeout(() => sec && sec.classList.remove('flash'), 1600);
  }
  if (s.profile.interests.length && Object.keys(s.cards).length >= 8) {
    extra('packs').then(packs => {
      const p = suggestPack(s, packs), box = el.querySelector('#foryou');
      if (!p || !box) return;
      const n = p.items.filter(i => s.cards[i.id]).length;
      box.innerHTML = `<div class="sec-title"><h2>Recomendado para você</h2></div>
        <button class="card click row" type="button" data-act="pack" data-id="${p.id}"><span class="mod-icon">${glyph(p.icon, 'sparkles')}</span><div class="grow"><div class="tiny muted">${p.level} · pelos seus interesses</div><b>${esc(p.title)}</b><div class="small muted">${n ? `${n} de ${p.items.length} frases aprendidas` : `${p.items.length} frases sobre o tema`}</div></div>${icon('right')}</button>`;
    }).catch(() => {});
  }
  el.addEventListener('click', e => {
    const j = e.target.closest('[data-jump]');
    if (j) {
      // Os atalhos só rolam a tela (sem mudar de rota e sem piscar).
      e.preventDefault();
      const sec = el.querySelector('#tr-' + j.dataset.jump);
      if (sec) sec.scrollIntoView({ behavior: 'smooth', block: 'start' });
      for (const c of el.querySelectorAll('.area-tabs .chip')) { c.classList.toggle('on', c === j); if (c === j) c.setAttribute('aria-current', 'true'); else c.removeAttribute('aria-current'); }
      history.replaceState(null, '', '#/practice/' + j.dataset.jump);
      return;
    }
    const a = e.target.closest('[data-act]');
    if (!a) return;
    const k = a.dataset.act;
    if (k === 'review') startReview();
    if (k === 'errors') startErrors();
    if (k === 'speak') startDrill('speak', 'Ler em voz alta');
    if (k === 'type') startDrill('type', 'Traduzir digitando');
    if (k === 'pack') startPack(a.dataset.id);
  });
}
