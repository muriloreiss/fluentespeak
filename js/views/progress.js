// Progresso: habilidades, compreensão, cronograma até o C2, atividade e conquistas.
import { app, today } from '../state.js';
import { C, knownStats, levelFractions, currentLevel } from '../content.js';
import { SKILLS, LEVELS, LEVEL_NAMES, skillLevel, projection, pathHours, avgMinutes } from '../core/stats.js';
import { levelInfo, ACH, missionDef, missionProgress } from '../core/gamify.js';
import { esc, nf, fmtDay, fmtDuration, sum } from '../core/util.js';
import { icon, glyph, noEmoji } from '../ui/icons.js';
import { bar } from '../ui/dom.js';

export function render(el, [focus] = []) {
  const s = app.s, d = today();
  const lv = levelInfo(s.xp.total);
  const totalSec = sum(Object.values(s.stats.secs));
  const acc = s.stats.answers ? Math.round(s.stats.correct * 100 / s.stats.answers) : 0;
  const pron = s.stats.speakN ? Math.round(s.stats.speakSum / s.stats.speakN) : null;
  const skills = SKILLS.map(k => {
    const v = s.stats.skills[k.id] || { n: 0, ok: 0, pts: 0 }, L = skillLevel(v.pts);
    return `<div class="skill"><span class="sk-ic">${icon(k.ic, 'sm')}</span><div class="grow"><div class="row between"><b>${k.name}</b><span class="tiny muted">${v.n ? Math.round(v.ok * 100 / v.n) + '% de acertos' : 'sem dados ainda'}</span></div>${bar(L.pct, 'thin')}</div><span class="lv">${L.label}</span></div>`;
  }).join('');
  const heat = [];
  for (let k = 111; k >= 0; k--) { const m = (s.stats.secs[d - k] || 0) / 60; heat.push(`<i class="${m <= 0 ? '' : m < 5 ? 'l1' : m < 10 ? 'l2' : m < 20 ? 'l3' : 'l4'}" title="${fmtDay(d - k, { day: 'numeric', month: 'short' })}: ${Math.round(m)} min"></i>`); }
  const unlocked = ACH.filter(a => s.achievements[a.id]).length;
  el.innerHTML = `<div class="page-head"><h1>Progresso</h1><p>Nível ${lv.level} · ${nf(s.xp.total)} XP</p></div>
    <div class="card stack"><div class="row between"><b>Nível ${lv.level}</b><span class="small muted">${nf(lv.cur)} / ${nf(lv.need)} XP</span></div>${bar(lv.pct, 'gold')}</div>
    <div class="stat-grid" style="margin-top:12px">
      <div class="stat-card"><small>Tempo de estudo</small><div class="big-num">${fmtDuration(totalSec)}</div></div>
      <div class="stat-card"><small>Frases aprendidas</small><div class="big-num">${nf(Object.keys(s.cards).length)}</div></div>
      <div class="stat-card"><small>Acertos</small><div class="big-num">${acc}%</div></div>
      <div class="stat-card"><small>Maior sequência</small><div class="big-num">${s.streak.best} ${s.streak.best === 1 ? 'dia' : 'dias'}</div></div>
      <div class="stat-card"><small>Lições concluídas</small><div class="big-num">${s.stats.lessons}</div></div>
      <div class="stat-card"><small>Avaliações concluídas</small><div class="big-num">${s.stats.bosses}</div></div>
      <div class="stat-card"><small>Frases faladas bem</small><div class="big-num">${s.stats.speakOk}</div></div>
      <div class="stat-card"><small>Pronúncia média</small><div class="big-num">${pron == null ? '–' : pron + '%'}</div></div>
    </div>
    <div class="sec-title" id="metas"><h2>Metas batidas</h2></div><div id="goals"></div>
    <div class="sec-title"><h2>Habilidades</h2></div><div class="card">${skills}<p class="tiny muted" style="margin-top:6px">Estimativa pelo nível das frases que você acerta em cada habilidade.</p></div>
    <div class="sec-title"><h2>Vocabulário e compreensão</h2></div><div class="card" id="voc"><p class="small muted">Calculando…</p></div>
    <div class="sec-title"><h2>Cronograma até a fluência</h2></div><div class="card stack" id="plan"></div>
    <div class="sec-title"><h2>Atividade</h2><span class="tiny muted">últimas 16 semanas</span></div><div class="card"><div class="heat">${heat.join('')}</div></div>
    <div class="sec-title" id="conquistas"><h2>Conquistas</h2><span class="small muted">${unlocked}/${ACH.length}</span></div>
    <div class="ach">${ACH.map(a => `<div class="ach-it ${s.achievements[a.id] ? '' : 'locked'}"><div class="e">${glyph(a.ic, 'award')}</div><b>${esc(a.t)}</b><span>${esc(a.d)}</span></div>`).join('')}</div>`;

  const planBox = el.querySelector('#plan');
  const studiedH = totalSec / 3600, pathH = pathHours(levelFractions(s));
  const realAvg = avgMinutes(s.stats.secs, d, s.profile.goal);
  const drawPlan = mins => {
    const pr = projection({ studiedH, pathH, avgMin: mins, today: d });
    const cur = currentLevel(s);
    planBox.innerHTML = `<p class="small muted">Com <b>${Math.round(mins)} min por dia</b>, estas são as datas previstas para cada nível (estimativa pelas horas de estudo recomendadas pelo Quadro Europeu).</p>
      <div class="timeline">${pr.map(p => `<div class="tl ${p.done ? 'done' : ''}"><span class="lb">${p.level}</span><div class="grow"><b>${LEVEL_NAMES[p.level]}</b>${p.level === cur && !p.done ? ' <span class="chip new" style="padding:2px 8px">você está aqui</span>' : ''}</div><span class="small ${p.done ? '' : 'muted'}">${p.done ? 'alcançado' : fmtDay(p.day, { month: 'short', year: 'numeric' })}</span></div>`).join('')}</div>
      <div class="field"><label for="sim">Simular outro ritmo: <span id="simv">${Math.round(mins)}</span> min/dia</label><input id="sim" type="range" min="5" max="180" step="5" value="${Math.min(180, Math.max(5, Math.round(mins / 5) * 5))}"></div>
      <p class="tiny muted">Seu ritmo real nos últimos dias: ${Math.round(realAvg)} min/dia. O cronograma se ajusta sozinho conforme você estuda.</p>`;
    planBox.querySelector('#sim').addEventListener('input', e => { planBox.querySelector('#simv').textContent = e.target.value; });
    planBox.querySelector('#sim').addEventListener('change', e => drawPlan(+e.target.value));
  };
  drawPlan(realAvg);
  drawGoals(el.querySelector('#goals'), s, d, 10);
  if (focus === 'metas' || focus === 'conquistas') setTimeout(() => { const x = el.querySelector('#' + focus); if (x) x.scrollIntoView({ block: 'start' }); }, 60);
  knownStats(s).then(k => {
    const box = el.querySelector('#voc');
    if (!box) return;
    box.innerHTML = `<div class="row"><div class="big-num">${Math.round(k.coverage * 100)}%</div><div class="grow small muted">de uma conversa do dia a dia você já reconhece, com ${nf(k.words)} palavras estudadas.</div></div><div style="margin-top:10px">${bar(k.coverage)}</div>
      <p class="tiny muted" style="margin-top:8px">Com ~1.000 palavras certas você entende cerca de 80% de uma conversa; com ~3.000, uns 90%. A jornada vai das mais usadas para as avançadas.</p>`;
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
      <div class="stat-card"><small>Metas cumpridas</small><div class="big-num">${total}</div></div>
      <div class="stat-card"><small>Dias com todas</small><div class="big-num">${allDays}</div></div>
      <div class="stat-card"><small>Dias seguidos com todas</small><div class="big-num">${run}</div></div>
    </div>
    <div class="card" style="margin-top:12px"><div class="cal"><div class="cal-h">${['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'].map(w => `<span>${w}</span>`).join('')}</div><div class="goal-cal">${cal.join('')}</div></div><p class="tiny muted center" style="margin-top:8px">Quanto mais verde, mais metas cumpridas no dia.</p></div>
    <div class="goal-days" style="margin-top:12px">${list || '<div class="card"><p class="small muted">Suas metas de cada dia vão aparecer aqui.</p></div>'}</div>
    ${days.length > limit ? '<button class="btn block" type="button" data-more style="margin-top:10px">Ver mais dias</button>' : ''}`;
  const more = box.querySelector('[data-more]');
  if (more) more.addEventListener('click', () => drawGoals(box, s, d, limit + 20));
}
