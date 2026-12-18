// Partida online: espera → votação do modo → contagem → jogo ao vivo → resultado.
// #/match/<id> (partida no servidor) · #/match/bot/<f|m|d> (contra 1 robô na dificuldade escolhida, funciona sem internet).
import { app, save, addXP, bump, activity, achievements, hist } from '../state.js';
import { esc } from '../core/util.js';
import { icon } from '../ui/icons.js';
import { fafa } from '../ui/fafa.js';
import { sfx } from '../media/sfx.js';
import { stopSpeech } from '../media/tts.js';
import { toast, confetti } from '../ui/dom.js';
import { GAMES, gameOf } from '../games/list.js';
import { mount, MP } from '../games/engine.js';
import { Session, online, chargeStart, settle, matchItems, acceptInvite, invite, presence, gameName, myName, clearInbox } from '../online/net.js';
import { phase, timeline, tally, teams, finalScores, rng, PLAY_MS, botLevel, BOT_LABEL } from '../online/logic.js';
import { division } from '../online/rank.js';
import { MSG, QUICK_MATCH, render as renderMsg } from '../online/phrases.js';
import { go, report } from '../app.js';

export const meta = { full: true };
const TITLES = { solo: 'Ranqueada 1v1', duo: 'Ranqueada 2v2', casual: 'Partida com amigos', bot: 'Contra robô', bots2: 'Amigos x robôs' };
const COLORS = ['#7B88FF', '#FF7A59'];
const initial = n => esc(String(n || '?').trim()[0] || '?').toUpperCase();

export async function render(el, [id, lv]) {
  if (id !== 'bot' && !online()) {
    el.innerHTML = `<div class="mp"><div class="mp-center">${fafa({ mood: 'sad', size: 120 })}<h2>Sem conexão</h2><a class="btn primary" href="#/play">Voltar</a></div></div>`;
    return;
  }
  const blv = botLevel(lv);
  const ses = id === 'bot' ? Session.bot(1, blv) : new Session(id);
  const meU = ses.me;
  let cur = '', joined = false, charged = null, settleP = null, settled = null, played = false, x = null, realRandom = null, ended = false, lastCh = Date.now() - 2000;
  const seen = new Set();
  el.innerHTML = '<div class="mp"><div class="mp-center">' + fafa({ mood: 'think', size: 110 }) + '<p class="muted">Conectando…</p></div></div>';
  const root = () => el.querySelector('.mp');
  presence('match');

  const people = m => Object.entries(m.pl || {}).map(([u, p]) => ({ u, ...p, bot: false, tm: (m.tm || {})[u] ?? 0 }))
    .concat(Object.entries(m.bots || {}).map(([u, b]) => ({ u, n: b.n, bot: true, tm: b.tm, d: b.d })));
  const myTeam = m => (m.tm || {})[meU] ?? 0;
  const badge = (m, p) => p.bot ? `<span class="mp-tag bot">${icon('tool', 'sm')} ${BOT_LABEL[p.d] ? 'Robô ' + BOT_LABEL[p.d].toLowerCase() : 'Robô'}</span>` : m.rk && Number.isFinite(p.tr) ? `<span class="mp-tag" style="--dc:${division(p.tr).c}">${icon('trophy', 'sm')} ${p.tr} · ${esc(division(p.tr).label)}</span>` : '';
  const face = (p, cls = '') => `<span class="mp-face ${cls}${p.bot ? ' bot' : ''}" style="--tc:${COLORS[p.tm] || COLORS[0]}">${p.bot ? icon('tool') : initial(p.n)}</span>`;

  // ---------- telas ----------
  function vsBlock(m, showStatus) {
    const t = timeline(m), ps = people(m);
    const side = k => ps.filter(p => p.tm === k).map(p => {
      const inn = p.bot || (m.j || {})[p.u];
      return `<div class="mp-pl${p.u === meU ? ' me' : ''}">${face(p)}<div class="grow"><b>${esc(p.n)}${p.u === meU ? ' <small>(você)</small>' : ''}</b>${badge(m, p)}</div>${showStatus ? `<span class="mp-in ${inn ? 'ok' : ''}">${inn ? icon('check', 'sm') : '<i class="mp-dots"><i></i><i></i><i></i></i>'}</span>` : ''}</div>`;
    }).join('') || `<div class="mp-pl empty"><span class="mp-face"><i class="mp-dots"><i></i><i></i><i></i></i></span><b class="muted">Esperando…</b></div>`;
    return `<div class="mp-vs"><div class="mp-team" style="--tc:${COLORS[0]}">${side(0)}</div><span class="mp-x">VS</span><div class="mp-team" style="--tc:${COLORS[1]}">${side(1)}</div></div>${t ? '' : ''}`;
  }
  const chatBar = () => `<div class="mp-react" role="group" aria-label="Mensagens rápidas">${QUICK_MATCH.map(k => { const r = renderMsg(k); return `<button type="button" data-react="${k}" title="${esc(r.pt)}">${esc(r.en)}</button>`; }).join('')}</div>`;

  function showJoin(m) {
    const host = m.host === meU, inv = m.inv && Object.keys(m.inv).length;
    const humans = Object.keys(m.j || {}).length;
    root().innerHTML = `<div class="mp-head"><a class="mp-close" href="#/play" aria-label="Sair">${icon('x')}</a><b>${TITLES[m.q] || 'Partida'}</b><span></span></div>
      <div class="mp-stage">${fafa({ mood: 'wave', size: 96 })}<h2>${inv ? (host ? 'Chame a galera' : 'Você entrou na sala') : 'Entrando na partida'}</h2>
      ${vsBlock(m, true)}
      ${inv && host ? `<button class="btn primary lg block" type="button" data-start ${humans < 2 && m.q !== 'bots2' ? 'disabled' : ''}>${icon('play', 'sm')} Começar</button>` : inv ? `<p class="muted center">Esperando quem convidou começar…</p>` : ''}
      ${inv && host && humans < 1 + Object.keys(m.inv).length ? `<div class="mp-tell"><p class="small muted">Seu amigo recebe um aviso no celular. Se ele estiver com o app fechado, chame também por mensagem:</p><button class="btn block" type="button" data-tell>${icon('share', 'sm')} Avisar no WhatsApp</button></div>` : ''}
      </div>${chatBar()}<div class="mp-float" aria-live="polite"></div>`;
  }
  // Link da sala para mandar por mensagem (o amigo toca e cai direto na partida).
  async function tellFriend() {
    const url = `${location.origin}${location.pathname}#/match/${ses.id}`;
    const text = `Bora jogar inglês comigo no Fluente Speak? Entra na sala: ${url}`;
    try { if (navigator.share) { await navigator.share({ text }); return; } } catch (e) { if (e && e.name === 'AbortError') return; }
    window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, '_blank', 'noopener');
  }
  // Subiu de patente: compartilhar chama amigos para o app (o link abre o Jogar).
  async function brag(label) {
    const text = `Subi para ${label} na ranqueada do Fluente Speak! 🏆 Bora treinar inglês jogando comigo: ${location.origin}${location.pathname}#/play`;
    try { if (navigator.share) { await navigator.share({ text }); return; } } catch (e) { if (e && e.name === 'AbortError') return; }
    window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, '_blank', 'noopener');
  }
  function showVote(m) {
    const t = timeline(m), mine = (m.v || {})[meU];
    root().innerHTML = `<div class="mp-head"><a class="mp-close" href="#/play" aria-label="Sair">${icon('x')}</a><b>${TITLES[m.q] || 'Partida'}</b><span class="mp-timer" data-until="${t.V}"></span></div>
      <div class="mp-stage"><h2 class="mp-vote-h">Vote no modo</h2>
      <div class="mp-votes">${m.opts.map(gid => { const g = gameOf(gid); return `<button type="button" class="mp-opt gc-${g.c}${mine && mine.g === gid ? ' on' : ''}" data-vote="${gid}"><span class="mp-opt-ic">${icon(g.ic)}</span><b>${esc(g.t)}</b><span class="mp-voters" data-for="${gid}"></span></button>`; }).join('')}</div>
      ${vsBlock(m, false)}</div>${chatBar()}<div class="mp-float" aria-live="polite"></div>`;
    updVote(m);
  }
  function updVote(m) {
    const ps = Object.fromEntries(people(m).map(p => [p.u, p]));
    const v = m.v || {};
    el.querySelectorAll('.mp-voters').forEach(s => {
      const gid = s.dataset.for;
      s.innerHTML = Object.entries(v).filter(([, x]) => x.g === gid).map(([u]) => ps[u] ? face(ps[u], 'xs') : '').join('');
    });
    el.querySelectorAll('[data-vote]').forEach(b => b.classList.toggle('on', !!(v[meU] && v[meU].g === b.dataset.vote)));
  }
  function showCount(m) {
    const g = gameOf(tally(m.v, m.opts, m.seed).g);
    root().innerHTML = `<div class="mp-stage mp-count gc-${g.c}"><p class="muted">Modo escolhido</p><div class="mp-chosen"><span class="mp-opt-ic big">${icon(g.ic)}</span><h1>${esc(g.t)}</h1><p>${esc(g.d)}</p></div><div class="mp-num" data-until="${timeline(m).P}">3</div></div>`;
    sfx.tick();
  }
  async function startPlay(m) {
    const t = timeline(m), gid = tally(m.v, m.opts, m.seed).g, g = gameOf(gid);
    if (!g) return;
    played = true;
    root().innerHTML = `<div class="mp-live" aria-label="Placar ao vivo"><div class="mp-bar"><i></i></div><span class="mp-clock" data-until="${t.E}"></span><div class="mp-scores"></div></div><div class="mp-game"></div><div class="mp-float" aria-live="polite"></div>`;
    let items = [];
    try { items = await matchItems(m); } catch (e) { report(e); }
    if (!el.isConnected) return;
    let lastSent = 0, pending = null, base = 0, round = 0;
    const send0 = v => {
      const now = Date.now();
      if (now - lastSent > 450) { lastSent = now; ses.score(v).catch(() => {}); }
      else { clearTimeout(pending); pending = setTimeout(() => { lastSent = Date.now(); ses.score(v).catch(() => {}); }, 460); }
    };
    // Só o jogo da rodada atual conta (o da rodada que acabou não soma mais nada).
    const send = v => { if (x) send0(base + v); };
    const startRound = async () => {
      Math.random = rng(m.seed + gid.length * 977 + round * 7919);
      const n = Math.min(12, 4 + (m.lv || 0));
      x = mount(el.querySelector('.mp-game'), g, n);
      x.root.classList.add('mp-on');
      try { const mod = await import(`../games/${g.id}.js`); Promise.resolve(mod.default(x)).catch(e => report(e)); }
      catch (e) { report(e); }
    };
    total = () => base + (x ? x.score : 0);
    MP.cur = {
      items,
      score: send,
      done: res => {
        clearTimeout(pending);
        base += res.score || 0;
        const old = x; x = null; // esta rodada já está somada em base
        if (old && old.root) old.root.style.pointerEvents = 'none';
        if (!ended && !finalSent && ses.now() < t.E - 2500) {
          // Ainda tem tempo: outra rodada do mesmo jogo, somando os pontos.
          round++;
          send0(base);
          floatMsg(`Mais uma rodada! Você tem ${base} pontos`);
          setTimeout(() => { try { old && old.cleanup(true); } catch { /* ok */ } if (!ended && !finalSent && el.isConnected) startRound(); }, 900);
        } else myDone(base);
      },
      quit: () => { if (confirm(m.rk ? 'Sair da partida? Conta como derrota.' : 'Sair da partida?')) { stopGame(); go('#/play'); } }
    };
    realRandom = Math.random;
    await startRound();
    updLive(m);
  }
  let finalSent = false, total = () => (x ? x.score : 0);
  function floatMsg(text) {
    const box = el.querySelector('.mp-float'); if (!box) return;
    const b = document.createElement('div'); b.className = 'mp-bubble me'; b.innerHTML = `<span><b>${esc(text)}</b></span>`;
    box.appendChild(b); setTimeout(() => b.remove(), 2200);
  }
  function myDone(score) {
    if (finalSent) return;
    finalSent = true;
    restoreRandom();
    // O aviso de espera entra ANTES de mandar o placar: contra robô (ou quando eu sou o último) o
    // resultado sai na hora e a tela de vitória substitui o jogo junto com este aviso.
    // (Antes o aviso era posto depois e ficava por cima da tela de Vitória.)
    const gm = el.querySelector('.mp-game .gm');
    if (gm && !ended) {
      const ov = document.createElement('div');
      ov.className = 'mp-wait';
      ov.innerHTML = `<div class="mp-card">${fafa({ mood: 'think', size: 90 })}<b>${score} pontos</b><p class="muted">Tempo esgotado! Vendo quem ganhou…</p></div>`;
      gm.appendChild(ov);
    }
    ses.final(score).catch(() => {});
  }
  function restoreRandom() { if (realRandom) { Math.random = realRandom; realRandom = null; } }
  function stopGame() {
    restoreRandom();
    MP.cur = null;
    if (x) { try { x.cleanup(true); } catch { /* ok */ } }
    stopSpeech();
  }
  function updLive(m) {
    const box = el.querySelector('.mp-scores');
    if (!box) return;
    const sc = { ...(m.s || {}) };
    for (const [u, f] of Object.entries(m.f || {})) sc[u] = f;
    for (const [b, x2] of Object.entries(m.bots || {})) sc[b] = x2.f ?? x2.s ?? 0;
    const ps = people(m);
    const tot = [0, 0]; ps.forEach(p => { tot[p.tm] += sc[p.u] || 0; });
    const mt = myTeam(m);
    box.innerHTML = [0, 1].map(k => `<div class="mp-side${k === mt ? ' mine' : ''}" style="--tc:${COLORS[k]}">${ps.filter(p => p.tm === k).map(p => `<span class="mp-mini">${face(p, 'xs')}<b>${sc[p.u] || 0}</b></span>`).join('')}${ps.filter(p => p.tm === k).length > 1 ? `<span class="mp-tot">${tot[k]}</span>` : ''}</div>`).join('<span class="mp-x sm">VS</span>');
  }
  async function showEnd(m) {
    stopGame();
    ended = true;
    el.querySelectorAll('.mp-wait').forEach(w => w.remove());
    const sc = finalScores(m), tr = teams(m, sc), mt = myTeam(m);
    const res = tr.win === -1 ? 0.5 : tr.win === mt ? 1 : 0;
    const title = res === 1 ? 'Vitória!' : res === 0.5 ? 'Empate' : 'Derrota';
    const ps = people(m).sort((a, b) => (sc[b.u] || 0) - (sc[a.u] || 0));
    const g = gameOf(tally(m.v, m.opts, m.seed).g);
    // recompensa de XP (aprender jogando também conta)
    if (!app.s.stats.mpDone) app.s.stats.mpDone = {};
    if (!app.s.stats.mpDone[ses.id]) {
      app.s.stats.mpDone[ses.id] = res === 1 ? 'w' : res === 0.5 ? 'd' : 'l';
      const ids = Object.keys(app.s.stats.mpDone); if (ids.length > 60) delete app.s.stats.mpDone[ids[0]];
      addXP(res === 1 ? 25 : res === 0.5 ? 15 : 10); bump('games'); hist('mp'); activity(); achievements(); save(true);
    }
    const walkover = !played;
    root().innerHTML = `<div class="mp-stage mp-end ${res === 1 ? 'win' : res === 0 ? 'lose' : 'tie'}">
      ${fafa({ mood: res === 1 ? 'party' : res === 0 ? 'sad' : 'happy', size: 120 })}
      <h1>${title}</h1>${walkover ? '<p class="muted">O adversário não entrou.</p>' : g ? `<p class="muted">${esc(g.t)}</p>` : ''}
      ${people(m).some(p => p.tm === 1) ? `<div class="mp-final"><span style="--tc:${COLORS[0]}">${tr.tot[0]}</span><i>×</i><span style="--tc:${COLORS[1]}">${tr.tot[1]}</span></div>` : ''}
      <div class="mp-rank-box"></div>
      <ol class="mp-board">${ps.map((p, i) => `<li class="${p.u === meU ? 'me' : ''}"><span class="mp-pos">${i + 1}</span>${face(p, 'sm')}<b class="grow">${esc(p.n)}</b><span>${sc[p.u] || 0}</span></li>`).join('')}</ol>
      <div class="mp-acts">
        ${m.q === 'bot' ? '<button class="btn primary lg block" type="button" data-again>' + icon('repeat', 'sm') + ' Jogar de novo</button>' : m.rk ? `<a class="btn primary lg block" href="#/play/${m.q}">${icon('repeat', 'sm')} Jogar de novo</a>` : `<button class="btn primary lg block" type="button" data-rematch>${icon('repeat', 'sm')} Revanche</button><div class="mp-re"></div>`}
        <a class="btn ghost block" href="#/play">Sair</a>
      </div></div>${chatBar()}<div class="mp-float" aria-live="polite"></div>`;
    if (res === 1) { sfx.level(); setTimeout(() => confetti(), 300); if (g && !ses.local) import('../online/feed.js').then(f => f.postFeed('win', g.id)).catch(() => {}); } else if (res === 0) sfx.bad(); else sfx.done();
    presence('idle');
    if (m.rk) {
      const boxNow = () => el.querySelector('.mp-rank-box');
      if (boxNow()) boxNow().innerHTML = `<p class="muted small">Calculando pontos…</p>`;
      try {
        // Espera a fase 1 (derrota pré-descontada) terminar antes do resultado; uma conta só por partida.
        if (charged) await charged;
        settleP = settleP || settle(m, ses.id, res);
        settled = await settleP;
        const box = boxNow();
        if (box) { if (settled) rankBox(box, settled); else box.innerHTML = ''; }
        if (settled && settled.after > settled.before && division(settled.after).label !== division(settled.before).label) {
          const dv = division(settled.after);
          import('../online/feed.js').then(f => f.postFeed('div', dv.id + (dv.sub ? '-' + dv.sub.toLowerCase() : ''))).catch(() => {});
        }
      } catch (e) { report(e); const box = boxNow(); if (box) box.innerHTML = '<p class="small muted">Não deu para salvar os pontos agora.</p>'; }
    }
    updRematch(m);
  }
  function rankBox(box, r) {
    const a = division(r.before), b = division(r.after);
    const up = r.d >= 0;
    const moved = a.label !== b.label;
    box.innerHTML = `<div class="mp-rank${moved ? (up ? ' rk-up' : ' rk-down') : ''}" style="--dc:${b.c}"><span class="mp-delta ${r.d > 0 ? 'up' : r.d < 0 ? 'down' : 'zero'}">${icon('trophy', 'sm')}${r.d > 0 ? '+' : ''}${r.d}</span>
      <div class="grow"><small class="muted">Patente</small><div class="row between"><b>${esc(b.label)}</b><span class="tro">${icon('trophy', 'sm')}${r.after}</span></div>${moved ? `<small class="mp-move">${icon(up ? 'up' : 'down', 'sm')} ${up ? 'Subiu de patente! Era' : 'Desceu de patente. Era'} ${esc(a.label)}</small>` : ''}<div class="mp-prog"><i style="width:${moved ? (up ? 0 : 100) : a.pts}%"></i></div>
      <small class="muted">${b.next ? `Faltam ${b.need} troféus para ${esc(b.next)}` : 'Patente máxima!'}${r.d < 0 && !moved && b.at > 0 ? ` · Abaixo de ${b.at} troféus, desce de patente` : ''}</small>${moved && up ? `<button class="btn sm block mp-brag" type="button" data-brag="${esc(b.label)}">${icon('share', 'sm')} Contar para os amigos</button>` : ''}</div></div>`;
    requestAnimationFrame(() => setTimeout(() => { const i = box.querySelector('.mp-prog i'); if (i) i.style.width = b.pts + '%'; }, 120));
  }
  function updRematch(m) {
    const box = el.querySelector('.mp-re');
    if (!box) return;
    const ps = Object.fromEntries(people(m).map(p => [p.u, p]));
    const offers = Object.entries(m.re || {}).filter(([u]) => u !== meU);
    box.innerHTML = offers.map(([u, nid]) => `<button class="btn ok block" type="button" data-accept="${esc(nid)}">${icon('check', 'sm')} Aceitar revanche de ${esc((ps[u] || {}).n || 'amigo')}</button>`).join('');
  }

  // ---------- mensagens rápidas ----------
  function showMsgs(m) {
    const box = el.querySelector('.mp-float');
    const ps = Object.fromEntries(people(m).map(p => [p.u, p]));
    for (const [k, c] of Object.entries(m.ch || {})) {
      if (seen.has(k)) continue;
      seen.add(k);
      if (!box || (c.t || 0) < lastCh) continue;
      const r = renderMsg(c.k, c.a, gameName);
      if (!r) continue;
      const p = ps[c.u] || { n: '?', tm: 0 };
      const b = document.createElement('div');
      b.className = 'mp-bubble' + (c.u === meU ? ' me' : '');
      b.style.setProperty('--tc', COLORS[p.tm] || COLORS[0]);
      b.innerHTML = `${face(p, 'xs')}<span><b>${esc(r.en)}</b>${r.emoji ? '' : `<small>${esc(r.pt)}</small>`}</span>`;
      box.appendChild(b);
      setTimeout(() => b.remove(), 3500);
    }
  }

  // ---------- ciclo ----------
  let lastM = null;
  const tick = () => {
    const m = ses.m;
    if (!m || !el.isConnected) return;
    lastM = m;
    const now = ses.now();
    // timers na tela
    el.querySelectorAll('[data-until]').forEach(s => {
      const left = Math.max(0, Math.ceil((+s.dataset.until - now) / 1000));
      if (s.classList.contains('mp-num')) { if (s.textContent !== String(left || 'Já!')) { s.textContent = left || 'Já!'; s.style.animation = 'none'; void s.offsetWidth; s.style.animation = ''; if (left) sfx.tick(); } }
      else s.innerHTML = `${icon('clock', 'sm')} ${left}s`;
    });
    const bar = el.querySelector('.mp-bar i');
    if (bar) { const t = timeline(m); bar.style.width = Math.max(0, Math.min(1, (t.E - now) / PLAY_MS)) * 100 + '%'; }
    let ph = phase(m, now);
    if (ended) ph = 'end';
    // W.O.: ninguém do outro lado entrou (e não há robôs)
    if (ph !== 'join' && ph !== 'end' && !played && !m.bots) {
      const t = timeline(m), teamsHere = new Set(t.here.map(u => (m.tm || {})[u]));
      if (teamsHere.size < 2 && Object.keys(m.pl || {}).length > 1) ph = 'end';
    }
    if (ph === 'play' || ph === 'wait') {
      if (cur !== 'play') { cur = 'play'; startPlay(m); }
      else updLive(m);
      const t = timeline(m);
      if (now >= t.E && !finalSent) { if (x) { try { x.done({ score: x.score }); } catch { myDone(total()); } } if (!finalSent) myDone(total()); }
    } else if (ph !== cur) {
      if (cur === 'play') stopGame();
      cur = ph;
      if (ph === 'join') showJoin(m);
      else if (ph === 'vote') showVote(m);
      else if (ph === 'count') showCount(m);
      else if (ph === 'end') showEnd(m);
    } else if (ph === 'join') {
      if (JSON.stringify(m.j || {}) !== el.dataset.j) { el.dataset.j = JSON.stringify(m.j || {}); showJoin(m); }
    } else if (ph === 'vote') updVote(m);
    else if (ph === 'end') updRematch(m);
    showMsgs(m);
  };
  const onData = async m => {
    if (!m) {
      if (ses.err) { root().innerHTML = `<div class="mp-center">${fafa({ mood: 'sad', size: 110 })}<h2>Partida não encontrada</h2><a class="btn primary" href="#/play">Voltar</a></div>`; }
      return;
    }
    if (!joined) {
      joined = true;
      try {
        if (!(m.pl || {})[meU] && (m.inv || {})[meU]) await acceptInvite(ses.id);
        if (!(m.j || {})[meU]) await ses.join();
        if (!ses.local && m.host && m.host !== meU) clearInbox(m.host).catch(() => {});
      } catch (e) { report(e); }
    }
    if (m.rk && !charged) { charged = chargeStart(m, ses.id).catch(e => { report(e); return null; }); }
    tick();
  };
  ses.on(onData);
  if (ses.local) onData(ses.m);
  const timer = setInterval(tick, 200);

  // ---------- toques ----------
  el.addEventListener('click', async e => {
    const t = e.target;
    const v = t.closest('[data-vote]');
    if (v && cur === 'vote') { sfx.tap && sfx.tap(); ses.vote(v.dataset.vote).catch(err => report(err)); v.classList.add('on'); return; }
    const r = t.closest('[data-react]');
    if (r) { ses.react(r.dataset.react).catch(() => {}); r.classList.add('sent'); setTimeout(() => r.classList.remove('sent'), 600); return; }
    if (t.closest('[data-start]')) { t.closest('[data-start]').disabled = true; ses.go().catch(err => report(err)); return; }
    if (t.closest('[data-tell]')) { tellFriend(); return; }
    const br = t.closest('[data-brag]');
    if (br) { brag(br.dataset.brag); return; }
    if (t.closest('[data-again]')) { go(`#/match/bot/${blv}`); return; }
    const acc = t.closest('[data-accept]');
    if (acc) { go(`#/match/${acc.dataset.accept}`); return; }
    if (t.closest('[data-rematch]')) {
      const m = lastM; if (!m) return;
      const b = t.closest('[data-rematch]'); b.disabled = true;
      try {
        const others = people(m).filter(p => !p.bot && p.u !== meU).map(p => ({ uid: p.u, name: p.n }));
        const nid = await invite(others, { bots: m.q === 'bots2', d: ((m.bots || {}).b1 || {}).d });
        await ses.rematch(nid);
        go(`#/match/${nid}`);
      } catch (err) { report(err); b.disabled = false; toast('Não deu para criar a revanche agora.', { kind: 'bad' }); }
    }
  });
  if (id === 'bot') setTimeout(() => { if (ses.local && !ses.local.j[meU]) ses.join(); }, 0);

  return () => { clearInterval(timer); stopGame(); ses.stop(); presence('idle'); };
}
export const _name = myName;
