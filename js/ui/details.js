// Detalhes dos números do Progresso: cada número abre um painel explicando de onde ele vem
// e o que fazer em seguida.
import { app, today } from '../state.js';
import { C } from '../content.js';
import { SKILLS } from '../core/stats.js';
import { esc, nf, fmtDay, fmtDuration, sum } from '../core/util.js';
import { icon } from './icons.js';
import { modal, bar } from './dom.js';
import { openStreak, openLevel } from './panels.js';
import { fafa } from './fafa.js';
import { missionDef, STREAK_MIN_XP } from '../core/gamify.js';
import { go } from '../app.js';

// Para onde cada habilidade leva quando a pessoa quer treinar.
export const SKILL_GO = { speak: '#/practice/pronuncia', listen: '#/practice/escuta', read: '#/practice/leitura', write: '#/practice/escrita', vocab: '#/practice/vocabulario', grammar: '#/games/build' };

// Painel com links: tocar num link fecha o painel e navega.
function panel(title, body, actions = [{ label: 'Fechar', kind: 'ghost', value: true }]) {
  return modal({ title, body: `<div class="det">${body}</div>`, actions, onMount: (w, close) => {
    w.addEventListener('click', e => { const a = e.target.closest('.det a[href]'); if (a) { e.preventDefault(); close(null); go(a.getAttribute('href')); } });
  } });
}
const cta = (href, ic, t) => `<a class="btn primary block" href="${href}">${icon(ic, 'sm')} ${t}</a>`;

function time() {
  const s = app.s, d = today(), goal = s.profile.goal;
  const days = []; for (let k = 13; k >= 0; k--) days.push([d - k, Math.round((s.stats.secs[d - k] || 0) / 60)]);
  const max = Math.max(goal, ...days.map(x => x[1]), 1);
  const last7 = days.slice(-7).reduce((a, x) => a + x[1], 0);
  const best = Object.entries(s.stats.secs).sort((a, b) => b[1] - a[1])[0];
  const studied = Object.values(s.stats.secs).filter(v => v > 0).length;
  return panel('Tempo de estudo', `
    <div class="det-big">${fmtDuration(sum(Object.values(s.stats.secs)))}<small>no total, em ${studied} ${studied === 1 ? 'dia' : 'dias'} de estudo</small></div>
    <div class="det-bars" role="img" aria-label="Minutos por dia nas últimas 2 semanas">${days.map(([x, m]) => `<div class="db ${x === d ? 'today' : ''} ${m >= goal ? 'ok' : ''}" title="${fmtDay(x, { day: 'numeric', month: 'short' })}: ${m} min"><i style="height:${Math.max(3, Math.round(m / max * 100))}%"></i><small>${new Date(x * 86400000).getUTCDate()}</small></div>`).join('')}<span class="db-goal" style="bottom:calc(${Math.round(goal / max * 100)}% * .82 + 18px)"><em>meta ${goal} min</em></span></div>
    <div class="det-kv"><span>Últimos 7 dias</span><b>${last7} min · ${Math.round(last7 / 7)} min/dia</b></div>
    ${best ? `<div class="det-kv"><span>Seu melhor dia</span><b>${fmtDay(+best[0], { day: 'numeric', month: 'short' })} · ${Math.round(best[1] / 60)} min</b></div>` : ''}
    <div class="det-kv"><span>Meta diária</span><b>${goal} min <a class="link small" href="#/settings">mudar</a></b></div>
    ${cta('#/home', 'play', 'Estudar agora')}`);
}

function accuracy() {
  const s = app.s, rows = SKILLS.map(k => ({ k, v: s.stats.skills[k.id] || { n: 0, ok: 0 } }));
  const tried = rows.filter(r => r.v.n >= 5).sort((a, b) => a.v.ok / a.v.n - b.v.ok / b.v.n);
  const weak = tried[0];
  return panel('Acertos', `
    <p class="small muted">De ${nf(s.stats.answers)} respostas, você acertou ${nf(s.stats.correct)}. Veja em cada habilidade:</p>
    <div class="list">${rows.map(({ k, v }) => `<a class="li click" href="${SKILL_GO[k.id]}"><span class="fn-ic">${icon(k.ic, 'sm')}</span><div class="grow"><div class="row between"><b>${k.name}</b><span class="small ${v.n ? '' : 'muted'}">${v.n ? Math.round(v.ok * 100 / v.n) + '%' : 'sem dados'}</span></div>${bar(v.n ? v.ok / v.n : 0, 'thin')}<div class="tiny muted">${v.n ? `${nf(v.ok)} de ${nf(v.n)} certas` : 'Faça um treino para medir'}</div></div>${icon('right', 'sm')}</a>`).join('')}</div>
    ${weak ? `<div class="notice info">${icon('bulb', 'sm')}<div>Seu ponto mais fraco agora é <b>${weak.k.name}</b>. Um treino curto por dia nessa área faz a maior diferença.</div></div>${cta(SKILL_GO[weak.k.id], weak.k.ic, 'Treinar ' + weak.k.name)}` : ''}`);
}

function lessons() {
  const s = app.s, done = C.modList.map(m => ({ m, ls: m.lessons.filter(l => s.progress.lessons[l.id] && s.progress.lessons[l.id].done) })).filter(x => x.ls.length);
  const n = done.reduce((a, x) => a + x.ls.length, 0), total = C.course ? C.course.stats.lessons : 0;
  return panel('Lições concluídas', `
    <div class="det-big">${n}<small>de ${total} lições do curso</small></div>${bar(total ? n / total : 0)}
    ${done.length ? `<div class="det-mods">${done.map(({ m, ls }) => `<div class="det-mod"><b>${esc(m.level)} · ${esc(m.title)}</b><span class="tiny muted">${ls.length} de ${m.lessons.length}</span><ul>${ls.map(l => `<li>${icon('check', 'sm')}${esc(l.title)}</li>`).join('')}</ul></div>`).join('')}</div>`
    : '<p class="small muted">Você ainda não concluiu nenhuma lição. Cada lição leva uns 6 minutos.</p>'}
    ${cta('#/path', 'book', done.length ? 'Continuar as lições' : 'Começar a primeira lição')}`);
}

function bosses() {
  const s = app.s, won = C.modList.filter(m => s.progress.bosses[m.id]);
  return panel('Avaliações concluídas', `
    <p class="small muted">Cada módulo termina com uma avaliação de 15 exercícios. Passar nela libera o próximo módulo.</p>
    ${won.length ? `<div class="list">${won.map(m => `<div class="li"><span class="fn-ic">${icon('trophy', 'sm')}</span><div class="grow"><b>${esc(m.title)}</b><div class="tiny muted">${esc(m.level)} · avaliação vencida</div></div></div>`).join('')}</div>` : '<p class="small">Nenhuma ainda. Termine as lições de um módulo para fazer a primeira.</p>'}
    ${cta('#/path', 'crown', 'Ver módulos')}`);
}

function speaking() {
  const s = app.s, avg = s.stats.speakN ? Math.round(s.stats.speakSum / s.stats.speakN) : null;
  return panel('Sua fala', `
    <div class="det-two"><div><b>${nf(s.stats.speakOk)}</b><small>frases faladas bem</small></div><div><b>${avg == null ? '–' : avg + '%'}</b><small>pronúncia média</small></div></div>
    <p class="small muted">${avg == null ? 'Você ainda não praticou a fala. O app escuta você e dá uma nota para cada frase.' : avg >= 85 ? 'Ótima pronúncia! Continue praticando os sons mais difíceis.' : avg >= 65 ? 'Boa base. Treinar os sons difíceis vai deixar sua fala mais clara.' : 'Treine devagar: ouça, repita e compare. Os sons difíceis ajudam muito.'}</p>
    <div class="list"><a class="li click" href="#/practice/pronuncia"><span class="fn-ic">${icon('mic', 'sm')}</span><div class="grow"><b>Ler em voz alta</b><div class="tiny muted">Receba uma nota para cada frase</div></div>${icon('right', 'sm')}</a>
    <a class="li click" href="#/pron"><span class="fn-ic">${icon('wave', 'sm')}</span><div class="grow"><b>Sons difíceis</b><div class="tiny muted">TH, R, vogais e mais</div></div>${icon('right', 'sm')}</a>
    <a class="li click" href="#/pron/shadow"><span class="fn-ic">${icon('repeat', 'sm')}</span><div class="grow"><b>Ouvir e repetir</b><div class="tiny muted">Imite o ritmo e a entonação</div></div>${icon('right', 'sm')}</a></div>`);
}

// O que foi feito num dia: minutos, XP, lições, revisões, jogos, partidas, metas.
const DAY_ITEMS = [
  ['lessons', 'book', n => `${n} ${n === 1 ? 'lição concluída' : 'lições concluídas'}`],
  ['session', 'target', n => `${n} ${n === 1 ? 'estudo do dia' : 'estudos do dia'}`],
  ['new', 'sparkles', n => `${n} ${n === 1 ? 'frase nova' : 'frases novas'}`],
  ['reviews', 'refresh', n => `${n} ${n === 1 ? 'frase revisada' : 'frases revisadas'}`],
  ['speak', 'mic', n => `${n} ${n === 1 ? 'frase falada bem' : 'frases faladas bem'}`],
  ['listen', 'headphones', n => `${n} ${n === 1 ? 'acerto de escuta' : 'acertos de escuta'}`],
  ['games', 'gamepad', n => `${n} ${n === 1 ? 'jogo' : 'jogos'}`],
  ['mp', 'swords', n => `${n} ${n === 1 ? 'partida online' : 'partidas online'}`],
  ['words', 'save', n => `${n} ${n === 1 ? 'palavra salva' : 'palavras salvas'}`]
];
export function openDay(d) {
  const s = app.s, t = today(), goal = s.profile.goal;
  const mins = Math.round((s.stats.secs[d] || 0) / 60), xp = s.xp.days[d] || 0, h = s.hist[d] || {};
  const done = C.modList.flatMap(m => m.lessons.filter(l => s.progress.lessons[l.id] && s.progress.lessons[l.id].done === d).map(l => l.title));
  const rows = DAY_ITEMS.filter(([k]) => h[k] > 0).map(([k, ic, f]) => `<div class="det-kv"><span>${icon(ic, 'sm')} ${f(h[k])}</span></div>`);
  const g = s.goals[d];
  const title = d === t ? 'Hoje' : d === t - 1 ? 'Ontem' : fmtDay(d, { weekday: 'long', day: 'numeric', month: 'long' });
  const nothing = !mins && !xp && !rows.length && !done.length;
  return panel(title, nothing ? `<div class="det-empty">${fafa({ mood: d === t ? 'wave' : 'sleep', size: 96 })}<p class="muted">${d === t ? 'Ainda não estudou hoje.' : 'Nenhum estudo neste dia.'}</p></div>${d === t ? cta('#/home', 'play', 'Estudar agora') : ''}`
    : `<div class="det-two"><div><b>${mins} min</b><small>de ${goal} min${mins >= goal ? ' ✓' : ''}</small></div><div><b>${nf(xp)} XP</b><small>${xp >= STREAK_MIN_XP ? 'contou na sequência' : 'não contou na sequência'}</small></div></div>
      ${done.length ? `<div class="det-mod"><b>Lições</b><ul>${done.map(x => `<li>${icon('check', 'sm')}${esc(x)}</li>`).join('')}</ul></div>` : ''}
      ${rows.join('')}
      ${g && g.list.length ? `<div class="det-mod"><b>Metas do dia${g.all ? ' · todas cumpridas' : ''}</b><ul>${g.list.map(m => { const def = missionDef(m.id); return def ? `<li class="${g.done.includes(m.id) ? '' : 'no'}">${icon(g.done.includes(m.id) ? 'check' : 'x', 'sm')}${esc(def.txt(m.n))}</li>` : ''; }).join('')}</ul></div>` : ''}
      ${d === t ? cta('#/home', 'play', 'Estudar mais') : ''}`);
}

export function openDetail(kind) {
  if (kind === 'today') return openDay(today());
  if (kind === 'xp') return openLevel(app.s, today());
  if (kind === 'streak') return openStreak(app.s, today());
  if (kind === 'phrases') return go('#/words');
  if (kind === 'time') return time();
  if (kind === 'acc') return accuracy();
  if (kind === 'lessons') return lessons();
  if (kind === 'bosses') return bosses();
  if (kind === 'speak') return speaking();
}
