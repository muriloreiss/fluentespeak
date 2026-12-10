// Praticar: todos os modos de treino.
import { app, today } from '../state.js';
import { dueList } from '../core/session.js';
import { icon, glyph, noEmoji } from '../ui/icons.js';
import { startReview, startDrill } from './run.js';
import { aiPossible } from '../media/ai.js';
import { cloudAIPossible } from '../media/cloudai.js';

const T = (href, c, ic, t, d, act = '') => `<${act ? 'button type="button"' : 'a'} class="tile" ${act ? `data-act="${act}"` : `href="${href}"`} style="text-decoration:none;color:inherit"><span class="t-ic ${c}">${icon(ic)}</span><b>${t}</b><span>${d}</span></${act ? 'button' : 'a'}>`;

export function render(el) {
  const due = dueList(app.s.cards, today()).length;
  el.innerHTML = `<div class="page-head"><h1>Praticar</h1><p>Escolha um modo. Tudo conta XP e alimenta seu progresso.</p></div>
    <div class="sec-title" style="margin-top:4px"><h2>Memória</h2></div>
    <div class="grid2 md3">
      ${T('', 'c1', 'refresh', 'Revisão livre', due ? `${due} frases esperando você` : 'Reforce as frases mais fracas', 'review')}
      ${T('', 'c5', 'pen', 'Treino de escrita', 'Traduza digitando', 'type')}
      ${T('#/games', 'c4', 'gamepad', 'Jogos', 'Tradução rápida, pares, identificação de erros e outros')}
      ${T('#/themes', 'c6', 'sparkles', 'Vocabulário por tema', 'Música, séries, jogos, esportes e outros')}
    </div>
    <div class="sec-title"><h2>Fala e pronúncia</h2></div>
    <div class="grid2 md3">
      ${T('', 'c6', 'mic', 'Treino de fala', 'Leia em voz alta e receba nota', 'speak')}
      ${T('#/pron', 'c2', 'wave', 'Sons difíceis', 'TH, R, vogais, finais de palavra e outros')}
      ${T('#/pron/shadow', 'c8', 'repeat', 'Repetição guiada', 'Ouça uma frase e repita imitando o áudio')}
      ${T('#/pron/diary', 'c3', 'calendar', 'Diário de fala', 'Grave 1 minuto de fala e acompanhe sua evolução')}
      ${T('#/talk', 'c1', 'chat', 'Conversas', 'Situações reais por voz')}
      ${T('#/free', 'c7', 'headphones', 'Mãos livres', 'Ouça e repita sem olhar a tela')}
      ${cloudAIPossible() ? T('#/ai', 'c3', 'sparkles', 'Conversa com IA', 'Fale livremente e receba correções') : aiPossible() ? T('#/ai', 'c3', 'sparkles', 'Parceiro IA', 'Conversação livre (opcional, no computador)') : ''}
    </div>
    <div class="sec-title"><h2>Escuta, leitura e escrita</h2></div>
    <div class="grid2 md3">
      ${T('#/listen', 'c5', 'headphones', 'Escuta', 'Ditado, compreensão e velocidade')}
      ${T('#/read', 'c3', 'book', 'Leitura', 'Textos com tradução ao toque')}
      ${T('#/write', 'c4', 'pen', 'Escrita', 'Escreva e compare com o modelo')}
      ${T('#/yt', 'c8', 'youtube', 'Música e vídeos', 'Estude com músicas e vídeos')}
      ${cloudAIPossible() ? T('#/ai', 'c6', 'book', 'Textos sob medida', 'A IA cria textos e áudios do seu nível') : ''}
    </div>`;
  el.addEventListener('click', e => {
    const a = e.target.closest('[data-act]');
    if (!a) return;
    if (a.dataset.act === 'review') startReview();
    if (a.dataset.act === 'speak') startDrill('speak', 'Treino de fala');
    if (a.dataset.act === 'type') startDrill('type', 'Treino de escrita');
  });
}
