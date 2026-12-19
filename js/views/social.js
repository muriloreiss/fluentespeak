// Amigos: quem está online (bolinhas no topo), conversas com mensagens prontas, rankings e pedidos.
// A lista completa, a busca e o convite por link continuam em #/friends.
import { app, on as onEvent } from '../state.js';
import { esc } from '../core/util.js';
import { icon } from '../ui/icons.js';
import { fafa } from '../ui/fafa.js';
import { cloudUser } from '../cloud.js';
import { online, gameName } from '../online/net.js';
import { render as renderMsg } from '../online/phrases.js';
import { friends, face, statusText } from '../online/people.js';
import { loadFeed, feedText, react, REACTS, FEED_IC, duoInfo } from '../online/feed.js';
import { myUid } from '../cloud.js';

export async function render(el) {
  const s = app.s;
  const head = `<div class="so-head"><h1>Amigos</h1><a class="icon-btn" href="#/friends/rank" aria-label="Ranking da semana">${icon('trophy')}</a><a class="icon-btn" href="#/friends/add" aria-label="Adicionar amigos">${icon('plus')}</a></div>`;
  if (!cloudUser() || !s.social.on) {
    el.innerHTML = `${head}<div class="so-empty">${fafa({ mood: 'wave', size: 120 })}<h2>Estude e jogue com amigos</h2><a class="btn primary lg" href="#/friends">${icon('users', 'sm')} Ativar amigos</a></div>`;
    return;
  }
  const reqs = app.friendReqs || 0;
  el.innerHTML = `${head}
    ${reqs ? `<a class="so-req" href="#/friends/list">${icon('users', 'sm')}<b class="grow">${reqs} ${reqs === 1 ? 'pedido de amizade' : 'pedidos de amizade'}</b>${icon('right', 'sm')}</a>` : ''}
    <div class="stories" id="so-st"><div class="story sk"><span class="pf lg"></span></div><div class="story sk"><span class="pf lg"></span></div><div class="story sk"><span class="pf lg"></span></div></div>
    <div class="so-cards">
      <a class="so-card c-a" href="#/friends/rank">${icon('trophy')}<b>Ranking da semana</b></a>
      <a class="so-card c-b" href="#/play/rank">${icon('swords')}<b>Ranking online</b></a>
      <a class="so-card c-c" href="#/play/friends">${icon('gamepad')}<b>Criar sala</b></a>
    </div>
    <div class="sec-title"><h2>Novidades</h2></div>
    <div class="fd-list" id="so-feed"><div class="fd sk"></div><div class="fd sk"></div></div>
    <div class="sec-title"><h2>Conversas</h2></div>
    <div class="so-list" id="so-list"></div>`;
  const draw = list => {
    if (!el.isConnected) return;
    const st = el.querySelector('#so-st'), box = el.querySelector('#so-list');
    if (!list.length) {
      st.innerHTML = `<a class="story add" href="#/friends/add"><span class="pf lg empty">${icon('plus')}</span><span>Adicionar</span></a>`;
      box.innerHTML = `<div class="so-empty sm">${fafa({ mood: 'think', size: 90 })}<a class="btn primary" href="#/friends/add">${icon('plus', 'sm')} Adicionar amigos</a></div>`;
      return;
    }
    st.innerHTML = `<a class="story add" href="#/friends/add"><span class="pf lg empty">${icon('plus')}</span><span>Adicionar</span></a>` + list.map(f => `<a class="story" href="#/chat/${esc(f.uid)}">${face(f, 'lg')}<span>${esc(f.first)}</span></a>`).join('');
    const inbox = app.inbox || {};
    const rows = list.map(f => ({ f, ib: inbox[f.uid] })).sort((a, b) => ((b.ib && b.ib.t) || 0) - ((a.ib && a.ib.t) || 0));
    box.innerHTML = rows.map(({ f, ib }) => {
      let prev = esc(statusText(f) || 'Toque para conversar');
      if (ib) {
        if (ib.k === 'inv') prev = `${icon('gamepad', 'sm')} Te chamou para jogar`;
        else if (ib.k === 'duo') prev = `${icon('users', 'sm')} Te chamou para dupla`;
        else if (ib.k === 'chal') prev = `${icon('swords', 'sm')} Te desafiou`;
        else if (ib.k === 'chalr') prev = `${icon('swords', 'sm')} Respondeu seu desafio`;
        else if (ib.k === 'react') prev = `${icon('heart', 'sm')} Reagiu à sua novidade`;
        else { const r = renderMsg(ib.k, ib.a, gameName); if (r) prev = `${esc(r.en)} · <i>${esc(r.pt)}</i>`; }
      }
      const href = ib && (ib.k === 'chal' || ib.k === 'chalr') && ib.a ? `#/chal/${esc(ib.a)}` : ib && ib.k === 'inv' && ib.m ? `#/match/${esc(ib.m)}` : ib && ib.k === 'duo' && ib.m ? `#/play/duo/${esc(ib.m)}` : `#/chat/${esc(f.uid)}`;
      return `<a class="so-row${ib ? ' new' : ''}" data-u="${esc(f.uid)}" href="${href}">${face(f)}<span class="grow"><b>${esc(f.name)}</b><small>${prev}</small></span>${ib ? '<i class="so-dot" aria-label="novo"></i>' : icon('chat', 'sm')}</a>`;
    }).join('');
  };
  const ago = t => { const m = Math.max(1, Math.round((Date.now() - t) / 60000)); return m < 60 ? `há ${m} min` : m < 1440 ? `há ${Math.round(m / 60)} h` : `há ${Math.round(m / 1440)} d`; };
  let items = [];
  const drawFeed = () => {
    const box = el.querySelector('#so-feed');
    if (!box) return;
    if (!items.length) { box.innerHTML = `<p class="muted small fd-none">${icon('sparkles', 'sm')} As conquistas de vocês aparecem aqui.</p>`; return; }
    const me = myUid();
    box.innerHTML = items.map((x, i) => {
      const r = x.r || {}, mine = r[me], own = x.owner === me;
      const counts = {}; for (const v of Object.values(r)) counts[v] = (counts[v] || 0) + 1;
      const who = own ? { uid: me, first: 'Você', photo: app.s.profile.photo } : x.who;
      return `<div class="fd${own ? ' own' : ''}" data-i="${i}"><span class="fd-ic">${icon(FEED_IC[x.k] || 'sparkles', 'sm')}</span>${face(who)}<div class="grow"><p><b>${esc(who.first)}</b> ${esc(feedText(x))}</p><small>${ago(x.t || Date.now())}</small>
        <div class="fd-r">${REACTS.map(([k, e]) => own ? (counts[k] ? `<span class="fd-c">${e}<i>${counts[k]}</i></span>` : '') : `<button type="button" data-react="${k}" class="${mine === k ? 'on' : ''}" aria-label="Reagir ${e}">${e}${counts[k] ? `<i>${counts[k]}</i>` : ''}</button>`).join('')}</div></div></div>`;
    }).join('');
  };
  el.addEventListener('click', async e => {
    const b = e.target.closest('.fd [data-react]');
    if (!b) return;
    const it = items[+b.closest('.fd').dataset.i];
    if (!it) return;
    try { await react(it, b.dataset.react); } catch { /* sem internet */ }
    drawFeed();
  });
  // Sem internet: avisa (antes parecia que a pessoa não tinha nenhum amigo).
  if (!online()) {
    const offMsg = `<p class="muted small fd-none">${icon('globe', 'sm')} Sem internet agora. Seus amigos e conversas aparecem quando a conexão voltar.</p>`;
    const st = el.querySelector('#so-st'); if (st) st.innerHTML = `<a class="story add" href="#/friends/add"><span class="pf lg empty">${icon('plus')}</span><span>Adicionar</span></a>`;
    const fd = el.querySelector('#so-feed'); if (fd) fd.innerHTML = '';
    const ls = el.querySelector('#so-list'); if (ls) ls.innerHTML = offMsg;
    return;
  }
  let last = [];
  friends({ force: true }).then(async l => {
    last = l; draw(l);
    items = await loadFeed(l).catch(() => []);
    drawFeed();
    // 🔥 da dupla de estudo em cada amigo
    for (const f of l) duoInfo(f.uid).then(d => {
      const row = el.querySelector(`.so-row[data-u="${f.uid}"] b`);
      if (row && d.streak >= 2 && !row.querySelector('.so-duo')) row.insertAdjacentHTML('beforeend', ` <span class="so-duo">${icon('flame', 'sm')}${d.streak}</span>`);
    }).catch(() => {});
  }).catch(() => {
    if (!el.isConnected) return;
    const ls = el.querySelector('#so-list'); if (ls) ls.innerHTML = `<p class="muted small fd-none">${icon('alert', 'sm')} Não deu para carregar seus amigos agora. Confira a internet e abra esta tela de novo.</p>`;
    const st = el.querySelector('#so-st'); if (st) st.innerHTML = `<a class="story add" href="#/friends/add"><span class="pf lg empty">${icon('plus')}</span><span>Adicionar</span></a>`;
    drawFeed();
  });
  const off = onEvent('inbox', () => draw(last));
  return () => off();
}
