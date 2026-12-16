// Perfil: tudo o que é "sobre você" num lugar só — números rápidos e os caminhos para
// progresso, metas, provas, conquistas, amigos e configurações.
import { app, today } from '../state.js';
import { currentLevel } from '../content.js';
import { streakNow, levelInfo, ACH } from '../core/gamify.js';
import { LEVEL_NAMES } from '../core/stats.js';
import { esc, nf } from '../core/util.js';
import { icon } from '../ui/icons.js';
import { bar } from '../ui/dom.js';
import { avatar } from '../ui/panels.js';
import { allStars } from '../games/list.js';
import { cloudUser } from '../cloud.js';
import { openDetail } from '../ui/details.js';

const row = (href, ic, t, d, extra = '') => `<a class="li click me-row" href="${href}"><span class="fn-ic">${icon(ic, 'sm')}</span><div class="grow"><b>${t}${extra}</b><div class="sub">${d}</div></div>${icon('right', 'sm')}</a>`;

export function render(el) {
  const s = app.s, d = today();
  const lv = levelInfo(s.xp.total), st = streakNow(s.streak, d);
  const eng = currentLevel(s), nFr = (s.social && s.social.friends || []).length, nReq = app.friendReqs || 0;
  const nAch = ACH.filter(a => s.achievements[a.id]).length;
  const user = cloudUser && cloudUser();
  el.innerHTML = `<div class="me-head">
      <a href="#/settings" class="me-av" aria-label="Mudar nome ou foto">${avatar(s.profile, 'lg')}</a>
      <div class="grow"><h1>${esc(s.profile.name || 'Você')}</h1>
        <p class="muted small">Inglês: <b>${eng}</b>${LEVEL_NAMES && LEVEL_NAMES[eng] ? ` · ${esc(LEVEL_NAMES[eng])}` : ''}${user ? ' · conta conectada' : ''}</p></div>
    </div>
    <button type="button" class="card stack me-xp click" data-det="xp"><div class="row between"><b>${icon('star', 'sm')} Nível de XP ${lv.level}</b><span class="small muted">${nf(lv.cur)} / ${nf(lv.need)} XP</span></div>${bar(lv.pct, 'gold')}</button>
    <div class="me-stats">
      <button type="button" data-det="streak"><b>${icon('flame', 'sm')}${st}</b><small>${st === 1 ? 'dia seguido' : 'dias seguidos'}</small></button>
      <a href="#/words"><b>${icon('book', 'sm')}${nf(Object.keys(s.cards).length)}</b><small>frases aprendidas</small></a>
      <a href="#/games"><b>${icon('star', 'sm')}${allStars(s)}</b><small>estrelas nos jogos</small></a>
    </div>
    <h2 class="me-sec">Seu progresso</h2>
    <div class="list me-list">
      ${row('#/words', 'book', 'Minhas frases', 'Todas as frases que você aprendeu, com áudio')}
      ${row('#/progress', 'chart', 'Meu progresso', 'Tempo de estudo, habilidades e previsão de fluência')}
      ${row('#/progress/metas', 'target', 'Metas e histórico', 'Metas do dia e dias em que você estudou')}
      ${row('#/progress/provas', 'grad', 'Provas de nível', 'Faça a prova e descubra seu nível de inglês')}
      ${row('#/progress/conquistas', 'trophy', 'Conquistas', `${nAch} de ${ACH.length} medalhas ganhas`)}
    </div>
    <h2 class="me-sec">Pessoas</h2>
    <div class="list me-list">
      ${row('#/friends', 'users', 'Amigos e ranking', nFr ? `${nFr} ${nFr === 1 ? 'amigo' : 'amigos'} · liga da semana e desafios` : 'Adicione amigos e dispute a liga da semana', nReq ? ` <span class="tile-badge">${nReq}</span>` : '')}
    </div>
    <h2 class="me-sec">App</h2>
    <div class="list me-list">
      ${row('#/settings', 'gear', 'Configurações', 'Nome e foto, meta diária, lembrete, som, voz e tema')}
      ${row('#/settings/backup', 'download', 'Backup do progresso', 'Guarde ou passe seu progresso para outro aparelho')}
      ${row('#/placement', 'compass', 'Teste de nivelamento', 'Descubra por onde começar as lições')}
    </div>`;
  el.addEventListener('click', e => { const b = e.target.closest('[data-det]'); if (b) openDetail(b.dataset.det); });
}
