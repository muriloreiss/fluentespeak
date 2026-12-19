// Aprender com o que eu gosto: vídeo do YouTube + letra/transcrição (colada pela pessoa ou buscada
// automaticamente), com cada linha sincronizada ao momento em que ela é cantada ou falada.
import { backTo } from './practice.js';
import { app, save, today, addXP, addTime, answer, grade, bump, achievements, activity, speakScore } from '../state.js';
import { loadDict, loadFreq, userItems } from '../content.js';
import { esc, uid } from '../core/util.js';
import { words, lookup } from '../core/text.js';
import { parseLRC, lineSim, alignTimes, cleanTitle, cleanAuthor } from '../core/lyrics.js';
import { icon, glyph, noEmoji } from '../ui/icons.js';
import { toast, confirmBox, modal } from '../ui/dom.js';
import { sent, mountSpeak } from '../ui/widgets.js';
import { stopSpeech } from '../media/tts.js';
import { sfx } from '../media/sfx.js';
import { go } from '../app.js';

export const ytId = url => { const m = String(url || '').match(/(?:youtube\.com\/(?:watch\?(?:.*&)?v=|embed\/|shorts\/|live\/)|youtu\.be\/|music\.youtube\.com\/watch\?(?:.*&)?v=)([\w-]{11})/); return m ? m[1] : null; };
export const splitLines = txt => String(txt || '').split(/\r?\n/).map(l => l.trim()).filter(l => l && !/^\[.*\]$/.test(l)).slice(0, 250);
const STEPS = [['ctx', 'Contexto'], ['sync', 'Sincronizar'], ['read', 'Ouvir lendo'], ['tr', 'Com tradução'], ['sing', 'Repetir / cantar']];

// ---------- letra sincronizada automática (LRCLIB, base aberta e gratuita de letras) ----------
async function getJSON(url) { const r = await fetch(url); if (!r.ok) throw new Error('http ' + r.status); return r.json(); }
// Procura a letra sincronizada do vídeo. lines: letra colada pela pessoa (pode ser vazia).
export async function findSynced(vid, title, lines = []) {
  let name = title || '', author = '';
  try { const j = await getJSON('https://www.youtube.com/oembed?format=json&url=' + encodeURIComponent('https://www.youtube.com/watch?v=' + vid)); name = j.title || name; author = j.author_name || ''; } catch { /* usa o título */ }
  const t = cleanTitle(name), a = cleanAuthor(author);
  const queries = [...new Set([/\s[-–—]\s/.test(t) ? t.replace(/\s[-–—]\s/, ' ') : `${a} ${t}`.trim(), t, t.split(/\s[-–—]\s/).pop()].filter(q => q && q.length > 2))];
  const seen = new Set(), cands = [];
  for (const q of queries) {
    let list = [];
    try { list = await getJSON('https://lrclib.net/api/search?q=' + encodeURIComponent(q)); } catch { continue; }
    for (const x of list || []) {
      if (!x.syncedLyrics || seen.has(x.id) || x.instrumental) continue;
      seen.add(x.id);
      const lrc = parseLRC(x.syncedLyrics);
      if (lrc.length >= 2) cands.push({ id: x.id, track: x.trackName, artist: x.artistName, dur: x.duration || 0, lrc });
    }
    if (cands.length >= 3) break;
  }
  if (!cands.length) return null;
  if (lines.length >= 2) {
    let best = null;
    for (const c of cands) { const al = alignTimes(lines, c.lrc); if (!best || al.ratio > best.ratio) best = { ...c, times: al.t, ratio: al.ratio }; }
    return best && best.ratio >= 0.4 ? best : null;
  }
  // Sem letra colada: escolhe a que tem o nome mais parecido com o título do vídeo.
  const score = c => lineSim(`${c.artist} ${c.track}`, `${a} ${t}`);
  return cands.sort((x, y) => score(y) - score(x))[0];
}

let apiP = null;
function loadYT() {
  if (window.YT && window.YT.Player) return Promise.resolve();
  if (apiP) return apiP;
  apiP = new Promise((res, rej) => {
    const prev = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => { if (prev) prev(); res(); };
    const sc = document.createElement('script');
    sc.src = 'https://www.youtube.com/iframe_api';
    sc.onerror = () => { apiP = null; rej(new Error('yt')); };
    document.head.appendChild(sc);
    setTimeout(() => rej(new Error('timeout')), 15000);
  }).catch(e => { apiP = null; throw e; });
  return apiP;
}

export async function render(el, [id, step]) {
  if (id === 'new') return form(el);
  const p = app.s.yt.find(x => x.id === id);
  if (p) return project(el, p, step || p.step || 'ctx');
  return list(el);
}

function list(el) {
  const ps = app.s.yt.slice().reverse();
  el.innerHTML = `${backTo('escuta')}
    <div class="page-head"><h1>Música e vídeos</h1><p>Cole o link de uma música, série ou vídeo do YouTube. Para músicas, o app busca a letra e sincroniza cada linha com o vídeo automaticamente.</p></div>
    <a class="btn primary lg block" href="#/yt/new">${icon('plus', 'sm')} Novo vídeo</a>
    ${ps.length ? `<div class="sec-title"><h2>Seus vídeos</h2></div><div class="list">${ps.map(p => `<a class="li click" href="#/yt/${p.id}" style="text-decoration:none;color:inherit"><span class="emo">${icon(p.done ? 'check' : 'play')}</span><div class="grow"><b>${esc(p.title)}</b><div class="sub">${p.lines.length} linhas · ${p.lines.some(l => l.t != null) ? 'sincronizado' : 'sem sincronizar'}${p.lines.some(l => l.pt) ? ' · com tradução' : ''}</div></div>${icon('right')}</a>`).join('')}</div>` : '<div class="card" style="margin-top:16px"><p class="muted">Dica: para músicas, basta colar o link. Para séries e outros vídeos, cole também a legenda em inglês. Se tiver a tradução, cole também: o app alinha linha por linha.</p></div>'}`;
}

function form(el) {
  el.innerHTML = `<a class="back" href="#/yt">${icon('left', 'sm')} Voltar</a>
    <div class="page-head"><h1>Novo vídeo</h1></div>
    <div class="stack">
      <div class="field"><label for="u">Link do YouTube</label><input class="input" id="u" inputmode="url" placeholder="https://www.youtube.com/watch?v=..." autocomplete="off"></div>
      <div class="field"><label for="t">Título (opcional)</label><input class="input" id="t" maxlength="80" placeholder="Ex.: Música favorita"></div>
      <div class="field"><label for="en">Letra ou legenda em inglês (uma linha por frase)</label><textarea class="input" id="en" lang="en" style="min-height:180px" placeholder="Para músicas, pode deixar em branco: o app busca a letra sincronizada sozinho."></textarea></div>
      <div class="field"><label for="pt">Tradução em português (opcional, mesma ordem de linhas)</label><textarea class="input" id="pt" style="min-height:120px" placeholder="Cole aqui a tradução, se tiver"></textarea></div>
      <p class="tiny muted">O texto fica salvo só na sua conta e no seu aparelho. Nada é publicado.</p>
      <button class="btn primary lg block" type="button" id="save">Criar</button>
    </div>`;
  const btn = el.querySelector('#save');
  btn.addEventListener('click', async () => {
    const url = el.querySelector('#u').value.trim(), vid = ytId(url);
    let en = splitLines(el.querySelector('#en').value);
    const pt = splitLines(el.querySelector('#pt').value);
    if (!vid) return toast('Link do YouTube inválido. Copie o endereço do vídeo e cole aqui.', { kind: 'bad', ms: 4500 });
    const userTitle = el.querySelector('#t').value.trim().slice(0, 80);
    let times = null, found = null;
    if (en.length < 2) {
      btn.disabled = true; btn.textContent = 'Buscando a letra…';
      try { found = await findSynced(vid, userTitle); } catch { found = null; }
      btn.disabled = false; btn.textContent = 'Criar';
      if (!el.isConnected) return;
      if (!found) return toast('Não encontrei a letra deste vídeo automaticamente. Cole a letra ou a legenda em inglês no campo indicado.', { kind: 'bad', ms: 6000 });
      en = found.lrc.map(x => x.en).slice(0, 250);
      times = found.lrc.map(x => x.t);
    }
    if (pt.length && pt.length !== en.length) toast(`A tradução tem ${pt.length} linhas e o inglês ${en.length}. Alinhei pela ordem; você pode corrigir cada linha depois.`, { ms: 6000 });
    const title = userTitle || (found ? `${found.artist} – ${found.track}`.slice(0, 80) : 'Vídeo do YouTube');
    const p = { id: uid(), title, vid, url, lines: en.map((x, i) => ({ en: x.slice(0, 300), pt: (pt[i] || '').slice(0, 300), t: times ? times[i] : null })), step: 'ctx', created: today(), done: 0 };
    if (found) { p.sync = 'auto'; p.lrcDur = found.dur; p.autoTried = 1; }
    app.s.yt.push(p);
    userItems(app.s);
    save(true);
    if (found) toast('Letra encontrada e sincronizada com a música.', { kind: 'ok', ms: 3500 });
    location.hash = '#/yt/' + p.id;
  });
}

function project(el, p, step) {
  const s = app.s, t0 = Date.now();
  let player = null, ready = false, pending = null, poll = null, segEnd = null, k = 0, sp = null, tipT = 0;
  p.step = step; save();
  const synced = () => p.lines.some(l => l.t != null);
  el.innerHTML = `<a class="back" href="#/yt">${icon('left', 'sm')} Meus vídeos</a>
    <div class="row between" style="margin-bottom:10px"><h1 style="font-size:22px" class="grow">${esc(p.title)}</h1><button class="icon-btn" type="button" data-delp aria-label="Apagar">${icon('trash', 'sm')}</button></div>
    <div class="steps" style="margin-bottom:12px">${STEPS.map(([k2, l], i) => `<a class="chip ${k2 === step ? 'on' : ''}" href="#/yt/${p.id}/${k2}" style="text-decoration:none">${i + 1}. ${l}</a>`).join('')}</div>
    <div class="yt-frame" id="frame"><div id="ytp"></div></div>
    <div id="ytmsg"></div><div id="ytcal"></div>
    <div id="body" style="margin-top:14px"></div>`;
  const body = el.querySelector('#body');
  const msg = h => { el.querySelector('#ytmsg').innerHTML = h; };
  const now = () => { try { return player && player.getCurrentTime ? player.getCurrentTime() : 0; } catch { return 0; } };
  const state = () => { try { return player.getPlayerState(); } catch { return -1; } };
  // Marcação manual chega um pouco atrasada (tempo de reação); a automática é precisa.
  const lead = () => (p.sync === 'auto' ? 0.3 : 0.8);
  const doSeek = at => {
    const st = state();
    // Vídeo que ainda não começou (ou terminou): carrega já no ponto certo; no iPhone, se ele
    // não puder tocar sozinho, um toque no play começa exatamente na linha.
    if (st === -1 || st === 5 || st === 0) player.loadVideoById({ videoId: p.vid, startSeconds: at });
    else { player.seekTo(at, true); player.playVideo(); }
    clearTimeout(tipT);
    tipT = setTimeout(() => { const s2 = state(); if (s2 !== 1 && s2 !== 3 && el.isConnected) toast('Toque no play do vídeo: ele já está no ponto da linha.', { ms: 3500 }); }, 2200);
  };
  const seek = t => {
    const at = Math.max(0, t - lead());
    if (!player) return false;
    if (!ready) { pending = at; return true; }
    try { doSeek(at); } catch { return false; }
    return true;
  };
  // Vídeo com introdução maior que a música: oferece acertar a sincronia com um toque.
  const calBox = () => {
    const box = el.querySelector('#ytcal');
    if (!box) return;
    let vd = 0;
    try { vd = player.getDuration() || 0; } catch { vd = 0; }
    const diff = p.lrcDur && vd ? Math.round(vd - p.lrcDur) : 0;
    if (p.sync !== 'auto' || p.cal || Math.abs(diff) < 4) { box.innerHTML = ''; return; }
    box.innerHTML = `<div class="notice info" style="margin-top:10px">${icon('clock', 'sm')}<div class="grow">A letra foi sincronizada com a versão de áudio da música e este vídeo tem ${Math.abs(diff)} s ${diff > 0 ? 'a mais (provavelmente uma introdução)' : 'a menos'}. Dê play e toque em <b>Agora</b> quando a primeira frase começar: o app acerta todas as linhas.<div class="row wrap" style="margin-top:8px"><button class="btn sm primary" type="button" data-cal>Agora (1ª frase começou)</button><button class="btn sm ghost" type="button" data-calok>Já está certo</button></div></div></div>`;
  };
  const shift = d => {
    for (const l of p.lines) if (l.t != null) l.t = Math.max(0, Math.round((l.t + d) * 10) / 10);
    save();
  };
  loadYT().then(() => {
    if (!document.body.contains(el)) return;
    player = new window.YT.Player(el.querySelector('#ytp'), {
      videoId: p.vid, playerVars: { playsinline: 1, rel: 0, modestbranding: 1 },
      events: {
        onReady: () => { ready = true; if (pending != null) { const at = pending; pending = null; try { doSeek(at); } catch { /* ok */ } } calBox(); },
        onError: () => msg(`<div class="notice" style="margin-top:10px">${icon('alert', 'sm')}<div>Este vídeo não pode ser tocado aqui (o dono bloqueou ou ele saiu do ar). <a class="link" href="https://www.youtube.com/watch?v=${esc(p.vid)}" target="_blank" rel="noopener">Abrir no YouTube</a> e acompanhe a letra por aqui.</div></div>`)
      }
    });
  }).catch(() => { el.querySelector('#frame').classList.add('hidden'); msg(`<div class="notice">${icon('alert', 'sm')}<div>Sem internet, o vídeo não carrega. Você ainda pode estudar a letra, a tradução e treinar a fala.</div></div>`); });
  const curLine = () => { const t = now(); let c = -1; p.lines.forEach((l, i) => { if (l.t != null && l.t <= t + 0.15) c = i; }); return c; };
  const startPoll = () => { clearInterval(poll); poll = setInterval(() => {
    const c = curLine();
    el.querySelectorAll('.line').forEach(x => x.classList.toggle('cur', +x.dataset.i === c));
    if (segEnd != null && now() >= segEnd) { try { player.pauseVideo(); } catch { /* ok */ } segEnd = null; }
  }, 200); };
  const linesHTML = withPt => `<div class="lines">${p.lines.map((l, i) => `<div class="line" data-i="${i}">${l.t != null ? `<span class="lt">${fmtT(l.t)}</span> ` : ''}${sent(l.en, { id: `yt:${p.id}.${i}` })}${withPt ? `<span class="lpt">${l.pt ? esc(l.pt) : '<i>sem tradução</i>'} <button class="link tiny" type="button" data-edit="${i}">editar</button></span>` : ''}</div>`).join('')}</div>`;
  const syncLabel = () => (p.sync === 'auto' ? 'Sincronizado automaticamente com a música.' : synced() ? 'Sincronizado por você.' : 'Ainda não sincronizado.');

  if (step === 'ctx') {
    body.innerHTML = '<div class="card"><p class="muted small">Analisando o vocabulário…</p></div>';
    Promise.all([loadDict(), loadFreq()]).then(([dict, rank]) => {
      const seen = new Map();
      for (const l of p.lines) for (const w of words(l.en)) {
        const r = lookup(dict, w);
        if (!r) continue;
        const rk = rank.get(r.lemma) || 9999;
        if (rk > 150 && !seen.has(r.lemma)) seen.set(r.lemma, { w: r.lemma, pt: r.pt, rk });
      }
      const key = [...seen.values()].sort((a, b) => b.rk - a.rk).slice(0, 12);
      body.innerHTML = `<div class="card stack"><h3>1. Entenda o contexto</h3><p class="small muted">Assista uma vez sem pausas, apenas para entender a ideia geral. Antes, veja as palavras-chave e tente adivinhar do que se trata.</p>
        ${key.length ? `<div class="list">${key.map(x => `<div class="li"><button class="say-btn sm" type="button" data-say="${esc(x.w)}" aria-label="Ouvir">${icon('vol', 'sm')}</button><div class="grow"><b>${esc(x.w)}</b><div class="sub">${esc(x.pt)}</div></div></div>`).join('')}</div>` : '<p class="small">O vocabulário deste texto é bem básico. Ótimo para começar!</p>'}
        <a class="btn primary block" href="#/yt/${p.id}/sync">Próximo passo ${icon('arrow', 'sm')}</a></div>`;
    }).catch(() => { body.innerHTML = '<div class="card"><p class="muted">Não consegui carregar o dicionário agora.</p></div>'; });
  }
  if (step === 'sync') {
    body.innerHTML = `<div class="card stack"><h3>2. Sincronize a letra com o vídeo</h3>
      <p class="small muted">${esc(syncLabel())} Toque numa linha para conferir: o vídeo vai direto para ela.</p>
      <div class="row wrap"><button class="btn primary" type="button" data-auto>${icon('sparkles', 'sm')} Sincronizar automaticamente</button></div>
      ${synced() ? `<div class="row wrap"><span class="small muted grow">A letra está adiantada ou atrasada?</span><button class="btn sm" type="button" data-shift="-0.5">−0,5 s</button><button class="btn sm" type="button" data-shift="0.5">+0,5 s</button><button class="btn sm" type="button" data-cal>Agora (1ª frase começou)</button></div>` : ''}
      <details class="small"><summary class="link">Sincronizar à mão (para séries e vídeos sem letra na base)</summary>
        <p class="small muted" style="margin:8px 0">Dê play no vídeo e toque em <b>Marcar</b> no instante em que cada linha começa.</p>
        <div class="row wrap"><button class="btn" type="button" data-mark>${icon('check', 'sm')} Marcar linha <span id="mk">1</span></button><button class="btn" type="button" data-undo>Voltar uma</button><button class="btn ghost" type="button" data-clear>Recomeçar</button></div>
      </details>
      ${linesHTML(false)}<a class="btn block" href="#/yt/${p.id}/read">Próximo passo ${icon('arrow', 'sm')}</a></div>`;
    // Sincronia automática: marcar à mão recomeça do início, substituindo os tempos.
    k = p.sync === 'auto' ? 0 : p.lines.findIndex(l => l.t == null);
    if (k < 0) k = p.lines.length;
    el.querySelector('#mk').textContent = Math.min(k + 1, p.lines.length);
  }
  if (step === 'read' || step === 'tr') {
    body.innerHTML = `<div class="card stack"><h3>${step === 'read' ? '3. Ouça lendo em inglês' : '4. Ouça com a tradução'}</h3><p class="small muted">${synced() ? 'Toque numa linha para pular para ela no vídeo.' : 'Sincronize no passo 2 para o destaque automático das linhas.'} Toque nas palavras para traduzir.</p>
      ${linesHTML(step === 'tr')}<a class="btn primary block" href="#/yt/${p.id}/${step === 'read' ? 'tr' : 'sing'}">Próximo passo ${icon('arrow', 'sm')}</a></div>`;
  }
  if (step === 'sing') {
    k = 0;
    const drawLine = () => {
      if (sp) sp.cancel();
      const l = p.lines[k];
      const inVideo = l.t != null;
      body.innerHTML = `<div class="card stack"><h3>5. Repita ou cante junto</h3><div class="tiny muted">Linha ${k + 1} de ${p.lines.length}</div>
        <div style="font-size:21px;font-weight:700">${sent(l.en)}</div>${l.pt ? `<div class="small muted">${esc(l.pt)}</div>` : ''}
        <div class="row wrap"><button class="btn" type="button" data-seg>${icon('play', 'sm')} ${inVideo ? 'Ouvir o trecho no vídeo' : 'Ouvir (voz do app)'}</button><button class="btn" type="button" data-say="${esc(l.en)}" data-rate="0.8">${icon('vol', 'sm')} Devagar</button></div>
        ${inVideo ? '' : `<a class="link small" href="#/yt/${p.id}/sync">Sincronize a letra para ouvir este trecho no vídeo</a>`}
        <div data-sp></div>
        <div class="row between"><button class="btn sm" type="button" data-prevl aria-label="Linha anterior" ${k === 0 ? 'disabled' : ''}>${icon('left', 'sm')}</button><button class="btn sm primary" type="button" data-nextl>${k === p.lines.length - 1 ? 'Concluir' : 'Próxima linha'} ${icon('right', 'sm')}</button></div></div>`;
      sp = mountSpeak(body.querySelector('[data-sp]'), { targets: [l.en], maxTries: 5, passAt: 65, onDone: r => { if (r.skipped) return; answer({ ok: !!r.ok, type: 'speak', level: 'B1', skills: ['speak'] }); if (r.score != null) speakScore(r.score, words(l.en).length); if (r.ok) addXP(2); } });
    };
    body._draw = drawLine;
    drawLine();
  }
  startPoll();

  // Primeira vez neste vídeo sem sincronia: tenta sincronizar sozinho com a letra da base.
  const autoSync = async (manual = false) => {
    const btn = el.querySelector('[data-auto]');
    if (btn) { btn.disabled = true; btn.textContent = 'Procurando a letra sincronizada…'; }
    let found = null;
    try { found = await findSynced(p.vid, p.title, p.lines.map(l => l.en)); } catch { found = null; }
    if (!el.isConnected) return;
    if (!found) {
      if (btn) { btn.disabled = false; btn.innerHTML = `${icon('sparkles', 'sm')} Sincronizar automaticamente`; }
      if (manual) toast('Não encontrei a letra sincronizada deste vídeo. Use a sincronização à mão logo abaixo.', { kind: 'bad', ms: 5000 });
      return;
    }
    p.lines.forEach((l, i) => { l.t = found.times[i]; });
    p.sync = 'auto'; p.lrcDur = found.dur; p.cal = 0;
    save(true);
    toast('Letra sincronizada automaticamente com a música.', { kind: 'ok', ms: 3500 });
    go(`#/yt/${p.id}/${step}`);
  };
  if (!synced() && !p.autoTried && p.lines.length >= 2) { p.autoTried = 1; save(); autoSync(false); }

  el.addEventListener('click', async e => {
    const t = e.target;
    if (t.closest('[data-delp]')) {
      if (await confirmBox('Apagar este vídeo?', 'A letra, a tradução e a sincronização serão apagadas.', 'Apagar', true)) { app.s.yt = app.s.yt.filter(x => x.id !== p.id); userItems(app.s); save(true); location.hash = '#/yt'; }
      return;
    }
    if (t.closest('[data-auto]')) return autoSync(true);
    const sh = t.closest('[data-shift]');
    if (sh) { shift(+sh.dataset.shift); p.cal = 1; toast(`Letra ${+sh.dataset.shift > 0 ? 'atrasada' : 'adiantada'} em 0,5 s.`, { ms: 1500 }); go(`#/yt/${p.id}/${step}`); return; }
    if (t.closest('[data-cal]')) {
      const first = p.lines.find(l => l.t != null);
      if (!first || !player) return;
      if (state() !== 1) return toast('Dê play no vídeo e toque em Agora quando a primeira frase começar.', { ms: 4000 });
      shift(Math.round((now() - 0.35 - first.t) * 10) / 10);
      p.cal = 1; save(true);
      toast('Pronto! A letra está acertada com este vídeo.', { kind: 'ok' });
      go(`#/yt/${p.id}/${step}`);
      return;
    }
    if (t.closest('[data-calok]')) { p.cal = 1; save(); el.querySelector('#ytcal').innerHTML = ''; return; }
    if (t.closest('[data-mark]')) {
      if (k >= p.lines.length) return toast('Todas as linhas foram marcadas!', { emoji: '✅' });
      if (p.sync === 'auto') { p.lines.forEach(l => { l.t = null; }); p.sync = 'manual'; el.querySelectorAll('.line .lt').forEach(x => x.remove()); }
      p.lines[k].t = Math.round(now() * 10) / 10; p.sync = 'manual'; k++; save();
      el.querySelector('#mk').textContent = Math.min(k + 1, p.lines.length);
      const ln = el.querySelector(`.line[data-i="${k - 1}"]`);
      if (ln) { const old = ln.querySelector('.lt'); if (old) old.remove(); ln.insertAdjacentHTML('afterbegin', `<span class="lt">${fmtT(p.lines[k - 1].t)}</span> `); ln.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); }
      sfx.tap();
      return;
    }
    if (t.closest('[data-undo]')) { if (k > 0) { k--; p.lines[k].t = null; save(); go(`#/yt/${p.id}/sync`); } return; }
    if (t.closest('[data-clear]')) { p.lines.forEach(l => { l.t = null; }); p.sync = 'manual'; save(); go(`#/yt/${p.id}/sync`); return; }
    const ed = t.closest('[data-edit]');
    if (ed) {
      const i = +ed.dataset.edit;
      const v = await modal({ title: 'Tradução da linha', body: `<p class="small"><b>${esc(p.lines[i].en)}</b></p><textarea class="input" id="ptl" style="min-height:90px">${esc(p.lines[i].pt)}</textarea>`, actions: [{ label: 'Cancelar', value: null }, { label: 'Salvar', kind: 'primary', value: w => w.querySelector('#ptl').value }] });
      if (v != null) { p.lines[i].pt = v.trim().slice(0, 300); userItems(app.s); save(); go(`#/yt/${p.id}/tr`); }
      return;
    }
    const ln = t.closest('.line');
    if (ln && !t.closest('.w') && !t.closest('[data-edit]')) { const l = p.lines[+ln.dataset.i]; if (l.t != null) { segEnd = null; seek(l.t); } return; }
    if (t.closest('[data-seg]')) {
      const l = p.lines[k];
      if (l.t != null && player) {
        const nx = p.lines.slice(k + 1).find(x => x.t != null && x.t > l.t);
        segEnd = nx ? nx.t - 0.1 : null;
        if (seek(l.t)) return;
      }
      const { say } = await import('../media/tts.js');
      say(l.en, { rate: s.settings.rate, accent: s.settings.accent });
      return;
    }
    if (t.closest('[data-prevl]')) { k = Math.max(0, k - 1); return body._draw(); }
    if (t.closest('[data-nextl]')) {
      if (k < p.lines.length - 1) { k++; return body._draw(); }
      const first = !p.done;
      p.done = 1;
      if (first) s.stats.yt++;
      addXP(30); bump('extra'); activity(); addTime((Date.now() - t0) / 1000); achievements(); save(true); sfx.done();
      const withPt = p.lines.filter(l => l.pt).length;
      body.innerHTML = `<div class="card center stack" style="align-items:center"><div class="big-ic">${icon('award')}</div><h2>Vídeo concluído!</h2><p class="muted">+30 XP</p>
        ${withPt ? `<button class="btn" type="button" data-addrev>Adicionar as ${withPt} linhas traduzidas à revisão</button>` : '<p class="small muted">Adicione traduções no passo 4 para poder revisar estas frases depois.</p>'}<a class="btn primary" href="#/yt">Meus vídeos</a></div>`;
      return;
    }
    if (t.closest('[data-addrev]')) {
      userItems(app.s);
      let n = 0;
      p.lines.forEach((l, i) => { const id = `yt:${p.id}.${i}`; if (l.pt && !s.cards[id]) { grade(id, 2); n++; } });
      save(true);
      toast(n ? `${n} frases adicionadas à revisão.` : 'Essas frases já estão na revisão.', { emoji: '🧠' });
      t.closest('[data-addrev]').remove();
    }
  });
  return () => { clearInterval(poll); clearTimeout(tipT); if (sp) sp.cancel(); stopSpeech(); try { if (player && player.destroy) player.destroy(); } catch { /* ok */ } };
}
const fmtT = t => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
