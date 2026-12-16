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
        else { const r = renderMsg(ib.k, ib.a, gameName); if (r) prev = `${esc(r.en)} · <i>${esc(r.pt)}</i>`; }
      }
      const href = ib && ib.k === 'inv' && ib.m ? `#/match/${esc(ib.m)}` : ib && ib.k === 'duo' && ib.m ? `#/play/duo/${esc(ib.m)}` : `#/chat/${esc(f.uid)}`;
      return `<a class="so-row${ib ? ' new' : ''}" href="${href}">${face(f)}<span class="grow"><b>${esc(f.name)}</b><small>${prev}</small></span>${ib ? '<i class="so-dot" aria-label="novo"></i>' : icon('chat', 'sm')}</a>`;
    }).join('');
  };
  if (!online()) { draw([]); return; }
  let last = [];
  friends({ force: true }).then(l => { last = l; draw(l); }).catch(() => draw([]));
  const off = onEvent('inbox', () => draw(last));
  return () => off();
}
