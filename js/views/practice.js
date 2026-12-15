// Praticar: seis áreas, cada uma para uma habilidade só (conversação, pronúncia, escuta, leitura,
// escrita e vocabulário). A tela inicial mostra as áreas; cada área mostra só os treinos dela.
import { app, today } from '../state.js';
import { dueList } from '../core/session.js';
import { icon, glyph } from '../ui/icons.js';
import { esc } from '../core/util.js';
import { startReview, startDrill, startPack } from './run.js';
import { aiPossible } from '../media/ai.js';
import { cloudAIPossible } from '../media/cloudai.js';
import { extra } from '../content.js';
import { suggestPack } from './themes.js';
import { allStars, maxStars } from '../games/list.js';

// Cada treino: [destino ou act:ação, ícone, nome, descrição]
export function areas() {
  const cloud = cloudAIPossible(), pc = !cloud && aiPossible();
  return [
    { id: 'conversa', name: 'Conversação', ic: 'chat', c: 'c3', d: 'Converse em inglês sobre situações reais.', items: [
      cloud ? ['#/ai/talk', 'sparkles', 'Conversa com IA', 'Fale ou escreva com a IA sobre qualquer assunto e receba correções na hora'] : pc ? ['#/ai', 'sparkles', 'IA no computador', 'Conversa livre com um modelo instalado no PC'] : null,
      ['#/talk', 'chat', 'Diálogos guiados', 'Restaurante, viagem, entrevista e outras situações, passo a passo']
    ] },
    { id: 'pronuncia', name: 'Pronúncia', ic: 'mic', c: 'c6', d: 'Fale com mais clareza e confiança.', items: [
      ['act:speak', 'mic', 'Leitura em voz alta', 'Leia frases em voz alta e receba uma nota de pronúncia'],
      ['#/pron/shadow', 'repeat', 'Repetição guiada', 'Ouça uma frase e repita imitando o áudio'],
      ['#/pron', 'wave', 'Sons difíceis', 'TH, R, vogais e finais de palavra'],
      ['#/pron/diary', 'calendar', 'Diário de fala', 'Grave 1 minuto por dia e compare sua evolução']
    ] },
    { id: 'escuta', name: 'Escuta', ic: 'headphones', c: 'c5', d: 'Entenda o inglês falado de verdade.', items: [
      ['#/listen', 'headphones', 'Treinos de escuta', 'Ditado, compreensão e velocidade da fala'],
      cloud ? ['#/ai/audio', 'sparkles', 'Áudios com IA', 'Áudios novos do seu nível, sobre o assunto que você quiser'] : null,
      ['#/yt', 'youtube', 'Música e vídeos', 'Estude com músicas e vídeos do YouTube'],
      ['#/free', 'repeat', 'Mãos livres', 'Ouça e repita sem olhar para a tela']
    ] },
    { id: 'leitura', name: 'Leitura', ic: 'book', c: 'c1', d: 'Leia textos e aprenda palavras no contexto.', items: [
      ['#/read', 'book', 'Textos para ler', 'Textos do seu nível com tradução ao toque'],
      cloud ? ['#/ai/text', 'sparkles', 'Textos com IA', 'Textos novos do seu nível, sobre o assunto que você quiser'] : null
    ] },
    { id: 'escrita', name: 'Escrita', ic: 'pen', c: 'c4', d: 'Monte frases e textos sem medo de errar.', items: [
      ['act:type', 'type', 'Tradução digitada', 'Traduza frases do português para o inglês'],
      ['#/write', 'pen', 'Redação', 'Escreva um texto curto e compare com o modelo'],
      cloud ? ['#/ai/fix', 'check', 'Correção com IA', 'Cole seu texto em inglês e veja o que melhorar'] : null
    ] },
    { id: 'vocabulario', name: 'Vocabulário', ic: 'layers', c: 'c2', d: 'Guarde na memória as palavras e frases.', items: [
      ['act:review', 'refresh', 'Revisão', 'Reforce as frases que você está esquecendo'],
      ['#/themes', 'sparkles', 'Vocabulário por tema', 'Música, séries, jogos, esportes e outros'],
      ['#/games', 'gamepad', 'Jogos', 'Tradução rápida, pares, caça ao erro e mais']
    ] }
  ].map(a => ({ ...a, items: a.items.filter(Boolean) }));
}
export const areaOf = id => areas().find(a => a.id === id);
// Link "voltar" das telas de treino: volta para a área de onde o treino faz parte.
export const backTo = id => { const a = areaOf(id); return `<a class="back" href="#/practice/${id}">${icon('left', 'sm')} ${a ? a.name : 'Praticar'}</a>`; };

const row = ([to, ic, t, d], badge = '') => {
  const act = to.startsWith('act:');
  return `<${act ? `button type="button" data-act="${to.slice(4)}"` : `a href="${to}"`} class="li click fn"><span class="fn-ic">${icon(ic, 'sm')}</span><div class="grow"><b>${esc(t)}${badge ? ` <span class="tile-badge">${badge}</span>` : ''}</b><div class="sub">${esc(d)}</div></div>${icon('right', 'sm')}</${act ? 'button' : 'a'}>`;
};

// Barrinha de progresso em cada treino que tem uma lista para completar ("8/66").
const PROG = { '#/read': ['readings', 'reads'], '#/listen': ['listening', 'listens'], '#/talk': ['dialogs', 'talks'], '#/write': ['writing', 'writes'], '#/pron': ['pron', 'pron'] };
function showProgress(el, s) {
  const put = (a, done, total) => {
    const g = a.querySelector('.grow');
    if (!g || !total || g.querySelector('.fn-prog')) return;
    g.insertAdjacentHTML('beforeend', `<span class="fn-prog" title="${done} de ${total}"><span class="fn-bar"><i style="width:${Math.round((done / total) * 100)}%"></i></span><small>${done}/${total}</small></span>`);
  };
  for (const a of el.querySelectorAll('.area-list a[href]')) {
    const href = a.getAttribute('href');
    if (href === '#/games') { put(a, allStars(s), maxStars()); continue; }
    const p = PROG[href];
    if (!p) continue;
    extra(p[0]).then(list => {
      const ids = new Set(list.map(x => x.id)), done = Object.keys(s.done[p[1]] || {}).filter(k => ids.has(k)).length;
      if (a.isConnected) put(a, done, list.length);
    }).catch(() => {});
  }
}

export function render(el, [id] = []) {
  const s = app.s, due = dueList(s.cards, today()).length;
  const all = areas(), area = all.find(a => a.id === id);
  if (!area) {
    el.innerHTML = `<div class="page-head"><h1>Praticar</h1><p>Escolha a habilidade que você quer treinar.</p></div>
      <div class="area-grid">${all.map(a => `<a class="area-card" href="#/practice/${a.id}"><span class="t-ic ${a.c}">${icon(a.ic)}</span><div class="grow"><b>${a.name}</b><span>${a.d}</span><span class="tiny muted">${a.items.length} ${a.items.length === 1 ? 'treino' : 'treinos'}${a.id === 'vocabulario' && due ? ` · ${due} ${due === 1 ? 'frase para revisar' : 'frases para revisar'}` : ''}</span></div>${icon('right', 'sm')}</a>`).join('')}</div>`;
    return;
  }
  el.innerHTML = `<a class="back" href="#/practice">${icon('left', 'sm')} Praticar</a>
    <div class="page-head"><div class="row" style="gap:12px"><span class="t-ic ${area.c}">${icon(area.ic)}</span><div><h1>${area.name}</h1><p>${area.d}</p></div></div></div>
    <nav class="area-tabs" aria-label="Áreas de prática">${all.map(a => `<a href="#/practice/${a.id}" class="chip ${a === area ? 'on' : ''}"${a === area ? ' aria-current="page"' : ''}>${a.name}</a>`).join('')}</nav>
    <div class="list area-list">${area.items.map(it => row(it, it[0] === 'act:review' && due ? String(due) : '')).join('')}</div>
    <div id="foryou"></div>`;
  const cur = el.querySelector('.area-tabs .on');
  if (cur && cur.scrollIntoView) cur.scrollIntoView({ block: 'nearest', inline: 'center' });
  showProgress(el, s);
  if (area.id === 'vocabulario' && s.profile.interests.length && Object.keys(s.cards).length >= 8) {
    extra('packs').then(packs => {
      const p = suggestPack(s, packs), box = el.querySelector('#foryou');
      if (!p || !box) return;
      const n = p.items.filter(i => s.cards[i.id]).length;
      box.innerHTML = `<div class="sec-title"><h2>Recomendado para você</h2></div>
        <button class="card click row" type="button" data-act="pack" data-id="${p.id}"><span class="mod-icon">${glyph(p.icon, 'sparkles')}</span><div class="grow"><div class="tiny muted">${p.level} · pelos seus interesses</div><b>${esc(p.title)}</b><div class="small muted">${n ? `${n} de ${p.items.length} frases aprendidas` : `${p.items.length} frases sobre o tema`}</div></div>${icon('right')}</button>`;
    }).catch(() => {});
  }
  el.addEventListener('click', e => {
    const a = e.target.closest('[data-act]');
    if (!a) return;
    const k = a.dataset.act;
    if (k === 'review') startReview();
    if (k === 'speak') startDrill('speak', 'Leitura em voz alta');
    if (k === 'type') startDrill('type', 'Tradução digitada');
    if (k === 'pack') startPack(a.dataset.id);
  });
}
