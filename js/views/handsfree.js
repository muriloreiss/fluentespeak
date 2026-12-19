// Mãos livres: português → pausa para você tentar → inglês → repetir. Para treinar sem olhar a tela.
import { backTo } from './practice.js';
import { app, save, addXP, addTime, answer, activity, achievements } from '../state.js';
import { C, ensureItems, loadModule, nextStep } from '../content.js';
import { esc, sample } from '../core/util.js';
import { icon, glyph, noEmoji } from '../ui/icons.js';
import { bar, toast } from '../ui/dom.js';
import { say, stopSpeech, voicesFor, audioFile, fetchAudioBlob, hasFileVoice } from '../media/tts.js';
import { decodeTo } from '../media/whisper.js';

export function render(el) {
  const s = app.s;
  const cfg = { src: 'rev', n: 10, pause: 3500, rate: 1 };
  let running = false, paused = false, lock = null, t0 = 0, done = 0;
  const seg = (k, opts) => `<div class="seg" data-k="${k}">${opts.map(([v, l]) => `<button type="button" data-v="${v}" class="${String(cfg[k]) === String(v) ? 'on' : ''}">${l}</button>`).join('')}</div>`;
  const setup = () => {
    el.innerHTML = `${backTo('escuta')}
      <div class="page-head"><h1>Ouvir sem olhar</h1><p>O app fala em português, dá um tempo para você dizer em inglês e depois fala a resposta para você repetir. Ótimo para caminhada, ônibus ou academia.</p></div>
      <div class="card stack">
        <div class="field"><label>Frases</label>${seg('src', [['rev', 'Minhas revisões'], ['new', 'Lição atual']])}</div>
        <div class="field"><label>Quantidade</label>${seg('n', [[10, '10'], [20, '20'], [30, '30']])}</div>
        <div class="field"><label>Tempo para responder</label>${seg('pause', [[2000, 'Curto'], [3500, 'Médio'], [5500, 'Longo']])}</div>
        <div class="field"><label>Velocidade</label>${seg('rate', [[0.8, '0.8×'], [1, '1×'], [1.2, '1.2×']])}</div>
        ${voicesFor('pt-BR').length || hasFileVoice('pt-BR') ? '' : '<div class="notice">Este aparelho não tem voz em português instalada: o português aparece só na tela.</div>'}
        
        <button class="btn primary lg block" type="button" data-start>${icon('play', 'sm')} Começar</button>
      </div>`;
  };
  const wait = ms => new Promise(res => {
    const end = Date.now() + ms;
    const tick = () => { if (!running) return res(); if (paused) return setTimeout(tick, 200); if (Date.now() >= end) return res(); setTimeout(tick, 100); };
    tick();
  });
  const holdWhilePaused = () => new Promise(res => { const t = () => (!running || !paused ? res() : setTimeout(t, 200)); t(); });
  // alive: a tela ainda está aberta (sair no meio do carregamento não pode começar a tocar em outra tela).
  let alive = true;
  async function start() {
    await ensureItems(Object.keys(s.cards));
    if (!alive) return;
    let items;
    if (cfg.src === 'rev') items = Object.entries(s.cards).sort((a, b) => a[1][1] - b[1][1]).map(([id]) => C.items[id]).filter(Boolean).slice(0, cfg.n * 2);
    if (!items || items.length < 3) {
      const st = nextStep(s);
      const mid = st ? (st.type === 'lesson' ? st.lesson.mod : st.mod.id) : C.modList[0].id;
      await loadModule(mid);
      if (!alive) return;
      const lid = st && st.type === 'lesson' ? st.lesson.id : null;
      items = (lid ? C.lessons[lid].items : C.mods[mid].lessons.flatMap(l => C.lessons[l.id].items || [])) || [];
      if (cfg.src === 'rev') toast('Ainda há poucas frases na revisão. Será usada a lição atual.', { emoji: 'ℹ️' });
    }
    const list = sample(items, Math.min(cfg.n, items.length));
    // Com áudios gravados para tudo: uma faixa contínua que toca com a tela apagada.
    if (list.every(it => audioFile(it.pt, { lang: 'pt-BR' }) && audioFile(it.en, { accent: s.settings.accent }))) {
      try { return await playTrack(list); } catch { /* cai para o modo com a voz do aparelho */ }
    }
    if (!alive) return;
    running = true; paused = false; t0 = Date.now(); done = 0;
    try { if (navigator.wakeLock) lock = await navigator.wakeLock.request('screen'); } catch { lock = null; }
    if (!alive) { running = false; if (lock) { lock.release().catch(() => {}); lock = null; } return; }
    const hasPt = voicesFor('pt-BR').length > 0;
    for (let i = 0; i < list.length && running; i++) {
      const it = list[i];
      el.innerHTML = `<div class="game-top">${bar(i / list.length)}<span class="tiny muted">${i + 1}/${list.length}</span></div>
        <div class="card center stack" style="padding:28px 18px;align-items:center"><div class="muted small">Diga em inglês:</div><div style="font-size:26px;font-weight:750">${esc(it.pt)}</div><div id="en" style="font-size:24px;font-weight:700;color:var(--brand);min-height:36px"></div></div>
        <div class="row" style="justify-content:center;margin-top:18px;gap:10px"><button class="btn" type="button" data-pause>${icon(paused ? 'play' : 'pause', 'sm')} ${paused ? 'Continuar' : 'Pausar'}</button><button class="btn" type="button" data-skip>${icon('skip', 'sm')} Pular</button><button class="btn bad" type="button" data-stop>${icon('stop', 'sm')} Parar</button></div>`;
      if (hasPt || audioFile(it.pt, { lang: 'pt-BR' })) await say(it.pt, { lang: 'pt-BR', rate: cfg.rate });
      await holdWhilePaused();
      if (el._skip) { el._skip = false; continue; }
      await wait(cfg.pause);
      if (!running) break;
      if (el._skip) { el._skip = false; continue; }
      const enEl = el.querySelector('#en');
      if (enEl) enEl.textContent = it.en;
      await say(it.en, { rate: cfg.rate, accent: s.settings.accent });
      // Pausar (ou pular) na parte em inglês também vale: espera o "Continuar".
      await holdWhilePaused();
      if (!running) break;
      if (el._skip) { el._skip = false; continue; }
      await wait(Math.max(1500, it.en.length * 75 / cfg.rate));
      if (!running) break;
      await say(it.en, { rate: cfg.rate * 0.92, accent: s.settings.accent });
      await holdWhilePaused();
      if (!running) break;
      if (el._skip) { el._skip = false; continue; }
      await wait(1200);
      done++;
      answer({ ok: true, type: 'listen_pick', level: it.lv, skills: ['listen', 'speak'] });
    }
    finish();
  }
  // Monta um único WAV: PT → pausa → EN → pausa para repetir → EN → pausa.
  async function playTrack(list) {
    el.innerHTML = '<div class="empty">Preparando o seu áudio…</div>';
    const rate = 24000, chunks = [], marks = [];
    let total = 0;
    const silence = sec => { const n = Math.round(sec * rate); chunks.push(new Float32Array(n)); total += n; };
    const clip = buf => { chunks.push(buf); total += buf.length; };
    for (let i = 0; i < list.length; i++) {
      const it = list[i];
      const [pt, en] = await Promise.all([
        fetchAudioBlob(audioFile(it.pt, { lang: 'pt-BR' })).then(b => decodeTo(b, rate)),
        fetchAudioBlob(audioFile(it.en, { accent: s.settings.accent })).then(b => decodeTo(b, rate))
      ]);
      if (!alive) return;
      marks.push({ t: total / rate, i, en: false });
      clip(pt); silence(cfg.pause / 1000);
      marks.push({ t: total / rate, i, en: true });
      clip(en); silence(Math.max(1.6, en.length / rate * 1.3)); clip(en); silence(1.4);
    }
    const data = new DataView(new ArrayBuffer(44 + total * 2));
    const w = (o, str) => { for (let k = 0; k < str.length; k++) data.setUint8(o + k, str.charCodeAt(k)); };
    w(0, 'RIFF'); data.setUint32(4, 36 + total * 2, true); w(8, 'WAVE'); w(12, 'fmt '); data.setUint32(16, 16, true); data.setUint16(20, 1, true); data.setUint16(22, 1, true);
    data.setUint32(24, rate, true); data.setUint32(28, rate * 2, true); data.setUint16(32, 2, true); data.setUint16(34, 16, true); w(36, 'data'); data.setUint32(40, total * 2, true);
    let off = 44;
    for (const c of chunks) for (let k = 0; k < c.length; k++, off += 2) data.setInt16(off, Math.max(-1, Math.min(1, c[k])) * 32767, true);
    const url = URL.createObjectURL(new Blob([data], { type: 'audio/wav' }));
    el.innerHTML = `<div class="game-top"><div class="bar"><i id="hfbar"></i></div><span class="tiny muted" id="hfn">1/${list.length}</span></div>
      <div class="card center stack" style="padding:28px 18px;align-items:center"><div class="muted small">Diga em inglês:</div><div id="hfpt" style="font-size:26px;font-weight:750"></div><div id="hfen" style="font-size:24px;font-weight:700;color:var(--brand);min-height:36px"></div></div>
      <audio id="hfa" controls style="width:100%;margin-top:16px"></audio>
      <p class="tiny muted center" style="margin-top:8px">Pode apagar a tela ou trocar de aplicativo: o áudio continua tocando.</p>
      <div class="row" style="justify-content:center;margin-top:12px"><button class="btn" type="button" data-again>Encerrar</button></div>`;
    const a = el.querySelector('#hfa');
    a.src = url; a.playbackRate = cfg.rate; a.defaultPlaybackRate = cfg.rate;
    try { a.preservesPitch = true; } catch { /* ok */ }
    const show = () => {
      // Depois de "Encerrar" o áudio ainda avisa que parou: a tela já é outra.
      const pt = el.querySelector('#hfpt'), enEl = el.querySelector('#hfen'), nEl = el.querySelector('#hfn'), barEl = el.querySelector('#hfbar');
      if (!pt || !enEl || !nEl || !barEl) return;
      const t = a.currentTime;
      let m = marks[0];
      for (const x of marks) if (x.t <= t + 0.05) m = x;
      const it = list[m.i];
      pt.textContent = it.pt;
      enEl.textContent = m.en ? it.en : '';
      nEl.textContent = `${m.i + 1}/${list.length}`;
      barEl.style.width = Math.round((t / (a.duration || 1)) * 100) + '%';
    };
    a.addEventListener('timeupdate', show);
    a.addEventListener('ended', () => {
      addTime(a.duration || 0); addXP(list.length * 2); activity(); achievements(); save(true);
      list.forEach(it => answer({ ok: true, type: 'listen_pick', level: it.lv, skills: ['listen', 'speak'] }));
      el.innerHTML = `<div class="card center stack" style="align-items:center;margin-top:20px"><div class="big-ic">${icon('headphones')}</div><h2>Treino concluído</h2><p class="muted">${list.length} frases praticadas · +${list.length * 2} XP</p><div class="row"><button class="btn" type="button" data-again>De novo</button><a class="btn primary" href="#/practice/escuta">Voltar</a></div></div>`;
      URL.revokeObjectURL(url);
    });
    if ('mediaSession' in navigator) {
      try {
        navigator.mediaSession.metadata = new MediaMetadata({ title: 'Ouvir sem olhar', artist: 'Fluente Speak', album: 'Treino de inglês' });
        navigator.mediaSession.setActionHandler('play', () => a.play());
        navigator.mediaSession.setActionHandler('pause', () => a.pause());
      } catch { /* ok */ }
    }
    show();
    a.play().catch(() => {});
    trackEl = a; trackUrl = url;
  }
  let trackEl = null, trackUrl = '';
  // Para a faixa de vez e libera a memória do áudio montado.
  const dropTrack = () => {
    if (trackEl) { trackEl.pause(); trackEl.removeAttribute('src'); try { trackEl.load(); } catch { /* ok */ } trackEl = null; }
    if (trackUrl) { URL.revokeObjectURL(trackUrl); trackUrl = ''; }
  };

  function finish() {
    const was = running;
    running = false;
    stopSpeech();
    if (lock) { lock.release().catch(() => {}); lock = null; }
    if (!was && !done) return setup();
    addTime((Date.now() - t0) / 1000);
    if (done) { addXP(done * 2); activity(); achievements(); }
    save(true);
    el.innerHTML = `<div class="card center stack" style="align-items:center;margin-top:20px"><div class="big-ic">${icon('headphones')}</div><h2>Treino concluído</h2><p class="muted">${done} frases praticadas · +${done * 2} XP</p><div class="row"><button class="btn" type="button" data-again>De novo</button><a class="btn primary" href="#/practice/escuta">Voltar</a></div></div>`;
    done = 0;
  }
  el.addEventListener('click', e => {
    const t = e.target;
    const sb = t.closest('[data-k] button');
    if (sb) { const k = sb.closest('[data-k]').dataset.k; cfg[k] = k === 'src' ? sb.dataset.v : +sb.dataset.v; sb.parentElement.querySelectorAll('button').forEach(b => b.classList.toggle('on', b === sb)); return; }
    if (t.closest('[data-start]')) return start();
    if (t.closest('[data-again]')) { dropTrack(); return setup(); }
    if (t.closest('[data-stop]')) return finish();
    if (t.closest('[data-skip]')) { el._skip = true; paused = false; stopSpeech(); return; }
    const p = t.closest('[data-pause]');
    if (p) { paused = !paused; if (paused) stopSpeech(); p.innerHTML = `${icon(paused ? 'play' : 'pause', 'sm')} ${paused ? 'Continuar' : 'Pausar'}`; }
  });
  const vis = async () => { if (running && document.visibilityState === 'visible' && navigator.wakeLock && !lock) { try { lock = await navigator.wakeLock.request('screen'); } catch { /* ok */ } } };
  document.addEventListener('visibilitychange', vis);
  setup();
  return () => { alive = false; running = false; stopSpeech(); dropTrack(); if (lock) lock.release().catch(() => {}); document.removeEventListener('visibilitychange', vis); };
}
