// Painéis do topo: sequência de dias (fogo), nível e XP (estrela) e a foto de perfil.
import { esc, nf } from '../core/util.js';
import { icon } from './icons.js';
import { modal, ring, bar } from './dom.js';
import { streakNow, levelInfo, STREAK_MIN_XP, MAX_FREEZES, XP } from '../core/gamify.js';

const WEEK = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
const MONTHS = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
const dateOf = d => new Date(d * 86400000);
const MILESTONES = [3, 7, 14, 30, 50, 100, 200, 365, 500, 1000];
const weekday = d => new Date(d * 86400000).getUTCDay();

// Foto de perfil (ou a inicial do nome, se não houver foto).
export function avatar(profile, cls = '') {
  const name = String((profile && profile.name) || '').trim();
  if (profile && typeof profile.photo === 'string' && /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(profile.photo)) return `<span class="avatar ${cls}"><img src="${esc(profile.photo)}" alt="Foto de perfil"></span>`;
  return `<span class="avatar ${cls} initial" aria-hidden="true">${name ? esc(name[0].toUpperCase()) : icon('user')}</span>`;
}

// Calendário das últimas semanas: cada quadrado é um dia (fogo aceso = dia que contou na sequência).
function calendar(s, today) {
  const start = today - weekday(today) - 7 * 4;
  const cells = [];
  for (let d = start; d <= today + (6 - weekday(today)); d++) {
    const xp = s.xp.days[d] || 0;
    const cls = d > today ? 'future' : xp >= STREAK_MIN_XP ? 'lit' : xp > 0 ? 'some' : '';
    const dt = dateOf(d), label = `${WEEK[dt.getUTCDay()]}, ${dt.getUTCDate()} de ${MONTHS[dt.getUTCMonth()]}`;
    cells.push(d > today ? `<span class="cal-d ${cls}" aria-hidden="true"><b>${dt.getUTCDate()}</b></span>` : `<button type="button" class="cal-d ${cls}${d === today ? ' today' : ''}" data-day="${d}" title="${label}: ${xp ? xp + ' XP' : 'sem estudo'}" aria-label="${label}: ver o que foi feito"><b>${dt.getUTCDate()}</b>${d === today ? '<small>hoje</small>' : ''}</button>`);
  }
  return `<div class="cal"><div class="cal-h">${WEEK.map(w => `<span>${w}</span>`).join('')}</div><div class="cal-g">${cells.join('')}</div></div>`;
}

export function openStreak(s, today) {
  const n = streakNow(s.streak, today);
  const counted = s.streak.lastDay === today;
  const left = Math.max(0, STREAK_MIN_XP - (s.daily.day === today ? s.daily.xp : 0));
  const next = MILESTONES.find(m => m > n) || n + 100;
  const prev = [...MILESTONES].reverse().find(m => m <= n) || 0;
  const studied = Object.values(s.xp.days).filter(x => x >= STREAK_MIN_XP).length;
  const status = counted ? `<div class="sk-status ok">${icon('check', 'sm')} Hoje já contou. Volte amanhã para chegar a ${n + 1} dias.</div>`
    : n ? `<div class="sk-status warn">${icon('clock', 'sm')} Faltam ${left} XP hoje para manter a sequência.</div>`
      : `<div class="sk-status">${icon('zap', 'sm')} Ganhe ${left} XP hoje para acender o primeiro dia.</div>`;
  const shields = Array.from({ length: MAX_FREEZES }, (_, i) => `<span class="${i < s.streak.freezes ? 'on' : ''}">${icon('shield', 'sm')}</span>`).join('');
  return modal({
    title: '',
    body: `<div class="sk-hero ${n ? '' : 'off'}"><div class="sk-flame">${icon('flame')}</div><div class="sk-num">${n}</div><div class="sk-lbl">${n === 1 ? 'dia seguido' : 'dias seguidos'}</div></div>
      ${status}
      ${calendar(s, today)}
      <div class="sk-goal"><div class="row between small"><b>Próxima marca: ${next} dias</b><span class="muted">${n}/${next}</span></div>${bar((n - prev) / Math.max(1, next - prev), 'gold')}</div>
      <div class="stat-grid sk-stats">
        <div class="stat-card"><small>Maior sequência</small><div class="big-num">${s.streak.best || 0}</div></div>
        <div class="stat-card"><small>Dias de estudo</small><div class="big-num">${studied}</div></div>
        <div class="stat-card"><small>Proteções</small><div class="shields">${shields}</div></div>
      </div>
      <p class="tiny muted">Toque num dia para ver o que você fez.</p>`,
    actions: [{ label: 'Fechar', kind: 'primary', value: true }],
    onMount: (w, close) => w.addEventListener('click', e => {
      const b = e.target.closest('[data-day]');
      if (!b) return;
      close(null);
      import('./details.js').then(m => m.openDay(+b.dataset.day)).catch(() => {});
    })
  });
}

export function openLevel(s, today) {
  const L = levelInfo(s.xp.total);
  const days = [];
  for (let d = today - 6; d <= today; d++) days.push([d, s.xp.days[d] || 0]);
  const top = Math.max(50, ...days.map(x => x[1]));
  const week = days.reduce((a, x) => a + x[1], 0);
  const ways = [
    ['check', 'Resposta certa', XP.correct], ['flame', `A cada ${XP.comboEvery} acertos seguidos`, XP.comboBonus], ['book', 'Lição concluída', XP.lesson],
    ['award', 'Lição sem nenhum erro', XP.perfect], ['target', 'Estudo do dia', XP.session], ['trophy', 'Meta do dia cumprida', XP.mission], ['crown', 'Avaliação do módulo', XP.boss]
  ];
  return modal({
    title: '',
    body: `<div class="lv-hero">${ring(L.pct, String(L.level), { size: 104, w: 9, cls: 'gold' })}<div><div class="lv-t">Nível de XP ${L.level}</div><div class="small muted">${nf(L.need - L.cur)} XP para o nível ${L.level + 1}</div><div class="small muted">${nf(s.xp.total)} XP no total</div></div></div>
      <div class="sec-title" style="margin-top:4px"><h3>Últimos 7 dias</h3><span class="small muted">${nf(week)} XP</span></div>
      <div class="xp-chart">${days.map(([d, x]) => `<div class="xp-col${d === today ? ' today' : ''}"><i style="height:${Math.max(4, Math.round(x / top * 100))}%" title="${x} XP"></i><span>${WEEK[weekday(d)]}</span></div>`).join('')}</div>
      <div class="sec-title"><h3>Como ganhar XP</h3></div>
      <div class="list xp-ways">${ways.map(([ic, t, n]) => `<div class="li"><span class="emo">${icon(ic, 'sm')}</span><div class="grow">${esc(t)}</div><b class="gold-text">+${n}</b></div>`).join('')}</div>
      <p class="tiny muted">O XP mede o quanto você praticou. A cada nível novo fica um pouco mais difícil subir. Ele é diferente do seu nível de inglês (A1 a C2), que aparece nas Lições e na Prova de nível.</p>`,
    actions: [{ label: 'Ver conquistas', value: 'ach' }, { label: 'Fechar', kind: 'primary', value: true }]
  });
}
