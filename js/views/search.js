// Todas as funções: a lista completa do que o app faz, com busca. Cada item tem o mesmo nome da
// tela que abre, para nada ficar escondido (aberta pela lupa no topo, em qualquer tela).
import { icon } from '../ui/icons.js';
import { esc } from '../core/util.js';
import { startReview, startDrill, startSession } from './run.js';
import { cloudAIPossible } from '../media/cloudai.js';
import { aiPossible } from '../media/ai.js';

const fold = t => String(t).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');

export function functionList() {
  const cloud = cloudAIPossible();
  const E = (g, t, d, to, ic, k = '') => ({ g, t, d, to, ic, k });
  return [
    E('Estudar', 'Sessão do dia', 'Revisão e frases novas na medida da sua meta diária', 'act:session', 'zap', 'começar estudar hoje aula lição'),
    E('Estudar', 'Jornada', 'Todas as lições do A1 ao C2, em ordem', '#/path', 'compass', 'curso lições módulos trilha avaliação'),
    E('Estudar', 'Revisão', 'Reforce as frases que você está esquecendo', 'act:review', 'refresh', 'revisar memória frases'),
    E('Estudar', 'Prova de nível', 'Descubra seu nível de inglês (A1 a C2) e repita todo mês', '#/exam', 'grad', 'teste exame avaliação certificado'),
    cloud ? E('Conversação', 'Conversa com IA', 'Fale sobre qualquer assunto e receba correções na hora', '#/ai/talk', 'sparkles', 'inteligência artificial falar chat')
      : aiPossible() ? E('Conversação', 'IA no computador', 'Conversa livre com um modelo instalado no PC', '#/ai', 'sparkles', 'inteligência artificial falar') : null,
    E('Conversação', 'Diálogos guiados', 'Restaurante, viagem, entrevista e outras situações', '#/talk', 'chat', 'conversa situações falar'),
    E('Conversação', 'Mãos livres', 'Ouça e repita sem olhar para a tela', '#/free', 'headphones', 'áudio carro caminhada ouvir falar'),
    E('Pronúncia', 'Leitura em voz alta', 'Leia frases e receba uma nota de pronúncia', 'act:speak', 'mic', 'falar sotaque nota microfone'),
    E('Pronúncia', 'Repetição guiada', 'Ouça uma frase e repita imitando o áudio', '#/pron/shadow', 'repeat', 'shadowing imitar falar'),
    E('Pronúncia', 'Sons difíceis', 'TH, R, vogais e finais de palavra', '#/pron', 'wave', 'th r vogais sons pronunciar'),
    E('Pronúncia', 'Diário de fala', 'Grave 1 minuto por dia e compare sua evolução', '#/pron/diary', 'calendar', 'gravar gravação falar'),
    E('Escuta e leitura', 'Escuta', 'Ditado, compreensão e velocidade', '#/listen', 'headphones', 'ouvir listening ditado'),
    E('Escuta e leitura', 'Leitura', 'Textos com tradução ao toque', '#/read', 'book', 'ler textos reading'),
    cloud ? E('Escuta e leitura', 'Textos com IA', 'Textos e áudios do seu nível, sobre o que quiser', '#/ai/text', 'book', 'inteligência artificial ler ouvir') : null,
    E('Escuta e leitura', 'Música e vídeos', 'Estude com músicas e vídeos do YouTube', '#/yt', 'youtube', 'youtube clipe letra canção ouvir'),
    E('Escrita', 'Tradução digitada', 'Traduza frases do português para o inglês', 'act:type', 'type', 'digitar escrever traduzir'),
    E('Escrita', 'Redação', 'Escreva um texto curto e compare com o modelo', '#/write', 'pen', 'escrever texto'),
    cloud ? E('Escrita', 'Correção com IA', 'Cole seu texto e veja o que melhorar', '#/ai/fix', 'check', 'corrigir escrever inteligência artificial') : null,
    E('Vocabulário e jogos', 'Vocabulário por tema', 'Música, séries, jogos, esportes e outros', '#/themes', 'layers', 'palavras temas assuntos'),
    E('Vocabulário e jogos', 'Jogos', 'Tradução rápida, pares, caça ao erro e mais', '#/games', 'gamepad', 'minijogos jogar'),
    E('Progresso', 'Resumo do progresso', 'Tempo de estudo, habilidades e cronograma até a fluência', '#/progress', 'chart', 'estatísticas habilidades cronograma xp'),
    E('Progresso', 'Metas do dia e da semana', 'Metas de hoje, metas da semana com recompensa e o histórico', '#/progress/metas', 'target', 'metas batidas histórico recompensa desafios'),
    E('Progresso', 'Resultados das provas', 'Seu nível em cada prova de nível e a evolução', '#/progress/provas', 'trend', 'prova nível resultado'),
    E('Progresso', 'Conquistas', 'Medalhas que você desbloqueia estudando', '#/progress/conquistas', 'award', 'medalhas troféus'),
    E('Progresso', 'Ranking de amigos', 'Quem estuda mais na semana entre você e seus amigos', '#/friends', 'users', 'amigos competir convidar código'),
    E('Configurações', 'Perfil', 'Seu nome e sua foto', '#/settings/perfil', 'user', 'nome foto'),
    E('Configurações', 'Conta', 'E-mail, senha, sair ou excluir a conta', '#/settings/conta', 'key', 'login entrar sair senha excluir email nuvem sincronizar'),
    E('Configurações', 'Meta diária e interesses', 'Quantos minutos por dia e seus temas favoritos', '#/settings/meta', 'target', 'minutos interesses objetivo'),
    E('Configurações', 'Teste de nivelamento', 'Escolha por onde começar a Jornada', '#/placement', 'compass', 'refazer ponto de partida nível'),
    E('Configurações', 'Lembrete diário', 'Aviso no horário e alarme no calendário', '#/settings/lembrete', 'clock', 'notificação aviso horário alarme'),
    E('Configurações', 'Som e voz', 'Efeitos sonoros, velocidade da voz e sotaque', '#/settings/som', 'vol', 'áudio sotaque velocidade volume testar'),
    E('Configurações', 'Microfone', 'Exercícios de fala e reconhecimento de voz', '#/settings/microfone', 'mic', 'voz reconhecimento falar'),
    E('Configurações', 'Aparência', 'Tema claro, escuro ou automático', '#/settings/aparencia', 'sun', 'tema claro escuro noturno cores'),
    E('Configurações', 'Backup e transferência', 'Guarde uma cópia ou passe o progresso para outro aparelho', '#/settings/backup', 'download', 'cópia restaurar transferir'),
    E('Configurações', 'Instalar o app', 'Coloque o Fluente Speak na tela inicial', '#/settings/instalar', 'phone', 'baixar instalar atalho'),
    E('Configurações', 'Privacidade', 'Como seus dados são usados', '#/legal/privacidade', 'shield', 'dados lgpd'),
    E('Configurações', 'Termos de uso', 'Regras de uso do app', '#/legal/termos', 'book', 'regras')
  ].filter(Boolean);
}

export function render(el) {
  const all = functionList();
  el.innerHTML = `<div class="page-head"><h1>Todas as funções</h1><p>Tudo o que o app faz, em um só lugar. Toque para abrir ou digite o que você procura.</p></div>
    <div class="search-box">${icon('search', 'sm')}<input class="input" id="q" type="search" enterkeyhint="search" placeholder="Buscar: prova, amigos, backup…" autocomplete="off" aria-label="Buscar uma função"></div>
    <div id="res"></div>`;
  const res = el.querySelector('#res');
  const item = e => {
    const act = e.to.startsWith('act:');
    return `<${act ? `button type="button" data-act="${e.to.slice(4)}"` : `a href="${e.to}"`} class="li click fn"><span class="fn-ic">${icon(e.ic, 'sm')}</span><div class="grow"><b>${esc(e.t)}</b><div class="sub">${esc(e.d)}</div></div>${icon('right', 'sm')}</${act ? 'button' : 'a'}>`;
  };
  const draw = q => {
    const words = fold(q).split(/\s+/).filter(Boolean);
    if (!words.length) {
      res.innerHTML = [...new Set(all.map(e => e.g))].map(g => `<section class="fn-group"><div class="sec-title"><h2>${g}</h2></div><div class="list">${all.filter(e => e.g === g).map(item).join('')}</div></section>`).join('');
      return;
    }
    const hits = all.filter(e => { const hay = fold(`${e.t} ${e.d} ${e.k} ${e.g}`); return words.every(w => hay.includes(w)); });
    res.innerHTML = hits.length ? `<div class="list" style="margin-top:12px">${hits.map(item).join('')}</div>`
      : `<div class="card" style="margin-top:12px"><p class="small muted">Nada encontrado para “${esc(q)}”. Tente outra palavra, como “falar”, “ouvir” ou “nível”.</p></div>`;
  };
  draw('');
  const q = el.querySelector('#q');
  q.addEventListener('input', () => draw(q.value));
  if (matchMedia('(hover: hover) and (pointer: fine)').matches) setTimeout(() => q.focus(), 60);
  el.addEventListener('click', e => {
    const a = e.target.closest('[data-act]');
    if (!a) return;
    const k = a.dataset.act;
    if (k === 'session') startSession();
    if (k === 'review') startReview();
    if (k === 'speak') startDrill('speak', 'Leitura em voz alta');
    if (k === 'type') startDrill('type', 'Tradução digitada');
  });
}
