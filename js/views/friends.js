// Amigos: ranking da semana, lista de amigos, pedidos (recebidos e enviados), convite e busca.
//
// Como a amizade chega ao outro lado: cada ação grava um "convite" em invites/<para>_<de>:
//  - code: adicionou pelo código/link da pessoa (quem compartilha o código já aceitou) → os dois viram amigos na hora;
//  - req:  pedido pela busca → a pessoa vê "Aceitar / Recusar" (cancelar o pedido apaga o convite);
//  - ok:   pedido aceito → quem pediu também adiciona;
//  - rm:   desfez a amizade → sai da lista dos dois.
import { app, save, today, achievements } from '../state.js';
import { esc, nf } from '../core/util.js';
import { icon } from '../ui/icons.js';
import { toast, confirmBox, modal, confetti } from '../ui/dom.js';
import { avatar } from '../ui/panels.js';
import { qrSvg } from '../ui/qr.js';
import { streakNow, levelInfo } from '../core/gamify.js';
import {
  weekId, weekXP, daysLeft, newCode, cleanCode, looksLikeCode, nameTokens, searchKey, nameMatches,
  liveFriends, addFriendTo, dropFriendFrom, isPending, pendingSent, cancelSent, keepInvite, readInvite, dropInviteCode
} from '../core/social.js';
import { cloudUser, myUid, fsSet, fsCreate, fsDelete, fsGetMany, fsQuery } from '../cloud.js';
import { TIERS, zones, xpIn, tierName } from '../core/league.js';
import { enableFriendAlerts, syncPush, NOTIFY_HELP } from '../reminder.js';
import { go, refreshTop } from '../app.js';
import { loadDuels, duelStats, outcome, duelState, forbidden } from '../duels.js';
import { sendAlert, clearMyAlerts } from '../alerts.js';
import { safeName } from '../core/names.js';

const shareUrl = code => `${location.origin}${location.pathname}#/friends/add/${code}`;
const inviteText = code => `Bora estudar inglês juntos no Fluente Speak? Toque no link para virarmos amigos no app (ou use o meu código ${code})`;

// Miniatura da foto para o perfil público (leve: 96×96).
async function thumb(photo) {
  if (!photo) return '';
  try {
    const img = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = photo; });
    const c = document.createElement('canvas'); c.width = c.height = 96;
    c.getContext('2d').drawImage(img, 0, 0, 96, 96);
    return c.toDataURL('image/jpeg', 0.8);
  } catch { return ''; }
}
let thumbCache = { at: -1, data: '' };

// Publica o perfil público (nome, foto pequena, nível, sequência e XP da semana) e, se a pessoa
// permitir, o cartão da busca por nome (people/<uid>).
export async function publishProfile() {
  const s = app.s, uid = myUid();
  if (!uid || !s.social.on) return false;
  const d = today();
  if (thumbCache.at !== s.profile.photoAt) thumbCache = { at: s.profile.photoAt, data: await thumb(s.profile.photo) };
  const name = safeName(s.profile.name, 'Estudante').slice(0, 30), level = levelInfo(s.xp.total).level;
  const wk = weekId(d), xp = weekXP(s, d);
  await alertPassed(uid, wk, xp);
  await fsSet(`profiles/${uid}`, { name, photo: thumbCache.data, level, streak: streakNow(s.streak, d), week: wk, weekXP: xp, pweek: weekId(d - 7), pweekXP: weekXP(s, d - 7), lg: s.social.league ? 1 : 0, updated: Date.now() });
  try {
    if (s.social.findable !== false && s.profile.name) { await fsSet(`people/${uid}`, { name, photo: thumbCache.data, level, find: nameTokens(name), updated: Date.now() }); peopleGone = ''; }
    else if (peopleGone !== uid) { await fsDelete(`people/${uid}`); peopleGone = uid; }
  } catch { /* a busca é um extra: o ranking continua funcionando */ }
  return true;
}
let peopleGone = '';
// Avisa o amigo que eu acabei de passar no ranking da semana (no máximo um aviso por amigo por dia).
async function alertPassed(uid, wk, xp) {
  const friends = liveFriends(app.s.social).slice(0, 60);
  if (!friends.length || !xp) return;
  let sentDay = {};
  try { sentDay = JSON.parse(localStorage.getItem('fluente2027.passed') || '{}'); } catch { sentDay = {}; }
  const day = today();
  try {
    const got = await fsGetMany([uid, ...friends].map(i => `profiles/${i}`));
    const mine = got[`profiles/${uid}`], prev = mine && mine.week === wk ? mine.weekXP || 0 : 0;
    for (const f of friends) {
      const p = got[`profiles/${f}`], fx = p && p.week === wk ? p.weekXP || 0 : 0;
      if (fx > 0 && prev <= fx && xp > fx && sentDay[f] !== day) { sentDay[f] = day; sendAlert(f, 'pass', String(xp)); }
    }
    for (const k of Object.keys(sentDay)) if (sentDay[k] < day - 7) delete sentDay[k];
    localStorage.setItem('fluente2027.passed', JSON.stringify(sentDay));
  } catch { /* o aviso é um extra */ }
}
let pubTimer = null, lastPub = 0;
export function publishSoon() {
  if (!app.s || !app.s.social.on || !cloudUser()) return;
  clearTimeout(pubTimer);
  pubTimer = setTimeout(() => { lastPub = Date.now(); publishProfile().catch(() => {}); }, Math.max(5000, 120000 - (Date.now() - lastPub)));
}

async function ensureCode() {
  const s = app.s, uid = myUid();
  if (s.social.code) {
    const owner = (await fsGetMany([`codes/${s.social.code}`]))[`codes/${s.social.code}`];
    if (owner && owner.uid === uid) return s.social.code;
    if (!owner && await fsCreate(`codes/${s.social.code}`, { uid })) return s.social.code;
  }
  for (let i = 0; i < 6; i++) {
    const c = newCode();
    if (await fsCreate(`codes/${c}`, { uid })) { s.social.code = c; save(true); return c; }
  }
  const e = new Error('code'); e.status = 403; throw e;
}

// ---------- convites (o outro lado da amizade) ----------
const sendInvite = (to, kind, code = '') => fsSet(`invites/${to}_${myUid()}`, { from: myUid(), to, kind, code, at: Date.now() });
const dropInvite = (to, from) => fsDelete(`invites/${to}_${from}`).catch(() => {});
let reqs = [], lastCheck = 0, checking = null, duels = { toPlay: [], results: [], waiting: [] };
const names = list => list.length === 1 ? list[0] : `${list.slice(0, -1).join(', ')} e ${list[list.length - 1]}`;

// Lê os convites recebidos: adiciona quem usou o código ou aceitou o pedido, tira quem desfez a
// amizade e guarda os pedidos que esperam resposta. force: ignora o intervalo mínimo entre leituras.
export function checkInvites({ force = false, page = false } = {}) {
  const me = myUid();
  if (!me || !app.s) return Promise.resolve({ reqs: [] });
  if (checking) return checking;
  if (!force && Date.now() - lastCheck < 60000) return Promise.resolve({ reqs });
  checking = (async () => {
    const s = app.s, soc = s.social;
    let list;
    try { list = await fsQuery('invites', 'to', 'EQUAL', me, 60); } catch { return { reqs }; }
    lastCheck = Date.now();
    const added = [], next = [], how = {};
    let changed = false;
    for (const { data: v } of list) {
      const f = v.from;
      if (!f || f === me || v.to !== me) continue;
      const isF = liveFriends(soc).includes(f), asked = isPending(soc, f);
      if (v.kind === 'rm') { if (isF) { dropFriendFrom(soc, f); changed = true; } await dropInvite(me, f); continue; }
      // Usou meu código, aceitou meu pedido, ou nós dois pedimos ao mesmo tempo: viramos amigos.
      if (v.kind === 'code' || ((v.kind === 'ok' || v.kind === 'req') && asked)) {
        if (!isF) { addFriendTo(soc, f); soc.told[f] = Date.now(); added.push(f); how[f] = v.kind; changed = true; }
        if (v.kind === 'req') await sendInvite(f, 'ok').catch(() => {});
        await dropInvite(me, f);
        continue;
      }
      // Aceitou um pedido que eu já tinha cancelado: desfaz do lado de lá também.
      if (v.kind === 'ok' && !isF) { await sendInvite(f, 'rm').catch(() => {}); await dropInvite(me, f); continue; }
      if (v.kind === 'req' && !isF) { next.push({ uid: f, at: v.at || 0 }); continue; }
      await dropInvite(me, f);
    }
    reqs = next.sort((a, b) => b.at - a.at);
    try { duels = await loadDuels(); } catch { /* fica a lista anterior */ }
    clearMyAlerts();
    app.friendReqs = reqs.length + duels.toPlay.length + duels.results.length;
    if (changed) { save(true); achievements(); }
    refreshTop();
    if (added.length) {
      let who = [];
      try { const p = await fsGetMany(added.flatMap(u => [`profiles/${u}`, `people/${u}`])); who = added.map(u => (p[`profiles/${u}`] || p[`people/${u}`] || {}).name).filter(Boolean); } catch { /* sem nome */ }
      const msg = who.length === 1 && added.length === 1
        ? `${who[0]} ${how[added[0]] === 'code' ? 'adicionou você' : 'aceitou seu pedido'}. Agora vocês são amigos no app!`
        : who.length ? `${names(who)} agora são seus amigos no app!` : added.length === 1 ? 'Você tem um novo amigo no app!' : `Você tem ${added.length} novos amigos no app!`;
      toast(msg, { emoji: '🤝', kind: 'ok', ms: 5000 });
      if (!page && /^#\/friends/.test(location.hash)) window.dispatchEvent(new Event('friends-changed'));
    }
    return { reqs, added };
  })().finally(() => { checking = null; });
  return checking;
}

// Pedidos que eu enviei: o que sumiu do servidor sem virar amizade foi recusado → sai da lista.
// (Quem aceita grava o "ok" antes de apagar o pedido; por isso os convites recebidos são lidos de novo
// antes de dar um pedido como recusado.)
async function checkSent() {
  const soc = app.s.social, me = myUid();
  if (!me || !pendingSent(soc).length) return false;
  let mine;
  try { mine = await fsQuery('invites', 'from', 'EQUAL', me, 100); } catch { return false; }
  const alive = new Set(mine.filter(x => x.data.kind === 'req').map(x => x.data.to));
  if (pendingSent(soc).every(u => alive.has(u))) return false;
  await checkInvites({ force: true, page: true });
  let changed = false;
  for (const u of pendingSent(soc)) if (!alive.has(u)) { cancelSent(soc, u); changed = true; }
  if (changed) save(true);
  return changed;
}

// "há 5 min", "ontem", "há 3 dias"…
function ago(t) {
  const m = Math.round((Date.now() - (t || 0)) / 60000);
  if (!t || m < 1) return 'agora';
  if (m < 60) return `há ${m} min`;
  const h = Math.round(m / 60);
  if (h < 24) return `há ${h} h`;
  const d = Math.round(h / 24);
  if (d === 1) return 'ontem';
  if (d < 7) return `há ${d} dias`;
  const w = Math.round(d / 7);
  return w < 5 ? `há ${w} semana${w > 1 ? 's' : ''}` : 'há mais de um mês';
}
const firstName = p => esc(String((p && p.name) || 'Estudante').trim().split(/\s+/)[0]);
const skel = n => `<div class="fr-skel" aria-hidden="true">${'<div class="sk"><i></i><span><b></b><em></em></span></div>'.repeat(n)}</div>`;

let tab = '';      // aba aberta (lembrada enquanto o app está aberto)
let rkMode = 'friends'; // ranking entre amigos ou liga da semana
let found = null;  // resultado da última busca

export async function render(el, [sub, arg]) {
  const s = app.s, d = today();
  const user = cloudUser();
  if (!user) {
    el.innerHTML = `<a class="back" href="#/social">${icon('left', 'sm')} Amigos</a><div class="fr-head"><div><h1>Amigos</h1><p class="muted">Estude junto e veja quem ganha mais XP na semana.</p></div></div>
      <div class="fr-empty"><div class="big-ic">${icon('users')}</div><b>Entre na sua conta para usar os amigos</b><p class="small muted">O ranking e a lista de amigos ficam guardados na sua conta.</p><a class="btn primary" href="#/login">Entrar na conta</a></div>`;
    return;
  }
  if (sub === 'add' && arg) keepInvite(arg);
  if (['rank', 'list', 'add'].includes(sub)) tab = sub;
  if (s.ui.pendingFriend) { keepInvite(s.ui.pendingFriend); delete s.ui.pendingFriend; save(); }

  el.innerHTML = `<a class="back" href="#/social">${icon('left', 'sm')} Amigos</a>
    <div class="fr-head">
      <div><h1>Amigos</h1><p class="muted">Estude junto e veja quem ganha mais XP na semana.</p></div>
      ${s.social.on ? `<button class="icon-btn" type="button" data-prefs aria-label="Privacidade e ranking" title="Privacidade e ranking">${icon('gear')}</button>` : ''}
    </div>
    <div id="reqs"></div>
    <div id="duels"></div>
    <div id="fr-msg"></div>
    ${s.social.on ? shell() : joinHtml()}`;

  function joinHtml() {
    const inv = readInvite();
    return `<div class="fr-join">
      ${inv ? `<div class="fr-invited">${icon('sparkles', 'sm')}<span><b>Você recebeu um convite de amizade!</b> Ative os amigos para aceitar.</span></div>` : ''}
      <div class="fr-art" aria-hidden="true"><span class="a1">${icon('trophy')}</span><span class="a2">${icon('users')}</span><span class="a3">${icon('flame')}</span></div>
      <h2>Estudar com amigos rende mais</h2>
      <p class="muted">Dispute o ranking da semana e mantenha a sequência junto com quem você gosta.</p>
      <ul class="fr-feats">
        <li><span class="fi">${icon('trophy', 'sm')}</span><span><b>Ranking semanal</b>Quem ganhar mais XP até domingo fica em 1º.</span></li>
        <li><span class="fi">${icon('link', 'sm')}</span><span><b>Fácil de adicionar</b>Pelo link no WhatsApp, pelo código ou pelo nome.</span></li>
        <li><span class="fi">${icon('shield', 'sm')}</span><span><b>Você no controle</b>Seus amigos veem só nome, foto, nível, sequência e XP da semana.</span></li>
      </ul>
      <button class="btn primary lg block" type="button" data-join>${icon('users', 'sm')} ${inv ? 'Ativar e aceitar o convite' : 'Ativar amigos'}</button>
      <p class="tiny muted" style="text-align:center">Dá para sair do ranking quando quiser.</p>
    </div>`;
  }
  function shell() {
    return `
    <div class="fr-tabs" role="tablist" aria-label="Seções de amigos">
      <button type="button" role="tab" data-tab="rank" aria-controls="pane-rank">${icon('trophy', 'sm')}<span>Ranking</span></button>
      <button type="button" role="tab" data-tab="list" aria-controls="pane-list">${icon('users', 'sm')}<span>Amigos</span><i class="cnt" id="fr-n"></i></button>
      <button type="button" role="tab" data-tab="add" aria-controls="pane-add">${icon('plus', 'sm')}<span>Adicionar</span></button>
    </div>
    <section class="fr-pane" id="pane-rank" data-pane="rank" role="tabpanel" hidden>
      <div class="rk-switch" role="group" aria-label="Tipo de ranking"><button type="button" data-mode="friends">${icon('users', 'sm')} Entre amigos</button><button type="button" data-mode="league">${icon('shield', 'sm')} Liga da semana</button></div>
      <div id="rank">${skel(3)}</div><div id="league" hidden></div></section>
    <section class="fr-pane" id="pane-list" data-pane="list" role="tabpanel" hidden><div id="flist">${skel(3)}</div></section>
    <section class="fr-pane" id="pane-add" data-pane="add" role="tabpanel" hidden>
      <div id="invite">${skel(1)}</div>
      <div class="fr-search">
        <h3><label for="fcode">Procurar no app</label></h3>
        
        <div class="sbox">${icon('search')}<input class="input" id="fcode" type="search" maxlength="40" autocomplete="off" autocapitalize="words" spellcheck="false" enterkeyhint="search" placeholder="Nome ou código do amigo"><button class="btn sm primary" type="button" data-add>Buscar</button></div>
        <div id="found" aria-live="polite"></div>
      </div>
      <div class="fr-how">
        <h3>Como funciona</h3>
        <ol>
          <li><b>1</b><span>Mande seu link pelo WhatsApp ou passe seu código.</span></li>
          <li><b>2</b><span>Seu amigo abre o link, entra no app e ativa os amigos.</span></li>
          <li><b>3</b><span>Pronto: vocês viram amigos nos dois celulares e já disputam o ranking.</span></li>
        </ol>
      </div>
    </section>`;
  }

  let profs = {}, rows = [], fresh = '';
  const setTab = t => {
    tab = t;
    for (const b of el.querySelectorAll('.fr-tabs [data-tab]')) { const on = b.dataset.tab === t; b.classList.toggle('on', on); b.setAttribute('aria-selected', String(on)); b.tabIndex = on ? 0 : -1; }
    for (const p of el.querySelectorAll('.fr-pane')) p.hidden = p.dataset.pane !== t;
  };

  // ---------- pedidos recebidos (sempre no topo) ----------
  const drawReqs = async () => {
    const box = el.querySelector('#reqs');
    if (!box) return;
    if (!reqs.length) { box.innerHTML = ''; return; }
    const miss = reqs.map(r => r.uid).filter(u => !profs[u]);
    if (miss.length) { try { const p = await fsGetMany(miss.flatMap(u => [`profiles/${u}`, `people/${u}`])); for (const u of miss) profs[u] = p[`profiles/${u}`] || p[`people/${u}`] || { name: 'Estudante' }; } catch { /* sem nomes */ } }
    if (!el.isConnected) return;
    box.innerHTML = `<div class="req-card">
      <div class="req-head"><span class="req-ic">${icon('users', 'sm')}</span><b>Pedidos de amizade</b><span class="cnt">${reqs.length}</span></div>
      ${reqs.map(r => { const p = profs[r.uid] || {}; return `<div class="req-row">${avatar(p)}<div class="grow"><b class="nm">${esc(p.name || 'Estudante')}</b><span class="tiny muted">Quer adicionar você · ${ago(r.at)}</span>
        <div class="req-acts"><button class="btn sm primary" type="button" data-acc="${esc(r.uid)}">${icon('check', 'sm')} Aceitar</button><button class="btn sm" type="button" data-dec="${esc(r.uid)}">Recusar</button></div></div></div>`; }).join('')}
    </div>`;
  };

  // ---------- desafios (para jogar, resultados e enviados) ----------
  const drawDuels = async () => {
    const box = el.querySelector('#duels');
    if (!box) return;
    const me = myUid();
    const items = [
      ...duels.toPlay.map(d => ({ d, k: 'play', u: d.a })),
      ...duels.results.map(d => ({ d, k: 'res', u: d.b })),
      ...duels.waiting.slice(0, 3).map(d => ({ d, k: 'wait', u: d.b }))
    ];
    if (!items.length) { box.innerHTML = ''; return; }
    const miss = [...new Set(items.map(x => x.u))].filter(u => !profs[u]);
    if (miss.length) { try { const p = await fsGetMany(miss.flatMap(u => [`profiles/${u}`, `people/${u}`])); for (const u of miss) profs[u] = p[`profiles/${u}`] || p[`people/${u}`] || { name: 'Seu amigo' }; } catch { /* sem nomes */ } }
    if (!el.isConnected) return;
    const st = duelStats(s), played = st.w + st.l + st.d;
    const row = ({ d, k, u }) => {
      const p = profs[u] || {}, nm = firstName(p);
      if (k === 'play') return `<a class="duel-row" href="#/duel/${esc(d.id)}">${avatar(p)}<span class="grow"><b class="nm">${nm} desafiou você</b><span class="tiny muted">${nf(d.sa)} pontos para bater · ${ago(d.at)}</span></span><span class="btn sm primary">Jogar</span></a>`;
      if (k === 'res') {
        const r = outcome(d, me);
        return `<a class="duel-row" href="#/duel/${esc(d.id)}">${avatar(p)}<span class="grow"><b class="nm">${r === 1 ? `Você ganhou de ${nm}` : r === 2 ? `${nm} ganhou de você` : `Empate com ${nm}`}</b><span class="tiny muted">${nf(d.sa)} × ${nf(d.sb)} pontos</span></span><span class="btn sm">Ver</span></a>`;
      }
      return `<div class="duel-row wait">${avatar(p)}<span class="grow"><b class="nm">Esperando ${nm} jogar</b><span class="tiny muted">Você fez ${nf(d.sa)} pontos · ${ago(d.at)}</span></span>${icon('clock', 'sm')}</div>`;
    };
    box.innerHTML = `<div class="duel-card">
      <div class="req-head"><span class="req-ic duel-ic">${icon('swords', 'sm')}</span><b>Desafios</b>${played ? `<span class="tiny muted duel-rec">${st.w} ${st.w === 1 ? 'vitória' : 'vitórias'} · ${st.l} ${st.l === 1 ? 'derrota' : 'derrotas'}</span>` : ''}</div>
      ${items.map(row).join('')}
    </div>`;
  };

  // ---------- ranking ----------
  function drawRank(friends) {
    const box = el.querySelector('#rank');
    if (!box) return;
    const me = myUid(), i = rows.findIndex(r => r.id === me), mine = rows[i] || { xp: 0 };
    const left = daysLeft(d), ends = left <= 1 ? 'Último dia!' : `Termina em ${left} dias`;
    let head, sub, pct = 0;
    if (rows.length < 2) { head = 'Chame amigos para competir'; sub = 'O ranking fica bem mais divertido com mais gente.'; }
    else if (i === 0) {
      const nx = rows[1], gap = mine.xp - nx.xp;
      pct = 1;
      if (!mine.xp) { head = 'Ninguém pontuou ainda'; sub = 'Faça uma lição agora e saia na frente!'; pct = 0; }
      else if (!gap) { head = `Empate em 1º com ${firstName(nx.p)}`; sub = 'Ganhe mais 1 XP para liderar sozinho.'; }
      else { head = 'Você está em 1º lugar!'; sub = `${nf(gap)} XP à frente de ${firstName(nx.p)}. Continue estudando para manter a liderança.`; }
    } else {
      const up = rows[i - 1], gap = up.xp - mine.xp + 1;
      head = `Você está em ${i + 1}º lugar`;
      sub = `Faltam <b>${nf(gap)} XP</b> para passar ${firstName(up.p)}.`;
      pct = up.xp ? mine.xp / (up.xp + 1) : 0;
    }
    const top = rows.length ? rows[0].xp : 0;
    const row = (r, k) => {
      const isMe = r.id === me, nm = esc(r.p.name || 'Estudante');
      const medal = k < 3 && r.xp > 0 ? ` m${k + 1}` : '';
      const inner = `<span class="rk${medal}">${k + 1}</span>${avatar({ name: r.p.name, photo: r.p.photo })}
        <span class="grow rk-mid"><span class="rk-nm">${nm}${isMe ? ' <em>você</em>' : ''}</span>
          <span class="rk-sub"><span>${icon('star', 'sm')} Nível ${r.p.level || 1}</span><span class="fire">${icon('flame', 'sm')} ${r.p.streak || 0} ${(r.p.streak || 0) === 1 ? 'dia' : 'dias'}</span></span>
          <span class="rk-bar"><i style="width:${top ? Math.max(4, Math.round(r.xp / top * 100)) : 0}%"></i></span></span>
        <span class="rk-xp"><b>${nf(r.xp)}</b><small>XP</small></span>`;
      const cls = `li rk-row${isMe ? ' mine' : ''}${r.id === fresh ? ' fresh' : ''}`;
      return isMe ? `<div class="${cls}" style="--i:${k}">${inner}</div>` : `<button type="button" class="${cls}" data-who="${esc(r.id)}" style="--i:${k}">${inner}</button>`;
    };
    const waiting = friends.filter(f => !rows.some(r => r.id === f)).length;
    box.innerHTML = `
      <div class="lg-hero">
        <div class="lg-top"><span class="lg-tag">${icon('trophy', 'sm')} Ranking da semana</span><span class="lg-end">${icon('clock', 'sm')} ${ends}</span></div>
        <div class="lg-main">
          <div class="lg-pos">${rows.length > 1 && i >= 0 ? `<b>${i + 1}º</b><small>de ${rows.length}</small>` : icon('users')}</div>
          <div class="lg-txt"><b>${head}</b><span>${sub}</span></div>
        </div>
        ${rows.length > 1
          ? `<div class="lg-bar" role="progressbar" aria-label="Progresso até a próxima posição" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${Math.round(pct * 100)}"><i style="width:${Math.round(pct * 100)}%"></i></div>
             <div class="lg-foot"><span>Você: <b>${nf(mine.xp)} XP</b> nesta semana</span><a href="#/progress/metas">Metas da semana ${icon('right', 'sm')}</a></div>`
          : `<button class="btn white sm" type="button" data-tab="add">${icon('plus', 'sm')} Adicionar amigos</button>`}
      </div>
      <div class="list rank">${rows.map(row).join('')}</div>
      ${waiting ? `<p class="fr-hint">${icon('info', 'sm')}<span>${waiting === 1 ? '1 amigo ainda não entrou' : `${waiting} amigos ainda não entraram`} no ranking. ${waiting === 1 ? 'Ele aparece' : 'Eles aparecem'} aqui assim que ${waiting === 1 ? 'ativar' : 'ativarem'} os amigos no app.</span></p>` : ''}
      ${rows.length > 1 ? '<p class="tiny muted fr-foot">Toque em um amigo para ver o perfil. O ranking recomeça toda segunda-feira.</p>' : ''}`;
    if (fresh) { const f = box.querySelector('.fresh'); if (f) setTimeout(() => { try { f.scrollIntoView({ block: 'center', behavior: 'smooth' }); } catch { /* ok */ } }, 120); fresh = ''; }
  }

  // ---------- liga da semana ----------
  const setMode = m => {
    rkMode = m;
    for (const b of el.querySelectorAll('.rk-switch [data-mode]')) { const on = b.dataset.mode === m; b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on)); }
    const r = el.querySelector('#rank'), l = el.querySelector('#league');
    if (r) r.hidden = m !== 'friends';
    if (l) { l.hidden = m !== 'league'; if (m === 'league') drawLeague(); }
  };
  let leagueBusy = false;
  async function drawLeague() {
    const box = el.querySelector('#league');
    if (!box || leagueBusy) return;
    if (!s.social.league) {
      box.innerHTML = `<div class="lg-join">
        <div class="lg-badges" aria-hidden="true">${TIERS.map((_, i) => `<span class="lg-badge lt${i}">${icon('shield')}</span>`).join('')}</div>
        <h3>Ligas da semana</h3>
        <p class="small muted">Dispute com até 20 pessoas do app, não só seus amigos. Quem fica entre os primeiros da semana sobe de liga (Bronze, Prata, Ouro, Platina e Diamante) e os últimos descem.</p>
        <p class="pf-note">${icon('shield', 'sm')}<span>No grupo, as pessoas veem só seu nome, foto, nível e XP da semana. Dá para sair quando quiser.</span></p>
        <button class="btn primary block" type="button" data-lgjoin>Entrar na liga</button></div>`;
      return;
    }
    leagueBusy = true;
    if (!box.querySelector('.lg-head')) box.innerHTML = skel(4);
    try {
      const me = myUid(), cur = weekId(d), L = (await fsGetMany([`league/${me}`]))[`league/${me}`] || null, tier = L ? L.tier || 0 : 0;
      const left = daysLeft(d), ends = left <= 1 ? 'Último dia!' : `Faltam ${left} dias`;
      let last = '';
      if (L && L.lastWeek === weekId(d - 7) && L.lastN) {
        const pos = `${L.lastPos}º de ${L.lastN}`;
        last = L.lastMove === 'up' ? `Você subiu para a Liga ${tierName(tier)}! Ficou em ${pos} na semana passada.`
          : L.lastMove === 'down' ? `Você desceu para a Liga ${tierName(tier)} (ficou em ${pos}). Dá para voltar já nesta semana.`
            : `Na semana passada você ficou em ${pos} e continua na Liga ${tierName(tier)}.`;
      }
      const head = `<div class="lg-head lt${tier}"><span class="lg-badge lt${tier}">${icon('shield')}</span><div class="grow"><small>Sua liga</small><b>Liga ${tierName(tier)}</b></div><span class="lg-end">${icon('clock', 'sm')} ${ends}</span></div>
        ${last ? `<p class="fr-hint lg-last">${icon(L.lastMove === 'up' ? 'up' : L.lastMove === 'down' ? 'down' : 'info', 'sm')}<span>${last}</span></p>` : ''}`;
      if (!L || !L.grp || L.week !== cur) {
        const xp = weekXP(s, d);
        box.innerHTML = head + `<div class="fr-empty sm lg-wait"><b>${xp > 0 ? 'Montando seu grupo da semana' : 'Ganhe XP para entrar num grupo'}</b><p class="small muted">${xp > 0 ? 'Leva até 15 minutos depois da sua primeira lição da semana. Volte daqui a pouco.' : `Faça uma lição nesta semana e você entra num grupo de até 20 pessoas da Liga ${tierName(tier)}.`}</p></div>`;
        return;
      }
      const ids = (await fsQuery('league', 'grp', 'EQUAL', L.grp, 30)).map(x => x.id);
      if (!ids.includes(me)) ids.push(me);
      const got = await fsGetMany(ids.map(i => `profiles/${i}`));
      const mineP = { ...(got[`profiles/${me}`] || {}), name: s.profile.name || 'Estudante', level: levelInfo(s.xp.total).level, streak: streakNow(s.streak, d) };
      if (thumbCache.data) mineP.photo = thumbCache.data;
      const lr = ids.map(id => id === me ? { id, p: mineP, xp: weekXP(s, d) } : { id, p: got[`profiles/${id}`] || { name: 'Estudante' }, xp: xpIn(got[`profiles/${id}`], cur) })
        .sort((a, b) => b.xp - a.xp || String(a.p.name || '').localeCompare(String(b.p.name || ''), 'pt'));
      const { up, down } = zones(lr.length), canUp = tier < TIERS.length - 1, canDown = tier > 0;
      const friends = liveFriends(s.social), top = lr[0] ? lr[0].xp : 0;
      let html = '';
      lr.forEach((r, k) => {
        if (canDown && down && k === lr.length - down) html += `<div class="lg-cut down">${icon('down', 'sm')} ${down === 1 ? 'O último desce' : `Os ${down} últimos descem`} para a Liga ${tierName(tier - 1)}</div>`;
        const isMe = r.id === me, zone = canUp && k < up ? ' zu' : canDown && k >= lr.length - down ? ' zd' : '';
        html += `<div class="li rk-row${isMe ? ' mine' : ''}${zone}" style="--i:${k}"><span class="rk">${k + 1}</span>${avatar({ name: r.p.name, photo: r.p.photo })}
          <span class="grow rk-mid"><span class="rk-nm">${esc(r.p.name || 'Estudante')}${isMe ? ' <em>você</em>' : friends.includes(r.id) ? ' <em class="fr">amigo</em>' : ''}</span>
          <span class="rk-bar"><i style="width:${top ? Math.max(4, Math.round(r.xp / top * 100)) : 0}%"></i></span></span>
          <span class="rk-xp"><b>${nf(r.xp)}</b><small>XP</small></span></div>`;
        if (canUp && up && k === up - 1 && lr.length > up) html += `<div class="lg-cut up">${icon('up', 'sm')} ${up === 1 ? 'O primeiro sobe' : `Os ${up} primeiros sobem`} para a Liga ${tierName(tier + 1)}</div>`;
      });
      if (!el.isConnected) return;
      box.innerHTML = head + `<div class="list lg-rank">${html}</div>
        <p class="tiny muted fr-foot">O grupo fecha no domingo à noite. Na segunda começa um grupo novo, com quem estudar na semana.</p>`;
    } catch (e) {
      box.innerHTML = forbidden(e)
        ? `<div class="fr-empty sm lg-wait"><b>As ligas estão quase prontas</b><p class="small muted">Você já está inscrito. Assim que as ligas forem liberadas no servidor, seu grupo aparece aqui.</p></div>`
        : `<div class="notice">${icon('alert', 'sm')}<div>${e && e.offline ? 'Sem internet agora. A liga aparece quando a conexão voltar.' : 'Não foi possível carregar a liga agora. Tente de novo em instantes.'}</div></div>`;
    } finally { leagueBusy = false; }
  }

  // ---------- lista de amigos e pedidos enviados ----------
  function drawList() {
    const box = el.querySelector('#flist');
    if (!box) return;
    const friends = liveFriends(s.social), pend = pendingSent(s.social);
    const n = el.querySelector('#fr-n');
    if (n) n.textContent = friends.length ? String(friends.length) : '';
    const fr = friends.map(u => ({ u, p: profs[u] || {} })).sort((a, b) => String(a.p.name || '~').localeCompare(String(b.p.name || '~'), 'pt'));
    const who = (u, p, sub) => `<button type="button" class="fr-who" data-who="${esc(u)}">${avatar(p)}<span class="grow"><b class="nm">${esc(p.name || 'Estudante')}</b><span class="tiny muted">${sub}</span></span></button>`;
    const fsub = p => p.week ? `${icon('star', 'sm')} Nível ${p.level || 1} · ${icon('flame', 'sm')} ${p.streak || 0} ${(p.streak || 0) === 1 ? 'dia seguido' : 'dias seguidos'}` : 'Ainda não entrou no ranking';
    if (!fr.length && !pend.length) {
      box.innerHTML = `<div class="fr-empty"><div class="big-ic">${icon('users')}</div><b>Você ainda não tem amigos aqui</b><button class="btn primary" type="button" data-tab="add">${icon('plus', 'sm')} Adicionar amigos</button></div>`;
      return;
    }
    box.innerHTML = `
      ${fr.length ? `<div class="fr-sec"><h3>Seus amigos</h3><span class="cnt">${fr.length}</span></div>
      <div class="list">${fr.map((x, k) => `<div class="li fr-row" style="--i:${k}">${who(x.u, x.p, fsub(x.p))}<a class="icon-btn fr-chat" href="#/chat/${esc(x.u)}" aria-label="Conversar com ${esc(x.p.name || 'amigo')}" title="Conversar">${icon('chat', 'sm')}</a>${duelState.ok !== false ? `<a class="icon-btn fr-duel" href="#/duel/new/${esc(x.u)}" aria-label="Desafiar ${esc(x.p.name || 'amigo')}" title="Desafiar">${icon('swords', 'sm')}</a>` : ''}<button type="button" class="icon-btn fr-rm" data-rm="${esc(x.u)}" aria-label="Remover ${esc(x.p.name || 'amigo')}" title="Remover">${icon('x', 'sm')}</button></div>`).join('')}</div>`
      : `<div class="fr-empty sm"><b>Nenhum amigo ainda</b><p class="small muted">Quando aceitarem seu pedido, a pessoa aparece aqui.</p></div>`}
      ${pend.length ? `<div class="fr-sec"><h3>Pedidos enviados</h3><span class="cnt">${pend.length}</span></div>
      <p class="tiny muted fr-note">A pessoa vê seu pedido quando abrir o app. Se aceitar, ela passa para a lista de amigos.</p>
      <div class="list">${pend.map((u, k) => `<div class="li fr-row" style="--i:${k}">${who(u, profs[u] || {}, `${icon('clock', 'sm')} Aguardando resposta · ${ago(s.social.sent[u])}`)}<button type="button" class="btn sm" data-cancel="${esc(u)}">Cancelar</button></div>`).join('')}</div>` : ''}
      ${fr.length ? `<button class="btn block fr-more" type="button" data-tab="add">${icon('plus', 'sm')} Adicionar mais amigos</button>` : ''}`;
  }

  // ---------- convite ----------
  function drawInvite(code) {
    const box = el.querySelector('#invite');
    if (!box) return;
    box.innerHTML = `<div class="inv">
      <div class="inv-head"><span class="inv-ic">${icon('sparkles')}</span><div><b>Convide seus amigos</b><span>Quem entrar pelo seu link vira seu amigo na hora, nos dois celulares.</span></div></div>
      <div class="inv-code"><div><small>Seu código</small><span class="code-big">${esc(code)}</span></div><button class="btn sm" type="button" data-copy>${icon('copy', 'sm')} Copiar</button></div>
      <div class="inv-acts">
        <a class="btn wa" href="https://wa.me/?text=${encodeURIComponent(`${inviteText(code)}: ${shareUrl(code)}`)}" target="_blank" rel="noopener" data-wa>${icon('chat', 'sm')} WhatsApp</a>
        <button class="btn primary" type="button" data-share>${icon('share', 'sm')} Enviar link</button>
      </div>
      <button class="btn ghost block inv-qr" type="button" data-qr>${icon('qr', 'sm')} Mostrar QR code (para adicionar pessoalmente)</button>
    </div>`;
  }

  // ---------- busca ----------
  function drawFound() {
    const box = el.querySelector('#found');
    if (!box) return;
    if (!found) { box.innerHTML = ''; return; }
    if (found.msg) { box.innerHTML = `<p class="fr-hint">${icon('info', 'sm')}<span>${found.msg}</span></p>`; return; }
    const friends = liveFriends(s.social);
    const act = (id, code) => friends.includes(id) ? `<span class="chip ok">${icon('check', 'sm')} Amigos</span>`
      : reqs.some(r => r.uid === id) ? `<button class="btn sm primary" type="button" data-acc="${esc(id)}">Aceitar</button>`
        : isPending(s.social, id) ? `<span class="chip">${icon('clock', 'sm')} Pedido enviado</span>`
          : code ? `<button class="btn sm primary" type="button" data-addcode="${esc(code)}">${icon('plus', 'sm')} Adicionar</button>`
            : `<button class="btn sm primary" type="button" data-req="${esc(id)}">${icon('plus', 'sm')} Adicionar</button>`;
    const item = (id, p, sub, a) => `<div class="li fr-row">${avatar(p)}<span class="grow"><b class="nm">${esc(p.name || 'Estudante')}</b><span class="tiny muted">${sub}</span></span>${a}</div>`;
    const items = [];
    if (found.code) items.push(item(found.code.id, found.code.p, `${icon('key', 'sm')} Código ${esc(found.code.c)}`, act(found.code.id, found.code.c)));
    for (const x of found.list) if (!found.code || x.id !== found.code.id) items.push(item(x.id, x.data, `${icon('star', 'sm')} Nível ${x.data.level || 1}`, act(x.id)));
    box.innerHTML = `<p class="tiny muted fr-count">${items.length === 1 ? '1 pessoa encontrada' : `${items.length} pessoas encontradas`}</p><div class="list">${items.join('')}</div>`;
  }
  async function lookupCode(c) {
    const o = (await fsGetMany([`codes/${c}`]))[`codes/${c}`];
    if (!o || !o.uid) return null;
    const p = await fsGetMany([`profiles/${o.uid}`, `people/${o.uid}`]).catch(() => ({}));
    const prof = p[`profiles/${o.uid}`] || p[`people/${o.uid}`] || { name: 'Estudante' };
    profs[o.uid] = profs[o.uid] || prof;
    return { id: o.uid, c, p: prof };
  }
  let seq = 0, typing = null;
  async function search(raw) {
    clearTimeout(typing);
    const box = el.querySelector('#found'), q = String(raw || '').trim(), my = ++seq;
    if (!box) return;
    if (!q) { found = null; return drawFound(); }
    const code = looksLikeCode(q) ? cleanCode(q) : '', key = searchKey(q);
    if (code && code === s.social.code) { found = { msg: 'Esse é o seu código. Mande para um amigo pelo botão do WhatsApp aqui em cima.' }; return drawFound(); }
    if (!code && !key) { found = { msg: 'Digite pelo menos 2 letras do nome, ou o código de 6 letras e números.' }; return drawFound(); }
    box.innerHTML = skel(2);
    let codeHit = null, list = [], err = null;
    await Promise.all([
      code ? lookupCode(code).then(h => { codeHit = h; }, e => { err = e; }) : null,
      key ? fsQuery('people', 'find', 'ARRAY_CONTAINS', key, 20).then(l => { list = l; }, e => { err = err || e; }) : null
    ]);
    if (my !== seq || !el.isConnected) return;
    const me = myUid();
    if (codeHit && codeHit.id === me) codeHit = null;
    list = list.filter(x => x.id !== me && nameMatches(x.data.name, q));
    for (const x of list) profs[x.id] = profs[x.id] || x.data;
    if (!codeHit && !list.length) {
      found = { msg: err && !codeHit && !list.length
        ? (err.offline ? 'Sem internet agora. Tente de novo quando a conexão voltar.' : 'A busca não está disponível agora. Mande seu convite pelo WhatsApp.')
        : `Ninguém encontrado com “${esc(q)}”. Confira o nome (a pessoa precisa ter ativado os amigos no app) ou mande seu convite pelo WhatsApp.` };
      return drawFound();
    }
    found = { q, code: codeHit, list };
    drawFound();
  }

  // ---------- ações ----------
  async function addByCode(raw, { silent = false } = {}) {
    const c = cleanCode(raw);
    if (c === s.social.code) { if (!silent) toast('Esse é o seu próprio código.', { kind: 'bad' }); return 'self'; }
    let owner = null;
    try { owner = (await fsGetMany([`codes/${c}`]))[`codes/${c}`]; } catch (e) { toast(e && e.offline ? 'Sem internet agora. Tente de novo quando a conexão voltar.' : 'Não consegui procurar agora. Tente de novo.', { kind: 'bad' }); return 'err'; }
    if (!owner || !owner.uid) { if (silent) toast('Esse convite não vale mais. Peça um link novo ao seu amigo.', { kind: 'bad', ms: 5000 }); return 'none'; }
    if (owner.uid === myUid()) return 'self';
    if (liveFriends(s.social).includes(owner.uid)) { if (!silent) toast('Vocês já são amigos no app.'); return 'already'; }
    addFriendTo(s.social, owner.uid); s.social.told[owner.uid] = Date.now();
    save(true); achievements(); refreshTop();
    // Avisa a outra pessoa: ela também passa a ter você como amigo, sem precisar fazer nada.
    // Se o aviso falhar (sem internet), ela recebe um pedido depois (amigo ainda não avisado = told vazio).
    try { await sendInvite(owner.uid, 'code', c); sendAlert(owner.uid, 'friend'); } catch { delete s.social.told[owner.uid]; save(true); }
    let nm = profs[owner.uid] && profs[owner.uid].name;
    if (!nm) { try { const p = await fsGetMany([`profiles/${owner.uid}`]); nm = (p[`profiles/${owner.uid}`] || {}).name; } catch { /* sem nome */ } }
    toast(nm ? `Agora você e ${nm} são amigos! Você também aparece na lista dele(a).` : 'Amigo adicionado! Você também aparece na lista dele(a).', { kind: 'ok', emoji: '🤝', ms: 4500 });
    confetti(70);
    fresh = owner.uid; tab = 'rank';
    return 'ok';
  }
  async function sendReq(uid, btn) {
    if (btn) btn.disabled = true;
    s.social.sent[uid] = Math.max(Date.now(), (s.social.rm[uid] || 0) + 1); save(true);
    try { await sendInvite(uid, 'req'); sendAlert(uid, 'req'); }
    catch (err) {
      delete s.social.sent[uid]; save(true);
      if (btn) btn.disabled = false;
      toast(err && err.offline ? 'Sem internet agora.' : 'Não consegui enviar o pedido. Tente de novo.', { kind: 'bad' });
      return false;
    }
    toast('Pedido enviado! Quando a pessoa aceitar, vocês viram amigos.', { kind: 'ok' });
    drawFound(); drawList();
    return true;
  }
  async function cancelReq(uid) {
    cancelSent(s.social, uid); save(true);
    drawList(); drawFound();
    try { await fsDelete(`invites/${uid}_${myUid()}`); } catch { /* já tinha saído */ }
    toast('Pedido cancelado.', { action: 'Desfazer', ms: 5000, onAction: () => sendReq(uid) });
  }
  async function accept(uid) {
    addFriendTo(s.social, uid);
    reqs = reqs.filter(r => r.uid !== uid); app.friendReqs = reqs.length + duels.toPlay.length + duels.results.length;
    save(true); achievements(); refreshTop();
    let ok = false;
    try { await sendInvite(uid, 'ok'); ok = true; sendAlert(uid, 'ok'); } catch { /* sem internet: ela recebe um pedido depois */ }
    if (ok) { s.social.told[uid] = Date.now(); save(true); await dropInvite(myUid(), uid); }
    const p = profs[uid] || {};
    toast(p.name ? `Agora você e ${p.name} são amigos!` : 'Pedido aceito. Agora vocês são amigos!', { kind: 'ok', emoji: '🤝' });
    confetti(70);
    fresh = uid;
    drawReqs(); draw();
  }
  async function decline(uid) {
    reqs = reqs.filter(r => r.uid !== uid); app.friendReqs = reqs.length + duels.toPlay.length + duels.results.length; refreshTop();
    drawReqs(); drawFound();
    await dropInvite(myUid(), uid);
    toast('Pedido recusado. A pessoa não é avisada.');
  }
  async function removeFriend(uid) {
    const nm = (profs[uid] && profs[uid].name) || 'este amigo';
    if (!(await confirmBox(`Remover ${nm}?`, 'Vocês saem da lista de amigos e do ranking um do outro. Dá para adicionar de novo quando quiser.', 'Remover', true))) return;
    dropFriendFrom(s.social, uid); save(true); refreshTop();
    rows = rows.filter(r => r.id !== uid);
    drawList(); drawRank(liveFriends(s.social)); drawFound();
    try { await sendInvite(uid, 'rm'); } catch { /* ok */ }
    toast(`Amizade com ${nm} desfeita.`);
  }
  async function showWho(uid) {
    const p = profs[uid] || {}, k = rows.findIndex(r => r.id === uid), isF = liveFriends(s.social).includes(uid);
    const at = s.social.fat[uid];
    const since = at > 1e12 ? new Date(at).toLocaleDateString('pt-BR', { day: 'numeric', month: 'short', year: 'numeric' }) : '';
    const body = `<div class="pf">${avatar(p, 'xl')}<h3>${esc(p.name || 'Estudante')}</h3>
      <p class="tiny muted">${isF ? (since ? `Amigos desde ${since}` : 'Amigo no app') : isPending(s.social, uid) ? 'Pedido enviado, aguardando resposta' : ''}</p>
      ${k >= 0 ? `<div class="pf-stats">
        <div><b>${k + 1}º</b><small>no ranking</small></div>
        <div><b>${nf(rows[k].xp)}</b><small>XP na semana</small></div>
        <div><b class="fire">${icon('flame', 'sm')}${p.streak || 0}</b><small>${(p.streak || 0) === 1 ? 'dia seguido' : 'dias seguidos'}</small></div>
        <div><b>${p.level || 1}</b><small>nível</small></div>
      </div>` : '<p class="small muted">Ainda não entrou no ranking. Aparece lá assim que ativar os amigos no app.</p>'}
      ${isF ? `<div class="pf-acts"><a class="btn block" href="#/chat/${esc(uid)}" data-duel>${icon('chat', 'sm')} Conversar</a>${duelState.ok !== false ? `<a class="btn primary block pf-duel" href="#/duel/new/${esc(uid)}" data-duel>${icon('swords', 'sm')} Desafiar ${firstName(p)}</a>` : ''}</div>` : ''}
    </div>`;
    const v = await modal({
      body,
      actions: isF ? [{ label: 'Remover', kind: 'danger', value: 'rm' }, { label: 'Fechar', value: false }] : [{ label: 'Fechar', kind: 'primary', value: false }],
      onMount: (w, close) => { w.querySelectorAll('[data-duel]').forEach(b => b.addEventListener('click', () => close(false))); }
    });
    if (v === 'rm') removeFriend(uid);
  }
  async function prefs() {
    const v = await modal({
      title: 'Privacidade e avisos',
      body: `<label class="switch-row"><span class="grow"><b>Avisos no celular</b><span class="tiny muted">Quando um amigo mandar mensagem, te chamar para jogar, pedir amizade, desafiar você ou passar você no ranking.</span></span><span class="switch"><input type="checkbox" data-alerts${s.social.alerts !== false && typeof Notification !== 'undefined' && Notification.permission === 'granted' ? ' checked' : ''}><span></span></span></label>
        <p class="tiny muted" id="al-help" hidden></p>
        <label class="switch-row"><span class="grow"><b>Participar das ligas</b><span class="tiny muted">Grupos semanais de até 20 pessoas do app.</span></span><span class="switch"><input type="checkbox" data-lgtoggle${s.social.league ? ' checked' : ''}><span></span></span></label>
        <label class="switch-row"><span class="grow"><b>Aparecer na busca por nome</b><span class="tiny muted">Outras pessoas podem achar você pelo nome e pedir amizade.</span></span><span class="switch"><input type="checkbox" data-findable${s.social.findable !== false ? ' checked' : ''}><span></span></span></label>
        <p class="pf-note">${icon('shield', 'sm')}<span>Seus amigos (e o seu grupo da liga) veem só seu nome, foto, nível, sequência e XP da semana. Suas lições e respostas não aparecem para ninguém.</span></p>`,
      actions: [{ label: 'Sair do ranking', kind: 'danger', value: 'leave' }, { label: 'Pronto', kind: 'primary', value: false }],
      onMount: w => w.addEventListener('change', async e => {
        const on = e.target.checked;
        if (e.target.matches('[data-alerts]')) {
          const help = w.querySelector('#al-help');
          if (!on) { s.social.alerts = false; save(true); syncPush(); toast('Avisos de amigos desligados.'); return; }
          const r = await enableFriendAlerts();
          save(true);
          if (r.ok) { if (help) help.hidden = true; toast('Pronto! Você vai receber os avisos dos seus amigos.', { kind: 'ok' }); }
          else { e.target.checked = false; s.social.alerts = false; save(true); if (help) { help.hidden = false; help.textContent = NOTIFY_HELP[r.why] || NOTIFY_HELP.error; } }
          return;
        }
        if (e.target.matches('[data-lgtoggle]')) {
          s.social.league = on; save(true);
          try { await publishProfile(); } catch { /* publica de novo no próximo salvamento */ }
          toast(on ? 'Você entrou nas ligas.' : 'Você saiu das ligas. Seu grupo some em alguns minutos.', { kind: 'ok' });
          if (rkMode === 'league') drawLeague();
          return;
        }
        if (!e.target.matches('[data-findable]')) return;
        s.social.findable = on; save(true);
        try { await publishProfile(); toast(on ? 'Agora as pessoas podem encontrar você pelo nome.' : 'Você não aparece mais na busca por nome.', { kind: 'ok' }); } catch { /* volta a tentar no próximo salvamento */ }
      })
    });
    if (v !== 'leave') return;
    if (!(await confirmBox('Sair do ranking?', 'Seu perfil deixa de aparecer para os seus amigos e na busca. Seus amigos, suas metas e seu XP continuam guardados.', 'Sair', true))) return;
    s.social.on = false; save(true);
    for (const p of [`profiles/${myUid()}`, `people/${myUid()}`]) { try { await fsDelete(p); } catch { /* ok */ } }
    go('#/friends');
  }

  // ---------- carregar tudo ----------
  let busy = null, again = false;
  const draw = () => {
    if (busy) { again = true; return busy; }
    busy = doDraw().finally(() => { busy = null; if (again && el.isConnected) { again = false; draw(); } });
    return busy;
  };
  async function doDraw() {
    await checkInvites({ force: true, page: true });
    drawReqs(); drawDuels();
    if (!s.social.on || !el.querySelector('#rank')) return;
    const msg = el.querySelector('#fr-msg');
    try {
      const code = await ensureCode();
      if (!el.isConnected) return;
      drawInvite(code);
      await publishProfile();
      const inv = readInvite();
      if (inv) { dropInviteCode(); await addByCode(inv, { silent: true }); }
      await checkSent();
      const friends = liveFriends(s.social);
      // Amigos adicionados antes desta versão: avisa a outra pessoa uma vez (ela vê um pedido para aceitar).
      for (const f of friends) if (!s.social.told[f]) { try { await sendInvite(f, 'req'); s.social.told[f] = Date.now(); save(true); } catch { break; } }
      const pend = pendingSent(s.social), me = myUid();
      const ids = [...new Set([me, ...friends])];
      const got = await fsGetMany(ids.map(id => `profiles/${id}`));
      for (const id of ids) if (got[`profiles/${id}`]) profs[id] = got[`profiles/${id}`];
      const miss = [...friends, ...pend].filter(u => !got[`profiles/${u}`] && !(profs[u] && profs[u].name));
      if (miss.length) { try { const p = await fsGetMany(miss.map(u => `people/${u}`)); for (const u of miss) if (p[`people/${u}`]) profs[u] = p[`people/${u}`]; } catch { /* sem nomes */ } }
      const wk = weekId(d);
      const mineP = { ...(got[`profiles/${me}`] || {}), name: s.profile.name || 'Estudante', level: levelInfo(s.xp.total).level, streak: streakNow(s.streak, d) };
      if (thumbCache.data) mineP.photo = thumbCache.data;
      rows = ids.filter(id => id === me || got[`profiles/${id}`])
        .map(id => id === me ? { id, p: mineP, xp: weekXP(s, d) } : { id, p: got[`profiles/${id}`], xp: got[`profiles/${id}`].week === wk ? got[`profiles/${id}`].weekXP || 0 : 0 })
        .sort((a, b) => b.xp - a.xp || String(a.p.name || '').localeCompare(String(b.p.name || ''), 'pt'));
      if (!el.isConnected) return;
      if (msg) msg.innerHTML = '';
      if (!tab) tab = friends.length || pend.length ? 'rank' : 'add';
      setTab(tab);
      drawRank(friends);
      setMode(rkMode);
      drawList();
      drawFound();
    } catch (e) {
      if (!el.isConnected) return;
      if (!tab) tab = 'rank';
      setTab(tab);
      const text = e && e.offline ? 'Sem internet agora. Seus amigos aparecem quando a conexão voltar.'
        : e && (e.status === 403 || e.code === 'FORBIDDEN') ? 'Os amigos ainda estão sendo ativados no servidor. Volte mais tarde.'
          : 'Não foi possível carregar os amigos agora.';
      if (msg) msg.innerHTML = `<div class="notice">${icon('alert', 'sm')}<div>${text} <button class="link" type="button" data-retry>Tentar de novo</button></div></div>`;
      for (const id of ['#rank', '#flist']) { const b = el.querySelector(id); if (b && b.querySelector('.fr-skel')) b.innerHTML = ''; }
    }
  }

  el.addEventListener('click', async e => {
    const t = e.target;
    if (t.closest('[data-join]')) { s.social.on = true; save(true); return go('#/friends'); }
    if (t.closest('[data-retry]')) { const m = el.querySelector('#fr-msg'); if (m) m.innerHTML = ''; return draw(); }
    if (t.closest('[data-prefs]')) return prefs();
    const md = t.closest('[data-mode]');
    if (md) return setMode(md.dataset.mode);
    if (t.closest('[data-lgjoin]')) {
      s.social.league = true; save(true);
      try { await publishProfile(); } catch { /* publica de novo no próximo salvamento */ }
      toast('Pronto! Você entra num grupo da liga assim que ganhar XP nesta semana.', { kind: 'ok', ms: 4500 });
      return drawLeague();
    }
    const tb = t.closest('[data-tab]');
    if (tb) { setTab(tb.dataset.tab); if (!tb.closest('.fr-tabs')) { try { el.querySelector('.fr-tabs').scrollIntoView({ block: 'nearest', behavior: 'smooth' }); } catch { /* ok */ } } return; }
    if (t.closest('[data-share]')) {
      const code = s.social.code, url = shareUrl(code), text = inviteText(code);
      try { if (navigator.share) { await navigator.share({ title: 'Fluente Speak', text, url }); return; } } catch (err) { if (err && err.name === 'AbortError') return; }
      try { await navigator.clipboard.writeText(`${text}: ${url}`); toast('Convite copiado! Cole numa conversa com seu amigo.', { kind: 'ok' }); }
      catch { toast(`Seu código: ${code}`, { ms: 6000 }); }
      return;
    }
    if (t.closest('[data-qr]')) {
      const code = s.social.code;
      return modal({
        title: 'Adicionar pessoalmente',
        body: `<div class="qr-box">${qrSvg(shareUrl(code), { label: 'QR code do seu convite' })}</div>
          <p class="small" style="text-align:center">Seu amigo abre a câmera do celular, aponta para o código e toca no link que aparecer. Pronto: vocês viram amigos.</p>
          <p class="tiny muted" style="text-align:center">Seu código: <b class="code-sm">${esc(code)}</b></p>`,
        actions: [{ label: 'Fechar', kind: 'primary', value: true }]
      });
    }
    if (t.closest('[data-copy]')) {
      try { await navigator.clipboard.writeText(s.social.code); toast('Código copiado!', { kind: 'ok' }); }
      catch { toast(`Seu código: ${s.social.code}`, { ms: 6000 }); }
      return;
    }
    if (t.closest('[data-add]')) { const i = el.querySelector('#fcode'); return search(i ? i.value : ''); }
    const ac = t.closest('[data-addcode]');
    if (ac) {
      ac.disabled = true;
      const r = await addByCode(ac.dataset.addcode);
      if (r === 'ok') { found = null; const i = el.querySelector('#fcode'); if (i) i.value = ''; drawFound(); return draw(); }
      ac.disabled = false;
      return;
    }
    const rq = t.closest('[data-req]');
    if (rq) return sendReq(rq.dataset.req, rq);
    const acc = t.closest('[data-acc]');
    if (acc) { acc.disabled = true; return accept(acc.dataset.acc); }
    const dec = t.closest('[data-dec]');
    if (dec) { dec.disabled = true; return decline(dec.dataset.dec); }
    const cn = t.closest('[data-cancel]');
    if (cn) return cancelReq(cn.dataset.cancel);
    const rm = t.closest('[data-rm]');
    if (rm) return removeFriend(rm.dataset.rm);
    const w = t.closest('[data-who]');
    if (w) return showWho(w.dataset.who);
  });
  el.addEventListener('input', e => {
    if (e.target.id !== 'fcode') return;
    clearTimeout(typing);
    const v = e.target.value;
    if (!v.trim()) { seq++; found = null; return drawFound(); }
    typing = setTimeout(() => search(v), 550);
  });
  el.addEventListener('keydown', e => {
    if (e.key === 'Enter' && e.target.id === 'fcode') { e.preventDefault(); search(e.target.value); return; }
    const tb = e.target.closest && e.target.closest('.fr-tabs [data-tab]');
    if (tb && (e.key === 'ArrowRight' || e.key === 'ArrowLeft')) {
      const all = [...el.querySelectorAll('.fr-tabs [data-tab]')], i = all.indexOf(tb), n = all[(i + (e.key === 'ArrowRight' ? 1 : all.length - 1)) % all.length];
      setTab(n.dataset.tab); n.focus();
    }
  });
  const onChanged = () => { if (el.isConnected) draw(); else window.removeEventListener('friends-changed', onChanged); };
  window.addEventListener('friends-changed', onChanged);
  draw();
  return () => { clearTimeout(typing); window.removeEventListener('friends-changed', onChanged); };
}
