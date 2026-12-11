// Amigos: ranking semanal de XP, amizade dos dois lados (código, link ou busca pelo nome) e pedidos.
//
// Como a amizade chega ao outro lado: cada ação grava um "convite" em invites/<para>_<de>:
//  - code: adicionou pelo código/link da pessoa (quem compartilha o código já aceitou) → os dois viram amigos na hora;
//  - req:  pedido pela busca → a pessoa vê "Aceitar / Recusar";
//  - ok:   pedido aceito → quem pediu também adiciona;
//  - rm:   desfez a amizade → sai da lista dos dois.
import { app, save, today, achievements } from '../state.js';
import { esc, nf } from '../core/util.js';
import { icon } from '../ui/icons.js';
import { toast, confirmBox } from '../ui/dom.js';
import { avatar } from '../ui/panels.js';
import { streakNow, levelInfo } from '../core/gamify.js';
import { weekId, weekXP, daysLeft, newCode, cleanCode, looksLikeCode, nameTokens, searchKey, nameMatches, liveFriends, addFriendTo, dropFriendFrom } from '../core/social.js';
import { cloudUser, myUid, fsSet, fsCreate, fsDelete, fsGetMany, fsQuery } from '../cloud.js';
import { go, refreshTop } from '../app.js';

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
  const name = (s.profile.name || 'Estudante').slice(0, 30), level = levelInfo(s.xp.total).level;
  await fsSet(`profiles/${uid}`, { name, photo: thumbCache.data, level, streak: streakNow(s.streak, d), week: weekId(d), weekXP: weekXP(s, d), updated: Date.now() });
  try {
    if (s.social.findable !== false && s.profile.name) { await fsSet(`people/${uid}`, { name, photo: thumbCache.data, level, find: nameTokens(name), updated: Date.now() }); peopleGone = ''; }
    else if (peopleGone !== uid) { await fsDelete(`people/${uid}`); peopleGone = uid; }
  } catch { /* a busca é um extra: o ranking continua funcionando */ }
  return true;
}
let peopleGone = '';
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
let reqs = [], lastCheck = 0, checking = null;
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
      const isF = liveFriends(soc).includes(f);
      if (v.kind === 'rm') { if (isF) { dropFriendFrom(soc, f); changed = true; } await dropInvite(me, f); continue; }
      // Usou meu código, aceitou meu pedido, ou nós dois pedimos ao mesmo tempo: viramos amigos.
      if (v.kind === 'code' || ((v.kind === 'ok' || v.kind === 'req') && soc.sent[f])) {
        if (!isF) { addFriendTo(soc, f); soc.told[f] = Date.now(); added.push(f); how[f] = v.kind; changed = true; }
        if (v.kind === 'req') await sendInvite(f, 'ok').catch(() => {});
        await dropInvite(me, f);
        continue;
      }
      if (v.kind === 'req' && !isF) { next.push({ uid: f, at: v.at || 0 }); continue; }
      await dropInvite(me, f);
    }
    reqs = next.sort((a, b) => b.at - a.at);
    app.friendReqs = reqs.length;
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

export async function render(el, [sub, arg]) {
  const s = app.s, d = today();
  const user = cloudUser();
  if (!user) {
    el.innerHTML = `<div class="page-head"><h1>Amigos</h1><p>Adicione amigos e veja quem estuda mais na semana.</p></div>
      <div class="empty stack" style="align-items:center"><div class="big-ic">${icon('users')}</div><p class="muted">Os amigos e o ranking precisam de uma conta conectada. Entre na sua conta para usar.</p></div>`;
    return;
  }
  if (sub === 'add' && arg) { s.ui.pendingFriend = cleanCode(arg); save(); }
  const left = daysLeft(d);
  el.innerHTML = `
    <div class="page-head"><h1>Amigos</h1><p>Quem ganha mais XP na semana entre você e seus amigos. A semana termina no domingo (${left === 1 ? 'último dia' : `faltam ${left} dias`}).</p></div>
    <div id="reqs"></div>
    <div class="sec-title"><h2>Ranking da semana</h2><a class="link small" href="#/progress/metas">Metas da semana</a></div>
    <div id="rank">${s.social.on ? '<div class="card"><p class="small muted">Carregando o ranking…</p></div>' : `<div class="card stack"><p>Participe do ranking para ver quem estuda mais na semana. Seus amigos verão seu <b>nome</b>, sua <b>foto</b>, seu <b>nível de XP</b>, sua <b>sequência</b> e o <b>XP da semana</b>. Outras pessoas poderão encontrar você pelo nome para pedir amizade (dá para desligar depois).</p><button class="btn primary" type="button" data-join>${icon('users', 'sm')} Participar do ranking</button></div>`}</div>
    <div id="me"></div>`;
  let profs = {};
  const card = (uid, p, right) => `<div class="li">${avatar({ name: p.name, photo: p.photo })}<div class="grow"><b>${esc(p.name || 'Estudante')}</b><div class="tiny muted rk-sub"><span title="Nível de XP">${icon('star', 'sm')} ${p.level || 1}</span></div></div>${right}</div>`;
  const drawReqs = async () => {
    const box = el.querySelector('#reqs');
    if (!box) return;
    if (!reqs.length) { box.innerHTML = ''; return; }
    const miss = reqs.map(r => r.uid).filter(u => !profs[u]);
    if (miss.length) { try { const p = await fsGetMany(miss.flatMap(u => [`profiles/${u}`, `people/${u}`])); for (const u of miss) profs[u] = p[`profiles/${u}`] || p[`people/${u}`] || { name: 'Estudante' }; } catch { /* sem nomes */ } }
    if (!el.isConnected) return;
    box.innerHTML = `<div class="sec-title"><h2>Pedidos de amizade</h2><span class="small muted">${reqs.length}</span></div>
      <div class="list">${reqs.map(r => card(r.uid, profs[r.uid] || {}, `<div class="row" style="gap:6px"><button class="btn sm primary" type="button" data-acc="${esc(r.uid)}">Aceitar</button><button class="btn sm ghost" type="button" data-dec="${esc(r.uid)}">Recusar</button></div>`)).join('')}</div>`;
  };
  const draw = async () => {
    const box = el.querySelector('#rank'), me = el.querySelector('#me');
    await checkInvites({ force: true, page: true });
    drawReqs();
    if (!s.social.on || !box) return;
    try {
      const code = await ensureCode();
      await publishProfile();
      if (s.ui.pendingFriend) { const c = s.ui.pendingFriend; delete s.ui.pendingFriend; save(); await addByCode(c, true); }
      const friends = liveFriends(s.social);
      // Amigos adicionados antes desta versão: avisa a outra pessoa uma vez (ela vê um pedido para aceitar).
      for (const f of friends) if (!s.social.told[f]) { try { await sendInvite(f, 'req'); s.social.told[f] = Date.now(); save(true); } catch { break; } }
      const ids = [...new Set([myUid(), ...friends])];
      const got = await fsGetMany(ids.map(id => `profiles/${id}`));
      for (const id of ids) if (got[`profiles/${id}`]) profs[id] = got[`profiles/${id}`];
      const wk = weekId(d);
      const rows = ids.map(id => ({ id, p: got[`profiles/${id}`] })).filter(x => x.p).map(x => ({ ...x, xp: x.p.week === wk ? x.p.weekXP || 0 : 0 })).sort((a, b) => b.xp - a.xp);
      const waiting = friends.filter(f => !got[`profiles/${f}`]).length;
      if (!el.isConnected) return;
      box.innerHTML = `<div class="list rank">${rows.map((r, i) => `<div class="li ${r.id === myUid() ? 'mine' : ''}"><span class="rk">${i + 1}º</span>${avatar({ name: r.p.name, photo: r.p.photo })}<div class="grow"><b>${esc(r.p.name || 'Estudante')}${r.id === myUid() ? ' (você)' : ''}</b><div class="tiny muted rk-sub"><span title="Nível de XP">${icon('star', 'sm')} ${r.p.level || 1}</span><span title="Dias seguidos">${icon('flame', 'sm')} ${r.p.streak || 0}</span></div></div><b class="gold-text">${nf(r.xp)} XP</b>${r.id !== myUid() ? `<button class="icon-btn" type="button" data-rm="${esc(r.id)}" aria-label="Remover amigo">${icon('x', 'sm')}</button>` : ''}</div>`).join('')}</div>
        ${waiting ? `<p class="tiny muted" style="margin-top:8px">${waiting === 1 ? '1 amigo ainda não entrou' : `${waiting} amigos ainda não entraram`} no ranking. ${waiting === 1 ? 'Ele aparece' : 'Eles aparecem'} aqui assim que participar${waiting === 1 ? '' : 'em'}.</p>` : ''}
        ${rows.length < 2 && !waiting ? '<p class="small muted" style="margin-top:8px">Convide alguém ou procure pelo nome para começar a competir.</p>' : ''}`;
      const sent = Object.keys(s.social.sent).filter(u => !friends.includes(u));
      me.innerHTML = `<div class="sec-title"><h2>Adicionar amigos</h2></div>
        <div class="card stack">
          <div class="row between wrap" style="gap:10px"><div><div class="tiny muted">Seu código</div><div class="code-big">${esc(code)}</div></div>
            <div class="row wrap" style="gap:8px"><a class="btn" href="https://wa.me/?text=${encodeURIComponent(`${inviteText(code)}: ${shareUrl(code)}`)}" target="_blank" rel="noopener" data-wa>${icon('share', 'sm')} WhatsApp</a><button class="btn primary" type="button" data-share>${icon('share', 'sm')} Convidar</button></div></div>
          <p class="tiny muted">Quem entrar pelo seu convite ou digitar seu código vira seu amigo na hora, nos dois aparelhos. Não precisa fazer nada do seu lado.</p>
          <label class="tiny muted" for="fcode" style="margin-top:4px">Procurar pelo nome ou pelo código do amigo</label>
          <div class="row" style="gap:8px"><input class="input grow" id="fcode" maxlength="40" autocomplete="off" enterkeyhint="search" placeholder="Ex.: Ana Souza ou K7P2QX"><button class="btn" type="button" data-add>${icon('search', 'sm')} Buscar</button></div>
          <div id="found"></div>
          ${sent.length ? `<p class="tiny muted">${sent.length === 1 ? '1 pedido enviado' : `${sent.length} pedidos enviados`}, esperando resposta.</p>` : ''}
          <label class="row" style="gap:10px;align-items:center;cursor:pointer"><input type="checkbox" data-findable${s.social.findable !== false ? ' checked' : ''}><span class="small">Deixar outras pessoas me encontrarem pelo nome</span></label>
          <button class="link small" type="button" data-leave style="align-self:flex-start">Sair do ranking</button></div>`;
    } catch (e) {
      if (!el.isConnected) return;
      box.innerHTML = `<div class="notice">${icon('alert', 'sm')}<div>${e && e.offline ? 'Sem internet agora. O ranking aparece quando a conexão voltar.' : e && (e.status === 403 || e.code === 'FORBIDDEN') ? 'O ranking ainda está sendo ativado no servidor. Volte mais tarde.' : 'Não foi possível carregar o ranking agora. Tente de novo em instantes.'}</div></div>`;
    }
  };
  async function addByCode(raw, silent = false) {
    const c = cleanCode(raw);
    if (c === s.social.code) { if (!silent) toast('Esse é o seu próprio código.', { kind: 'bad' }); return 'self'; }
    let owner = null;
    try { owner = (await fsGetMany([`codes/${c}`]))[`codes/${c}`]; } catch (e) { toast(e && e.offline ? 'Sem internet agora. Tente de novo quando a conexão voltar.' : 'Não consegui procurar agora. Tente de novo.', { kind: 'bad' }); return 'err'; }
    if (!owner || !owner.uid) return 'none';
    if (liveFriends(s.social).includes(owner.uid)) { if (!silent) toast('Vocês já são amigos no app.'); return 'already'; }
    addFriendTo(s.social, owner.uid); s.social.told[owner.uid] = Date.now();
    save(true); achievements(); refreshTop();
    // Avisa a outra pessoa: ela também passa a ter você como amigo, sem precisar fazer nada.
    // Se o aviso falhar (sem internet), ela recebe um pedido depois (amigo ainda não avisado = told vazio).
    try { await sendInvite(owner.uid, 'code', c); } catch { delete s.social.told[owner.uid]; save(true); }
    toast('Amigo adicionado! Você também aparece na lista dele.', { kind: 'ok', emoji: '🤝' });
    return 'ok';
  }
  async function search(raw) {
    const box = el.querySelector('#found');
    const q = String(raw || '').trim();
    if (!box) return;
    if (looksLikeCode(q)) {
      box.innerHTML = '<p class="small muted">Procurando…</p>';
      const r = await addByCode(q);
      if (r === 'ok' || r === 'already' || r === 'self' || r === 'err') { box.innerHTML = ''; if (r === 'ok') draw(); return; }
    }
    const key = searchKey(q);
    if (!key) { box.innerHTML = '<p class="small muted">Digite pelo menos 2 letras do nome (ou o código de 6 letras e números).</p>'; return; }
    box.innerHTML = '<p class="small muted">Procurando…</p>';
    let list = [];
    try { list = await fsQuery('people', 'find', 'ARRAY_CONTAINS', key, 20); }
    catch (e) { box.innerHTML = `<p class="small muted">${e && e.offline ? 'Sem internet agora.' : 'A busca não está disponível agora. Use o código ou o convite.'}</p>`; return; }
    const me = myUid(), friends = liveFriends(s.social);
    list = list.filter(x => x.id !== me && nameMatches(x.data.name, q));
    if (!el.isConnected) return;
    if (!list.length) { box.innerHTML = `<p class="small muted">Ninguém encontrado com “${esc(q)}”. Confira o nome ou mande seu convite pelo WhatsApp.</p>`; return; }
    for (const x of list) profs[x.id] = profs[x.id] || x.data;
    box.innerHTML = `<div class="list">${list.map(x => {
      const st = friends.includes(x.id) ? '<span class="chip">Amigo</span>'
        : reqs.some(r => r.uid === x.id) ? `<button class="btn sm primary" type="button" data-acc="${esc(x.id)}">Aceitar</button>`
          : s.social.sent[x.id] ? '<span class="chip">Pedido enviado</span>'
            : `<button class="btn sm primary" type="button" data-req="${esc(x.id)}">${icon('plus', 'sm')} Adicionar</button>`;
      return card(x.id, x.data, st);
    }).join('')}</div>`;
  }
  async function accept(uid) {
    addFriendTo(s.social, uid); s.social.told[uid] = Date.now();
    reqs = reqs.filter(r => r.uid !== uid); app.friendReqs = reqs.length;
    save(true); achievements(); refreshTop();
    try { await sendInvite(uid, 'ok'); } catch { /* ok */ }
    await dropInvite(myUid(), uid);
    toast('Pedido aceito. Agora vocês são amigos!', { kind: 'ok', emoji: '🤝' });
    draw();
  }
  el.addEventListener('click', async e => {
    const t = e.target;
    if (t.closest('[data-join]')) { s.social.on = true; save(true); return go('#/friends'); }
    if (t.closest('[data-share]')) {
      const code = s.social.code, url = shareUrl(code), text = inviteText(code);
      try { if (navigator.share) { await navigator.share({ title: 'Fluente Speak', text, url }); return; } } catch (err) { if (err && err.name === 'AbortError') return; }
      try { await navigator.clipboard.writeText(`${text}: ${url}`); toast('Convite copiado! Cole numa conversa com seu amigo.', { kind: 'ok' }); }
      catch { toast(`Seu código: ${code}`, { ms: 6000 }); }
      return;
    }
    if (t.closest('[data-add]')) { const i = el.querySelector('#fcode'); return search(i ? i.value : ''); }
    const rq = t.closest('[data-req]');
    if (rq) {
      const uid = rq.dataset.req;
      rq.disabled = true;
      try { s.social.sent[uid] = Date.now(); save(true); await sendInvite(uid, 'req'); rq.outerHTML = '<span class="chip">Pedido enviado</span>'; toast('Pedido enviado! Quando a pessoa aceitar, vocês viram amigos.', { kind: 'ok' }); }
      catch (err) { delete s.social.sent[uid]; save(true); rq.disabled = false; toast(err && err.offline ? 'Sem internet agora.' : 'Não consegui enviar o pedido. Tente de novo.', { kind: 'bad' }); }
      return;
    }
    const acc = t.closest('[data-acc]');
    if (acc) { acc.disabled = true; return accept(acc.dataset.acc); }
    const dec = t.closest('[data-dec]');
    if (dec) {
      const uid = dec.dataset.dec;
      reqs = reqs.filter(r => r.uid !== uid); app.friendReqs = reqs.length; refreshTop();
      await dropInvite(myUid(), uid);
      return drawReqs();
    }
    const rm = t.closest('[data-rm]');
    if (rm) {
      if (!(await confirmBox('Remover amigo?', 'Vocês deixam de aparecer no ranking um do outro. Dá para adicionar de novo depois.', 'Remover'))) return;
      const uid = rm.dataset.rm;
      dropFriendFrom(s.social, uid); save(true); refreshTop();
      try { await sendInvite(uid, 'rm'); } catch { /* ok */ }
      return draw();
    }
    if (t.closest('[data-leave]')) {
      if (!(await confirmBox('Sair do ranking?', 'Seu perfil deixa de aparecer para os seus amigos e na busca. Suas metas e seu XP continuam valendo.', 'Sair'))) return;
      s.social.on = false; save(true);
      for (const p of [`profiles/${myUid()}`, `people/${myUid()}`]) { try { await fsDelete(p); } catch { /* ok */ } }
      return go('#/friends');
    }
  });
  el.addEventListener('change', async e => {
    if (!e.target.matches('[data-findable]')) return;
    s.social.findable = e.target.checked; save(true);
    try { await publishProfile(); toast(e.target.checked ? 'Agora seus amigos podem encontrar você pelo nome.' : 'Você não aparece mais na busca por nome.', { kind: 'ok' }); } catch { /* volta a tentar no próximo salvamento */ }
  });
  el.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.id === 'fcode') search(e.target.value); });
  const onChanged = () => { if (el.isConnected) draw(); else window.removeEventListener('friends-changed', onChanged); };
  window.addEventListener('friends-changed', onChanged);
  draw();
  return () => window.removeEventListener('friends-changed', onChanged);
}
