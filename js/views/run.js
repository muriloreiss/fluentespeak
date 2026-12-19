// Player: lições, sessão do dia, revisão, treinos e chefão.
import { app, save, today, addXP, answer, grade, addTime, bump, maxDaily, achievements, activity, speakScore, noteMiss, hist, missIds } from '../state.js';
import { C, loadModule, loadDict, ensureItems, glossFocus, nextStep, extra } from '../content.js';
import { lessonQueue, reviewSpec, planSession, pickType, dueList, weakList } from '../core/session.js';
import { XP } from '../core/gamify.js';
import { MODULES_PER_LEVEL } from '../core/stats.js';
import { shuffle, sample, uid, esc, pick } from '../core/util.js';
import { diffMark, findFocus, words } from '../core/text.js';
import { icon, glyph, noEmoji } from '../ui/icons.js';
import { fafa } from '../ui/fafa.js';
import { toast, confirmBox, confetti, bar, modal } from '../ui/dom.js';
import { sent, sayBtn, scoredWords, grammarCard } from '../ui/widgets.js';
import { sfx } from '../media/sfx.js';
import { say, stopSpeech } from '../media/tts.js';
import { voice } from '../media/voice.js';
import { buildExercise, matchPairsCount, playItem, buildOrder } from './exercises.js';
import { whyWrong } from '../core/twins.js';
import { go } from '../app.js';

export const meta = { full: true };
let R = null;
const PRAISE = ['Isso!', 'Certinho.', 'Boa!', 'Acertou.', 'Exato.', 'É isso aí.'];
export const speakOK = () => voice.available() && (app.s.ui.micOffUntil || 0) < Date.now();
const O = () => ({ speak: speakOK(), audio: !app.s.settings.noAudio });

function newRun(o) {
  return { id: uid(), kind: o.kind, title: o.title, lesson: o.lesson || null, mod: o.mod || null, q: o.q, i: 0, res: {}, learn: o.learn || [],
    xp: 0, combo: 0, best: 0, ok: 0, bad: 0, t0: Date.now(), ms: 0, hearts: o.hearts == null ? null : o.hearts, hp: o.hp == null ? null : o.hp };
}
function begin(run) { R = run; app.s.active = run; save(true); go('#/run'); }
async function prepare() { await loadDict(); }
const fail = () => toast('Não consegui abrir o conteúdo agora. Verifique a conexão e tente de novo.', { kind: 'bad' });

export async function startLesson(lid) {
  const l = C.lessons[lid];
  if (!l) return toast('Lição não encontrada.', { kind: 'bad' });
  try { await loadModule(l.mod); await prepare(); } catch { return fail(); }
  l.items.forEach(glossFocus);
  const fresh = l.items.filter(i => !app.s.cards[i.id]).map(i => i.id);
  let q, learn = [];
  if (fresh.length) { learn = fresh; q = lessonQueue({ lesson: l, ids: fresh, items: C.items, o: O(), withGrammar: true }); }
  else { let last = null; q = shuffle(l.items).map(it => { const sp = reviewSpec(app.s.cards[it.id], it, O(), Math.random, last); last = sp.t; return sp; }); }
  begin(newRun({ kind: 'lesson', title: l.title, lesson: lid, mod: l.mod, q, learn }));
}

// Pacote temático: aprende as frases novas (ou pratica, se já aprendeu todas).
export async function startPack(pid) {
  let packs;
  try { packs = await extra('packs'); await prepare(); } catch { return fail(); }
  const p = packs.find(x => x.id === pid);
  if (!p) return toast('Pacote não encontrado.', { kind: 'bad' });
  const items = p.items.map(i => C.items[i.id]).filter(Boolean);
  items.forEach(glossFocus);
  const fresh = items.filter(i => !app.s.cards[i.id]).map(i => i.id);
  let q, learn = [];
  if (fresh.length) { learn = fresh; q = lessonQueue({ lesson: null, ids: fresh, items: C.items, o: O(), withGrammar: false }); }
  else { let last = null; q = shuffle(items).map(it => { const sp = reviewSpec(app.s.cards[it.id], it, O(), Math.random, last); last = sp.t; return sp; }); }
  begin(newRun({ kind: 'lesson', title: `${p.title} · ${p.level}`, q, learn }));
}

export async function startSession() {
  const s = app.s;
  try { await ensureItems(Object.keys(s.cards)); await prepare(); } catch { return fail(); }
  const step = nextStep(s);
  let lesson = null, fresh = [];
  if (step && step.type === 'lesson') {
    try { await loadModule(step.lesson.mod); } catch { return fail(); }
    lesson = C.lessons[step.lesson.id];
    lesson.items.forEach(glossFocus);
    fresh = lesson.items.filter(i => !s.cards[i.id]).map(i => i.id);
  }
  const plan = planSession({ cards: s.cards, today: today(), goalMin: s.profile.goal, exists: id => !!C.items[id], newAvailable: fresh.length });
  const o = O();
  const revs = [];
  let last = null;
  for (const id of plan.reviews) { const sp = reviewSpec(s.cards[id], C.items[id], o, Math.random, last); last = sp.t; revs.push(sp); }
  const newIds = fresh.slice(0, plan.newCount);
  const half = Math.ceil(revs.length / 2);
  let q = revs.slice(0, half);
  if (newIds.length) q = q.concat(lessonQueue({ lesson, ids: newIds, items: C.items, o, withGrammar: lesson.items.every(i => !s.cards[i.id]) }));
  q = q.concat(revs.slice(half));
  if (!q.length) {
    if (step && step.type === 'boss') return startBoss(step.mod.id);
    return toast('Suas atividades de hoje estão em dia. Você pode praticar com um jogo ou uma conversa.', { kind: 'ok', ms: 4000 });
  }
  if (plan.backlog) toast(`Você tem ${plan.due} revisões acumuladas. Hoje o foco é recuperar a memória.`, { emoji: '🧠', ms: 5000 });
  begin(newRun({ kind: 'session', title: 'Estudo do dia', lesson: newIds.length ? lesson.id : null, mod: lesson ? lesson.mod : null, q, learn: newIds }));
}

export async function startReview(ids = null, title = 'Revisão') {
  const s = app.s;
  try { await ensureItems(Object.keys(s.cards)); await prepare(); } catch { return fail(); }
  const exists = id => !!C.items[id];
  let list = ids ? ids.filter(exists) : dueList(s.cards, today(), exists).slice(0, 20);
  if (!list.length) list = weakList(s.cards, today(), new Set(), exists).slice(0, 15);
  if (!list.length) list = sample(Object.keys(s.cards).filter(exists), 15);
  if (!list.length) { toast('Você ainda não tem frases para revisar. Comece pelas primeiras lições.', { emoji: '🌱' }); return startSession(); }
  list.forEach(id => glossFocus(C.items[id]));
  const o = O();
  let last = null;
  const q = list.map(id => { const sp = reviewSpec(s.cards[id], C.items[id], o, Math.random, last); last = sp.t; return sp; });
  begin(newRun({ kind: 'review', title, q }));
}

// Treino com tipos específicos (fala, ditado...) a partir das frases aprendidas.
export async function startDrill(type, title) {
  const s = app.s;
  // Escolher o treino de fala desfaz a pausa temporária de 15 min ("Não posso falar agora").
  if ((type === 'speak' || type === 'speak_pt') && s.ui.micOffUntil > Date.now() && s.ui.micOffUntil - Date.now() < 3600000) s.ui.micOffUntil = 0;
  if ((type === 'speak' || type === 'speak_pt') && !speakOK()) {
    const msg = voice.denied ? 'O microfone está bloqueado. Libere nas permissões do navegador e recarregue a página.'
      : !voice.available() ? 'Este navegador não dá acesso ao microfone. Use o Chrome, o Edge ou o Safari atualizados.'
        : 'Os exercícios de fala estão desativados. Ative em Configurações > Microfone.';
    return toast(msg, { kind: 'bad', ms: 5500 });
  }
  try { await ensureItems(Object.keys(s.cards)); await prepare(); } catch { return fail(); }
  let ids = weakList(s.cards, -1, new Set(), id => !!C.items[id]).slice(0, 40);
  if (ids.length < 4) {
    const st = nextStep(s);
    if (st && st.type === 'lesson') { try { await loadModule(st.lesson.mod); } catch { return fail(); } ids = ids.concat((C.lessons[st.lesson.id].items || []).map(i => i.id)); }
  }
  ids = sample([...new Set(ids)], 10);
  if (!ids.length) return toast('Ainda não há frases para treinar.', { kind: 'bad' });
  const q = ids.map(id => ({ t: type, id, lvl: 3 }));
  begin(newRun({ kind: 'practice', title, q }));
}

// Meus erros: só as frases que a pessoa errou e ainda não acertou 2 vezes seguidas.
export async function startErrors() {
  const s = app.s;
  try { await ensureItems(Object.keys(s.cards)); await prepare(); } catch { return fail(); }
  const ids = missIds(s).filter(id => s.cards[id] && C.items[id]);
  if (!ids.length) return toast('Nenhum erro guardado agora. Continue assim!', { emoji: '🎯', kind: 'ok' });
  return startReview(ids.slice(0, 20), 'Meus erros');
}
export const errorCount = () => missIds(app.s).filter(id => app.s.cards[id]).length;

export async function startBoss(mid) {
  const m = C.mods[mid];
  if (!m) return;
  try { await loadModule(mid); await prepare(); } catch { return fail(); }
  const items = m.lessons.flatMap(l => C.lessons[l.id].items || []);
  const o = O();
  let last = null;
  const q = sample(items, Math.min(15, items.length)).map((it, k) => {
    const t = pickType(k % 3 === 0 ? 2 : 3, it, o, Math.random, last); last = t;
    return { t, id: it.id, lvl: 3, rev: app.s.cards[it.id] ? 1 : 0 };
  });
  begin(newRun({ kind: 'boss', title: 'Avaliação: ' + m.title, mod: mid, q, hearts: 3, hp: 100 }));
}
export function resumeRun() { if (app.s.active) { R = app.s.active; go('#/run'); } }
export function discardRun() { app.s.active = null; R = null; save(true); }

// ---------- tela do player ----------
let root = null, current = null, locked = false, exStart = 0, hintsUsed = 0;

// Dificuldade que acompanha a pessoa: errou 2 das últimas 3 → os próximos exercícios ficam um nível mais
// fáceis até ela acertar de novo; acertando muito em sequência na revisão → pula o reconhecimento fácil.
function adapt(spec) {
  if (!R || R.kind === 'boss' || spec.adj || !spec.id || ['intro', 'grammar', 'match'].includes(spec.t)) return;
  const it = C.items[spec.id];
  if (!it) return;
  const last = (R.recent || []).slice(-3);
  const struggling = last.length >= 2 && last.filter(x => !x).length >= 2;
  let lvl = spec.lvl || 2;
  if (struggling && lvl >= 2) lvl--;
  else if (!struggling && spec.rev && lvl === 1 && R.combo >= 6) lvl = 2;
  else return;
  spec.adj = 1; spec.lvl = lvl;
  spec.t = pickType(lvl, it, O(), Math.random, spec.t);
  delete spec.o; delete spec.why; delete spec.ch;
  if (struggling && !R.eased) { R.eased = 1; toast('Vamos com calma: os próximos exercícios ficam um pouco mais fáceis até você pegar o jeito.', { emoji: '🧩', ms: 4500 }); }
}
const $ = s => root.querySelector(s);
const persist = () => { app.s.active = R; save(); };

function specValid(sp) {
  if (sp.t === 'grammar') return !!(C.lessons[sp.lesson] && C.lessons[sp.lesson].g);
  if (sp.t === 'match') return matchPairsCount(sp) >= 3;
  return !!C.items[sp.id];
}

export async function render(el) {
  if (!R || !app.s.active || app.s.active.id !== R.id) R = app.s.active;
  if (!R) { location.hash = '#/home'; return; }
  root = el;
  el.innerHTML = '<div class="empty">Carregando…</div>';
  try {
    const ids = [];
    for (const sp of R.q) { if (sp.id) ids.push(sp.id); if (sp.ids) ids.push(...sp.ids); }
    await ensureItems(ids);
    const mods = new Set(R.q.filter(x => x.lesson && C.lessons[x.lesson]).map(x => C.lessons[x.lesson].mod));
    if (R.lesson && C.lessons[R.lesson]) mods.add(C.lessons[R.lesson].mod);
    await Promise.all([...mods].map(loadModule));
    await prepare();
  } catch { fail(); location.hash = '#/home'; return; }
  for (const id of new Set(R.q.map(x => x.id).filter(Boolean))) if (C.items[id]) glossFocus(C.items[id]);
  const boss = R.kind === 'boss' && C.mods[R.mod];
  el.innerHTML = `<div class="run" data-kind="${R.kind}"${boss ? ' data-notap' : ''}>
    <div class="run-top"><button class="icon-btn" type="button" data-quit aria-label="Sair">${icon('x')}</button><div class="bar" id="rbar"><i></i></div><div id="rmeta" class="row" style="gap:8px"></div></div>
    ${boss ? `<div class="boss-bar"><div class="boss-ava" id="bava">${icon('award')}</div><div class="grow"><div class="row between"><b>Avaliação: ${esc(boss.title)}</b><span class="tiny muted" id="bhpt"></span></div><div class="bar boss-hp" id="bhp"><i></i></div></div></div>` : ''}
    <div class="run-body" id="rbody"></div><div class="run-foot" id="rfoot"></div></div>`;
  $('[data-quit]').addEventListener('click', quit);
  const onKey = e => {
    if (!root || !document.body.contains(root)) return;
    if (document.querySelector('.modal-wrap')) return;
    const typing = e.target.closest && e.target.closest('input, textarea');
    if (e.key === 'Escape') { quit(); return; }
    if (e.key === 'Enter' && !e.shiftKey) {
      const b = $('#rnext') || ($('#rcheck') && !$('#rcheck').disabled ? $('#rcheck') : null) || $('#rcont');
      if (b && !(typing && b.id !== 'rcheck')) { e.preventDefault(); b.click(); }
      return;
    }
    if (typing) return;
    const n = parseInt(e.key, 10);
    if (n >= 1 && n <= 4) { const b = root.querySelectorAll('#rbody .opts .opt')[n - 1]; if (b && !b.disabled) b.click(); }
    if (e.key === ' ') { const m = root.querySelector('#rbody [data-main]'); if (m) { e.preventDefault(); m.click(); } }
  };
  document.addEventListener('keydown', onKey);
  window.__fluente.run = () => (R ? { spec: R.q[R.i], item: R.q[R.i] && C.items[R.q[R.i].id], kind: R.kind, i: R.i, n: R.q.length } : null);
  window.__fluente.solve = solveCurrent;
  show();
  return () => { document.removeEventListener('keydown', onKey); stopSpeech(); if (current && current.destroy) current.destroy(); root = null; };
}

// Usado pelos testes automáticos: diz como responder o exercício atual.
function solveCurrent() {
  if (!R || !R.q[R.i]) return null;
  const sp = R.q[R.i], it = C.items[sp.id];
  if (sp.t === 'grammar' || sp.t === 'intro') return { t: sp.t, cont: true };
  if (sp.t === 'listen_pick' || sp.t === 'read_pick') return { t: sp.t, opt: sp.o.indexOf(it.pt) };
  if (sp.t === 'pt_pick') return { t: sp.t, opt: sp.o.indexOf(it.en) };
  if (sp.t === 'gap') return { t: sp.t, opt: sp.o.indexOf(findFocus(it.en, it.f).text) };
  if (sp.t === 'build' || sp.t === 'listen_build') return { t: sp.t, tiles: buildOrder(sp, it) };
  if (sp.t === 'type' || sp.t === 'dictation') return { t: sp.t, text: it.en };
  if (sp.t === 'speak' || sp.t === 'speak_pt') return { t: sp.t, speak: true };
  return { t: sp.t, match: true };
}

function updateTop() {
  if (!root || !R) return;
  const b = $('#rbar i');
  if (b) b.style.width = Math.round(Math.min(1, R.i / Math.max(1, R.q.length)) * 100) + '%';
  let meta = R.combo >= 2 ? `<span class="combo">${icon('flame', 'sm')}${R.combo}</span>` : '';
  if (R.hearts != null) meta += `<span class="hearts">${[0, 1, 2].map(k => `<span class="${k < R.hearts ? '' : 'off'}">${icon('heart', 'sm')}</span>`).join('')}</span>`;
  $('#rmeta').innerHTML = meta;
  if (R.kind === 'boss') { const hp = $('#bhp i'); if (hp) hp.style.width = Math.max(0, R.hp) + '%'; const t = $('#bhpt'); if (t) t.textContent = `${Math.ceil(Math.max(0, R.hp))}/100`; }
}

function show() {
  if (!root || !R) return;
  locked = false;
  while (R.i < R.q.length && !specValid(R.q[R.i])) R.i++;
  if (R.i >= R.q.length || (R.kind === 'boss' && R.hp <= 0)) return finish();
  const spec = R.q[R.i];
  if ((spec.t === 'speak' || spec.t === 'speak_pt') && !speakOK()) { spec.t = pickType(2, C.items[spec.id], { speak: false, audio: !app.s.settings.noAudio }); delete spec.o; }
  adapt(spec);
  updateTop();
  exStart = Date.now();
  hintsUsed = 0;
  if (current && current.destroy) current.destroy();
  current = buildExercise(spec, { boss: R.kind === 'boss', speak: speakOK() });
  const body = $('#rbody');
  body.style.animation = 'none'; void body.offsetHeight; body.style.animation = '';
  body.innerHTML = current.html;
  const foot = $('#rfoot');
  // "Não sei": em todo exercício com resposta. Conta como erro e mostra a resposta certa (melhor que chutar).
  const canDunno = !['intro', 'grammar', 'match'].includes(spec.t);
  const dunno = canDunno ? '<button class="btn ghost lg" type="button" id="rdunno">Não sei</button>' : '';
  // Dica: ajuda a chegar na resposta (molde com as primeiras letras, 50/50, próxima peça), mas o acerto
  // com dica vale menos. Na avaliação do módulo não tem dica: lá é para mostrar o que já sabe.
  const hint = current.hint && R.kind !== 'boss' ? `<button class="btn ghost lg hint-btn" type="button" id="rhint" aria-label="Dica">${icon('bulb', 'sm')}<span>Dica</span></button>` : '';
  if (current.foot === 'check') foot.innerHTML = `<div class="foot-row">${dunno}${hint}<button class="btn primary lg grow" type="button" id="rcheck" disabled>Verificar</button></div>`;
  else if (current.foot === 'continue') foot.innerHTML = `<button class="btn primary lg block" type="button" id="rcont">${esc(current.contLabel || 'Continuar')}</button>`;
  else foot.innerHTML = canDunno ? `<div class="foot-row">${dunno}${hint}</div>` : '';
  const withHint = res => (hintsUsed && res && !res.neutral ? { ...res, hinted: true } : res);
  const api = {
    ready: on => { const b = $('#rcheck'); if (b) b.disabled = !on; },
    submit: res => onResult(withHint(res)),
    check: () => { const r = current.check && current.check(); if (r) onResult(withHint(r)); },
    skipSpeak: () => {
      app.s.ui.micOffUntil = Date.now() + 15 * 60000; save();
      spec.t = pickType(2, C.items[spec.id], { speak: false, audio: !app.s.settings.noAudio }); delete spec.o;
      toast('Exercícios de fala pausados por 15 minutos.', { emoji: '🔇' });
      show();
    }
  };
  const ck = $('#rcheck');
  if (ck) ck.addEventListener('click', () => api.check());
  const ct = $('#rcont');
  if (ct) ct.addEventListener('click', () => onResult({ neutral: true }));
  const hb = $('#rhint');
  if (hb) hb.addEventListener('click', () => {
    if (locked) return;
    const more = current.hint();
    hintsUsed++;
    sfx.tap();
    if (!more) hb.disabled = true;
  });
  const dn = $('#rdunno');
  if (dn) dn.addEventListener('click', () => {
    if (current && current.destroy) current.destroy();
    $('#rbody').querySelectorAll('button, textarea, input').forEach(b => { b.disabled = true; });
    onResult({ ok: false, dunno: true });
  });
  current.mount(body, api);
  persist();
}

function onResult(res) {
  if (locked || !R) return;
  locked = true;
  const spec = R.q[R.i];
  const sec = Math.min(60, (Date.now() - exStart) / 1000);
  R.ms += sec * 1000; addTime(sec);
  if (res.neutral) { R.i++; persist(); return show(); }
  const it = C.items[spec.id];
  answer({ ok: res.ok, type: spec.t, level: it ? it.lv : 'A1' });
  const isSpeak = spec.t === 'speak' || spec.t === 'speak_pt';
  if (isSpeak && res.score != null) speakScore(res.score, it ? it.nw : 0);
  const key = spec.id || 'm' + R.i;
  const r = R.res[key] || (R.res[key] = { miss: 0 });
  let gain = 0;
  R.recent = [...(R.recent || []), !!res.ok].slice(-6);
  if (res.ok && res.hinted) {
    // Acertou com dica: conta como acerto, mas vale metade do XP, não aumenta a sequência e a frase
    // volta mais cedo na revisão (a memória ainda não está firme).
    R.ok++; r.hint = 1;
    gain = Math.ceil(XP.correct / 2);
    sfx.ok();
  } else if (res.ok) {
    R.ok++; R.combo++; R.best = Math.max(R.best, R.combo);
    gain = XP.correct + (R.combo % XP.comboEvery === 0 ? XP.comboBonus : 0);
    if (R.combo % 5 === 0) sfx.combo(); else sfx.ok();
    try { if (navigator.vibrate) navigator.vibrate(12); } catch { /* ok */ }
    maxDaily('combo', R.combo);
    if (R.combo > (app.s.stats.bestCombo || 0)) app.s.stats.bestCombo = R.combo;
  } else {
    R.bad++; R.combo = 0; r.miss++;
    sfx.bad();
    try { if (navigator.vibrate) navigator.vibrate(35); } catch { /* ok */ }
  }
  if (it && spec.id && spec.t !== 'match' && !isSpeak && !(res.ok && res.hinted)) noteMiss(spec.id, !!res.ok);
  if (spec.rev && !r.g && it) {
    r.g = 1;
    grade(spec.id, res.ok ? (res.typo || res.partial || res.hinted ? 2 : 3) : isSpeak ? 2 : 1);
    app.s.stats.reviews++;
    bump('reviews');
  }
  if (!res.ok && R.kind !== 'boss' && it && spec.t !== 'match' && !isSpeak && (r.rq || 0) < 2) {
    r.rq = (r.rq || 0) + 1;
    const lvl = Math.max(1, (spec.lvl || 2) - 1);
    const t = pickType(lvl, it, O(), Math.random, spec.t);
    const pos = Math.min(R.q.length, R.i + 3 + Math.floor(Math.random() * 3));
    // Errou a mesma frase pela 2ª vez: antes de tentar de novo, ela é ensinada outra vez (com as partes).
    const again = r.miss >= 2 && !r.re ? [{ t: 'intro', id: spec.id, again: 1 }] : [];
    if (again.length) r.re = 1;
    R.q.splice(pos, 0, ...again, { t, id: spec.id, lvl });
  }
  let bossEnd = null;
  if (R.kind === 'boss') {
    if (res.ok) {
      const crit = (res.score >= 90) || R.combo >= 4;
      R.hp = Math.max(0, R.hp - (crit ? 12 : 8.5));
      sfx.hit();
      const a = $('#bava');
      if (a) { a.classList.remove('hit'); void a.offsetWidth; a.classList.add('hit'); }
      
      if (R.hp <= 0) bossEnd = 'win';
    } else { R.hearts--; if (R.hearts <= 0) bossEnd = 'lose'; }
  }
  if (gain) { R.xp += gain; addXP(gain); }
  persist(); updateTop();
  feedback(res, spec, it, bossEnd);
}

function feedback(res, spec, it, bossEnd) {
  const foot = $('#rfoot');
  if (!foot) return;
  const ok = !!res.ok;
  let body = '';
  if (spec.t !== 'match' && it) {
    const en = res.expected || it.en;
    let mark;
    if (res.words) mark = scoredWords(res.words);
    else if (!ok && res.given) mark = diffMark(res.given, en).map(t => (t.w ? `<span class="${t.ok ? '' : 'miss'}">${esc(t.t)}</span>` : esc(t.t))).join('');
    else mark = sent(en);
    // Errou de um jeito "clássico" (concordância, preposição, tempo verbal…): explica a regra na hora.
    const why = !ok && (res.why || (res.given ? whyWrong(res.given, it.en, it.alt || []) : ''));
    body = `${res.typo && res.fixes ? `<div class="typo">Atenção à escrita: ${res.fixes.map(([a, b]) => `<s>${esc(a)}</s> → <b>${esc(b)}</b>`).join(', ')}</div>` : ''}
      <div class="ans">${sayBtn(en, { sm: true })}<span>${mark}</span></div><div class="ans-pt">${esc(it.pt)}</div>
      ${!ok && res.given && !res.words ? `<div class="small muted" style="margin:-6px 0 10px">Você respondeu: ${esc(res.given)}</div>` : ''}
      ${why ? `<div class="fb-why">${icon('bulb', 'sm')}<span><b>Por quê:</b> ${esc(why)}</span></div>` : ''}`;
    // Errou: oferece a explicação da lição dessa frase (entender o erro, não só ver a resposta).
    const g = !ok && it.lesson && C.lessons[it.lesson] && C.lessons[it.lesson].g;
    if (g) body += `<button class="link small fb-rule" type="button" data-rule>${icon('bulb', 'sm')} Ver a regra: ${esc(g.t)}</button>`;
  }
  const title = ok ? (res.hinted ? 'Certo, com dica! Na próxima, tente sem.' : res.typo ? 'Quase perfeito!' : pick(PRAISE)) : res.dunno ? 'Tudo bem, a resposta é:' : spec.t === 'match' ? 'Revise estes pares' : (spec.t === 'speak' || spec.t === 'speak_pt') ? 'Esta frase será praticada novamente' : 'Resposta correta:';
  foot.innerHTML = `<div class="fb ${ok ? 'ok' : 'bad'}"><h3>${icon(ok ? 'check' : 'x')} ${esc(title)}</h3>${body}<button class="btn ${ok ? 'ok' : 'bad'} lg block" type="button" id="rnext">Continuar</button></div>`;
  $('#rnext').addEventListener('click', () => { if (bossEnd) return finish(bossEnd); R.i++; persist(); show(); });
  const rule = foot.querySelector('[data-rule]');
  if (rule) rule.addEventListener('click', () => {
    const g = C.lessons[it.lesson].g;
    modal({ title: '', body: grammarCard(g).replace(/^<div class="ex-label">[\s\S]*?<\/div>/, ''), actions: [{ label: 'Entendi', kind: 'primary', value: true }] });
  });
  try { $('#rnext').focus({ preventScroll: true }); } catch { /* ok */ }
  if (it && !ok && app.s.settings.autoplay && spec.t !== 'match') playItem(it);
}

async function quit() {
  if (!R) { location.hash = '#/home'; return; }
  if (R.kind === 'boss') {
    if (await confirmBox('Encerrar a avaliação?', 'Você pode refazê-la quando quiser.', 'Encerrar', true)) { discardRun(); location.hash = '#/home'; }
    return;
  }
  if (await confirmBox('Sair agora?', 'Seu progresso nesta lição fica guardado. Você pode continuar depois pelo Início.', 'Sair')) { persist(); save(true); location.hash = '#/home'; }
}

function finish(bossEnd = null) {
  if (!R) return;
  const s = app.s, run = R;
  if (run.kind === 'boss' && !bossEnd) bossEnd = run.hp <= 0 ? 'win' : 'lose';
  let bonus = 0;
  for (const id of run.learn) { if (s.cards[id]) continue; const rr = run.res[id] || {}, miss = rr.miss || 0; grade(id, miss === 0 && !rr.hint ? 3 : miss <= 1 ? 2 : 1); }
  let lessonFinished = false;
  if (run.lesson && C.lessons[run.lesson] && C.lessons[run.lesson].items) {
    const l = C.lessons[run.lesson];
    const learned = l.items.filter(i => s.cards[i.id]).length;
    const p = s.progress.lessons[l.id] || (s.progress.lessons[l.id] = { n: 0, done: 0 });
    p.n = learned;
    if (learned >= l.items.length && !p.done) { p.done = today(); s.stats.lessons++; hist('lessons'); bonus += XP.lesson; lessonFinished = true; import('../online/feed.js').then(m => m.postFeed('lesson', l.id)).catch(() => {}); }
  }
  const perfect = run.bad === 0 && run.ok >= 5 && run.kind !== 'boss';
  if (perfect) { s.stats.perfect++; bonus += XP.perfect; bump('perfect'); }
  if (run.kind === 'session' && !s.daily.session) { bump('session'); bonus += XP.session; }
  if (run.kind === 'boss' && bossEnd === 'win') {
    if (!s.progress.bosses[run.mod]) { s.progress.bosses[run.mod] = { won: today() }; s.stats.bosses++; }
    bonus += XP.boss;
    const m = C.mods[run.mod];
    const lv = C.modList.filter(x => x.level === m.level);
    if (lv.length >= MODULES_PER_LEVEL && lv.every(x => s.progress.bosses[x.id])) s.progress.levels[m.level] = { done: today() };
  }
  if (bonus) { run.xp += bonus; addXP(bonus); }
  activity();
  const got = achievements();
  s.active = null; R = null;
  save(true);
  summary(run, bossEnd, perfect, lessonFinished, got);
}

function summary(run, bossEnd, perfect, lessonFinished, got) {
  if (!root) return;
  const acc = run.ok + run.bad ? Math.round(run.ok * 100 / (run.ok + run.bad)) : 100;
  const lose = bossEnd === 'lose';
  const title = lose ? 'Avaliação não concluída' : bossEnd === 'win' ? 'Avaliação concluída!' : run.kind === 'session' ? 'Estudo do dia concluído!' : run.kind === 'lesson' ? (lessonFinished ? 'Lição concluída!' : 'Treino concluído!') : 'Treino concluído!';
  const tot = run.ok + run.bad;
  const sub = lose ? 'Tente de novo quando quiser.' : bossEnd === 'win' ? 'Próximo módulo liberado.'
    : !tot ? ''
      : perfect ? `${tot} de ${tot}`
        : `${run.ok} de ${tot}`;
  const secs = Math.round(run.ms / 1000);
  const time = secs < 60 ? `${secs}s` : `${Math.round(secs / 60)} min`;
  const st = nextStep(app.s);
  // Frases erradas nesta rodada, para ouvir de novo e treinar.
  const missed = Object.keys(run.res).filter(k => run.res[k].miss > 0 && C.items[k]).slice(0, 8).map(k => C.items[k]);
  const trainIds = missed.map(it => it.id).filter(id => app.s.cards[id]);
  let buttons;
  if (lose) buttons = `<button class="btn primary lg block" type="button" data-again>Tentar de novo</button><button class="btn ghost block" type="button" data-home>Voltar ao início</button>`;
  else if (st && st.type === 'lesson' && (run.kind === 'lesson' || run.kind === 'boss')) buttons = `<button class="btn primary lg block" type="button" data-next="${st.lesson.id}">Próxima lição ${icon('arrow', 'sm')}</button><button class="btn ghost block" type="button" data-home>Voltar ao início</button>`;
  else if (st && st.type === 'boss' && run.kind !== 'boss') buttons = `<button class="btn primary lg block" type="button" data-boss="${st.mod.id}">Iniciar avaliação do módulo</button><button class="btn ghost block" type="button" data-home>Voltar ao início</button>`;
  else buttons = `<button class="btn primary lg block" type="button" data-home>Continuar</button>`;
  root.innerHTML = `<div class="run"><div class="run-body" style="justify-content:center">
    <div class="result-hero"><div class="res-fafa">${fafa({ mood: lose ? 'sad' : perfect || bossEnd === 'win' ? 'party' : acc >= 80 ? 'happy' : 'think', size: 120 })}</div><h1 style="margin-top:8px">${esc(title)}</h1><p class="muted" style="margin-top:6px">${esc(sub)}</p></div>
    <div class="stat-grid" style="margin-top:18px">
      <div class="stat-card"><small>XP ganho</small><div class="big-num" style="color:var(--gold)">+${run.xp}</div></div>
      <div class="stat-card"><small>Acertos</small><div class="big-num">${acc}%</div></div>
      <div class="stat-card"><small>Tempo</small><div class="big-num">${time}</div></div>
      <div class="stat-card"><small>Maior sequência</small><div class="big-num">${run.best}</div></div>
    </div>
    ${missed.length ? `<div class="sec-title"><h2>Para revisar</h2>${trainIds.length ? '<button class="link small" type="button" data-train>Treinar agora</button>' : ''}</div>
      <div class="card tight miss-list">${missed.map(it => `<div class="miss-it">${sayBtn(it.en, { sm: true })}<div class="grow"><b lang="en">${esc(it.en)}</b><div class="small muted">${esc(it.pt)}</div></div></div>`).join('')}</div>` : ''}
    ${got.length ? `<div class="sec-title"><h2>Conquistas novas</h2></div><div class="ach">${got.map(a => `<div class="ach-it"><div class="e">${glyph(a.ic, 'award')}</div><b>${esc(a.t)}</b><span>${esc(a.d)}</span></div>`).join('')}</div>` : ''}
    </div><div class="run-foot stack">${buttons}</div></div>`;
  if (!lose) { sfx.done(); confetti(); }
  root.addEventListener('click', e => {
    const t = e.target;
    if (t.closest('[data-home]')) location.hash = '#/home';
    else if (t.closest('[data-again]')) startBoss(run.mod);
    else if (t.closest('[data-next]')) startLesson(t.closest('[data-next]').dataset.next);
    else if (t.closest('[data-boss]')) startBoss(t.closest('[data-boss]').dataset.boss);
    else if (t.closest('[data-train]')) startReview(trainIds, 'Treinar erros');
  });
}
