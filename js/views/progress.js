// Progresso em abas: Resumo (números, habilidades, cronograma), Metas, Provas e Conquistas.
import { app, today, addXP, achievements, save } from '../state.js';
import { C, knownStats, levelFractions, currentLevel } from '../content.js';
import { SKILLS, LEVELS, LEVEL_NAMES, skillLevel, projection, pathHours, avgMinutes } from '../core/stats.js';
import { levelInfo, ACH, missionDef, missionProgress } from '../core/gamify.js';
import { esc, nf, fmtDay, fmtDuration, sum } from '../core/util.js';
import { icon, glyph, noEmoji } from '../ui/icons.js';
import { bar, toast } from '../ui/dom.js';
import { challenges, weekId } from '../core/social.js';
import { sfx } from '../media/sfx.js';
import { EXAM_EVERY } from './exam.js';
import { go } from '../app.js';
import { openDetail, SKILL_GO } from '../ui/details.js';

export function render(el, [focus] = []) {
  const s = app.s, d = today();
  const lv = levelInfo(s.xp.total);
  const totalSec = sum(Object.values(s.stats.secs));
  const acc = s.stats.answers ? Math.round(s.stats.correct * 100 / s.stats.answers) : 0;
  const pron = s.stats.speakN ? Math.round(s.stats.speakSum / s.stats.speakN) : null;
  const skills = SKILLS.map(k => {
    const v = s.stats.skills[k.id] || { n: 0, ok: 0, pts: 0 }, L = skillLevel(v.pts);
    return `<a class="skill click" href="${SKILL_GO[k.id]}" title="Treinar ${k.name}"><span class="sk-ic">${icon(k.ic, 'sm')}</span><div class="grow"><div class="row between"><b>${k.name}</b><span class="tiny muted">${v.n ? Math.round(v.ok * 100 / v.n) + '% de acertos' : 'sem dados ainda'}</span></div>${bar(L.pct, 'thin')}</div><span class="lv">${L.label}</span></a>`;
  }).join('');
  const heat = [];
  for (let k = 111; k >= 0; k--) { const m = (s.stats.secs[d - k] || 0) / 60; heat.push(`<i class="${m <= 0 ? '' : m < 5 ? 'l1' : m < 10 ? 'l2' : m < 20 ? 'l3' : 'l4'}" title="${fmtDay(d - k, { day: 'numeric', month: 'short' })}: ${Math.round(m)} min"></i>`); }
  const unlocked = ACH.filter(a => s.achievements[a.id]).length;
  const TABS = [['resumo', 'Resumo'], ['metas', 'Metas'], ['provas', 'Provas'], ['conquistas', 'Conquistas']];
  const tab = TABS.some(([k]) => k === focus) ? focus : 'resumo';
  const head = `<a class="back" href="#/me">${icon('left', 'sm')} Perfil</a><div class="page-head"><h1>Meu progresso</h1><p>Nível de XP ${lv.level} · ${nf(s.xp.total)} XP</p></div>
    <div class="seg ptabs" role="tablist">${TABS.map(([k, l]) => `<button type="button" role="tab" aria-selected="${k === tab}" data-tab="${k}" class="${k === tab ? 'on' : ''}">${l}</button>`).join('')}</div>`;
  let body = '';
  if (tab === 'resumo') body = `
    <button type="button" class="card stack click xp-card" data-det="xp" style="margin-top:10px"><div class="row between"><b>Nível de XP ${lv.level}</b><span class="small muted">${nf(lv.cur)} / ${nf(lv.need)} XP</span></div>${bar(lv.pct, 'gold')}</button>
    <div class="stat-grid" style="margin-top:12px">
<button type="button" class="stat-card click" data-det="time"><small>${icon('clock', 'sm')}Tempo de estudo</small><div class="big-num">${fmtDuration(totalSec)}</div><span class="sc-go">${icon('right', 'sm')}</span></button>
<button type="button" class="stat-card click" data-det="phrases"><small>${icon('book', 'sm')}Frases aprendidas</small><div class="big-num">${nf(Object.keys(s.cards).length)}</div><span class="sc-go">${icon('right', 'sm')}</span></button>
<button type="button" class="stat-card click" data-det="acc"><small>${icon('target', 'sm')}Acertos</small><div class="big-num">${acc}%</div><span class="sc-go">${icon('right', 'sm')}</span></button>
<button type="button" class="stat-card click" data-det="streak"><small>${icon('flame', 'sm')}Maior sequência</small><div class="big-num">${s.streak.best} ${s.streak.best === 1 ? 'dia' : 'dias'}</div><span class="sc-go">${icon('right', 'sm')}</span></button>
<button type="button" class="stat-card click" data-det="lessons"><small>${icon('check', 'sm')}Lições concluídas</small><div class="big-num">${s.stats.lessons}</div><span class="sc-go">${icon('right', 'sm')}</span></button>
<button type="button" class="stat-card click" data-det="bosses"><small>${icon('trophy', 'sm')}Avaliações concluídas</small><div class="big-num">${s.stats.bosses}</div><span class="sc-go">${icon('right', 'sm')}</span></button>
<button type="button" class="stat-card click" data-det="speak"><small>${icon('mic', 'sm')}Frases faladas bem</small><div class="big-num">${s.stats.speakOk}</div><span class="sc-go">${icon('right', 'sm')}</span></button>
<button type="button" class="stat-card click" data-det="speak"><small>${icon('wave', 'sm')}Pronúncia média</small><div class="big-num">${pron == null ? '–' : pron + '%'}</div><span class="sc-go">${icon('right', 'sm')}</span></button>
    </div>
    <div class="prog-cols">
      <div><div class="sec-title"><h2>Habilidades</h2></div><div class="card">${skills}</div>
        <div class="sec-title"><h2>Atividade</h2><span class="tiny muted">últimas 16 semanas</span></div><div class="card"><div class="heat">${heat.join('')}</div></div></div>
      <div><div class="sec-title"><h2>Vocabulário e compreensão</h2></div><a class="card click voc-card" id="voc" href="#/words"><p class="small muted">Calculando…</p></a>
        <div class="sec-title"><h2>Cronograma até a fluência</h2></div><div class="card stack" id="plan"></div></div>
    </div>`;
  if (tab === 'metas') body = `
    <div class="sec-title"><div><h2>Metas da semana</h2><p class="tiny muted">Cumpra e resgate o XP extra. Renovam toda segunda-feira.</p></div></div><div class="card tight" id="chal">${chHTML(challenges(s, d))}</div>
    <div class="sec-title" id="metas"><h2>Metas do dia: histórico</h2></div><div id="goals"></div>`;
  if (tab === 'provas') body = `<div class="sec-title"><h2>Provas de nível</h2><a class="link small" href="#/exam">Fazer prova</a></div><div id="exams"></div>`;
  if (tab === 'conquistas') body = `<div class="sec-title"><h2>Conquistas</h2><span class="small muted">${unlocked} de ${ACH.length} desbloqueadas</span></div>
    <div class="ach">${ACH.map(a => `<div class="ach-it ${s.achievements[a.id] ? '' : 'locked'}"><div class="e">${glyph(a.ic, 'award')}</div><b>${esc(a.t)}</b><span>${esc(a.d)}</span></div>`).join('')}</div>`;
  el.innerHTML = head + body;
  el.addEventListener('click', e => { const b = e.target.closest('[data-det]'); if (b) openDetail(b.dataset.det); });
  el.querySelector('.ptabs').addEventListener('click', e => { const b = e.target.closest('[data-tab]'); if (b && b.dataset.tab !== tab) go(`#/progress/${b.dataset.tab}`); });

  const planBox = el.querySelector('#plan');
  if (planBox) {
  const studiedH = totalSec / 3600, pathH = pathHours(levelFractions(s));
  const realAvg = avgMinutes(s.stats.secs, d, s.profile.goal);
  const drawPlan = mins => {
    const pr = projection({ studiedH, pathH, avgMin: mins, today: d });
    const cur = currentLevel(s);
    // Meta alcançável: concluir o nível atual no menor prazo que caiba em até 30 min por dia.
    const target = pr.find(p => !p.done);
    let reach = '';
    if (target) {
      const span = [3, 6, 9, 12, 18, 24, 36].find(m => target.left * 60 / (m * 30.4) <= 30) || 36;
      const raw = target.left * 60 / (span * 30.4);
      const need = [5, 10, 15, 20, 30, 45, 60].find(g => g >= raw) || Math.min(180, Math.ceil(raw / 15) * 15);
      const months = Math.max(1, Math.round(target.left * 60 / Math.max(1, mins) / 30.4));
      reach = `<div class="plan-goal"><div class="grow"><b>Quer concluir o ${target.level} em ${span < 12 ? `${span} meses` : span === 12 ? '1 ano' : `${span} meses`}?</b><div class="small muted">Estude cerca de <b>${need} min por dia</b>. No ritmo atual, levaria ${months >= 24 ? `${Math.round(months / 12)} anos` : `${months} ${months === 1 ? 'mês' : 'meses'}`}.</div></div>${need > 60 ? '' : need !== s.profile.goal ? `<button class="btn sm primary" type="button" data-goalset="${need}">Usar ${need} min</button>` : '<span class="chip ok">sua meta</span>'}</div>`;
    }
    planBox.innerHTML = `${reach}<p class="small muted">Com <b>${Math.round(mins)} min por dia</b>, estas são as datas previstas para cada nível (estimativa pelas horas de estudo recomendadas pelo Quadro Europeu).</p>
      <div class="timeline">${pr.map(p => `<div class="tl ${p.done ? 'done' : ''}"><span class="lb">${p.level}</span><div class="grow"><b>${LEVEL_NAMES[p.level]}</b>${p.level === cur && !p.done ? ' <span class="chip new" style="padding:2px 8px">você está aqui</span>' : ''}</div><span class="small ${p.done ? '' : 'muted'}">${p.done ? 'alcançado' : fmtDay(p.day, { month: 'short', year: 'numeric' })}</span></div>`).join('')}</div>
      <div class="field"><label for="sim">Simular outro ritmo: <span id="simv">${Math.round(mins)}</span> min/dia</label><input id="sim" type="range" min="5" max="180" step="5" value="${Math.min(180, Math.max(5, Math.round(mins / 5) * 5))}"></div>
      <p class="tiny muted">Seu ritmo real nos últimos dias: ${Math.round(realAvg)} min/dia. O cronograma se ajusta sozinho conforme você estuda.</p>`;
    planBox.querySelector('#sim').addEventListener('input', e => { planBox.querySelector('#simv').textContent = e.target.value; });
    planBox.querySelector('#sim').addEventListener('change', e => drawPlan(+e.target.value));
    const gs = planBox.querySelector('[data-goalset]');
    if (gs) gs.addEventListener('click', () => {
      s.profile.goal = +gs.dataset.goalset; save(true);
      toast(`Meta diária: ${s.profile.goal} min. Bons estudos!`, { kind: 'ok', emoji: '🎯' });
      drawPlan(Math.max(mins, s.profile.goal));
    });
  };
  drawPlan(realAvg);
  }
  drawGoals(el.querySelector('#goals'), s, d, 10);
  drawExams(el.querySelector('#exams'), s, d);
  if (el.querySelector('#chal')) el.querySelector('#chal').addEventListener('click', e => { const b = e.target.closest('[data-claim]'); if (b && claimChallenge(b.dataset.claim)) el.querySelector('#chal').innerHTML = chHTML(challenges(s, today())); });
  knownStats(s).then(k => {
    const box = el.querySelector('#voc');
    if (!box) return;
    box.innerHTML = `<div class="row"><div class="big-num">${Math.round(k.coverage * 100)}%</div><div class="grow small muted">de uma conversa do dia a dia você já reconhece, com ${nf(k.words)} palavras estudadas.</div>${icon('right', 'sm')}</div><div style="margin-top:10px">${bar(k.coverage)}</div>
      `;
  }).catch(() => { const box = el.querySelector('#voc'); if (box) box.innerHTML = '<p class="small muted">Não foi possível calcular agora.</p>'; });
}

// Histórico de metas: resumo, calendário das últimas semanas e lista dos dias.
const WD = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];
function dayLabel(day, d) {
  if (day === d) return 'Hoje';
  if (day === d - 1) return 'Ontem';
  return `${WD[new Date(day * 86400000).getUTCDay()]}, ${fmtDay(day, { day: 'numeric', month: 'short' })}`;
}
function drawGoals(box, s, d, limit) {
  if (!box) return;
  const log = { ...s.goals };
  // Hoje: progresso ao vivo
  if (s.missions.day === d && s.missions.list.length) log[d] = { list: s.missions.list.map(m => ({ id: m.id, n: m.n, p: missionProgress(m, s.daily) })), done: s.daily.day === d ? s.daily.claimed.slice() : [], all: s.daily.day === d && !!s.daily.all };
  const days = Object.keys(log).map(Number).filter(x => x <= d).sort((a, b) => b - a);
  const total = days.reduce((a, x) => a + log[x].done.length, 0);
  const allDays = days.filter(x => log[x].all).length;
  let run = 0;
  for (let x = d; log[x] && log[x].all; x--) run++;
  if (!run && !(log[d] && log[d].all)) { for (let x = d - 1; log[x] && log[x].all; x--) run++; }
  const start = d - new Date(d * 86400000).getUTCDay() - 7 * 4;
  const cal = [];
  for (let x = start; x <= d + (6 - new Date(d * 86400000).getUTCDay()); x++) {
    const n = log[x] ? Math.min(3, log[x].done.length) : 0;
    cal.push(`<span class="${x > d ? 'future' : n ? 'g' + n : ''}${x === d ? ' today' : ''}" title="${dayLabel(x, d)}: ${n} de 3">${new Date(x * 86400000).getUTCDate()}</span>`);
  }
  const list = days.slice(0, limit).map(x => {
    const g = log[x];
    const items = g.list.map(m => {
      const def = missionDef(m.id); if (!def) return '';
      const ok = g.done.includes(m.id);
      return `<div class="gd-m ${ok ? 'done' : ''}">${icon(ok ? 'check' : def.ic, 'sm')}<span class="grow">${esc(def.txt(m.n))}</span><span class="tiny muted">${ok ? 'cumprida' : `${Math.min(m.n, m.p || 0)}/${m.n}`}</span></div>`;
    }).join('');
    return `<div class="goal-day"><div class="gd-h"><b>${dayLabel(x, d)}</b>${g.all ? `<span class="badge ok">${icon('check', 'sm')} Todas as metas</span>` : `<span class="badge">${g.done.length} de ${g.list.length}</span>`}</div>${items}</div>`;
  }).join('');
  box.innerHTML = `<div class="stat-grid sk-stats">
      <div class="stat-card"><small>${icon('target', 'sm')}Metas cumpridas</small><div class="big-num">${total}</div></div>
      <div class="stat-card"><small>${icon('calendar', 'sm')}Dias com todas</small><div class="big-num">${allDays}</div></div>
      <div class="stat-card"><small>${icon('flame', 'sm')}Dias seguidos com todas</small><div class="big-num">${run}</div></div>
    </div>
    <div class="card" style="margin-top:12px"><div class="cal"><div class="cal-h">${['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'].map(w => `<span>${w}</span>`).join('')}</div><div class="goal-cal">${cal.join('')}</div></div><p class="tiny muted center" style="margin-top:8px">Quanto mais verde, mais metas cumpridas no dia.</p></div>
    <div class="goal-days" style="margin-top:12px">${list || '<div class="card"><p class="small muted">Suas metas de cada dia vão aparecer aqui.</p></div>'}</div>
    ${days.length > limit ? '<button class="btn block" type="button" data-more style="margin-top:10px">Ver mais dias</button>' : ''}`;
  const more = box.querySelector('[data-more]');
  if (more) more.addEventListener('click', () => drawGoals(box, s, d, limit + 20));
}

// Provas de nível: último resultado, evolução e próxima prova.
const LV = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'];
function drawExams(box, s, d) {
  if (!box) return;
  const ex = s.exams.slice(-12);
  if (!ex.length) { box.innerHTML = `<div class="card stack"><p class="small muted">Faça a prova de nível para descobrir seu nível atual (A1 a C2) e acompanhar a evolução todo mês.</p><a class="btn primary" href="#/exam">${icon('grad', 'sm')} Fazer a primeira prova</a></div>`; return; }
  const last = ex[ex.length - 1], due = last.day + EXAM_EVERY - d;
  const W = 300, H = 120, P = 16, PL = 36;
  const x = i => ex.length === 1 ? (W + PL) / 2 : PL + i * (W - PL - P) / (ex.length - 1);
  const y = L => H - P - LV.indexOf(L) * (H - 2 * P) / 5;
  const pts = ex.map((e, i) => `${x(i).toFixed(1)},${y(e.level).toFixed(1)}`).join(' ');
  box.innerHTML = `<div class="card stack">
    <div class="row between"><div><div class="tiny muted">Última prova · ${esc(fmtDay(last.day))}</div><div class="lv-badge sm">${esc(last.level)}</div></div><div class="small muted" style="text-align:right">${due > 0 ? `Próxima em ${due} ${due === 1 ? 'dia' : 'dias'}` : '<b>Hora da próxima prova!</b>'}</div></div>
    ${ex.length > 1 ? `<svg class="ex-chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Evolução do nível">${LV.map(L => `<line x1="${PL - 6}" x2="${W - P}" y1="${y(L)}" y2="${y(L)}" class="gl"/><text x="2" y="${y(L) + 4}">${L}</text>`).join('')}<polyline points="${pts}" class="ln"/>${ex.map((e, i) => `<circle cx="${x(i)}" cy="${y(e.level)}" r="4" class="pt"/>`).join('')}</svg>` : ''}
    <div class="list">${ex.slice().reverse().slice(0, 5).map(e => `<a class="li click" href="#/cert/${e.at}"><b style="width:34px">${esc(e.level)}</b><div class="grow small">${esc(fmtDay(e.day))}</div><span class="tiny muted">${e.pct}% · certificado</span>${icon('right', 'sm')}</a>`).join('')}</div>
    ${due <= 0 ? `<a class="btn primary" href="#/exam">${icon('grad', 'sm')} Fazer a prova agora</a>` : ''}</div>`;
}

// Metas da semana: resgata a recompensa de uma meta cumprida (uma vez por semana).
function claimChallenge(id) {
  const s = app.s, d = today();
  const c = challenges(s, d).find(x => x.id === id);
  if (!c || !c.done || c.claimed) return false;
  (s.social.claimed[weekId(d)] ||= []).push(c.id);
  addXP(c.xp); sfx.done(); achievements(); save(true);
  toast(`Meta da semana cumprida! +${c.xp} XP`, { kind: 'ok' });
  return true;
}
function chHTML(ch) {
  return ch.map(c => `<div class="row" style="padding:8px 0"><span class="sk-ic" style="width:34px;height:34px;border-radius:10px;display:grid;place-items:center;background:var(--card2);color:${c.done ? 'var(--ok)' : 'var(--brand)'}">${icon(c.done ? 'check' : c.ic, 'sm')}</span><div class="grow"><div class="small" style="font-weight:650">${esc(c.t)}</div>${bar(c.p / c.n, c.done ? 'ok thin' : 'thin')}</div>${c.claimed ? `<span class="badge ok">+${c.xp} XP</span>` : c.done ? `<button class="btn sm primary" type="button" data-claim="${c.id}">Resgatar +${c.xp}</button>` : `<span class="tiny muted">${nf(c.p)}/${nf(c.n)}</span>`}</div>`).join('');
}
