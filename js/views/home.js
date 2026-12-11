// Início: só o estudo de hoje (sessão do dia, próxima lição da Jornada e metas do dia).
// Os treinos ficam em Praticar e os números em Progresso.
import { app, today, save } from '../state.js';
import { nextStep, lessonLearned } from '../content.js';
import { dueList } from '../core/session.js';
import { streakNow, missionDef, missionProgress } from '../core/gamify.js';
import { esc, nf } from '../core/util.js';
import { icon, glyph } from '../ui/icons.js';
import { ring, bar } from '../ui/dom.js';
import { startSession, startLesson, startBoss, startReview, resumeRun, discardRun } from './run.js';
import { avatar } from '../ui/panels.js';
import { getNotice } from '../news.js';

const isIOS = () => /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const standalone = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;

export async function render(el) {
  const s = app.s, d = today();
  const due = dueList(s.cards, d).length;
  const step = nextStep(s);
  const secs = s.stats.secs[d] || 0, goal = s.profile.goal * 60;
  const st = streakNow(s.streak, d);
  const h = new Date().getHours();
  const greet = h < 12 ? 'Bom dia' : h < 18 ? 'Boa tarde' : 'Boa noite';
  const name = s.profile.name ? `, ${esc(s.profile.name)}` : '';
  const nCards = Object.keys(s.cards).length;
  const notices = [];
  if (app.memoryOnly) notices.push(`<div class="notice">${icon('alert', 'sm')}<div>Este navegador está bloqueando o armazenamento (modo anônimo?). Seu progresso não ficará salvo.</div></div>`);
  if (isIOS() && !standalone() && !s.ui.dismissed.ios) notices.push(`<div class="notice info">${icon('phone', 'sm')}<div class="grow">No iPhone, instale o app: toque em <b>Compartilhar</b> e depois em <b>Adicionar à Tela de Início</b>. Assim ele funciona offline e o progresso fica guardado.</div><button class="icon-btn" type="button" data-dismiss="ios" aria-label="Fechar">${icon('x', 'sm')}</button></div>`);
  if (nCards >= 30 && (!s.ui.lastBackup || d - s.ui.lastBackup > 7) && s.ui.dismissed.backup !== d) notices.push(`<div class="notice info">${icon('download', 'sm')}<div class="grow">Faça um backup do seu progresso (leva 5 segundos). <a href="#/settings/backup" class="link">Fazer agora</a></div><button class="icon-btn" type="button" data-dismiss="backup" aria-label="Fechar">${icon('x', 'sm')}</button></div>`);

  let heroTitle, heroSub, heroBtn, heroAct, heroBtn2 = '';
  if (step && step.type === 'boss') {
    heroTitle = 'Avaliação do módulo';
    heroSub = `Você concluiu as lições de “${esc(step.mod.title)}”. Faça a avaliação para liberar o próximo módulo.`;
    heroBtn = 'Iniciar avaliação'; heroAct = 'boss';
    heroBtn2 = due ? `<button class="btn ghost" type="button" data-act="review" style="color:#fff;border-color:rgba(255,255,255,.35)">Revisar antes</button>` : '';
  } else {
    heroTitle = 'Sessão do dia';
    const parts = [];
    parts.push(due ? `${nf(due)} ${due === 1 ? 'frase para revisar' : 'frases para revisar'}` : nCards ? 'Revisão em dia' : 'Suas primeiras frases');
    if (step) parts.push(`novidades de “${esc(step.lesson.title)}”`);
    heroSub = parts.join(' · ');
    heroBtn = s.daily.session ? 'Mais uma sessão' : 'Começar'; heroAct = 'session';
  }
  const resume = s.active ? `<div class="card row" style="margin-bottom:14px"><span class="mod-icon sm">${icon('pause')}</span><div class="grow"><b>Atividade em andamento</b><div class="small muted">${esc(s.active.title || 'Lição')}</div></div><button class="btn sm" type="button" data-act="discard">Descartar</button><button class="btn sm primary" type="button" data-act="resume">Continuar</button></div>` : '';
  const missions = s.missions.list.map(m => {
    const def = missionDef(m.id); if (!def) return '';
    const p = missionProgress(m, s.daily), done = s.daily.claimed.includes(m.id);
    return `<div class="row" style="padding:8px 0"><span class="sk-ic" style="width:34px;height:34px;border-radius:10px;display:grid;place-items:center;background:var(--card2);color:${done ? 'var(--ok)' : 'var(--brand)'}">${icon(done ? 'check' : def.ic, 'sm')}</span><div class="grow"><div class="small" style="font-weight:650">${esc(def.txt(m.n))}</div>${bar(p / m.n, done ? 'ok thin' : 'thin')}</div><span class="tiny muted">${p}/${m.n}</span></div>`;
  }).join('');
  let nextCard = '';
  if (step && step.type === 'lesson') {
    const l = step.lesson, m = step.mod, learned = lessonLearned(s, l);
    nextCard = `<div class="sec-title"><h2>Continuar a jornada</h2><a class="link small" href="#/path">Ver jornada</a></div>
      <button class="card click row" type="button" data-act="lesson" data-id="${l.id}"><span class="mod-icon">${glyph(m.icon, 'book')}</span><div class="grow"><div class="tiny muted">${m.level} · ${esc(m.title)} · Lição ${l.idx + 1}</div><b>${esc(l.title)}</b><div class="small muted">${esc(l.goal)}</div>${learned ? `<div style="margin-top:8px">${bar(learned / l.n, 'thin')}</div>` : ''}</div>${icon('right')}</button>`;
  }
  el.innerHTML = `
    ${notices.join('')}
    ${resume}
    <div class="greet"><a href="#/settings" aria-label="Seu perfil">${avatar(s.profile, 'lg')}</a><div class="grow"><h1>${greet}${name}!</h1><p class="muted">${st ? `${st} ${st === 1 ? 'dia seguido' : 'dias seguidos'} de estudo${s.streak.freezes ? ` · ${s.streak.freezes} ${s.streak.freezes === 1 ? 'proteção' : 'proteções'}` : ''}` : 'Estude hoje para iniciar sua sequência de dias.'}</p></div></div>
    <div class="home-cols">
      <div class="col">
        <div class="card hero stack o1">
          <div class="row"><div class="grow"><h2 style="font-size:24px">${heroTitle}</h2><p class="muted" style="margin-top:4px">${heroSub}</p></div>${ring(secs / goal, `${Math.min(99, Math.floor(secs / 60))}′`, { size: 70, w: 7 })}</div>
          <div class="small muted">${Math.floor(secs / 60)} de ${s.profile.goal} min hoje</div>
          <div class="row"><button class="btn white lg grow" type="button" data-act="${heroAct}">${heroBtn} ${icon('arrow', 'sm')}</button>${heroBtn2}</div>
        </div>
        <div class="o3">${nextCard}</div>
      </div>
      <div class="col">
        <div class="o2">
          <div class="sec-title"><h2>Metas do dia</h2><div class="row" style="gap:10px"><span class="chip" title="Proteções mantêm sua sequência em um dia sem estudo">${icon('shield', 'sm')} ${s.streak.freezes}</span><a class="link small" href="#/progress/metas">Histórico</a></div></div>
          <div class="card tight">${missions}<p class="tiny muted" style="margin-top:4px">Cumpra as 3 metas para ganhar uma proteção de sequência.</p></div>
        </div>
      </div>
    </div>`;

  // Aviso do administrador para todos (some quando a pessoa fecha).
  getNotice().then(n => {
    if (!n || !el.isConnected || s.ui.dismissed['aviso-' + n.id] || el.querySelector('.notice.news')) return;
    el.insertAdjacentHTML('afterbegin', `<div class="notice info news" role="status">${icon('info', 'sm')}<div class="grow"><b>Aviso</b><div style="white-space:pre-line">${esc(n.text)}</div></div><button class="icon-btn" type="button" data-dismiss="aviso-${esc(n.id)}" aria-label="Fechar aviso">${icon('x', 'sm')}</button></div>`);
  }).catch(() => {});

  el.addEventListener('click', async e => {
    const t = e.target;
    const dm = t.closest('[data-dismiss]');
    if (dm) { const k = dm.dataset.dismiss; s.ui.dismissed[k] = k === 'backup' ? d : true; save(); dm.closest('.notice').remove(); return; }
    const a = t.closest('[data-act]');
    if (!a) return;
    const act = a.dataset.act;
    if (act === 'session') return startSession();
    if (act === 'boss') return startBoss(step.mod.id);
    if (act === 'review') return startReview();
    if (act === 'lesson') return startLesson(a.dataset.id);
    if (act === 'resume') return resumeRun();
    if (act === 'discard') { discardRun(); const c = a.closest('.card'); if (c) c.remove(); }
  });
}
