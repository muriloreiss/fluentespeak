// Desafio com qualquer minijogo: quem desafia joga agora; o amigo joga depois as mesmas frases.
// #/chal/new/<amigo>/<jogo> · #/chal/<id>
import { app, save, addXP, bump, activity, achievements } from '../state.js';
import { esc } from '../core/util.js';
import { icon } from '../ui/icons.js';
import { fafa } from '../ui/fafa.js';
import { sfx } from '../media/sfx.js';
import { stopSpeech } from '../media/tts.js';
import { toast, confetti } from '../ui/dom.js';
import { gameOf } from '../games/list.js';
import { mount, MP } from '../games/engine.js';
import { myUid } from '../cloud.js';
import { online, matchItems } from '../online/net.js';
import { rng, PLAY_MS } from '../online/logic.js';
import { createChal, getChal, answerChal, chalSeed, postFeed } from '../online/feed.js';
import { friends, friendById } from '../online/people.js';
import { go, report } from '../app.js';

export const meta = { full: true };
const shell = inner => `<div class="mp"><div class="mp-head"><a class="mp-close" href="#/social" aria-label="Sair">${icon('x')}</a><b>Desafio</b><span></span></div><div class="mp-stage">${inner}</div></div>`;
const once = (id, v) => {
  const d = app.s.stats.mpDone;
  if (d[id]) return false;
  d[id] = v;
  addXP(v === 'w' ? 25 : 15); bump('games'); activity(); achievements(); save(true);
  return true;
};

export async function render(el, [a, b, c]) {
  if (!online()) { el.innerHTML = shell(`${fafa({ mood: 'sad', size: 110 })}<h2>Sem conexão</h2><a class="btn primary" href="#/play">Voltar</a>`); return; }
  let stop = () => {};
  const cleanup = () => stop();
  if (a === 'new') await newChal(el, b, c, f => { stop = f; });
  else await openChal(el, a, f => { stop = f; });
  return cleanup;
}

async function nameOf(uid) {
  let f = friendById(uid);
  if (!f) { await friends().catch(() => []); f = friendById(uid); }
  return f ? f.first : 'Seu amigo';
}

// Joga uma rodada com as frases da semente; chama onDone(placar).
function playRound(el, { gid, seed, lv }, setStop) {
  return new Promise(resolve => {
    const g = gameOf(gid);
    let x = null, real = null, timer = null, done = false, t0 = 0;
    const restore = () => { if (real) { Math.random = real; real = null; } };
    const end = score => {
      if (done) return;
      done = true;
      clearInterval(timer); restore(); MP.cur = null;
      if (x) { try { x.cleanup(true); } catch { /* ok */ } }
      stopSpeech();
      resolve(score);
    };
    setStop(() => { if (!done) { done = true; clearInterval(timer); restore(); MP.cur = null; if (x) try { x.cleanup(true); } catch { /* ok */ } } });
    el.innerHTML = `<div class="mp"><div class="mp-stage mp-count gc-${g.c}"><div class="mp-chosen"><span class="mp-opt-ic big">${icon(g.ic)}</span><h1>${esc(g.t)}</h1><p>${esc(g.d)}</p></div><div class="mp-num">3</div></div></div>`;
    let k = 3; sfx.tick();
    const cd = setInterval(async () => {
      k--;
      const n = el.querySelector('.mp-num');
      if (k > 0) { if (n) { n.textContent = k; n.style.animation = 'none'; void n.offsetWidth; n.style.animation = ''; } sfx.tick(); return; }
      clearInterval(cd);
      if (done) return;
      el.innerHTML = `<div class="mp"><div class="mp-live"><div class="mp-bar"><i></i></div><div class="mp-scores"><span class="mp-side mine" style="--tc:#7B88FF">${icon('star', 'sm')}<b class="ch-sc">0</b></span></div></div><div class="mp-game"></div></div>`;
      let items = [];
      try { items = await matchItems({ seed, lv }); } catch (e) { report(e); }
      if (done) return;
      MP.cur = {
        items,
        score: v => { const s = el.querySelector('.ch-sc'); if (s) s.textContent = v; },
        done: res => end(res.score || 0),
        quit: () => { if (confirm('Sair do desafio? O placar não vale.')) { setTimeout(() => go('#/social'), 0); end(-1); } }
      };
      real = Math.random;
      Math.random = rng(seed + gid.length * 977);
      x = mount(el.querySelector('.mp-game'), g, Math.min(12, 4 + (lv || 0)));
      x.root.classList.add('mp-on');
      t0 = Date.now();
      timer = setInterval(() => {
        const bar = el.querySelector('.mp-bar i');
        const left = Math.max(0, 1 - (Date.now() - t0) / PLAY_MS);
        if (bar) bar.style.width = left * 100 + '%';
        if (left <= 0 && x) { try { x.done({ score: x.score }); } catch { end(x.score); } }
      }, 200);
      try { const mod = await import(`../games/${g.id}.js`); Promise.resolve(mod.default(x)).catch(e => report(e)); }
      catch (e) { report(e); end(0); }
    }, 650);
  });
}

async function newChal(el, friend, gid, setStop) {
  const g = gameOf(gid);
  if (!friend || !g) { go('#/social'); return; }
  const nm = await nameOf(friend);
  el.innerHTML = shell(`${fafa({ mood: 'wave', size: 100 })}<h2>Desafio contra ${esc(nm)}</h2>
    <div class="mp-chosen gc-${g.c}"><span class="mp-opt-ic">${icon(g.ic)}</span><b>${esc(g.t)}</b></div>
    <p class="muted">${esc(nm)} joga depois as mesmas frases.</p>
    <button class="btn primary lg block" type="button" data-go>${icon('play', 'sm')} Começar</button>`);
  el.querySelector('[data-go]').addEventListener('click', async () => {
    const { seed, lv } = chalSeed();
    const score = await playRound(el, { gid, seed, lv }, setStop);
    if (score < 0) return;
    el.innerHTML = shell(`${fafa({ mood: 'think', size: 100 })}<p class="muted">Enviando…</p>`);
    try {
      const id = await createChal(friend, gid, seed, lv, score);
      once(id + 'a', 'd');
      sfx.done();
      el.innerHTML = shell(`${fafa({ mood: 'happy', size: 110 })}<h1>${score}</h1><p class="muted">pontos em ${esc(g.t)}</p>
        <h2>Desafio enviado!</h2><p class="muted">Quando ${esc(nm)} jogar, você fica sabendo.</p>
        <div class="mp-acts"><a class="btn primary lg block" href="#/chat/${esc(friend)}">${icon('chat', 'sm')} Voltar à conversa</a><a class="btn ghost block" href="#/play">Jogar outra coisa</a></div>`);
    } catch (e) {
      if (!e || e.code !== 'FORBIDDEN') report(e);
      el.innerHTML = shell(`${fafa({ mood: 'sad', size: 100 })}<h2>Não deu para enviar</h2><p class="muted">${e && e.code === 'FORBIDDEN' ? `${esc(nm)} precisa abrir o app atualizado para receber desafios.` : 'Confira a internet e tente de novo.'}</p><a class="btn primary" href="#/chal/new/${esc(friend)}/${esc(gid)}">Tentar de novo</a>`);
    }
  });
}

async function openChal(el, id, setStop) {
  el.innerHTML = shell(`${fafa({ mood: 'think', size: 100 })}<p class="muted">Carregando…</p>`);
  let c = null;
  try { c = await getChal(id); } catch (e) { if (e.code !== 'FORBIDDEN') report(e); }
  if (!el.isConnected) return;
  if (!c) { el.innerHTML = shell(`${fafa({ mood: 'sad', size: 100 })}<h2>Desafio não encontrado</h2><a class="btn primary" href="#/social">Voltar</a>`); return; }
  const me = myUid(), g = gameOf(c.g), iAmB = c.b === me;
  const other = iAmB ? c.a : c.b;
  const nm = iAmB ? (c.na || await nameOf(c.a)) : await nameOf(c.b);
  if (iAmB && c.sb === undefined) {
    el.innerHTML = shell(`${fafa({ mood: 'wave', size: 100 })}<h2>${esc(nm)} te desafiou!</h2>
      <div class="mp-chosen gc-${g ? g.c : 'brand'}"><span class="mp-opt-ic">${icon(g ? g.ic : 'gamepad')}</span><b>${esc(g ? g.t : c.g)}</b></div>
      <div class="ch-target"><span>Para vencer</span><b>${c.sa + 1}</b><small>pontos</small></div>
      <button class="btn primary lg block" type="button" data-go>${icon('play', 'sm')} Jogar</button>`);
    el.querySelector('[data-go]').addEventListener('click', async () => {
      const score = await playRound(el, { gid: c.g, seed: c.seed, lv: c.lv }, setStop);
      if (score < 0) return;
      el.innerHTML = shell(`${fafa({ mood: 'think', size: 100 })}<p class="muted">Enviando…</p>`);
      try { await answerChal(c, id, score); c.sb = score; }
      catch (e) { report(e); toast('Não deu para salvar o resultado. Tente de novo.', { kind: 'bad' }); }
      result(el, c, id, nm, other);
    });
    return;
  }
  result(el, c, id, nm, other);
}

function result(el, c, id, nm, other) {
  const me = myUid(), g = gameOf(c.g), iAmB = c.b === me;
  if (c.sb === undefined) {
    el.innerHTML = shell(`${fafa({ mood: 'think', size: 100 })}<h2>Esperando ${esc(nm)} jogar</h2>
      <div class="mp-final"><span style="--tc:#7B88FF">${c.sa}</span><i>×</i><span style="--tc:#FF7A59">?</span></div>
      <p class="muted">${esc(g ? g.t : '')}</p><a class="btn primary block" href="#/chat/${esc(other)}">${icon('chat', 'sm')} Conversa</a>`);
    return;
  }
  const mine = iAmB ? c.sb : c.sa, theirs = iAmB ? c.sa : c.sb;
  const r = mine > theirs ? 'w' : mine < theirs ? 'l' : 'd';
  const title = r === 'w' ? 'Vitória!' : r === 'l' ? 'Derrota' : 'Empate';
  // Quem respondeu ganha o XP da rodada agora; quem desafiou já ganhou ao jogar. A vitória vira novidade uma vez.
  if (iAmB) { if (once(id + 'br', r) && r === 'w') postFeed('chal', c.g); }
  else if (!app.s.stats.mpDone[id + 'ar']) { app.s.stats.mpDone[id + 'ar'] = r; save(true); if (r === 'w') postFeed('chal', c.g); }
  el.innerHTML = shell(`<div class="mp-end ${r === 'w' ? 'win' : r === 'l' ? 'lose' : 'tie'}">${fafa({ mood: r === 'w' ? 'party' : r === 'l' ? 'sad' : 'happy', size: 110 })}
    <h1>${title}</h1><p class="muted">${esc(g ? g.t : '')}</p>
    <div class="mp-final"><span style="--tc:#7B88FF">${mine}</span><i>×</i><span style="--tc:#FF7A59">${theirs}</span></div>
    <ol class="mp-board"><li class="me"><span class="mp-pos">${r === 'l' ? 2 : 1}</span><b class="grow">Você</b><span>${mine}</span></li><li><span class="mp-pos">${r === 'w' ? 2 : 1}</span><b class="grow">${esc(nm)}</b><span>${theirs}</span></li></ol>
    <div class="mp-acts"><a class="btn primary lg block" href="#/chal/new/${esc(other)}/${esc(c.g)}">${icon('repeat', 'sm')} Desafiar de novo</a><a class="btn ghost block" href="#/chat/${esc(other)}">Conversa</a></div></div>`);
  if (r === 'w') { sfx.level(); setTimeout(() => confetti(), 250); } else if (r === 'l') sfx.bad(); else sfx.done();
}
