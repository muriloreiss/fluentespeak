// Pronúncia: sons difíceis para brasileiros, shadowing e diário de fala.
import { backTo } from './practice.js';
import { app, save, today, addXP, answer, addTime, bump, achievements, activity, speakScore } from '../state.js';
import { C, extra, ensureItems, loadModule, nextStep, currentLevel } from '../content.js';
import { LEVELS } from '../core/stats.js';
import { esc, shuffle, sample, pick, uid, fmtDay, seedOf } from '../core/util.js';
import { words } from '../core/text.js';
import { icon, glyph, noEmoji } from '../ui/icons.js';
import { areaList } from '../ui/progress.js';
import { toast, confirmBox, bar } from '../ui/dom.js';
import { sent, sayBtn, mountSpeak } from '../ui/widgets.js';
import { say, stopSpeech, audioFile, fetchAudioBlob } from '../media/tts.js';
import { contourFromBlob, drawContours } from '../media/pitch.js';
import { voice, record, recognize } from '../media/voice.js';
import { transcribe } from '../media/whisper.js';
import { sfx } from '../media/sfx.js';
import { idbPut, idbAll, idbDel } from '../media/idb.js';
import { go } from '../app.js';

export async function render(el, [mode, id]) {
  if (mode === 'u') return unit(el, id);
  if (mode === 'shadow') return shadow(el);
  if (mode === 'diary') return diary(el);
  return hub(el);
}

async function hub(el) {
  const units = await extra('pron'), s = app.s;
  el.innerHTML = '';
  // Estrelas pela nota média de pronúncia da unidade (sem nota, quando feita sem microfone = 2).
  const st = d => (!d ? 0 : d.score == null ? 2 : d.score >= 85 ? 3 : d.score >= 65 ? 2 : 1);
  areaList(el, {
    head: `${backTo('pronuncia')}<div class="page-head"><h1>Sons difíceis</h1><p>Sotaque não é problema: o objetivo é falar claro. Aqui estão os sons que mais confundem brasileiros.</p></div>`,
    cur: 'A1', flat: true, noun: ['som', 'sons'],
    items: units.map(u => ({ id: u.id, title: u.title, href: `#/pron/u/${u.id}`, ic: glyph(u.icon, 'wave'), sub: esc(u.desc), stars: st(s.done.pron[u.id]) }))
  });
}

async function unit(el, id) {
  const units = await extra('pron');
  const u = units.find(x => x.id === id);
  if (!u) { location.hash = '#/pron'; return; }
  const s = app.s, t0 = Date.now();
  const steps = [];
  if (u.pairs.length) steps.push({ k: 'ear' });
  sample(u.say, Math.min(5, u.say.length)).forEach(w => steps.push({ k: 'say', en: w }));
  u.sentences.forEach(x => steps.push({ k: 'say', en: x.en, pt: x.pt }));
  let k = -1, scores = [], earScore = 0, sp = null;
  el.innerHTML = `<a class="back" href="#/pron">${icon('left', 'sm')} Sons difíceis</a>
    <div class="row" style="gap:12px;margin-bottom:12px"><span class="mod-icon">${glyph(u.icon, 'wave')}</span><div><h1 style="font-size:24px">${esc(u.title)}</h1><p class="muted small">${esc(u.desc)}</p></div></div>
    <div class="card stack"><div class="row" style="align-items:flex-start;gap:10px"><span style="color:var(--gold)">${icon('bulb')}</span><p>${esc(u.tip)}</p></div>
    <div class="chips">${u.say.map(w => `<button class="chip" type="button" data-say="${esc(w)}">${icon('vol', 'sm')} ${esc(w)}</button>`).join('')}</div></div>
    <div id="stage" style="margin-top:16px"></div>`;
  const stage = el.querySelector('#stage');
  const next = () => {
    if (sp) sp.cancel();
    k++;
    if (k >= steps.length) return finish();
    const st = steps[k];
    const prog = `<div class="row" style="margin-bottom:12px">${bar(k / steps.length, 'thin')}<span class="tiny muted">${k + 1}/${steps.length}</span></div>`;
    if (st.k === 'ear') return earQuiz(prog);
    stage.innerHTML = `${prog}<div class="card stack"><div class="ex-q" style="margin:0">Ouça e repita</div>
      <div class="big-en">${sayBtn(st.en)}<div>${sent(st.en)}</div></div>${st.pt ? `<div class="ex-pt" style="margin-left:64px">${esc(st.pt)}</div>` : ''}
      <div data-sp></div><button class="btn ghost block" type="button" data-skip>Pular</button></div>`;
    say(st.en, { rate: 0.9 * (s.settings.rate || 1), accent: s.settings.accent });
    sp = mountSpeak(stage.querySelector('[data-sp]'), {
      targets: [st.en], maxTries: 3, passAt: 70,
      onDone: r => {
        if (r.score != null) { scores.push(r.score); speakScore(r.score, words(st.en).length); }
        if (!r.skipped) answer({ ok: !!r.ok, type: 'speak', level: 'A1', skills: ['speak'] });
        const b = stage.querySelector('[data-skip]');
        b.textContent = 'Próximo'; b.classList.remove('ghost'); b.classList.add('primary');
      }
    });
  };
  const earQuiz = prog => {
    const rounds = Array.from({ length: 8 }, () => pick(u.pairs));
    let r = 0;
    const draw = () => {
      if (!stage.isConnected) return;
      if (r >= rounds.length) { stage.querySelector('[data-res]').innerHTML = `<p class="center"><b>${earScore}/8</b> sons certos</p><button class="btn primary block" type="button" data-skip>Continuar</button>`; return; }
      const p = rounds[r], target = pick([0, 1]);
      stage.innerHTML = `${prog}<div class="card stack"><div class="ex-q" style="margin:0">Ouça a diferença (${r + 1}/8)</div><div class="listen-hero" style="margin:6px 0"><button class="say-btn" type="button" data-say="${esc(p[target])}" data-rate="0.9" aria-label="Ouvir">${icon('vol')}</button></div>
        <div class="grid2">${p.map((w, i) => `<button class="opt" type="button" style="justify-content:center;font-size:21px" data-i="${i}">${esc(w)}</button>`).join('')}</div><div data-res></div></div>`;
      say(p[target], { rate: 0.9, accent: s.settings.accent });
      stage.querySelectorAll('[data-i]').forEach(b => b.addEventListener('click', () => {
        const ok = +b.dataset.i === target;
        stage.querySelectorAll('[data-i]').forEach(x => { x.disabled = true; x.classList.add(+x.dataset.i === target ? 'ok' : x === b ? 'bad' : 'dim'); });
        if (ok) { earScore++; sfx.ok(); } else sfx.bad();
        answer({ ok, type: 'listen_pick', level: 'A1', skills: ['listen'] });
        setTimeout(() => { r++; draw(); }, 800);
      }));
    };
    draw();
  };
  const finish = () => {
    const avg = scores.length ? Math.round(scores.reduce((a, b) => a + b, 0) / scores.length) : null;
    s.done.pron[u.id] = { d: today(), score: avg };
    addXP(25); bump('extra'); activity(); addTime((Date.now() - t0) / 1000); achievements(); save(true); sfx.done();
    stage.innerHTML = `<div class="card center stack" style="align-items:center"><div class="big-ic">${icon('award')}</div><h2>Unidade concluída!</h2><p class="muted">${avg != null ? `Pronúncia média: ${avg}%` : 'Continue praticando em voz alta.'}${u.pairs.length ? ` · Ouvido: ${earScore}/8` : ''} · +25 XP</p><div class="row"><button class="btn" type="button" data-again>Repetir</button><a class="btn primary" href="#/pron">Outros sons</a></div></div>`;
  };
  el.addEventListener('click', e => {
    if (e.target.closest('[data-skip]')) next();
    if (e.target.closest('[data-again]')) go('#/pron/u/' + u.id);
  });
  next();
  return () => { if (sp) sp.cancel(); stopSpeech(); };
}

async function shadowSource(src) {
  const s = app.s;
  if (src === 'pron') return (await extra('pron')).flatMap(u => u.sentences);
  if (src === 'talk') { const ds = await extra('dialogs'); return ds.flatMap(d => Object.values(d.nodes).map(n => ({ en: n.en, pt: n.pt }))); }
  await ensureItems(Object.keys(s.cards));
  let items = Object.entries(s.cards).sort((a, b) => a[1][1] - b[1][1]).map(([id]) => C.items[id]).filter(Boolean);
  if (items.length < 5) {
    const st = nextStep(s);
    const mid = st ? (st.type === 'lesson' ? st.lesson.mod : st.mod.id) : C.modList[0].id;
    await loadModule(mid);
    items = items.concat(C.mods[mid].lessons.flatMap(l => C.lessons[l.id].items || []));
  }
  return items.map(i => ({ en: i.en, pt: i.pt }));
}

async function shadow(el) {
  const s = app.s;
  let src = 'mine', list = [], k = 0, rate = 0.9, sp = null, recH = null, recUrl = null, looping = false, meA = null, loopRun = 0;
  const draw = () => {
    if (sp) sp.cancel();
    const x = list[k];
    el.innerHTML = `${backTo('pronuncia')}
      <div class="page-head"><h1>Ouvir e repetir</h1><p>Ouça cada frase e repita logo em seguida, imitando o ritmo e a entonação do áudio. Comece em velocidade reduzida e aumente aos poucos.</p></div>
      <div class="seg" data-src style="margin-bottom:14px">${[['mine', 'Minhas frases'], ['pron', 'Pronúncia'], ['talk', 'Diálogos']].map(([v, l]) => `<button type="button" data-v="${v}" class="${v === src ? 'on' : ''}">${l}</button>`).join('')}</div>
      <div class="card stack"><div class="tiny muted">Frase ${k + 1} de ${list.length}</div>
        <div class="big-en" style="font-size:23px">${sent(x.en)}</div><div class="ex-pt">${esc(x.pt)}</div>
        <div class="field"><label for="rt">Velocidade: <b id="rtv">${rate.toFixed(2)}×</b></label><input id="rt" type="range" min="0.6" max="1.3" step="0.05" value="${rate}"></div>
        <div class="row wrap"><button class="btn primary" type="button" data-play>${icon('play', 'sm')} Ouvir</button><button class="btn" type="button" data-loop>${icon('repeat', 'sm')} 3× com pausas</button><button class="btn" type="button" data-rec>${icon('mic', 'sm')} Gravar e comparar</button></div>
        <div id="cmp"></div>
        <div data-sp></div>
        <div class="row between"><button class="btn sm" type="button" data-prev ${k === 0 ? 'disabled' : ''}>${icon('left', 'sm')} Anterior</button><button class="btn sm primary" type="button" data-next>Próxima ${icon('right', 'sm')}</button></div>
      </div>`;
    sp = mountSpeak(el.querySelector('[data-sp]'), {
      targets: [x.en], maxTries: 5, passAt: 70, hint: 'Toque no microfone e fale a frase para receber a nota',
      onDone: r => { if (r.skipped) return; if (r.ok) { s.stats.shadow++; addXP(3); } answer({ ok: !!r.ok, type: 'speak', level: 'A1', skills: ['speak'] }); if (r.score != null) speakScore(r.score, words(x.en).length); achievements(); save(); }
    });
  };
  const load = async () => { list = shuffle(await shadowSource(src)).slice(0, 40); k = 0; draw(); };
  el.addEventListener('click', async e => {
    const t = e.target;
    const sb = t.closest('[data-src] button');
    if (sb) { src = sb.dataset.v; looping = false; loopRun++; stopSpeech(); return load(); }
    const x = list[k];
    if (t.closest('[data-play]')) return say(x.en, { rate, accent: s.settings.accent });
    if (t.closest('[data-loop]')) {
      // Tocar de novo enquanto repete = parar (antes o botão ficava sem resposta até acabar).
      const lb = t.closest('[data-loop]'), idle = `${icon('repeat', 'sm')} 3× com pausas`;
      if (looping) { looping = false; loopRun++; stopSpeech(); lb.innerHTML = idle; return; }
      looping = true; lb.innerHTML = `${icon('stop', 'sm')} Parar`;
      const my = ++loopRun;
      for (let n = 0; n < 3 && my === loopRun; n++) { await say(x.en, { rate, accent: s.settings.accent }); if (my !== loopRun) break; await new Promise(r => setTimeout(r, 900 + x.en.length * 60 / rate)); }
      if (my === loopRun) { looping = false; if (lb.isConnected) lb.innerHTML = idle; }
      return;
    }
    if (t.closest('[data-rec]')) {
      const b = t.closest('[data-rec]');
      if (recH) { recH.stop(); return; }
      b.innerHTML = `${icon('stop', 'sm')} Parar gravação`;
      recH = record({ maxMs: 12000 });
      const r = await recH.promise;
      recH = null;
      b.innerHTML = `${icon('mic', 'sm')} Gravar e comparar`;
      if (!r.ok) return toast(r.error === 'denied' ? 'Microfone bloqueado. Libere nas permissões do navegador.' : 'Não consegui gravar neste aparelho.', { kind: 'bad' });
      if (recUrl) URL.revokeObjectURL(recUrl);
      recUrl = r.url;
      const box = el.querySelector('#cmp');
      box.innerHTML = `<div class="row wrap"><button class="btn sm" type="button" data-me>${icon('play', 'sm')} Você</button><button class="btn sm" type="button" data-say="${esc(x.en)}" data-rate="${rate}">${icon('vol', 'sm')} Modelo</button></div>
        <div class="card tight" style="margin-top:10px"><div class="row between tiny"><b>Espelho de entonação</b><span><span style="color:var(--brand)">━ modelo</span> &nbsp; <span style="color:var(--fire)">━ você</span></span></div>
        <canvas class="chart" style="height:130px" aria-label="Curva de entonação"></canvas><p class="tiny muted" data-cm>Analisando a melodia da sua voz…</p></div>`;
      const cv = box.querySelector('canvas'), cm = box.querySelector('[data-cm]');
      try {
        const file = audioFile(x.en, { accent: s.settings.accent });
        const [mine, model] = await Promise.all([contourFromBlob(r.blob), file ? fetchAudioBlob(file).then(contourFromBlob).catch(() => null) : Promise.resolve(null)]);
        if (!document.body.contains(cv)) return;
        drawContours(cv, [{ data: model, color: getComputedStyle(document.documentElement).getPropertyValue('--brand').trim(), width: 3.5 }, { data: mine, color: getComputedStyle(document.documentElement).getPropertyValue('--fire').trim(), width: 2.5 }]);
        cm.textContent = !mine ? 'Não deu para ouvir a melodia da sua voz. Grave de novo, falando um pouco mais alto.'
          : model ? 'Quanto mais parecidas as curvas, mais natural soa a sua entonação: suba e desça a voz nos mesmos lugares do modelo.'
            : 'Esta é a melodia da sua voz. Para comparar com o modelo, use as frases das lições (elas têm áudio gravado).';
      } catch { cm.textContent = 'Não foi possível analisar esta gravação.'; }
      return;
    }
    if (t.closest('[data-me]') && recUrl) { stopSpeech(); if (!meA) meA = new Audio(); meA.pause(); meA.src = recUrl; meA.currentTime = 0; meA.play().catch(() => {}); return; }
    if (t.closest('[data-prev]')) { k = Math.max(0, k - 1); looping = false; loopRun++; stopSpeech(); return draw(); }
    if (t.closest('[data-next]')) { k = (k + 1) % list.length; looping = false; loopRun++; stopSpeech(); return draw(); }
  });
  el.addEventListener('input', e => { if (e.target.id === 'rt') { rate = +e.target.value; el.querySelector('#rtv').textContent = rate.toFixed(2) + '×'; } });
  await load();
  return () => { looping = false; loopRun++; if (sp) sp.cancel(); if (recH) recH.stop(); stopSpeech(); if (meA) meA.pause(); if (recUrl) { URL.revokeObjectURL(recUrl); recUrl = ''; } };
}

async function diary(el) {
  const s = app.s;
  const all = await extra('diary');
  const lv = currentLevel(s);
  let pool = all.filter(p => p.level === lv);
  if (!pool.length) pool = all;
  let pi = seedOf('d' + today()) % pool.length;
  let recH = null, recog = null, live = '', timer = null, sec = 0;
  const canLive = voice.recognition && matchMedia('(pointer: fine)').matches;
  const draw = async () => {
    const p = pool[pi];
    let entries = [];
    try { entries = (await idbAll('diary')).sort((a, b) => a.ts - b.ts); } catch { entries = []; }
    const chart = entries.length >= 2 ? chartSVG(entries.map(x => x.wpm || 0).some(v => v > 0) ? entries.map(x => x.wpm || 0) : entries.map(x => x.secs), entries.some(x => x.wpm) ? 'palavras por minuto' : 'segundos falando') : '';
    el.innerHTML = `${backTo('pronuncia')}
      <div class="page-head"><h1>Gravar minha voz</h1><p>Fale até 1 minuto por dia. Daqui a alguns meses, ouça como você falava no começo.</p></div>
      <div class="card stack"><div class="row between"><span class="chip">${esc(p.level)}</span><button class="link small" type="button" data-other>Outra proposta</button></div>
        <h3>${esc(p.prompt)}</h3><div class="chips">${p.help.map(h => `<button class="chip" type="button" data-say="${esc(h.replace(/[.…]+$/, ''))}" aria-label="Ouvir: ${esc(h)}">${icon('vol', 'sm')} ${esc(h)}</button>`).join('')}</div>
        <div class="center stack" style="align-items:center;margin-top:6px"><button class="mic" type="button" data-rec aria-label="Gravar">${icon('mic')}</button><div class="mic-status" id="dst">Toque para gravar (até 60 segundos)</div><div class="live" id="dlive"></div></div></div>
      ${entries.length ? `<div class="sec-title"><h2>Sua evolução</h2><span class="small muted">${entries.length} gravações</span></div>
        ${chart ? `<div class="card">${chart}</div>` : ''}
        ${entries.length >= 2 ? `<div class="card row wrap" style="margin-top:10px"><b class="grow">Você no começo x hoje</b><button class="btn sm" type="button" data-play="${entries[0].id}">${icon('play', 'sm')} 1º diário</button><button class="btn sm primary" type="button" data-play="${entries[entries.length - 1].id}">${icon('play', 'sm')} Último</button></div>` : ''}
        <div class="list" style="margin-top:10px">${entries.slice().reverse().map(x => `<div class="li" style="align-items:flex-start"><button class="say-btn sm" type="button" data-play="${x.id}" aria-label="Ouvir">${icon('play', 'sm')}</button><div class="grow"><b>${fmtDay(x.d)}</b><div class="sub">${x.secs}s${x.wpm ? ` · ${x.wpm} palavras/min · ${x.uniq} palavras diferentes` : ''}</div>${x.text ? `<div class="small" style="margin-top:4px">${esc(x.text)}</div>` : ''}</div><button class="icon-btn" type="button" data-del="${x.id}" aria-label="Apagar">${icon('trash', 'sm')}</button></div>`).join('')}</div>
        <p class="tiny muted" style="margin-top:8px">As gravações ficam guardadas só neste aparelho.</p>` : ''}`;
    el._entries = entries;
  };
  const stopAll = () => { if (recH) recH.stop(); if (recog) recog.stop(); };
  let player = null, playerUrl = '';
  const stopPlayer = () => { if (player) { player.pause(); player = null; } if (playerUrl) { URL.revokeObjectURL(playerUrl); playerUrl = ''; } };
  el.addEventListener('click', async e => {
    const t = e.target;
    if (t.closest('[data-other]')) { pi = (pi + 1) % pool.length; return draw(); }
    const pl = t.closest('[data-play]');
    // Um áudio por vez: tocar outra gravação para a anterior (antes tocavam juntas e a memória não era liberada).
    if (pl) { const x = (el._entries || []).find(y => y.id === pl.dataset.play); stopPlayer(); if (x && x.blob) { playerUrl = URL.createObjectURL(x.blob); player = new Audio(playerUrl); player.addEventListener('ended', stopPlayer); player.play().catch(() => {}); } return; }
    const dl = t.closest('[data-del]');
    if (dl) { if (await confirmBox('Apagar gravação?', 'Esta gravação será removida deste aparelho.', 'Apagar', true)) { await idbDel('diary', dl.dataset.del).catch(() => {}); draw(); } return; }
    const mic = t.closest('[data-rec]');
    if (!mic) return;
    if (recH) { stopAll(); return; }
    const p = pool[pi];
    mic.classList.add('on'); sec = 0; live = '';
    const st = el.querySelector('#dst'), lv2 = el.querySelector('#dlive');
    st.textContent = 'Gravando… 0s (toque para terminar)';
    timer = setInterval(() => { sec++; st.textContent = `Gravando… ${sec}s (toque para terminar)`; }, 1000);
    if (canLive) { recog = recognize({ continuous: true, maxMs: 60000, onInterim: x => { live = x; lv2.textContent = x.slice(-160); } }); recog.promise.then(r => { if (r.ok) live = r.alts[0].text; }); }
    recH = record({ maxMs: 60000 });
    const r = await recH.promise;
    recH = null; clearInterval(timer); mic.classList.remove('on');
    if (recog) { recog.stop(); await recog.promise.catch(() => {}); recog = null; }
    if (!r.ok) { st.textContent = r.error === 'denied' ? 'Microfone bloqueado. Libere nas permissões do navegador.' : 'Não consegui gravar neste aparelho.'; return; }
    if (!live.trim() && voice.local) {
      st.textContent = 'Transcrevendo a sua fala…';
      try { live = await transcribe(r.blob, p => { st.textContent = `Preparando o reconhecimento no aparelho (só na primeira vez)… ${Math.round(p * 100)}%`; }); } catch { live = ''; }
    }
    const secs = Math.max(1, Math.round(r.ms / 1000));
    const ws = (live.toLowerCase().match(/[a-z']+/g) || []);
    const entry = { id: uid(), d: today(), ts: Date.now(), prompt: p.prompt, text: live.trim(), secs, wpm: ws.length ? Math.round(ws.length / (secs / 60)) : 0, uniq: new Set(ws).size, blob: r.blob };
    try { await idbPut('diary', entry); } catch { toast('Não consegui guardar a gravação neste aparelho.', { kind: 'bad' }); }
    s.stats.diary++;
    addXP(20); bump('extra'); activity(); addTime(secs); answer({ ok: true, type: 'speak', level: p.level, skills: ['speak'] }); achievements(); save(true);
    sfx.done();
    toast(`Diário salvo! ${secs}s de fala.`, { emoji: '🎙️', kind: 'ok' });
    draw();
  });
  await draw();
  return () => { stopAll(); clearInterval(timer); stopPlayer(); };
}

function chartSVG(vals, label) {
  const W = 320, H = 110, n = vals.length, max = Math.max(...vals, 1);
  const pts = vals.map((v, i) => [10 + i * (W - 20) / Math.max(1, n - 1), H - 12 - (v / max) * (H - 30)]);
  const line = pts.map((p, i) => `${i ? 'L' : 'M'}${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(' ');
  return `<svg class="chart" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" role="img" aria-label="${label}"><path class="area" d="${line} L${pts[n - 1][0]},${H - 12} L${pts[0][0]},${H - 12} Z"/><path class="line" d="${line}"/>${pts.map(p => `<circle cx="${p[0]}" cy="${p[1]}" r="3"/>`).join('')}</svg><div class="row between tiny muted"><span>${esc(label)}</span><span>último: ${vals[n - 1]}</span></div>`;
}
