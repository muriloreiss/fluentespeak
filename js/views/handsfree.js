// Mãos livres: português → pausa para você tentar → inglês → repetir. Para treinar sem olhar a tela.
import { app, save, addXP, addTime, answer, activity, achievements } from '../state.js';
import { C, ensureItems, loadModule, nextStep } from '../content.js';
import { esc, sample } from '../core/util.js';
import { icon } from '../ui/icons.js';
import { bar, toast } from '../ui/dom.js';
import { say, stopSpeech, voicesFor } from '../media/tts.js';

export function render(el) {
  const s = app.s;
  const cfg = { src: 'rev', n: 10, pause: 3500, rate: 1 };
  let running = false, paused = false, lock = null, t0 = 0, done = 0;
  const seg = (k, opts) => `<div class="seg" data-k="${k}">${opts.map(([v, l]) => `<button type="button" data-v="${v}" class="${String(cfg[k]) === String(v) ? 'on' : ''}">${l}</button>`).join('')}</div>`;
  const setup = () => {
    el.innerHTML = `<a class="back" href="#/practice">${icon('left', 'sm')} Praticar</a>
      <div class="page-head"><h1>Mãos livres</h1><p>O app fala em português, dá um tempo para você dizer em inglês e depois fala a resposta para você repetir. Ótimo para caminhada, ônibus ou academia.</p></div>
      <div class="card stack">
        <div class="field"><label>Frases</label>${seg('src', [['rev', 'Minhas revisões'], ['new', 'Lição atual']])}</div>
        <div class="field"><label>Quantidade</label>${seg('n', [[10, '10'], [20, '20'], [30, '30']])}</div>
        <div class="field"><label>Tempo para responder</label>${seg('pause', [[2000, 'Curto'], [3500, 'Médio'], [5500, 'Longo']])}</div>
        <div class="field"><label>Velocidade</label>${seg('rate', [[0.8, '0.8×'], [1, '1×'], [1.2, '1.2×']])}</div>
        ${voicesFor('pt-BR').length ? '' : '<div class="notice">Este aparelho não tem voz em português instalada: o português aparece só na tela.</div>'}
        <p class="small muted">Dica: use fone de ouvido. A tela fica ligada enquanto o treino roda.</p>
        <button class="btn primary lg block" type="button" data-start>${icon('play', 'sm')} Começar</button>
      </div>`;
  };
  const wait = ms => new Promise(res => {
    const end = Date.now() + ms;
    const tick = () => { if (!running) return res(); if (paused) return setTimeout(tick, 200); if (Date.now() >= end) return res(); setTimeout(tick, 100); };
    tick();
  });
  const holdWhilePaused = () => new Promise(res => { const t = () => (!running || !paused ? res() : setTimeout(t, 200)); t(); });
  async function start() {
    await ensureItems(Object.keys(s.cards));
    let items;
    if (cfg.src === 'rev') items = Object.entries(s.cards).sort((a, b) => a[1][1] - b[1][1]).map(([id]) => C.items[id]).filter(Boolean).slice(0, cfg.n * 2);
    if (!items || items.length < 3) {
      const st = nextStep(s);
      const mid = st ? (st.type === 'lesson' ? st.lesson.mod : st.mod.id) : C.modList[0].id;
      await loadModule(mid);
      const lid = st && st.type === 'lesson' ? st.lesson.id : null;
      items = (lid ? C.lessons[lid].items : C.mods[mid].lessons.flatMap(l => C.lessons[l.id].items || [])) || [];
      if (cfg.src === 'rev') toast('Ainda há poucas frases na revisão: vamos usar a lição atual.', { emoji: 'ℹ️' });
    }
    const list = sample(items, Math.min(cfg.n, items.length));
    running = true; paused = false; t0 = Date.now(); done = 0;
    try { if (navigator.wakeLock) lock = await navigator.wakeLock.request('screen'); } catch { lock = null; }
    const hasPt = voicesFor('pt-BR').length > 0;
    for (let i = 0; i < list.length && running; i++) {
      const it = list[i];
      el.innerHTML = `<div class="game-top">${bar(i / list.length)}<span class="tiny muted">${i + 1}/${list.length}</span></div>
        <div class="card center stack" style="padding:28px 18px;align-items:center"><div class="muted small">Diga em inglês:</div><div style="font-size:26px;font-weight:750">${esc(it.pt)}</div><div id="en" style="font-size:24px;font-weight:700;color:var(--brand);min-height:36px"></div></div>
        <div class="row" style="justify-content:center;margin-top:18px;gap:10px"><button class="btn" type="button" data-pause>${icon(paused ? 'play' : 'pause', 'sm')} ${paused ? 'Continuar' : 'Pausar'}</button><button class="btn" type="button" data-skip>${icon('skip', 'sm')} Pular</button><button class="btn bad" type="button" data-stop>${icon('stop', 'sm')} Parar</button></div>`;
      if (hasPt) await say(it.pt, { lang: 'pt-BR', rate: cfg.rate });
      await holdWhilePaused();
      if (el._skip) { el._skip = false; continue; }
      await wait(cfg.pause);
      if (!running) break;
      if (el._skip) { el._skip = false; continue; }
      const enEl = el.querySelector('#en');
      if (enEl) enEl.textContent = it.en;
      await say(it.en, { rate: cfg.rate, accent: s.settings.accent });
      await wait(Math.max(1500, it.en.length * 75 / cfg.rate));
      if (!running) break;
      await say(it.en, { rate: cfg.rate * 0.92, accent: s.settings.accent });
      await wait(1200);
      done++;
      answer({ ok: true, type: 'listen_pick', level: it.lv, skills: ['listen', 'speak'] });
    }
    finish();
  }
  function finish() {
    const was = running;
    running = false;
    stopSpeech();
    if (lock) { lock.release().catch(() => {}); lock = null; }
    if (!was && !done) return setup();
    addTime((Date.now() - t0) / 1000);
    if (done) { addXP(done * 2); activity(); achievements(); }
    save(true);
    el.innerHTML = `<div class="card center stack" style="align-items:center;margin-top:20px"><div style="font-size:48px">🎧</div><h2>Treino concluído</h2><p class="muted">${done} frases praticadas · +${done * 2} XP</p><div class="row"><button class="btn" type="button" data-again>De novo</button><a class="btn primary" href="#/practice">Voltar</a></div></div>`;
    done = 0;
  }
  el.addEventListener('click', e => {
    const t = e.target;
    const sb = t.closest('[data-k] button');
    if (sb) { const k = sb.closest('[data-k]').dataset.k; cfg[k] = k === 'src' ? sb.dataset.v : +sb.dataset.v; sb.parentElement.querySelectorAll('button').forEach(b => b.classList.toggle('on', b === sb)); return; }
    if (t.closest('[data-start]')) return start();
    if (t.closest('[data-again]')) return setup();
    if (t.closest('[data-stop]')) return finish();
    if (t.closest('[data-skip]')) { el._skip = true; paused = false; stopSpeech(); return; }
    const p = t.closest('[data-pause]');
    if (p) { paused = !paused; if (paused) stopSpeech(); p.innerHTML = `${icon(paused ? 'play' : 'pause', 'sm')} ${paused ? 'Continuar' : 'Pausar'}`; }
  });
  const vis = async () => { if (running && document.visibilityState === 'visible' && navigator.wakeLock && !lock) { try { lock = await navigator.wakeLock.request('screen'); } catch { /* ok */ } } };
  document.addEventListener('visibilitychange', vis);
  setup();
  return () => { running = false; stopSpeech(); if (lock) lock.release().catch(() => {}); document.removeEventListener('visibilitychange', vis); };
}
