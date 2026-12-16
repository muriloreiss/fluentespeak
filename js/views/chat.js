// Conversa com um amigo: só mensagens prontas (em inglês, com a tradução). Tocar numa mensagem fala
// a frase em inglês. Botão para chamar para uma partida. #/chat/<uid>
import { app } from '../state.js';
import { esc } from '../core/util.js';
import { icon } from '../ui/icons.js';
import { fafa } from '../ui/fafa.js';
import { toast, modal } from '../ui/dom.js';
import { say } from '../media/tts.js';
import { myUid } from '../cloud.js';
import { GAMES } from '../games/list.js';
import { online, watchChat, sendMsg, markRead, clearInbox, invite, partyCreate, gameName } from '../online/net.js';
import { CATS, MSGS, render as renderMsg } from '../online/phrases.js';
import { friends, friendById, face, statusText } from '../online/people.js';
import { go, report } from '../app.js';

export const meta = { full: true };
let lastCat = 'convite';

export async function render(el, [uid]) {
  if (!uid) { go('#/social'); return; }
  const me = myUid();
  let f = friendById(uid);
  if (!f) { const list = await friends().catch(() => []); f = list.find(x => x.uid === uid) || { uid, name: 'Amigo', first: 'Amigo' }; }
  el.innerHTML = `<div class="ch">
    <header class="ch-head"><a class="icon-btn" href="#/social" aria-label="Voltar">${icon('left')}</a>${face(f)}<div class="grow"><b>${esc(f.name)}</b><small>${esc(statusText(f))}</small></div>
      <button class="btn sm primary" type="button" data-play>${icon('gamepad', 'sm')} Jogar</button></header>
    <div class="ch-list" id="ch-list" aria-live="polite"><div class="ch-empty">${fafa({ mood: 'wave', size: 90 })}</div></div>
    <div class="ch-compose">
      <div class="ch-cats" role="tablist">${CATS.map(c => `<button type="button" role="tab" data-cat="${c.id}" class="${c.id === lastCat ? 'on' : ''}">${icon(c.ic, 'sm')}<span>${c.t}</span></button>`).join('')}</div>
      <div class="ch-msgs" id="ch-msgs"></div>
    </div></div>`;
  if (!online()) { el.querySelector('#ch-list').innerHTML = `<div class="ch-empty">${fafa({ mood: 'sad', size: 90 })}<p class="muted">Sem internet.</p></div>`; return; }
  const drawCat = () => {
    el.querySelectorAll('[data-cat]').forEach(b => b.classList.toggle('on', b.dataset.cat === lastCat));
    el.querySelector('#ch-msgs').innerHTML = MSGS.filter(m => m.c === lastCat).map(m => `<button type="button" class="ch-chip${m.k.startsWith('e_') ? ' emo' : ''}" data-send="${m.k}"><b>${esc(m.en.replace('{mode}', '…'))}</b>${m.k.startsWith('e_') ? '' : `<small>${esc(m.pt.replace('{modo}', '…'))}</small>`}</button>`).join('');
  };
  drawCat();
  clearInbox(uid).catch(() => {});
  const list = el.querySelector('#ch-list');
  const close = watchChat(uid, msgs => {
    if (!el.isConnected) return;
    if (!msgs.length) { list.innerHTML = `<div class="ch-empty">${fafa({ mood: 'wave', size: 90 })}<p class="muted">Diga oi para ${esc(f.first)}!</p></div>`; return; }
    let lastDay = '';
    list.innerHTML = msgs.map(m => {
      const r = renderMsg(m.k, m.a, gameName);
      if (!r) return '';
      const d = new Date(m.t || Date.now()), day = d.toLocaleDateString('pt-BR', { day: 'numeric', month: 'short' });
      const sep = day !== lastDay ? `<div class="ch-day">${day === new Date().toLocaleDateString('pt-BR', { day: 'numeric', month: 'short' }) ? 'Hoje' : day}</div>` : '';
      lastDay = day;
      const mine = m.u === me;
      const inv = m.k === 'play_g' || m.k === 'play' || m.k === 'ranked' || m.k === 'quick' || m.k === 'duo' || m.k === 'vsbots';
      return `${sep}<div class="ch-b ${mine ? 'me' : 'them'}${r.emoji ? ' emo' : ''}" data-say="${esc(r.emoji ? '' : r.en)}"><b>${esc(r.en)}</b>${r.emoji ? '' : `<small>${esc(r.pt)}</small>`}<time>${d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}</time>${!mine && inv ? `<button class="ch-go" type="button" data-play>${icon('play', 'sm')} Jogar</button>` : ''}</div>`;
    }).join('');
    list.scrollTop = list.scrollHeight;
    markRead(uid);
  });
  const pickGame = () => modal({
    title: 'Qual jogo?', body: `<div class="ch-games">${GAMES.map(g => `<button type="button" class="pl-g gc-${g.c}" data-g="${g.id}"><span class="pl-gi">${icon(g.ic)}</span><b>${esc(g.t)}</b></button>`).join('')}</div>`,
    actions: [{ label: 'Cancelar', kind: 'ghost', value: '' }],
    onMount: (w, close) => w.addEventListener('click', e => { const b = e.target.closest('[data-g]'); if (b) close(b.dataset.g); })
  }).then(v => v || '');
  const playMenu = async () => {
    const pm = await modal({
      title: `Jogar com ${f.first}`, body: `<div class="ch-pm">
      <button type="button" data-pm="vs">${icon('swords')}<b>Um contra o outro</b></button>
      <button type="button" data-pm="bots">${icon('tool')}<b>Juntos contra robôs</b></button>
      <button type="button" data-pm="duo">${icon('users')}<b>Dupla ranqueada</b></button></div>`,
      actions: [{ label: 'Fechar', kind: 'ghost', value: '' }],
      onMount: (w, close) => w.addEventListener('click', e => { const b = e.target.closest('[data-pm]'); if (b) close(b.dataset.pm); })
    });
    if (!pm) return;
    try {
      if (pm === 'duo') { await partyCreate({ uid, name: f.first }); go('#/play/duo'); return; }
      const id = await invite([{ uid, name: f.first }], { bots: pm === 'bots' });
      go(`#/match/${id}`);
    } catch (err) { report(err); toast('Não deu para chamar agora.', { kind: 'bad' }); }
  };
  el.addEventListener('click', async e => {
    const c = e.target.closest('[data-cat]');
    if (c) { lastCat = c.dataset.cat; drawCat(); return; }
    if (e.target.closest('[data-play]')) { playMenu(); return; }
    const s = e.target.closest('[data-send]');
    if (s) {
      let a = '';
      if (s.dataset.send.endsWith('_g')) { a = await pickGame(); if (!a) return; }
      s.classList.add('sent');
      try { await sendMsg(uid, s.dataset.send, a); } catch (err) { report(err); toast('Mensagem não enviada. Tente de novo.', { kind: 'bad' }); }
      setTimeout(() => s.classList.remove('sent'), 500);
      return;
    }
    const b = e.target.closest('.ch-b[data-say]');
    if (b && b.dataset.say) say(b.dataset.say, { rate: app.s.settings.rate, accent: app.s.settings.accent });
  });
  return () => close();
}
