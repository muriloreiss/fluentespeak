// Praticar: todos os modos de treino, agrupados pela habilidade que desenvolvem.
import { app, today } from '../state.js';
import { dueList } from '../core/session.js';
import { icon } from '../ui/icons.js';
import { startReview, startDrill } from './run.js';
import { aiPossible } from '../media/ai.js';
import { cloudAIPossible } from '../media/cloudai.js';
import { SKILLS } from '../core/stats.js';

const T = (href, c, ic, t, d, act = '', badge = '') => `<${act ? 'button type="button"' : 'a'} class="tile" ${act ? `data-act="${act}"` : `href="${href}"`}><span class="t-ic ${c}">${icon(ic)}</span><b>${t}${badge ? ` <span class="tile-badge">${badge}</span>` : ''}</b><span>${d}</span></${act ? 'button' : 'a'}>`;
const group = (title, sub, tiles) => `<section class="pr-group"><div class="sec-title"><div><h2>${title}</h2><p class="tiny muted">${sub}</p></div></div><div class="grid2 md3">${tiles.filter(Boolean).join('')}</div></section>`;

// Sugestão: o modo que treina a habilidade com menos prática até agora.
const SUGGEST = {
  speak: ['speak', 'Leitura em voz alta', 'Sua fala é a habilidade menos treinada. Leia frases em voz alta e receba nota.'],
  listen: ['#/listen', 'Escuta', 'Sua escuta é a habilidade menos treinada. Faça um ditado ou uma compreensão.'],
  read: ['#/read', 'Leitura', 'Sua leitura é a habilidade menos treinada. Leia um texto com tradução ao toque.'],
  write: ['type', 'Tradução digitada', 'Sua escrita é a habilidade menos treinada. Traduza frases digitando.'],
  vocab: ['review', 'Revisão', 'Reforce seu vocabulário revisando as frases mais fracas.'],
  grammar: ['#/games', 'Jogos', 'Treine a gramática com partidas rápidas de identificação de erros.']
};
function suggestion(s) {
  const ranked = SKILLS.filter(k => SUGGEST[k.id]).map(k => ({ k, n: (s.stats.skills[k.id] || { n: 0 }).n })).sort((a, b) => a.n - b.n);
  return ranked.length ? SUGGEST[ranked[0].k.id] : null;
}

export function render(el) {
  const s = app.s;
  const due = dueList(s.cards, today()).length;
  const cloud = cloudAIPossible();
  const sug = Object.keys(s.cards).length >= 10 ? suggestion(s) : null;
  el.innerHTML = `<div class="page-head"><h1>Praticar</h1><p>Escolha o que treinar. Tudo conta XP e alimenta seu progresso.</p></div>
    ${sug ? `<${sug[0].startsWith('#') ? `a href="${sug[0]}"` : `button type="button" data-act="${sug[0]}"`} class="card click row suggest"><span class="mod-icon">${icon('target')}</span><div class="grow"><div class="tiny muted">Sugestão para agora</div><b>${sug[1]}</b><div class="small muted">${sug[2]}</div></div>${icon('right')}</${sug[0].startsWith('#') ? 'a' : 'button'}>` : ''}
    ${group('Conversação', 'Fale inglês em situações reais.', [
      cloud ? T('#/ai/talk', 'c3', 'sparkles', 'Conversa com IA', 'Fale sobre qualquer assunto e receba correções') : aiPossible() ? T('#/ai', 'c3', 'sparkles', 'IA no computador', 'Conversa livre com um modelo instalado no PC') : '',
      T('#/talk', 'c1', 'chat', 'Diálogos guiados', 'Restaurante, viagem, entrevista e outras situações'),
      T('#/free', 'c7', 'headphones', 'Mãos livres', 'Ouça e repita sem olhar para a tela')
    ])}
    ${group('Pronúncia', 'Fale com mais clareza e confiança.', [
      T('', 'c6', 'mic', 'Leitura em voz alta', 'Leia frases e receba uma nota de pronúncia', 'speak'),
      T('#/pron/shadow', 'c8', 'repeat', 'Repetição guiada', 'Ouça uma frase e repita imitando o áudio'),
      T('#/pron', 'c2', 'wave', 'Sons difíceis', 'TH, R, vogais e finais de palavra'),
      T('#/pron/diary', 'c3', 'calendar', 'Diário de fala', 'Grave 1 minuto por dia e compare sua evolução')
    ])}
    ${group('Escuta e leitura', 'Entenda inglês de verdade.', [
      T('#/listen', 'c5', 'headphones', 'Escuta', 'Ditado, compreensão e velocidade'),
      T('#/read', 'c3', 'book', 'Leitura', 'Textos com tradução ao toque'),
      cloud ? T('#/ai/text', 'c6', 'book', 'Textos com IA', 'Textos e áudios do seu nível, sobre o que quiser') : '',
      T('#/yt', 'c8', 'youtube', 'Música e vídeos', 'Estude com músicas e vídeos do YouTube')
    ])}
    ${group('Escrita', 'Monte frases e textos sem medo de errar.', [
      T('', 'c5', 'pen', 'Tradução digitada', 'Traduza frases do português para o inglês', 'type'),
      T('#/write', 'c4', 'pen', 'Redação', 'Escreva um texto curto e compare com o modelo'),
      cloud ? T('#/ai/fix', 'c2', 'check', 'Correção com IA', 'Cole seu texto e veja o que melhorar') : ''
    ])}
    ${group('Revisão e vocabulário', 'Guarde na memória o que você aprendeu.', [
      T('', 'c1', 'refresh', 'Revisão', due ? `${due} ${due === 1 ? 'frase esperando' : 'frases esperando'} por você` : 'Reforce as frases mais fracas', 'review', due ? String(due) : ''),
      T('#/themes', 'c6', 'sparkles', 'Vocabulário por tema', 'Música, séries, jogos, esportes e outros'),
      T('#/games', 'c4', 'gamepad', 'Jogos', 'Tradução rápida, pares, caça ao erro e mais')
    ])}`;
  el.addEventListener('click', e => {
    const a = e.target.closest('[data-act]');
    if (!a) return;
    if (a.dataset.act === 'review') startReview();
    if (a.dataset.act === 'speak') startDrill('speak', 'Leitura em voz alta');
    if (a.dataset.act === 'type') startDrill('type', 'Tradução digitada');
  });
}
