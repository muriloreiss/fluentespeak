// Teste de nivelamento adaptativo (A1 → C2).
import { app, save, today, answer, addTime } from '../state.js';
import { extra, nextStep } from '../content.js';
import { LEVELS, LEVEL_NAMES } from '../core/stats.js';
import { esc, shuffle, sample } from '../core/util.js';
import { icon, glyph, noEmoji } from '../ui/icons.js';
import { bar } from '../ui/dom.js';
import { say } from '../media/tts.js';
import { sfx } from '../media/sfx.js';

export const meta = { full: true };
const PER = 3;

export async function render(el) {
  const bank = await extra('placement');
  let li = 0, qi = 0, okHere = 0, passed = null, qs = [], t0 = Date.now(), answered = 0;
  const load = () => { qs = sample(bank[LEVELS[li]] || [], PER); qi = 0; okHere = 0; };
  const intro = () => {
    el.innerHTML = `<div class="onb"><div class="grow center stack" style="align-items:center">
      <div class="big-ic">${icon('target')}</div><h1>Teste de nivelamento</h1>
      <p class="muted" style="font-size:17px">São até ${LEVELS.length * PER} perguntas, que ficam mais difíceis conforme você acerta. Se não souber, toque em <b>Não sei</b>: chutar só atrapalha o resultado.</p></div>
      <button class="btn primary lg block" type="button" data-go>Começar o teste</button>
      <button class="btn ghost block" type="button" data-skip>${app.s.profile.placed ? 'Agora não' : 'Prefiro começar do zero'}</button></div>`;
  };
  const question = () => {
    const q = qs[qi];
    const order = shuffle(q.o.map((o, i) => i));
    const prog = (li * PER + qi) / (LEVELS.length * PER);
    el.innerHTML = `<div class="run"><div class="run-top"><button class="icon-btn" type="button" data-quit aria-label="Sair">${icon('x')}</button>${bar(prog)}<span class="chip">${LEVELS[li]}</span></div>
      <div class="run-body">
        ${q.audio ? `<div class="listen-hero">${sayBtnBig(q.audio)}</div>` : ''}
        <div class="ex-q">${esc(q.p).replace('___', '<span class="gap-blank">?</span>')}</div>
        <div class="opts">${order.map((i, k) => `<button class="opt" type="button" data-o="${i}"><span class="k">${k + 1}</span>${esc(q.o[i])}</button>`).join('')}</div>
      </div>
      <div class="run-foot"><button class="btn ghost block" type="button" data-o="-1">Não sei</button></div></div>`;
    if (q.audio) say(q.audio, { rate: app.s.settings.rate, accent: app.s.settings.accent });
  };
  const sayBtnBig = text => `<button class="say-btn" type="button" data-say="${esc(text)}" aria-label="Ouvir">${icon('vol')}</button>`;
  const pickAnswer = i => {
    const q = qs[qi];
    const ok = i === q.a;
    answered++;
    answer({ ok, type: q.audio ? 'listen_pick' : 'pt_pick', level: LEVELS[li], skills: q.audio ? ['listen'] : ['grammar', 'vocab'] });
    if (ok) { okHere++; sfx.tap(); }
    qi++;
    if (qi < qs.length) return question();
    if (okHere >= 2) { passed = LEVELS[li]; li++; if (li < LEVELS.length) { load(); return question(); } }
    result();
  };
  const result = () => {
    const s = app.s;
    // Refazer o teste nunca tranca de novo o que já estava liberado (nada do progresso se perde).
    const before = s.profile.placed;
    const kept = before && LEVELS.indexOf(before) > LEVELS.indexOf(passed || '') ? before : null;
    s.profile.placed = kept || passed;
    s.profile.placedAt = today();
    addTime((Date.now() - t0) / 1000);
    save(true);
    const next = passed ? LEVELS[Math.min(5, LEVELS.indexOf(passed) + 1)] : 'A1';
    const step = nextStep(s);
    const msg = !passed
      ? 'Você começará pelo início, para construir uma base sólida. O avanço será rápido.'
      : passed === 'C2'
        ? 'Impressionante! Você domina o inglês em nível avançado. Todas as lições estão liberadas para você praticar o que quiser.'
        : `Liberamos todo o conteúdo até o ${passed} para você revisar quando quiser. Seu próximo objetivo é o ${next}.`;
    const shown = kept ? `Desta vez o resultado ficou em ${passed || 'iniciante'}. O conteúdo até o ${kept}, liberado no teste anterior, continua liberado.` : msg;
    el.innerHTML = `<div class="onb"><div class="grow center stack" style="align-items:center">
      <div class="result-hero"><div class="e">${icon(passed ? 'trophy' : 'leaf')}</div></div>
      <p class="muted">Seu nível estimado</p><div class="level-badge" style="font-size:24px;min-width:72px;height:72px;border-radius:20px">${passed || 'A0'}</div>
      <h1>${passed ? LEVEL_NAMES[passed] : 'Iniciante'}</h1><p class="muted" style="font-size:17px">${esc(shown)}</p>
      ${step && step.optional ? '' : ''}</div>
      <button class="btn primary lg block" type="button" data-home>Ir para o início</button></div>`;
  };
  el.addEventListener('click', e => {
    const t = e.target;
    if (t.closest('[data-go]')) { load(); return question(); }
    // "Começar do zero" só vale para quem ainda não fez o teste: quem já tinha liberado conteúdo não perde nada.
    if (t.closest('[data-skip]')) { if (!app.s.profile.placed) { app.s.profile.placed = null; save(true); } location.hash = '#/home'; return; }
    if (t.closest('[data-home]')) { location.hash = '#/home'; return; }
    if (t.closest('[data-quit]')) { location.hash = '#/home'; return; }
    const o = t.closest('[data-o]');
    if (o && !o.disabled) { el.querySelectorAll('[data-o]').forEach(b => { b.disabled = true; }); pickAnswer(+o.dataset.o); }
  });
  const onKey = e => {
    if (e.target.closest && e.target.closest('input,textarea')) return;
    const n = parseInt(e.key, 10);
    if (n >= 1 && n <= 4) { const b = el.querySelectorAll('.opt')[n - 1]; if (b) b.click(); }
  };
  document.addEventListener('keydown', onKey);
  intro();
  return () => document.removeEventListener('keydown', onKey);
}
