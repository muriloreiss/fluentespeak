// Perfil: cabeçalho como numa rede social (foto, nome, números que abrem detalhes) e uma grade
// com tudo o que é "sobre você". Configurações na engrenagem do canto.
import { app, today } from '../state.js';
import { currentLevel } from '../content.js';
import { streakNow, levelInfo, ACH } from '../core/gamify.js';
import { LEVEL_NAMES } from '../core/stats.js';
import { esc, nf } from '../core/util.js';
import { icon } from '../ui/icons.js';
import { bar } from '../ui/dom.js';
import { avatar } from '../ui/panels.js';
import { cloudUser, cloudEnabled } from '../cloud.js';
import { openDetail } from '../ui/details.js';

const tile = (href, ic, t, c, badge = '') => `<a class="me-tile ${c}" href="${href}"><span class="me-ti">${icon(ic)}</span><b>${t}</b>${badge ? `<span class="tile-badge">${badge}</span>` : ''}</a>`;

export function render(el) {
  const s = app.s, d = today();
  const lv = levelInfo(s.xp.total), st = streakNow(s.streak, d);
  const eng = currentLevel(s), nReq = app.friendReqs || 0;
  const nAch = ACH.filter(a => s.achievements[a.id]).length;
  el.innerHTML = `<div class="me-top"><a class="icon-btn" href="#/settings" aria-label="Configurações">${icon('gear')}</a></div>
    <div class="me-head">
      <a href="#/settings" class="me-av" aria-label="Mudar nome ou foto">${avatar(s.profile, 'xl')}</a>
      <h1>${esc(s.profile.name || 'Você')}</h1>
      <p class="muted small"><b>${eng}</b>${LEVEL_NAMES && LEVEL_NAMES[eng] ? ` · ${esc(LEVEL_NAMES[eng])}` : ''}</p>
    </div>
    <div class="me-stats">
      <button type="button" data-det="streak"><b>${icon('flame', 'sm')}${st}</b><small>${st === 1 ? 'dia' : 'dias'}</small></button>
      <a href="#/words"><b>${icon('book', 'sm')}${nf(Object.keys(s.cards).length)}</b><small>frases</small></a>
      <button type="button" data-det="xp"><b>${icon('star', 'sm')}${lv.level}</b><small>nível</small></button>
      <a href="#/progress/conquistas"><b>${icon('trophy', 'sm')}${nAch}</b><small>medalhas</small></a>
    </div>
    <button type="button" class="me-xp click" data-det="xp" aria-label="Detalhes do nível">${bar(lv.pct, 'gold')}<span class="tiny muted">${nf(lv.cur)} / ${nf(lv.need)} XP</span></button>
    <div class="me-grid">
      ${tile('#/words', 'book', 'Minhas frases', 'c1')}
      ${tile('#/progress', 'chart', 'Progresso', 'c5')}
      ${tile('#/progress/metas', 'target', 'Metas', 'c3')}
      ${tile('#/progress/provas', 'grad', 'Provas', 'c6')}
      ${tile('#/progress/conquistas', 'trophy', 'Conquistas', 'c4')}
      ${tile('#/play/rank', 'swords', 'Ranqueada', 'c2')}
      ${tile('#/social', 'users', 'Amigos', 'c8', nReq ? String(nReq) : '')}
      ${tile('#/settings/backup', 'download', 'Backup', 'c7')}
      ${tile('#/placement', 'compass', 'Nivelamento', 'c7')}
    </div>
    ${cloudUser() || !cloudEnabled() ? '' : `<a class="btn block" href="#/login">${icon('user', 'sm')} Entrar na conta</a>`}`;
  el.addEventListener('click', e => { const b = e.target.closest('[data-det]'); if (b) openDetail(b.dataset.det); });
}
