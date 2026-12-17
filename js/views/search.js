// Buscar no app: acha qualquer função, lição, texto, diálogo, áudio, jogo, configuração ou palavra.
// Digita "restaurante", "passado", "ranking", "lembrete", "house"… e toca no resultado.
import { app } from '../state.js';
import { C, extra, loadDict, lessonStatus } from '../content.js';
import { esc } from '../core/util.js';
import { icon, glyph } from '../ui/icons.js';
import { say } from '../media/tts.js';
import { toast } from '../ui/dom.js';
import { GAMES } from '../games/list.js';
import { areas } from './practice.js';
import { startLesson, startPack } from './run.js';

const norm = t => String(t || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/\s+/g, ' ').trim();

// Telas e funções do app, com palavras que as pessoas costumam usar para procurar.
const PAGES = [
  ['#/home', 'home', 'Início', 'tela inicial estudo do dia metas'],
  ['#/path', 'book', 'Trilha de lições', 'licoes curso aprender modulos niveis a1 a2 b1 b2 c1 c2 aulas'],
  ['#/practice', 'layers', 'Praticar', 'treinos treinar exercicios habilidades'],
  ['#/play', 'gamepad', 'Jogar', 'jogos online partida ranqueada dupla 2v2 competir'],
  ['#/games', 'gamepad', 'Todos os jogos', 'jogos fases estrelas'],
  ['#/game/daily', 'calendar', 'Desafio do dia', 'desafio diario jogo do dia'],
  ['#/friends', 'users', 'Amigos', 'amigos ranking liga semana convidar adicionar pedidos social seguir'],
  ['#/social', 'chat', 'Novidades dos amigos', 'feed social mural atividades amigos'],
  ['#/me', 'user', 'Perfil', 'perfil eu minha conta foto'],
  ['#/progress', 'chart', 'Progresso', 'progresso estatisticas numeros evolucao calendario historico'],
  ['#/progress/conquistas', 'award', 'Conquistas', 'conquistas medalhas trofeus'],
  ['#/progress/metas', 'target', 'Histórico das metas', 'metas do dia historico protecoes escudos'],
  ['#/words', 'book', 'Minhas frases', 'frases aprendidas vocabulario palavras salvas'],
  ['#/exam', 'award', 'Prova de nível', 'prova exame teste nivel cefr'],
  ['#/placement', 'target', 'Teste de nivelamento', 'nivelamento comecar do meu nivel pular'],
  ['#/cert', 'award', 'Certificado', 'certificado diploma nivel'],
  ['#/themes', 'sparkles', 'Temas', 'temas pacotes assuntos interesses viagem trabalho'],
  ['#/settings', 'gear', 'Configurações', 'configuracoes ajustes opcoes'],
  ['#/legal/privacidade', 'shield', 'Privacidade', 'privacidade dados lgpd'],
  ['#/legal/termos', 'book', 'Termos de uso', 'termos regras']
];
const SETTINGS = [
  ['perfil', 'user', 'Nome e foto', 'nome foto perfil apelido'],
  ['conta', 'key', 'Conta e senha', 'conta senha email sair excluir login'],
  ['meta', 'target', 'Meta diária e interesses', 'meta diaria minutos interesses'],
  ['lembrete', 'bell', 'Lembrete diário', 'lembrete notificacao aviso horario alarme'],
  ['som', 'vol', 'Som e voz', 'som voz velocidade sotaque audio efeitos'],
  ['microfone', 'mic', 'Microfone', 'microfone fala reconhecimento de voz nao consigo falar'],
  ['acessibilidade', 'eye', 'Acessibilidade', 'acessibilidade texto grande letra contraste dislexia surdo nao consigo ouvir movimento animacao'],
  ['aparencia', 'sun', 'Tema claro ou escuro', 'tema escuro claro aparencia cores modo noturno'],
  ['backup', 'download', 'Backup do progresso', 'backup copia restaurar transferir outro aparelho'],
  ['instalar', 'phone', 'Instalar o app', 'instalar tela inicial celular atalho']
];

let idx = null;
async function buildIndex() {
  if (idx) return idx;
  const out = [];
  const add = (o) => { o.k = norm(o.t + ' ' + (o.kw || '') + ' ' + (o.sub || '')); out.push(o); };
  for (const [href, ic, t, kw] of PAGES) add({ g: 'Telas', href, ic, t, kw });
  for (const a of areas()) for (const [to, ic, t] of a.items) add({ g: 'Treinos', href: to.startsWith('act:') ? `#/practice/${a.id}` : to, ic, t, sub: a.name, kw: a.name });
  for (const g of GAMES) add({ g: 'Jogos', href: g.lv > 1 ? `#/games/${g.id}` : `#/game/${g.id}/1`, ic: g.ic, t: g.t, sub: g.d, kw: 'jogo' });
  for (const [id, ic, t, kw] of SETTINGS) add({ g: 'Configurações', href: `#/settings/${id}`, ic, t, kw });
  for (const l of Object.values(C.lessons)) add({ g: 'Lições', lesson: l.id, ic: 'book', t: l.title, sub: `${l.level} · ${C.mods[l.mod] ? C.mods[l.mod].title : ''}`, kw: (l.goal || '') + ' licao ' + l.level });
  const lists = [
    ['readings', 'Textos', 'book', x => `#/read/${x.id}`, x => x.topic || ''],
    ['dialogs', 'Diálogos', 'chat', x => `#/talk/${x.id}`, x => x.scene || ''],
    ['listening', 'Áudios', 'headphones', x => `#/listen/c/${x.id}`, x => x.ctx || ''],
    ['writing', 'Redações', 'pen', x => `#/write/${x.id}`, x => x.prompt || ''],
    ['pron', 'Pronúncia', 'wave', x => `#/pron/u/${x.id}`, x => x.desc || '']
  ];
  await Promise.all(lists.map(async ([name, g, ic, href, sub]) => {
    try { for (const x of await extra(name)) add({ g, href: href(x), ic: name === 'dialogs' || name === 'pron' ? null : ic, gl: name === 'dialogs' || name === 'pron' ? x.icon : null, glFb: ic, t: x.title, sub: (x.level ? x.level + ' · ' : '') + sub(x) }); } catch { /* sem internet: busca só no que já carregou */ }
  }));
  try { for (const p of await extra('packs')) add({ g: 'Temas', pack: p.id, gl: p.icon, glFb: 'sparkles', t: p.title, sub: p.level + ' · ' + p.items.length + ' frases', kw: 'tema pacote vocabulario ' + p.items.map(i => i.en + ' ' + i.pt).join(' ') }); } catch { /* ok */ }
  idx = out;
  return idx;
}

function score(o, q, words) {
  const t = norm(o.t);
  if (t === q) return 100;
  if (t.startsWith(q)) return 80;
  if (words.every(w => o.k.includes(w))) return t.includes(q) ? 60 : 40;
  return 0;
}

// Dicionário: inglês → português e português → inglês.
async function dictHits(q) {
  if (q.length < 2) return [];
  let dict;
  try { dict = await loadDict(); } catch { return []; }
  const hits = [], seen = new Set();
  const push = (en, pt, s) => { if (!seen.has(en) && hits.length < 40) { seen.add(en); hits.push({ en, pt, s }); } };
  if (dict[q]) push(q, dict[q], 100);
  for (const [en, pt] of Object.entries(dict)) {
    if (en.startsWith(q) && en !== q) push(en, pt, 70 - en.length);
  }
  for (const [en, pt] of Object.entries(dict)) {
    const p = norm(pt);
    if (p === q || p.split(/[,;/]\s*|\s+/).includes(q)) push(en, pt, p === q ? 90 : 60);
  }
  return hits.sort((a, b) => b.s - a.s).slice(0, 8);
}

const safeDecode = v => { try { return decodeURIComponent(v); } catch { return String(v || ''); } };
export async function render(el, [q0 = ''] = []) {
  el.innerHTML = `<div class="page-head"><h1>Buscar</h1><p>Ache qualquer coisa do app ou o significado de uma palavra.</p></div>
    <div class="sbox big-search">${icon('search')}<input class="input" id="sq" type="search" autocomplete="off" spellcheck="false" enterkeyhint="search" placeholder="Ex.: restaurante, ranking, lembrete, house" aria-label="Buscar no app" value="${esc(safeDecode(q0))}"></div>
    <div id="sres" class="sres" aria-live="polite"></div>`;
  const input = el.querySelector('#sq'), box = el.querySelector('#sres');
  const suggest = () => {
    box.innerHTML = `<div class="sec-title"><h2>Atalhos</h2></div><div class="chips s-sugg">${[
      ['#/path', 'book', 'Lições'], ['#/practice/conversa', 'chat', 'Conversar'], ['#/practice/escuta', 'headphones', 'Ouvir'],
      ['#/practice/pronuncia', 'mic', 'Falar'], ['#/play', 'gamepad', 'Jogos'], ['#/friends', 'users', 'Amigos'],
      ['#/words', 'book', 'Minhas frases'], ['#/progress', 'chart', 'Progresso'], ['#/settings/acessibilidade', 'eye', 'Acessibilidade']
    ].map(([h, ic, t]) => `<a class="chip" href="${h}">${icon(ic, 'sm')} ${t}</a>`).join('')}</div>
      <p class="small muted" style="margin-top:14px">Dica: digite uma palavra em inglês (“house”) ou em português (“casa”) para ver a tradução e ouvir a pronúncia.</p>`;
  };
  let tok = 0;
  const run = async () => {
    const my = ++tok;
    if (!el.isConnected) return;
    const q = norm(input.value);
    history.replaceState(null, '', '#/search' + (q ? '/' + encodeURIComponent(input.value.trim()) : ''));
    if (!q) return suggest();
    const words = q.split(' ').filter(Boolean);
    const [list, dh] = await Promise.all([buildIndex(), dictHits(q)]);
    if (my !== tok || !el.isConnected) return;
    const res = list.map(o => ({ o, sc: score(o, q, words) })).filter(x => x.sc > 0).sort((a, b) => b.sc - a.sc);
    const groups = {};
    for (const { o } of res) (groups[o.g] ||= []).push(o);
    const order = ['Telas', 'Treinos', 'Configurações', 'Jogos', 'Lições', 'Temas', 'Diálogos', 'Textos', 'Áudios', 'Redações', 'Pronúncia'];
    const s = app.s;
    const row = o => {
      const ic = o.gl ? glyph(o.gl, o.glFb) : icon(o.ic || 'right');
      const locked = o.lesson && C.lessons[o.lesson] && lessonStatus(s, C.lessons[o.lesson]) === 'locked';
      const inner = `<span class="fn-ic">${ic}</span><div class="grow"><b>${esc(o.t)}</b>${o.sub ? `<div class="tiny muted">${esc(o.sub)}</div>` : ''}</div>${locked ? icon('lock', 'sm') : icon('right', 'sm')}`;
      return o.lesson ? `<button type="button" class="li click" data-lesson="${esc(o.lesson)}">${inner}</button>` : o.pack ? `<button type="button" class="li click" data-pack="${esc(o.pack)}">${inner}</button>` : `<a class="li click" href="${esc(o.href)}">${inner}</a>`;
    };
    let html = '';
    if (dh.length) html += `<div class="sec-title"><h2>Dicionário</h2></div><div class="card tight s-dict">${dh.map(h => `<div class="row s-word"><button type="button" class="icon-btn" data-say="${esc(h.en)}" aria-label="Ouvir ${esc(h.en)}">${icon('vol', 'sm')}</button><div class="grow"><b lang="en">${esc(h.en)}</b><div class="small muted">${esc(h.pt)}</div></div></div>`).join('')}</div>`;
    for (const g of order) if (groups[g]) html += `<div class="sec-title"><h2>${g}</h2></div><div class="list">${groups[g].slice(0, g === 'Lições' ? 8 : 6).map(row).join('')}</div>`;
    box.innerHTML = html || `<div class="card center stack" style="align-items:center"><p class="muted">Nada encontrado para “${esc(input.value.trim())}”.</p><p class="small muted">Tente outra palavra, ou uma palavra em inglês para ver a tradução.</p></div>`;
  };
  let t = null;
  input.addEventListener('input', () => { clearTimeout(t); t = setTimeout(run, 160); });
  input.addEventListener('keydown', e => { if (e.key === 'Enter') { clearTimeout(t); run(); input.blur(); } });
  el.addEventListener('click', e => {
    const sb = e.target.closest('[data-say]');
    if (sb) { Promise.resolve(say(sb.dataset.say)).catch(() => {}); return; }
    const pb = e.target.closest('[data-pack]');
    if (pb) { startPack(pb.dataset.pack); return; }
    const lb = e.target.closest('[data-lesson]');
    if (lb) {
      const l = C.lessons[lb.dataset.lesson];
      if (!l) return;
      if (lessonStatus(app.s, l) === 'locked') { toast('Essa lição ainda está trancada: termine as anteriores na trilha (ou faça o teste de nivelamento para pular).', { ms: 5000 }); location.hash = '#/path'; return; }
      startLesson(l.id);
    }
  });
  if (input.value) run(); else suggest();
  if (!input.value) setTimeout(() => { try { input.focus({ preventScroll: true }); } catch { /* ok */ } }, 50);
}
