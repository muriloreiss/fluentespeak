// Prova de nível: adaptativa (A1 → C2), com leitura, escuta, gramática e vocabulário.
// O resultado fica no histórico para acompanhar a evolução mês a mês.
import { app, save, today, answer, addTime, addXP, achievements } from '../state.js';
import { extra, currentLevel } from '../content.js';
import { LEVELS, LEVEL_NAMES } from '../core/stats.js';
import { EXAM } from '../core/exambank.js';
import { esc, shuffle, sample, fmtDay } from '../core/util.js';
import { icon } from '../ui/icons.js';
import { bar, confirmBox, confetti } from '../ui/dom.js';
import { say, stopSpeech } from '../media/tts.js';
import { sfx } from '../media/sfx.js';

export const meta = { full: true };
const PER = 5;
export const EXAM_EVERY = 30;

export async function render(el) {
  const s = app.s;
  const bank = {};
  let pl = {};
  try { pl = await extra('placement'); } catch { pl = {}; }
  for (const L of LEVELS) bank[L] = [...(pl[L] || []), ...(EXAM[L] || [])];
  const last = s.exams[s.exams.length - 1] || null;
  // Começa por baixo: na primeira prova, no máximo A2 (sobe 5 perguntas por nível se a pessoa for bem);
  // nas seguintes, no resultado da última prova. Nunca acima do ponto em que a pessoa está na Jornada.
  const cap = last ? last.level : 'A2', cur = currentLevel(s);
  const startLevel = LEVELS.indexOf(cur) >= 0 && LEVELS.indexOf(cur) < LEVELS.indexOf(cap) ? cur : cap;
  let li = Math.max(0, LEVELS.indexOf(startLevel)), qs = [], qi = 0, okHere = 0, right = 0, total = 0, t0 = 0;
  const tested = new Set(), passed = new Set(), parts = {};
  const load = () => { qs = sample(bank[LEVELS[li]], PER); qi = 0; okHere = 0; };

  const intro = () => {
    el.innerHTML = `<div class="onb"><div class="grow center stack" style="align-items:center">
      <div class="big-ic">${icon('grad')}</div><h1>Prova de nível</h1>
      <p class="muted" style="font-size:17px">Cerca de 10 minutos de gramática, vocabulário, leitura e escuta. Começa pelo básico e só fica mais difícil quando você acerta quase tudo; o resultado mostra seu nível de A1 a C2.</p>
      ${last ? `<div class="card" style="width:100%"><div class="row between"><span class="small muted">Última prova · ${esc(fmtDay(last.day))}</span><b>${esc(last.level)}</b></div></div>` : ''}
      <p class="small muted">Se não souber, toque em <b>Não sei</b>: chutar só atrapalha o resultado. Use fones para as questões de escuta.</p></div>
      <button class="btn primary lg block" type="button" data-go>Começar a prova</button>
      <a class="btn ghost block" href="#/progress/provas">Voltar</a></div>`;
  };
  const question = () => {
    if (!el.isConnected) return;
    const q = qs[qi], L = LEVELS[li];
    const order = shuffle(q.o.map((o, i) => i));
    const est = Math.max(total + (PER - qi), 15);
    el.innerHTML = `<div class="run"><div class="run-top"><button class="icon-btn" type="button" data-quit aria-label="Sair">${icon('x')}</button>${bar(total / est)}<span class="chip">${L}</span></div>
      <div class="run-body">
        ${q.audio ? `<div class="listen-hero"><button class="say-btn" type="button" data-say="${esc(q.audio)}" aria-label="Ouvir">${icon('vol')}</button></div>` : ''}
        <div class="ex-q">${esc(q.p).replace('___', '<span class="gap-blank">?</span>')}</div>
        <div class="opts">${order.map((i, k) => `<button class="opt" type="button" data-o="${i}" lang="en"><span class="k">${k + 1}</span>${esc(q.o[i])}</button>`).join('')}</div>
      </div>
      <div class="run-foot"><button class="btn ghost block" type="button" data-o="-1">Não sei</button></div></div>`;
    if (q.audio) say(q.audio, { rate: s.settings.rate, accent: s.settings.accent });
  };
  const pick = i => {
    const q = qs[qi], L = LEVELS[li];
    const ok = i === q.a;
    answer({ ok, type: q.audio ? 'listen_pick' : 'read_pick', level: L });
    total++; if (ok) { right++; okHere++; }
    sfx.tap();
    qi++;
    if (qi < qs.length) return question();
    // Fim do bloco deste nível: sobe, desce ou termina.
    parts[L] = [okHere, qs.length];
    tested.add(li);
    if (okHere >= Math.ceil(qs.length * 0.8)) {
      passed.add(li);
      if (li < LEVELS.length - 1 && !tested.has(li + 1)) { li++; load(); return question(); }
    } else if (li > 0 && !tested.has(li - 1) && !passed.has(li - 1)) { li--; load(); return question(); }
    finish();
  };
  const finish = () => {
    stopSpeech();
    const top = passed.size ? Math.max(...passed) : -1;
    const level = top >= 0 ? LEVELS[top] : 'A1';
    const rec = { day: today(), at: Date.now(), level, pre: top < 0, pct: total ? Math.round(right * 100 / total) : 0, parts };
    const prev = s.exams[s.exams.length - 1] || null;
    s.exams.push(rec);
    addXP(50); addTime((Date.now() - t0) / 1000); achievements(); save(true);
    import('../online/feed.js').then(m => m.postFeed('exam', level)).catch(() => {});
    const up = prev && LEVELS.indexOf(level) > LEVELS.indexOf(prev.level);
    const msg = !prev ? 'Este é o seu ponto de partida. Refaça a prova todo mês para acompanhar a evolução.'
      : up ? `Você subiu de ${prev.level} para ${level}. Bela evolução.`
        : level === prev.level ? `Mesmo nível da última prova (${prev.level}). Continue: a próxima subida está perto.`
          : `Na última prova o resultado foi ${prev.level}. Revise e tente de novo em alguns dias.`;
    const canSkip = top >= 0 && LEVELS.indexOf(s.profile.placed || '') < top;
    el.innerHTML = `<div class="run"><div class="run-body" style="justify-content:center">
      <div class="result-hero"><div class="e">${icon(up || !prev ? 'trophy' : 'grad')}</div>
        <div class="lv-badge">${level}</div><h1 style="margin-top:8px">${rec.pre ? 'Iniciante (A1 em formação)' : esc(LEVEL_NAMES[level])}</h1>
        <p class="muted" style="margin-top:6px">${esc(msg)}</p></div>
      <div class="card stack" style="margin-top:16px">${LEVELS.filter(L => parts[L]).map(L => `<div class="row"><b style="width:30px">${L}</b><div class="grow">${bar(parts[L][0] / parts[L][1], parts[L][0] >= 4 ? 'ok thin' : 'thin')}</div><span class="tiny muted">${parts[L][0]}/${parts[L][1]}</span></div>`).join('')}
        <p class="tiny muted">Acertos: ${rec.pct}% · +50 XP. Próxima prova recomendada em ${EXAM_EVERY} dias.</p></div>
      </div><div class="run-foot stack">
        ${canSkip ? `<button class="btn primary lg block" type="button" data-skip>Liberar as lições até o ${level}</button>` : ''}
        <a class="btn ${canSkip ? '' : 'primary lg'} block" href="#/cert/${rec.at}">${icon('award', 'sm')} Ver meu certificado</a>
        <a class="btn block" href="#/progress/provas">Ver minha evolução</a>
        <a class="btn ghost block" href="#/home">Voltar ao início</a></div></div>`;
    sfx.done(); if (up || !prev) confetti();
    el.querySelector('[data-skip]')?.addEventListener('click', () => { s.profile.placed = level; s.profile.placedAt = today(); save(true); location.hash = '#/path'; });
  };

  el.addEventListener('click', async e => {
    const t = e.target;
    if (t.closest('[data-go]')) { t0 = Date.now(); load(); return question(); }
    if (t.closest('[data-quit]')) {
      if (await confirmBox('Sair da prova?', 'O resultado só é registrado se você terminar.', 'Sair')) { stopSpeech(); location.hash = '#/progress/provas'; }
      return;
    }
    const o = t.closest('.opts .opt, [data-o="-1"]');
    if (o && !o.disabled) { el.querySelectorAll('.opt, [data-o="-1"]').forEach(b => { b.disabled = true; }); o.classList.add('sel'); setTimeout(() => pick(+o.dataset.o), 220); }
  });
  intro();
  return () => stopSpeech();
}
