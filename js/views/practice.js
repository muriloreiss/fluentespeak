// Treinar: todos os treinos numa tela só, separados por habilidade (sem telas intermediárias),
// com uma busca que também acha outras partes do app (amigos, lembrete, backup...).
// A rota #/practice/<área> abre a mesma tela já rolada até a área.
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

// Cada treino: [destino ou act:ação, ícone, nome, descrição, palavras extras para a busca]
export function areas() {
  const cloud = cloudAIPossible(), pc = !cloud && aiPossible();
  return [
    { id: 'conversa', name: 'Conversar', ic: 'chat', c: 'c3', items: [
      cloud ? ['#/ai/talk', 'sparkles', 'Conversar com a IA', 'Fale ou escreva sobre qualquer assunto e receba correções', 'conversa chat inteligencia artificial falar'] : pc ? ['#/ai', 'sparkles', 'Conversar com a IA', 'Conversa livre com uma IA instalada no computador', 'conversa chat inteligencia artificial'] : null,
      ['#/talk', 'chat', 'Diálogos do dia a dia', 'Restaurante, viagem, entrevista: você escolhe o que responder', 'dialogo situacao conversa guiada']
    ] },
    { id: 'pronuncia', name: 'Pronunciar', ic: 'mic', c: 'c6', items: [
      ['act:speak', 'mic', 'Ler em voz alta', 'Fale frases e receba uma nota da sua pronúncia', 'pronuncia falar microfone voz nota'],
      ['#/pron/shadow', 'repeat', 'Ouvir e repetir', 'Escute uma frase e repita imitando o áudio', 'repeticao imitar sotaque shadowing'],
      ['#/pron', 'wave', 'Sons difíceis', 'TH, R, vogais e outros sons que brasileiro erra', 'pronuncia som th r vogal'],
      ['#/pron/diary', 'calendar', 'Gravar minha voz', 'Grave 1 minuto por dia e ouça sua evolução', 'diario gravacao audio evolucao']
    ] },
    { id: 'escuta', name: 'Ouvir', ic: 'headphones', c: 'c5', items: [
      ['#/listen', 'headphones', 'Ouvir e entender', 'Áudios do seu nível com perguntas e ditado', 'escuta listening compreensao ditado audio'],
      cloud ? ['#/ai/audio', 'sparkles', 'Áudios novos com IA', 'Áudios do seu nível sobre o assunto que você quiser', 'escuta inteligencia artificial'] : null,
      ['#/yt', 'youtube', 'Músicas e vídeos', 'Aprenda com músicas e vídeos do YouTube', 'youtube musica video letra'],
      ['#/free', 'ear', 'Ouvir sem olhar', 'Como um podcast: ouça e responda sem olhar a tela', 'maos livres podcast caminhada onibus academia']
    ] },
    { id: 'leitura', name: 'Ler', ic: 'book', c: 'c1', items: [
      ['#/read', 'book', 'Textos para ler', 'Textos do seu nível; toque numa palavra para traduzir', 'leitura reading historia texto'],
      cloud ? ['#/ai/text', 'sparkles', 'Textos novos com IA', 'Textos do seu nível sobre o assunto que você quiser', 'leitura inteligencia artificial'] : null
    ] },
    { id: 'escrita', name: 'Escrever', ic: 'pen', c: 'c4', items: [
      ['act:type', 'type', 'Traduzir digitando', 'Escreva em inglês frases que aparecem em português', 'traducao digitar escrita teclado'],
      ['#/write', 'pen', 'Escrever um texto', 'Escreva sobre um tema e compare com um modelo', 'redacao escrita writing'],
      cloud ? ['#/ai/fix', 'check', 'Corrigir meu texto', 'Cole um texto em inglês e veja o que melhorar', 'correcao gramatica revisar inteligencia artificial'] : null
    ] },
    { id: 'vocabulario', name: 'Palavras', ic: 'layers', c: 'c2', items: [
      ['act:review', 'refresh', 'Revisar palavras', 'Reforce as frases que você está esquecendo', 'revisao memoria vocabulario flashcard'],
      ['#/themes', 'sparkles', 'Palavras por tema', 'Música, séries, jogos, esportes e outros assuntos', 'vocabulario tema interesse'],
      ['#/games', 'gamepad', 'Jogos', 'Partidas rápidas com fases e estrelas', 'jogo brincar diversao']
    ] }
  ].map(a => ({ ...a, items: a.items.filter(Boolean) }));
}
export const areaOf = id => areas().find(a => a.id === id);
// Link "voltar" das telas de treino: volta para Treinar, já na área de onde o treino faz parte.
export const backTo = id => `<a class="back" href="#/practice/${id}">${icon('left', 'sm')} Treinar</a>`;

// Outros lugares do app que a busca também encontra.
const ELSEWHERE = [
  ['#/path', 'book', 'Lições', 'O curso completo, do básico ao avançado', 'licao aula curso modulo jornada nivel'],
  ['#/friends', 'users', 'Amigos e ranking', 'Adicione amigos e dispute a liga da semana', 'amigo ranking liga desafio duelo'],
  ['#/progress', 'chart', 'Meu progresso', 'Tempo de estudo, habilidades e previsão de fluência', 'progresso estatistica numeros'],
  ['#/progress/provas', 'grad', 'Provas de nível', 'Faça a prova e veja seu nível de inglês', 'prova exame teste nivel certificado'],
  ['#/progress/conquistas', 'trophy', 'Conquistas', 'Medalhas que você ganha estudando', 'conquista medalha trofeu'],
  ['#/settings', 'bell', 'Lembrete diário', 'Escolha o horário do aviso para estudar', 'lembrete aviso notificacao horario alarme configuracoes'],
  ['#/settings', 'target', 'Meta diária', 'Quantos minutos você quer estudar por dia', 'meta minutos configuracoes'],
  ['#/settings', 'vol', 'Som e voz', 'Velocidade da voz, sotaque e efeitos sonoros', 'som voz audio sotaque velocidade microfone configuracoes'],
  ['#/settings', 'moon', 'Tema escuro ou claro', 'Mude a aparência do app', 'tema escuro claro aparencia cor configuracoes'],
  ['#/settings/backup', 'download', 'Backup do progresso', 'Guarde ou passe seu progresso para outro aparelho', 'backup salvar restaurar copia configuracoes'],
  ['#/settings', 'user', 'Minha conta e foto', 'Nome, foto, entrar ou sair da conta', 'perfil conta foto nome login entrar sair configuracoes'],
  ['#/placement', 'compass', 'Teste de nivelamento', 'Descubra por onde começar as lições', 'nivelamento teste nivel']
];

const norm = t => String(t).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
const tile = ([to, ic, t, d, kw = ''], c, badge = '') => {
  const act = to.startsWith('act:');
  const attrs = act ? `button type="button" data-act="${to.slice(4)}"` : `a href="${to}"`;
  return `<${attrs} class="tr-tile" data-q="${esc(norm(`${t} ${d} ${kw}`))}"><span class="tr-ic ${c}">${icon(ic, 'sm')}</span><div class="grow"><b>${esc(t)}${badge ? ` <span class="tile-badge">${badge}</span>` : ''}</b><span class="tr-d">${esc(d)}</span></div></${act ? 'button' : 'a'}>`;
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
  el.innerHTML = `<div class="page-head"><h1>Treinar</h1><p>Escolha um treino. Tudo o que o app tem para praticar está aqui.</p></div>
    <label class="tr-search">${icon('search', 'sm')}<input type="search" id="tr-q" placeholder="Procurar (ex.: música, lembrete)" autocomplete="off" enterkeyhint="search" aria-label="Procurar no app"></label>
    <nav class="area-tabs" aria-label="Habilidades">${all.map(a => `<a href="#/practice/${a.id}" class="chip ${a === area ? 'on' : ''}" data-jump="${a.id}"${a === area ? ' aria-current="true"' : ''}>${icon(a.ic, 'sm')} ${a.name}</a>`).join('')}</nav>
    ${all.map(a => `<section class="tr-sec${a === area ? ' flash' : ''}" id="tr-${a.id}" data-area="${a.id}">
      <h2 class="tr-h"><span class="tr-ic ${a.c}">${icon(a.ic, 'sm')}</span>${a.name}</h2>
      <div class="tr-grid">${a.items.map(it => tile(it, a.c, it[0] === 'act:review' && due ? String(due) : '')).join('')}</div>
    </section>`).join('')}
    <section class="tr-sec tr-else" id="tr-else" hidden><h2 class="tr-h"><span class="tr-ic c7">${icon('compass', 'sm')}</span>Outros lugares do app</h2>
      <div class="tr-grid">${ELSEWHERE.map(it => tile(it, 'c7')).join('')}</div></section>
    <div class="empty" id="tr-none" hidden>Nada encontrado. Tente outra palavra, como “falar”, “ouvir” ou “jogo”.</div>
    <div id="foryou"></div>`;
  showProgress(el, s);

  // Abre já na área pedida (vindo do "voltar" de um treino).
  if (area) {
    const sec = el.querySelector('#tr-' + area.id);
    requestAnimationFrame(() => { if (sec && sec.scrollIntoView) sec.scrollIntoView({ block: 'start' }); });
    setTimeout(() => sec && sec.classList.remove('flash'), 1600);
  }

  // Busca: filtra os treinos e mostra também outros lugares do app.
  const q = el.querySelector('#tr-q');
  q.addEventListener('input', () => {
    const words = norm(q.value).split(/\s+/).filter(Boolean);
    const searching = words.length > 0;
    let shown = 0;
    for (const t of el.querySelectorAll('.tr-tile')) {
      const ok = !searching || words.every(w => t.dataset.q.includes(w));
      t.hidden = !ok;
    }
    for (const sec of el.querySelectorAll('.tr-sec')) {
      const vis = [...sec.querySelectorAll('.tr-tile')].filter(t => !t.hidden).length;
      sec.hidden = sec.id === 'tr-else' ? !(searching && vis) : !vis;
      if (!sec.hidden) shown += vis;
    }
    el.querySelector('.area-tabs').hidden = searching;
    el.querySelector('#tr-none').hidden = shown > 0;
    const fy = el.querySelector('#foryou'); if (fy) fy.hidden = searching;
  });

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
    if (k === 'speak') startDrill('speak', 'Ler em voz alta');
    if (k === 'type') startDrill('type', 'Traduzir digitando');
    if (k === 'pack') startPack(a.dataset.id);
  });
}
