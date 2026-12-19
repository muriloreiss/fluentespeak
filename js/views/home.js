// Início: só o estudo de hoje (sessão do dia, próxima lição e metas do dia).
// Os treinos ficam em Treinar e os números em Perfil.
import { app, today, save } from '../state.js';
import { nextStep, lessonLearned, extra, currentLevel } from '../content.js';
import { LEVELS } from '../core/stats.js';
import { say } from '../media/tts.js';
import { dueList } from '../core/session.js';
import { streakNow, missionDef, missionProgress } from '../core/gamify.js';
import { esc, nf } from '../core/util.js';
import { icon, glyph } from '../ui/icons.js';
import { ring, bar, confirmBox } from '../ui/dom.js';
import { startSession, startLesson, startBoss, startReview, resumeRun, discardRun, startErrors, errorCount } from './run.js';
import { avatar } from '../ui/panels.js';
import { getNotice } from '../news.js';
import { fafa } from '../ui/fafa.js';
import { cloudUser } from '../cloud.js';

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
  if (isIOS() && !standalone() && !s.ui.dismissed.ios) notices.push(`<div class="notice info">${icon('phone', 'sm')}<div class="grow">Instale no iPhone: <b>Compartilhar</b> › <b>Adicionar à Tela de Início</b></div><button class="icon-btn" type="button" data-dismiss="ios" aria-label="Fechar">${icon('x', 'sm')}</button></div>`);
  if (!s.ui.dismissed.a11y && nCards < 60) notices.push(`<div class="notice info">${icon('eye', 'sm')}<div class="grow">Precisa de letra maior, não pode ouvir ou falar? <a href="#/settings/acessibilidade" class="link">Ajuste o app para você</a></div><button class="icon-btn" type="button" data-dismiss="a11y" aria-label="Fechar">${icon('x', 'sm')}</button></div>`);
  if (nCards >= 30 && (!s.ui.lastBackup || d - s.ui.lastBackup > 7) && s.ui.dismissed.backup !== d) notices.push(`<div class="notice info">${icon('download', 'sm')}<div class="grow"><a href="#/settings/backup" class="link">Fazer backup do progresso</a></div><button class="icon-btn" type="button" data-dismiss="backup" aria-label="Fechar">${icon('x', 'sm')}</button></div>`);

  let heroTitle, heroSub, heroBtn, heroAct, heroBtn2 = '';
  if (step && step.type === 'boss') {
    heroTitle = 'Avaliação do módulo';
    heroSub = esc(step.mod.title);
    heroBtn = 'Iniciar avaliação'; heroAct = 'boss';
    heroBtn2 = due ? `<button class="btn ghost" type="button" data-act="review" style="color:#fff;border-color:rgba(255,255,255,.35)">Revisar antes</button>` : '';
  } else {
    heroTitle = 'Estudo do dia';
    const parts = [];
    parts.push(due ? `${nf(due)} ${due === 1 ? 'frase para revisar' : 'frases para revisar'}` : nCards ? 'Revisão em dia' : 'Suas primeiras frases');
    if (step) parts.push(`novidades de “${esc(step.lesson.title)}”`);
    heroSub = parts.join(' · ');
    heroBtn = s.daily.session ? 'Estudar mais' : 'Começar'; heroAct = 'session';
  }
  const resume = s.active ? `<div class="card row" style="margin-bottom:14px"><span class="mod-icon sm">${icon('pause')}</span><div class="grow"><b>Atividade em andamento</b><div class="small muted">${esc(s.active.title || 'Lição')}</div></div><button class="btn sm" type="button" data-act="discard">Descartar</button><button class="btn sm primary" type="button" data-act="resume">Continuar</button></div>` : '';
  const missions = s.missions.list.map(m => {
    const def = missionDef(m.id); if (!def) return '';
    const p = missionProgress(m, s.daily), done = s.daily.claimed.includes(m.id);
    return `<button type="button" class="row ms-row" data-act="mission" data-id="${m.id}"${done ? ' disabled' : ''} aria-label="${esc(def.txt(m.n))}: ${p} de ${m.n}${done ? ', cumprida' : '. Tocar para fazer agora'}"><span class="sk-ic" style="width:34px;height:34px;border-radius:10px;display:grid;place-items:center;background:var(--card2);color:${done ? 'var(--ok)' : 'var(--brand)'}">${icon(done ? 'check' : def.ic, 'sm')}</span><div class="grow"><div class="small" style="font-weight:650">${esc(def.txt(m.n))}</div>${bar(p / m.n, done ? 'ok thin' : 'thin')}</div><span class="tiny muted">${p}/${m.n}</span>${done ? '' : icon('right', 'sm')}</button>`;
  }).join('');
  let nextCard = '';
  if (step && step.type === 'lesson') {
    const l = step.lesson, m = step.mod, learned = lessonLearned(s, l);
    nextCard = `<div class="sec-title"><h2>Próxima lição</h2><a class="link small" href="#/path">Ver todas</a></div>
      <button class="card click row" type="button" data-act="lesson" data-id="${l.id}"><span class="mod-icon">${glyph(m.icon, 'book')}</span><div class="grow"><div class="tiny muted">${m.level} · ${esc(m.title)} · Lição ${l.idx + 1}</div><b>${esc(l.title)}</b><div class="small muted">${esc(l.goal)}</div>${learned ? `<div style="margin-top:8px">${bar(learned / l.n, 'thin')}</div>` : ''}</div>${icon('right')}</button>`;
  }
  const done = secs >= goal, nErr = errorCount();
  const story = (href, act, ic, label, cls = '', badge = '') => `<${act ? `button type="button" data-act="${act}"` : `a href="${href}"`} class="story ${cls}"><span class="st-ring"><span class="st-ic">${icon(ic)}</span>${badge ? `<i class="st-n">${badge}</i>` : ''}</span><span>${label}</span></${act ? 'button' : 'a'}>`;
  const lessonId = step && step.type === 'lesson' ? step.lesson.id : '';
  el.innerHTML = `
    ${notices.join('')}
    ${resume}
    <div class="greet"><a href="#/me" aria-label="Seu perfil">${avatar(s.profile, 'lg')}</a><div class="grow"><h1>${greet}${name}!</h1></div><div class="h-stats" id="hstats"></div></div>
    <a class="home-search" href="#/search">${icon('search', 'sm')}<span>Buscar lições, jogos, funções ou palavras</span></a>
    <div class="stories home-st" id="home-st">
      ${story('', 'review', 'refresh', 'Revisar', due ? 'hot' : '', due ? String(Math.min(99, due)) : '')}
      ${lessonId ? `<button type="button" class="story" data-act="lesson" data-id="${lessonId}"><span class="st-ring"><span class="st-ic">${icon('book')}</span></span><span>Lição</span></button>` : ''}
      ${nErr ? story('', 'errors', 'target', 'Erros', 'hot', String(Math.min(99, nErr))) : ''}
      ${story('#/play', '', 'gamepad', 'Jogar', 'hot2')}
      ${story('#/game/daily', '', 'calendar', 'Desafio')}
      ${story('#/practice/conversa', '', 'chat', 'Conversar')}
      ${story('#/practice/escuta', '', 'headphones', 'Ouvir')}
    </div>
    <div class="home-cols">
      <div class="col">
        <div class="card hero home-hero stack o1">
          <div class="row"><div class="hero-fafa">${fafa({ mood: done ? 'party' : 'wave', size: 84 })}</div><div class="grow"><h2>${heroTitle}</h2><p class="muted">${heroSub}</p></div><button type="button" class="ring-btn" data-act="today" aria-label="Ver o que você fez hoje">${ring(secs / goal, `${Math.min(99, Math.floor(secs / 60))}′`, { size: 64, w: 7 })}</button></div>
          <div class="row"><button class="btn white lg grow" type="button" data-act="${heroAct}">${heroBtn} ${icon('arrow', 'sm')}</button>${heroBtn2}</div>
        </div>
        <div class="o3">${nextCard}</div>
        <div id="home-inv"></div>
      </div>
      <div class="col">
        <div class="o2">
          <div class="sec-title"><h2>Metas do dia</h2><a class="chip" href="#/progress/metas" title="Proteções de sequência">${icon('shield', 'sm')} ${s.streak.freezes}</a></div>
          <div class="card tight">${missions}</div>
        </div>
        <div id="home-tip" class="o4"></div>
      </div>
    </div>`;
  // Amigos online e convites (como numa rede social).
  if (cloudUser()) {
    import('../online/people.js').then(({ friends, face }) => friends().then(list => {
      const st = el.querySelector('#home-st');
      if (!st || !list.length) return;
      st.insertAdjacentHTML('beforeend', list.filter(f => f.on).slice(0, 8).map(f => `<a class="story fr" href="#/chat/${esc(f.uid)}">${face(f, 'lg')}<span>${esc(f.first)}</span></a>`).join(''));
    })).catch(() => {});
    const inv = Object.entries(app.inbox || {}).filter(([, x]) => (x.k === 'inv' || x.k === 'duo') && x.m && Date.now() - (x.t || 0) < 3600000);
    if (inv.length) {
      import('../online/people.js').then(({ friends, friendById, face }) => friends().then(() => {
        const box = el.querySelector('#home-inv');
        if (!box) return;
        box.innerHTML = '<div class="sec-title"><h2>Convites</h2></div>' + inv.map(([u, x]) => { const f = friendById(u) || { uid: u, first: 'Amigo' }; return `<a class="card click row inv-card" href="${x.k === 'duo' ? `#/play/duo/${esc(x.m)}` : `#/match/${esc(x.m)}`}">${face(f)}<div class="grow"><b>${esc(f.first)}</b><div class="small muted">${x.k === 'duo' ? 'Te chamou para fazer dupla' : 'Te chamou para jogar'}</div></div><span class="btn sm primary">Entrar</span></a>`; }).join('');
      })).catch(() => {});
    }
  }

  // Dica do dia: um erro comum de brasileiro, do nível da pessoa, diferente a cada dia.
  extra('errors').then(list => {
    const box = el.querySelector('#home-tip');
    if (!box || !list.length) return;
    const lv = Math.max(1, LEVELS.indexOf(currentLevel(s)));
    const pool = list.filter(x => LEVELS.indexOf(x.level) <= lv);
    const e = (pool.length ? pool : list)[(d * 7 + 3) % (pool.length || list.length)];
    const wrong = esc(e.s).replace(/\*([^*]+)\*/g, '<mark>$1</mark>');
    box.innerHTML = `<div class="sec-title"><h2>Dica do dia</h2><a class="link small" href="#/games/errors">Treinar</a></div>
      <div class="card tip-card"><div class="tip-row bad">${icon('x', 'sm')}<span lang="en">${wrong}</span></div>
      <div class="tip-row ok">${icon('check', 'sm')}<span lang="en">${esc(e.right)}</span><button type="button" class="icon-btn" data-tipsay aria-label="Ouvir a frase certa">${icon('vol', 'sm')}</button></div>
      <p class="small muted">${esc(e.why)}</p></div>`;
    box.querySelector('[data-tipsay]').addEventListener('click', () => Promise.resolve(say(e.right)).catch(() => {}));
  }).catch(() => {});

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
    if (act === 'mission') {
      const id = a.dataset.id;
      const to = { speak: '#/practice/pronuncia', games: '#/play', listen: '#/practice/escuta', extra: '#/practice', social: '#/friends' }[id];
      if (to) { location.hash = to; return; }
      if (id === 'reviews') return due ? startReview() : startSession();
      if (id === 'perfect' && step && step.type === 'lesson') return startLesson(step.lesson.id);
      return startSession();
    }
    if (act === 'boss') return startBoss(step.mod.id);
    if (act === 'review') return startReview();
    if (act === 'errors') return startErrors();
    if (act === 'today') return import('../ui/details.js').then(m => m.openDay(today())).catch(() => {});
    if (act === 'lesson') return startLesson(a.dataset.id);
    if (act === 'resume') return resumeRun();
    // Descartar apaga o que foi feito na atividade aberta: pergunta antes (um toque sem querer não perde nada).
    if (act === 'discard') {
      if (!(await confirmBox('Descartar a atividade?', 'O que você respondeu nesta atividade não será guardado. As lições já concluídas continuam salvas.', 'Descartar', true))) return;
      discardRun(); const c = a.closest('.card'); if (c) c.remove();
    }
  });
}
