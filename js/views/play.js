// Jogar: ranqueada (solo e dupla), com amigos, contra robô, ranking da temporada e os minijogos.
// #/play · #/play/solo · #/play/duo[/<líder>] · #/play/friends[/<uid>] · #/play/rank[/duo] · #/play/bot
import { app } from '../state.js';
import { esc, nf } from '../core/util.js';
import { icon } from '../ui/icons.js';
import { fafa } from '../ui/fafa.js';
import { toast } from '../ui/dom.js';
import { myUid } from '../cloud.js';
import { GAMES, totalStars, daily, needNote } from '../games/list.js';
import { online, rating, leaderboard, queue, partyCreate, partyWatch, partyAccept, partyLeave, followLeader, invite, season, clearInbox, lastSeason } from '../online/net.js';
import { division, seasonEnds, ladder } from '../online/rank.js';
import { BOT_AFTER, botLevel } from '../online/logic.js';
import { lastLv, keepLv, lvCards, lvSeg } from '../ui/botlv.js';
import { friends, face, statusText } from '../online/people.js';
import { serverNow } from '../rt.js';
import { go, report } from '../app.js';

const back = (h = '#/play', t = 'Jogar') => `<a class="back" href="${h}">${icon('left', 'sm')} ${t}</a>`;
// Emblema da patente pelos troféus (t). Só aparece na ranqueada.
export function emblem(t, cls = '') {
  const d = division(t);
  return `<span class="dv-emb ${cls}" style="--dc:${d.c}" title="${esc(d.label)}">${icon(d.idx >= 4 ? 'crown' : 'shield')}<b>${d.sub || '★'}</b></span>`;
}
export const trophies = (t, cls = '') => `<span class="tro ${cls}">${icon('trophy', 'sm')}${nf(Math.round(t || 0))}</span>`;
const daysLeft = () => Math.max(1, Math.ceil((seasonEnds(new Date(serverNow())) - serverNow()) / 86400000));

export async function render(el, [sub, arg]) {
  if (sub === 'solo') return soloQueue(el);
  if (sub === 'duo') return duo(el, arg);
  if (sub === 'friends') return withFriends(el, arg);
  if (sub === 'rank') return ranking(el, arg === 'duo' ? 'duo' : 'solo');
  if (sub === 'bot') return botPick(el);
  return hub(el);
}

// Primeira visita numa temporada nova (para quem jogou a anterior): conta que a patente recomeçou.
async function seasonHello(ssn) {
  const K = 'fluente2027.ssn';
  try { if (localStorage.getItem(K) === ssn) return; } catch { return; }
  const p = await lastSeason('solo').catch(() => null);
  try { localStorage.setItem(K, ssn); } catch { /* ok */ }
  if (!p) return;
  toast(`Temporada nova! Troféus e patente recomeçaram para todos. Na passada você chegou a ${division(p.t).label}.`, { emoji: '🏆', kind: 'ok', ms: 7000 });
}

// ---------- hub ----------
async function hub(el) {
  const s = app.s, on = online(), dy = daily(s, app.today);
  el.innerHTML = `<div class="pl-head">${fafa({ mood: 'wave', size: 64 })}<div class="grow"><h1>Jogar</h1>${on ? `<span class="pl-season">${icon('trophy', 'sm')} Temporada · ${daysLeft()} ${daysLeft() === 1 ? 'dia' : 'dias'}</span>` : ''}</div></div>
    ${on ? `<a class="pl-ranks" href="#/play/rank" aria-label="Ver patente, troféus e ranking da ranqueada"><span class="pl-rk" data-q="solo">${emblem(0, 'sk')}<span><small>1v1</small><b>…</b></span></span><span class="pl-rk" data-q="duo">${emblem(0, 'sk')}<span><small>2v2</small><b>…</b></span></span>${icon('right', 'sm')}</a>` : ''}
    <div class="pl-modes">
      <a class="pl-mode m1${on ? '' : ' off'}" href="${on ? '#/play/solo' : '#/play'}"><span class="pl-mi">${icon('swords')}</span><span class="pl-tag">Ranqueada</span><b>1v1</b><small>Sozinho, contra alguém do seu nível</small></a>
      <a class="pl-mode m2${on ? '' : ' off'}" href="${on ? '#/play/duo' : '#/play'}"><span class="pl-mi">${icon('users')}</span><span class="pl-tag">Ranqueada</span><b>2v2</b><small>Em dupla com amigo ou parceiro</small></a>
      <a class="pl-mode m3${on ? '' : ' off'}" href="${on ? '#/play/friends' : '#/play'}"><span class="pl-mi">${icon('heart')}</span><b>Com amigos</b><small>Sala privada, sem troféus</small></a>
      <a class="pl-mode m4" href="#/play/bot"><span class="pl-mi">${icon('tool')}</span><b>Contra robô</b><small>Agora</small></a>
    </div>
    ${on ? '' : `<p class="pl-off">${icon('globe', 'sm')} Sem internet: só contra robô e minijogos.</p>`}
    <div id="pl-fr"></div>
    <div class="sec-title"><h2>Minijogos</h2></div>
    <a class="pl-daily gc-${dy.g.c}${dy.done ? ' done' : ''}" href="${dy.done ? `#/games/${dy.g.id}` : '#/game/daily'}"><span class="gh-dic">${icon(dy.g.ic)}</span><span class="grow"><small>${icon('calendar', 'sm')} Desafio do dia</small><b>${esc(dy.g.t)}</b></span><span class="gh-go">${icon(dy.done ? 'check' : 'play')}</span></a>
    <div class="pl-games">${GAMES.map(g => { const st = totalStars(s, g.id); return `<a class="pl-g gc-${g.c}" href="${g.lv > 1 ? `#/games/${g.id}` : `#/game/${g.id}/1`}"><span class="pl-gi">${icon(g.ic)}</span><b>${esc(g.t)}</b>${needNote(s, g) ? `<small class="pl-need">${esc(needNote(s, g))}</small>` : g.lv > 1 ? `<small>${icon('star', 'sm')} ${st}</small>` : ''}</a>`; }).join('')}</div>`;
  if (!on) return;
  for (const q of ['solo', 'duo']) {
    rating(q).then(r => {
      const box = el.querySelector(`.pl-rk[data-q="${q}"]`);
      if (!box) return;
      box.innerHTML = `${emblem(r.t)}<span><small>${q === 'solo' ? '1v1' : '2v2'} · ${esc(division(r.t).label)}</small><b>${trophies(r.t)}</b></span>`;
      if (q === 'solo' && r.fresh) seasonHello(r.season);
    }).catch(() => {});
  }
  friends().then(list => {
    const box = el.querySelector('#pl-fr');
    if (!box || !list.length) return;
    box.innerHTML = `<div class="sec-title"><h2>Amigos</h2><a class="link small" href="#/social">Ver todos</a></div>
      <div class="stories">${list.slice(0, 12).map(f => `<a class="story" href="#/chat/${esc(f.uid)}">${face(f, 'lg')}<span>${esc(f.first)}</span></a>`).join('')}</div>`;
  }).catch(() => {});
}

// ---------- fila solo ----------
function searching(el, { title, sub = '', onCancel, partner = null }) {
  el.innerHTML = `${back()}<div class="pl-q"><div class="radar"><i></i><i></i><i></i>${fafa({ mood: 'think', size: 92 })}</div>
    <h2>${title}</h2>${sub ? `<p class="muted">${sub}</p>` : ''}
    <div class="pl-qt"><b data-t>0:00</b><span data-n></span></div>
    ${partner ? `<div class="pl-duo-mini">${partner}</div>` : ''}
    <div class="pl-bot hidden"><a class="btn" href="#/match/bot/m" data-leave>${icon('tool', 'sm')} Jogar contra robô</a></div>
    <button class="btn ghost block" type="button" data-cancel>Cancelar</button></div>`;
  const t0 = Date.now();
  const timer = setInterval(() => {
    const s = Math.floor((Date.now() - t0) / 1000);
    const b = el.querySelector('[data-t]'); if (b) b.textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
    if (Date.now() - t0 > BOT_AFTER) { const p = el.querySelector('.pl-bot'); if (p) p.classList.remove('hidden'); }
  }, 500);
  el.addEventListener('click', e => {
    if (e.target.closest('[data-cancel]')) { onCancel(); go('#/play'); }
    if (e.target.closest('[data-leave]')) onCancel();
  });
  return {
    stop: () => clearInterval(timer),
    info: i => { const n = el.querySelector('[data-n]'); if (n) n.textContent = i.others ? `${i.others} na fila` : ''; }
  };
}
function soloQueue(el) {
  if (!online()) { go('#/play'); return; }
  let ctl = null, done = false;
  const ui = searching(el, { title: 'Procurando adversário', onCancel: () => { done = true; if (ctl) ctl.cancel(); } });
  ctl = queue('solo', {}, {
    tick: i => ui.info(i),
    match: id => { done = true; ui.stop(); go(`#/match/${id}`); },
    error: e => { report(e); if (!done) { toast('Não deu para entrar na fila agora.', { kind: 'bad' }); go('#/play'); } }
  });
  return () => { ui.stop(); if (!done && ctl) ctl.cancel(); };
}

// ---------- dupla ----------
async function duo(el, leader) {
  if (!online()) { go('#/play'); return; }
  const me = myUid();
  let close = null, ctl = null, closeF = null, leaving = true;
  const cleanup = () => { if (close) close(); if (closeF) closeF(); if (ctl) ctl.cancel(); };
  // Eu fui chamado para a dupla de outra pessoa
  if (leader && leader !== me) {
    clearInbox(leader).catch(() => {});
    el.innerHTML = `${back()}<div class="pl-q">${fafa({ mood: 'happy', size: 96 })}<h2>Entrando na dupla…</h2></div>`;
    try { await partyAccept(leader); } catch (e) { report(e); el.innerHTML = `${back()}<div class="pl-q">${fafa({ mood: 'sad', size: 96 })}<h2>Esse convite já acabou</h2></div>`; return; }
    close = partyWatch(leader, p => {
      if (!el.isConnected) return;
      if (!p) { el.innerHTML = `${back()}<div class="pl-q">${fafa({ mood: 'sad', size: 96 })}<h2>A dupla foi desfeita</h2></div>`; return; }
      const nm = (p.n || {})[leader] || 'Seu amigo';
      if (!el.querySelector('.pl-duo')) el.innerHTML = `${back()}<div class="pl-q"><div class="pl-duo"><span class="pl-slot on">${face({ uid: leader, first: nm, on: true }, 'xl')}<b>${esc(nm)}</b></span><span class="pl-plus">+</span><span class="pl-slot on">${face({ uid: me, first: app.s.profile.name || 'Você', on: true }, 'xl')}<b>Você</b></span></div>
        <h2>Dupla pronta</h2><p class="muted">${esc(nm)} começa a busca.</p><div class="radar sm"><i></i><i></i><i></i></div><button class="btn ghost block" type="button" data-out>Sair da dupla</button></div>`;
    });
    closeF = followLeader(leader, id => { leaving = false; go(`#/match/${id}`); });
    el.addEventListener('click', e => { if (e.target.closest('[data-out]')) { leaving = false; partyLeave(leader).catch(() => {}); go('#/play'); } });
    return () => { if (close) close(); if (closeF) closeF(); if (leaving) partyLeave(leader).catch(() => {}); };
  }
  // Eu lidero (ou procuro parceiro)
  el.innerHTML = `${back()}<div class="pl-duo-page"><h1>Ranqueada 2v2</h1><p class="muted pl-sub">Só dupla formada entra na fila: chame um amigo ou forme dupla com alguém do seu nível.</p>
    <div class="pl-duo"><span class="pl-slot on">${face({ uid: me, first: app.s.profile.name || 'Você', photo: app.s.profile.photo, on: true }, 'xl')}<b>Você</b></span><span class="pl-plus">+</span><span class="pl-slot" id="slot2"><span class="pf xl empty">${icon('plus')}</span><b>Parceiro</b></span></div>
    <div id="duo-body"><div class="sec-title"><h2>Chamar amigo</h2></div><div id="duo-fr" class="pl-flist"><p class="muted small">Carregando…</p></div>
    <button class="btn block" type="button" data-random>${icon('search', 'sm')} Formar dupla com alguém aleatório</button></div></div>`;
  let partner = null;
  const list = await friends({ force: true }).catch(() => []);
  const box = el.querySelector('#duo-fr');
  if (box) box.innerHTML = list.length ? list.map(f => `<button type="button" class="pl-fr" data-pick="${esc(f.uid)}">${face(f)}<span class="grow"><b>${esc(f.name)}</b><small>${esc(statusText(f))}</small></span><span class="btn sm${f.on ? ' primary' : ''}">Chamar</span></button>`).join('') : `<div class="pl-none">${fafa({ mood: 'think', size: 70 })}<p class="muted">Sem amigos ainda.</p><a class="btn sm" href="#/friends/add">${icon('plus', 'sm')} Adicionar amigos</a></div>`;
  const ready = f => {
    el.querySelector('#slot2').innerHTML = `${face({ ...f, on: true }, 'xl')}<b>${esc(f.first)}</b>`;
    el.querySelector('#slot2').classList.add('on');
    el.querySelector('#duo-body').innerHTML = `<button class="btn primary lg block" type="button" data-go>${icon('swords', 'sm')} Procurar partida</button><button class="btn ghost block" type="button" data-undo>Desfazer dupla</button>`;
  };
  el.addEventListener('click', async e => {
    const p = e.target.closest('[data-pick]');
    if (p) {
      const f = list.find(x => x.uid === p.dataset.pick); if (!f) return;
      partner = f;
      try { await partyCreate(f); } catch (err) { report(err); toast('Não deu para chamar agora.', { kind: 'bad' }); return; }
      el.querySelector('#slot2').innerHTML = `${face(f, 'xl')}<b>${esc(f.first)}</b><small class="pl-wait">esperando…</small>`;
      el.querySelector('#duo-body').innerHTML = `<p class="muted center">Chamamos ${esc(f.first)}. Assim que aceitar, vocês procuram partida.</p><button class="btn ghost block" type="button" data-undo>Cancelar</button>`;
      if (close) close();
      close = partyWatch(myUid(), pt => { if (pt && pt.u && pt.u[f.uid] === true && el.querySelector('[data-undo]') && !el.querySelector('[data-go]')) ready(f); });
      return;
    }
    if (e.target.closest('[data-undo]')) { if (close) close(); partyLeave(myUid()).catch(() => {}); go('#/play/duo'); return; }
    if (e.target.closest('[data-go]') && partner) {
      const ui = searching(el, { title: 'Procurando outra dupla', partner: `${face({ ...partner, on: true })}<b>${esc(partner.first)}</b>`, onCancel: () => { leaving = true; if (ctl) ctl.cancel(); } });
      ctl = queue('duo', { partner: { uid: partner.uid, name: partner.first } }, {
        tick: i => ui.info(i),
        match: id => { ui.stop(); ctl = null; leaving = false; partyLeave(myUid()).catch(() => {}); go(`#/match/${id}`); },
        error: err => { report(err); toast('Não deu para entrar na fila agora.', { kind: 'bad' }); }
      });
      return;
    }
    if (e.target.closest('[data-random]')) {
      const ui = searching(el, { title: 'Procurando parceiro de dupla', sub: 'Você e outra pessoa viram dupla contra uma dupla de amigos.', onCancel: () => { if (ctl) ctl.cancel(); } });
      ctl = queue('duo', {}, { tick: i => ui.info(i), match: id => { ui.stop(); ctl = null; go(`#/match/${id}`); }, error: err => report(err) });
    }
  });
  return () => { cleanup(); if (leaving && partner) partyLeave(myUid()).catch(() => {}); };
}

// ---------- contra robô: escolher a dificuldade ----------
// (Na fila da ranqueada o robô é sempre o médio, sem escolha.)
function botPick(el) {
  el.innerHTML = `${back()}<h1>Contra robô</h1><p class="muted pl-sub">Escolha a dificuldade. Funciona sem internet e não mexe nos seus troféus.</p>
    ${lvCards(lastLv(), d => `#/match/bot/${d}`)}`;
  el.addEventListener('click', e => { const a = e.target.closest('[data-lv]'); if (a) keepLv(a.dataset.lv); });
}

// ---------- com amigos ----------
async function withFriends(el, pre) {
  if (!online()) { go('#/play'); return; }
  el.innerHTML = `${back()}<h1>Com amigos</h1>
    <div class="seg" role="group" aria-label="Tipo de partida"><button type="button" class="on" data-kind="vs">${icon('swords', 'sm')} Uns contra os outros</button><button type="button" data-kind="bots">${icon('tool', 'sm')} Todos x robôs</button></div>
    <div class="pl-lvwrap hidden"><p class="small muted">Dificuldade dos robôs</p>${lvSeg(lastLv())}</div>
    <div id="wf" class="pl-flist"><p class="muted small">Carregando…</p></div>
    <button class="btn primary lg block pl-create" type="button" data-create disabled>${icon('play', 'sm')} Criar sala</button>`;
  let kind = 'vs', blv = lastLv();
  const sel = new Set(pre ? [pre] : []);
  const list = await friends({ force: true }).catch(() => []);
  const box = el.querySelector('#wf');
  if (!box) return;
  const draw = () => {
    box.innerHTML = list.length ? list.map(f => `<button type="button" class="pl-fr${sel.has(f.uid) ? ' on' : ''}" data-sel="${esc(f.uid)}" aria-pressed="${sel.has(f.uid)}">${face(f)}<span class="grow"><b>${esc(f.name)}</b><small>${esc(statusText(f))}</small></span><span class="pl-check">${icon('check', 'sm')}</span></button>`).join('')
      : `<div class="pl-none">${fafa({ mood: 'think', size: 70 })}<p class="muted">Sem amigos ainda.</p><a class="btn sm" href="#/friends/add">${icon('plus', 'sm')} Adicionar amigos</a></div>`;
    const b = el.querySelector('[data-create]');
    b.disabled = !sel.size || sel.size > 3;
  };
  draw();
  el.addEventListener('click', async e => {
    const k = e.target.closest('[data-kind]');
    if (k) { kind = k.dataset.kind; el.querySelectorAll('[data-kind]').forEach(b => b.classList.toggle('on', b === k)); el.querySelector('.pl-lvwrap').classList.toggle('hidden', kind !== 'bots'); return; }
    const lb = e.target.closest('[data-blv]');
    if (lb) { blv = botLevel(lb.dataset.blv); keepLv(blv); el.querySelectorAll('[data-blv]').forEach(b => { b.classList.toggle('on', b === lb); b.setAttribute('aria-pressed', String(b === lb)); }); return; }
    const s = e.target.closest('[data-sel]');
    if (s) { const u = s.dataset.sel; if (sel.has(u)) sel.delete(u); else if (sel.size < 3) sel.add(u); draw(); return; }
    const c = e.target.closest('[data-create]');
    if (c && sel.size) {
      c.disabled = true;
      try { const id = await invite(list.filter(f => sel.has(f.uid)).map(f => ({ uid: f.uid, name: f.first })), { bots: kind === 'bots', d: blv }); go(`#/match/${id}`); }
      catch (err) { report(err); toast('Não deu para criar a sala agora.', { kind: 'bad' }); c.disabled = false; }
    }
  });
}

// ---------- ranking ----------
async function ranking(el, q) {
  el.innerHTML = `${back()}<div class="rk-top"><h1>Ranking</h1>${online() ? `<span class="pl-season">${icon('trophy', 'sm')} Temporada · ${daysLeft()} ${daysLeft() === 1 ? 'dia' : 'dias'}</span>` : ''}</div>
    <div class="seg" role="group"><a class="${q === 'solo' ? 'on' : ''}" href="#/play/rank">${icon('user', 'sm')} Ranqueada 1v1</a><a class="${q === 'duo' ? 'on' : ''}" href="#/play/rank/duo">${icon('users', 'sm')} Ranqueada 2v2</a></div>
    <div id="rk-me"></div><ol class="rk-list" id="rk-list"><li class="muted small">Carregando…</li></ol>
    <div class="sec-title"><h2>Troféus e patentes</h2></div>
    <div class="card rk-how">
      <p class="small">${icon('trophy', 'sm')} Vitória: <b>+25 a +35</b> troféus · Derrota: <b>−15 a −25</b> · Empate: perto de 0.</p>
      <p class="small muted">Sua patente vem dos seus troféus: chegou na meta, sobe; perdeu troféus e ficou abaixo da meta, desce. Ganhar de alguém mais forte vale mais; perder para alguém mais forte tira menos. Só a ranqueada vale troféus e patente: partidas com amigos e contra o robô não mudam nada. A cada temporada (2 meses) troféus e patente de todo mundo voltam para o zero (Bronze III): todos recomeçam juntos. A patente da temporada passada fica guardada aqui.</p>
      <div class="rk-ladder">${ladder().map(x => `<span style="--dc:${x.c}">${icon(x.id === 'mestre' || x.id === 'diamante' ? 'crown' : 'shield', 'sm')}<b>${esc(x.label)}</b><i>${nf(x.at)}</i></span>`).join('')}</div>
    </div>`;
  if (!online()) { el.querySelector('#rk-list').innerHTML = '<li class="muted">Sem internet.</li>'; return; }
  const me = myUid();
  try {
    const [mine, top] = await Promise.all([rating(q), leaderboard(q, 100)]);
    if (!el.isConnected) return;
    const d = division(mine.t);
    el.querySelector('#rk-me').innerHTML = `<div class="rk-card" style="--dc:${d.c}">${emblem(mine.t, 'lg')}<div class="grow"><small>Sua patente · ${season().replace('s', 'Temporada ')}</small><div class="row between"><b>${esc(d.label)}</b>${trophies(mine.t, 'lg')}</div>${d.next ? `<div class="mp-prog"><i style="width:${d.pts}%"></i></div><span class="tiny rk-need">Faltam <strong>${nf(d.need)}</strong> troféus para <strong>${esc(d.next)}</strong></span>` : '<span class="tiny">Patente máxima! Suba no ranking.</span>'}<span class="tiny muted">${nf(mine.w || 0)} vitórias · ${nf(mine.l || 0)} derrotas</span><span class="tiny rk-past" hidden></span></div></div>`;
    lastSeason(q).then(p => {
      const b = el.querySelector('.rk-past');
      if (!b || !p) return;
      b.hidden = false;
      b.innerHTML = `${icon('trophy', 'sm')}<span>Temporada passada: <strong>${esc(division(p.t).label)}</strong> · ${nf(p.t)} troféus</span>`;
    }).catch(() => {});
    const fr = new Set((app.s.social && app.s.social.friends) || []);
    const shown = top.filter(x => x.n >= 1);
    el.querySelector('#rk-list').innerHTML = shown.length ? shown.map((x, i) => `<li class="${x.uid === me ? 'me' : fr.has(x.uid) ? 'fr' : ''}"><span class="rk-pos">${i + 1}</span>${emblem(x.t, 'sm')}<b class="grow">${esc(x.nm || 'Jogador')}${fr.has(x.uid) ? ` <small>${icon('heart', 'sm')}</small>` : ''}<small class="rk-dv">${esc(division(x.t).label)}</small></b>${trophies(x.t)}</li>`).join('')
      : `<li class="rk-empty">${fafa({ mood: 'think', size: 80 })}<span class="muted">Ninguém jogou nesta temporada ainda.</span><a class="btn primary sm" href="#/play/${q}">Ser o primeiro</a></li>`;
  } catch (e) {
    report(e);
    if (el.isConnected) el.querySelector('#rk-list').innerHTML = '<li class="muted">Não deu para carregar o ranking agora.</li>';
  }
}
