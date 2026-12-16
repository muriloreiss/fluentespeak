// Lições: níveis, módulos, lições e chefões.
import { app } from '../state.js';
import { C, lessonStatus, bossStatus, lessonLearned, moduleSkipped, bossWon, nextStep } from '../content.js';
import { LEVEL_NAMES } from '../core/stats.js';
import { esc } from '../core/util.js';
import { icon, glyph, noEmoji } from '../ui/icons.js';
import { modal, toast, bar } from '../ui/dom.js';
import { startLesson, startBoss } from './run.js';

export function render(el) {
  const s = app.s;
  const step = nextStep(s);
  const cur = step ? (step.type === 'lesson' ? step.lesson.id : 'boss-' + step.mod.id) : null;
  const node = l => {
    const st = lessonStatus(s, l), learned = lessonLearned(s, l);
    const ic = st === 'done' ? 'check' : st === 'open' ? 'star' : 'lock';
    return `<div class="node ${st}"${l.id === cur ? ' id="cur"' : ''}><button class="node-btn" type="button" data-l="${l.id}" aria-label="${esc(l.title)}">${icon(ic, 'lg')}</button>${st !== 'done' && learned > 0 && learned < l.n ? `<span class="prog">${learned}/${l.n}</span>` : ''}<div class="node-label">${esc(l.title)}</div></div>`;
  };
  const bossNode = m => {
    const st = bossStatus(s, m);
    return `<div class="node boss ${st}"${'boss-' + m.id === cur ? ' id="cur"' : ''}><button class="node-btn" type="button" data-boss="${m.id}" aria-label="Avaliação do módulo">${st === 'locked' ? icon('lock', 'lg') : st === 'done' ? icon('check', 'lg') : icon('award', 'lg')}</button><div class="node-label">Avaliação<br>do módulo</div></div>`;
  };
  let html = `<div class="page-head"><h1>Lições</h1><p>O curso completo, do básico (A1) ao avançado (C2). Cada módulo termina com uma avaliação.</p></div>`;
  for (const L of C.levels) {
    const done = L.modules.filter(m => bossWon(s, m)).length;
    html += `<div class="level-head"><div class="level-badge">${L.id}</div><div class="grow"><h2>${LEVEL_NAMES[L.id]}</h2><div class="small muted">${done} de ${L.modules.length} ${L.modules.length === 1 ? 'módulo concluído' : 'módulos concluídos'}</div></div></div>`;
    L.modules.forEach((m, mi) => {
      const ld = m.lessons.filter(l => lessonStatus(s, l) === 'done').length;
      html += `<section class="card module"><div class="mod-head"><span class="mod-icon">${glyph(m.icon, 'book')}</span><div class="grow"><div class="tiny muted">Módulo ${mi + 1}${moduleSkipped(s, m) ? ' · liberado pelo teste' : ''}</div><h3>${esc(m.title)}</h3><div class="small muted">${esc(m.desc)}</div></div></div>
        <div class="row" style="margin-top:12px">${bar(ld / m.lessons.length, 'thin')}<span class="tiny muted">${ld}/${m.lessons.length}</span></div>
        <div class="nodes">${m.lessons.map(node).join('')}${bossNode(m)}</div></section>`;
    });
  }
  el.innerHTML = html;
  el.addEventListener('click', async e => {
    const lb = e.target.closest('[data-l]');
    if (lb) {
      const l = C.lessons[lb.dataset.l], st = lessonStatus(s, l);
      if (st === 'locked') return toast('Complete a lição anterior para desbloquear esta.', { emoji: '🔒' });
      const learned = lessonLearned(s, l);
      const go = await modal({
        title: l.title,
        body: `<p>${esc(l.goal)}.</p><p class="small">${l.n} frases · ${st === 'done' ? 'concluída' : learned ? `${learned} de ${l.n} aprendidas` : 'cerca de 6 minutos'}</p>`,
        actions: [{ label: 'Agora não', value: false }, { label: st === 'done' ? 'Praticar de novo' : learned ? 'Continuar' : 'Começar', kind: 'primary', value: true }]
      });
      if (go) startLesson(l.id);
      return;
    }
    const bb = e.target.closest('[data-boss]');
    if (bb) {
      const m = C.mods[bb.dataset.boss], st = bossStatus(s, m);
      if (st === 'locked') return toast('Conclua as lições do módulo para liberar a avaliação.', { emoji: '🔒' });
      const go = await modal({
        title: `Avaliação: ${m.title}`,
        body: `<p>Avaliação final do módulo “${esc(m.title)}”: 15 exercícios com o conteúdo de todas as lições.</p><p class="small">São permitidos até 2 erros; no terceiro, a avaliação é encerrada e pode ser refeita.</p>`,
        actions: [{ label: 'Agora não', value: false }, { label: st === 'done' ? 'Lutar de novo' : 'Enfrentar', kind: 'primary', value: true }]
      });
      if (go) startBoss(m.id);
    }
  });
  setTimeout(() => { const c = el.querySelector('#cur'); if (c) c.scrollIntoView({ block: 'center', behavior: 'smooth' }); }, 80);
}
