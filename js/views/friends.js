// Amigos: ranking semanal de XP entre amigos (por código) e desafios da semana.
import { app, save, today, addXP, achievements } from '../state.js';
import { esc, nf } from '../core/util.js';
import { icon } from '../ui/icons.js';
import { toast, bar, confirmBox } from '../ui/dom.js';
import { avatar } from '../ui/panels.js';
import { streakNow, levelInfo } from '../core/gamify.js';
import { weekId, weekXP, challenges, daysLeft, newCode, cleanCode } from '../core/social.js';
import { cloudUser, myUid, fsGet, fsSet, fsCreate, fsDelete, fsGetMany } from '../cloud.js';
import { sfx } from '../media/sfx.js';
import { go } from '../app.js';

const shareUrl = code => `${location.origin}${location.pathname}#/friends/add/${code}`;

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

// Publica o perfil público (nome, foto pequena, nível, sequência e XP da semana).
export async function publishProfile() {
  const s = app.s, uid = myUid();
  if (!uid || !s.social.on) return false;
  const d = today();
  if (thumbCache.at !== s.profile.photoAt) thumbCache = { at: s.profile.photoAt, data: await thumb(s.profile.photo) };
  await fsSet(`profiles/${uid}`, {
    name: (s.profile.name || 'Estudante').slice(0, 30), photo: thumbCache.data, code: s.social.code,
    level: levelInfo(s.xp.total).level, streak: streakNow(s.streak, d), week: weekId(d), weekXP: weekXP(s, d), updated: Date.now()
  });
  return true;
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
    const owner = await fsGet(`codes/${s.social.code}`);
    if (owner && owner.uid === uid) return s.social.code;
    if (!owner && await fsCreate(`codes/${s.social.code}`, { uid })) return s.social.code;
  }
  for (let i = 0; i < 6; i++) {
    const c = newCode();
    if (await fsCreate(`codes/${c}`, { uid })) { s.social.code = c; save(true); return c; }
  }
  const e = new Error('code'); e.status = 403; throw e;
}

export async function render(el, [sub, arg]) {
  const s = app.s, d = today();
  const user = cloudUser();
  if (!user) {
    el.innerHTML = `<div class="page-head"><h1>Amigos</h1><p>Entre na sua conta para competir com amigos.</p></div>`;
    return;
  }
  if (sub === 'add' && arg) { s.ui.pendingFriend = cleanCode(arg); save(); }
  const ch = challenges(s, d);
  const left = daysLeft(d);
  el.innerHTML = `<a class="back" href="#/progress">${icon('left', 'sm')} Progresso</a>
    <div class="page-head"><h1>Amigos e desafios</h1><p>Ranking semanal de XP com seus amigos. A semana termina no domingo (${left === 1 ? 'último dia' : `faltam ${left} dias`}).</p></div>
    <div class="sec-title"><h2>Desafios da semana</h2></div>
    <div class="card tight" id="chal">${chHTML(ch)}</div>
    <div class="sec-title"><h2>Ranking da semana</h2></div>
    <div id="rank">${s.social.on ? '<div class="card"><p class="small muted">Carregando o ranking…</p></div>' : `<div class="card stack"><p>Participe do ranking para ver quem estuda mais na semana. Seus amigos verão seu <b>nome</b>, sua <b>foto</b>, seu <b>nível</b>, sua <b>sequência</b> e o <b>XP da semana</b>.</p><button class="btn primary" type="button" data-join>${icon('users', 'sm')} Participar do ranking</button></div>`}</div>
    <div id="me"></div>`;
  const draw = async () => {
    const box = el.querySelector('#rank'), me = el.querySelector('#me');
    if (!s.social.on || !box) return;
    try {
      const code = await ensureCode();
      await publishProfile();
      if (s.ui.pendingFriend) { const c = s.ui.pendingFriend; delete s.ui.pendingFriend; save(); await addFriend(c, true); }
      const ids = [...new Set([myUid(), ...s.social.friends])];
      const profs = await fsGetMany(ids.map(id => `profiles/${id}`));
      const wk = weekId(d);
      const rows = ids.map(id => ({ id, p: profs[`profiles/${id}`] })).filter(x => x.p).map(x => ({ ...x, xp: x.p.week === wk ? x.p.weekXP || 0 : 0 })).sort((a, b) => b.xp - a.xp);
      if (!el.isConnected) return;
      box.innerHTML = `<div class="list rank">${rows.map((r, i) => `<div class="li ${r.id === myUid() ? 'mine' : ''}"><span class="rk">${i + 1}º</span>${avatar({ name: r.p.name, photo: r.p.photo })}<div class="grow"><b>${esc(r.p.name || 'Estudante')}${r.id === myUid() ? ' (você)' : ''}</b><div class="tiny muted">Nível ${r.p.level || 1} · ${icon('flame', 'sm')} ${r.p.streak || 0}</div></div><b class="gold-text">${nf(r.xp)} XP</b>${r.id !== myUid() ? `<button class="icon-btn" type="button" data-rm="${esc(r.id)}" aria-label="Remover amigo">${icon('x', 'sm')}</button>` : ''}</div>`).join('')}</div>
        ${rows.length < 2 ? '<p class="small muted" style="margin-top:8px">Adicione amigos pelo código para começar a competir.</p>' : ''}`;
      me.innerHTML = `<div class="sec-title"><h2>Adicionar amigos</h2></div>
        <div class="card stack"><div class="row between wrap"><div><div class="tiny muted">Seu código</div><div class="code-big">${esc(code)}</div></div><button class="btn primary" type="button" data-share>${icon('share', 'sm')} Convidar</button></div>
        <div class="row" style="gap:8px"><input class="input grow" id="fcode" maxlength="8" autocapitalize="characters" autocomplete="off" placeholder="Código do amigo"><button class="btn" type="button" data-add>${icon('plus', 'sm')} Adicionar</button></div>
        <button class="link small" type="button" data-leave style="align-self:flex-start">Sair do ranking</button></div>`;
    } catch (e) {
      if (!el.isConnected) return;
      box.innerHTML = `<div class="notice">${icon('alert', 'sm')}<div>${e && e.offline ? 'Sem internet agora. O ranking aparece quando a conexão voltar.' : e && (e.status === 403 || e.code === 'FORBIDDEN') ? 'O ranking ainda está sendo ativado no servidor. Volte mais tarde.' : 'Não foi possível carregar o ranking agora. Tente de novo em instantes.'}</div></div>`;
    }
  };
  async function addFriend(raw, silent = false) {
    const c = cleanCode(raw);
    if (!/^[A-Z2-9]{6}$/.test(c)) return toast('O código tem 6 letras e números. Confira e tente de novo.', { kind: 'bad' });
    if (c === s.social.code) return silent ? null : toast('Esse é o seu próprio código.', { kind: 'bad' });
    const owner = await fsGet(`codes/${c}`).catch(() => null);
    if (!owner || !owner.uid) return toast('Não encontrei ninguém com esse código.', { kind: 'bad' });
    if (s.social.friends.includes(owner.uid)) return silent ? null : toast('Vocês já são amigos no app.');
    s.social.friends.push(owner.uid);
    save(true); achievements();
    toast('Amigo adicionado!', { kind: 'ok' });
  }
  el.addEventListener('click', async e => {
    const t = e.target;
    if (t.closest('[data-join]')) { s.social.on = true; save(true); return go('#/friends'); }
    const cl = t.closest('[data-claim]');
    if (cl) { if (claimChallenge(cl.dataset.claim)) el.querySelector('#chal').innerHTML = chHTML(challenges(s, today())); return; }
    if (t.closest('[data-share]')) {
      const code = s.social.code, url = shareUrl(code), text = `Bora estudar inglês juntos no Fluente Speak? Me adiciona com o código ${code}`;
      try { if (navigator.share) { await navigator.share({ title: 'Fluente Speak', text, url }); return; } } catch (err) { if (err && err.name === 'AbortError') return; }
      try { await navigator.clipboard.writeText(`${text}: ${url}`); toast('Convite copiado! Cole numa conversa com seu amigo.', { kind: 'ok' }); }
      catch { toast(`Seu código: ${code}`, { ms: 6000 }); }
      return;
    }
    if (t.closest('[data-add]')) { const i = el.querySelector('#fcode'); await addFriend(i ? i.value : ''); if (i) i.value = ''; return draw(); }
    const rm = t.closest('[data-rm]');
    if (rm) {
      if (!(await confirmBox('Remover amigo?', 'Essa pessoa sai do seu ranking. Você pode adicionar de novo pelo código.', 'Remover'))) return;
      s.social.friends = s.social.friends.filter(x => x !== rm.dataset.rm); save(true); return draw();
    }
    if (t.closest('[data-leave]')) {
      if (!(await confirmBox('Sair do ranking?', 'Seu perfil deixa de aparecer para os seus amigos. Os desafios continuam valendo.', 'Sair'))) return;
      s.social.on = false; save(true);
      try { await fsDelete(`profiles/${myUid()}`); } catch { /* ok */ }
      return go('#/friends');
    }
  });
  el.addEventListener('keydown', async e => { if (e.key === 'Enter' && e.target.id === 'fcode') { await addFriend(e.target.value); e.target.value = ''; draw(); } });
  draw();
}

// Resgata a recompensa de um desafio concluído (uma vez por semana).
export function claimChallenge(id) {
  const s = app.s, d = today();
  const c = challenges(s, d).find(x => x.id === id);
  if (!c || !c.done || c.claimed) return false;
  (s.social.claimed[weekId(d)] ||= []).push(c.id);
  addXP(c.xp); sfx.done(); achievements(); save(true);
  toast(`Desafio concluído! +${c.xp} XP`, { kind: 'ok' });
  return true;
}
export function chHTML(ch) {
  return ch.map(c => `<div class="row" style="padding:8px 0"><span class="sk-ic" style="width:34px;height:34px;border-radius:10px;display:grid;place-items:center;background:var(--card2);color:${c.done ? 'var(--ok)' : 'var(--brand)'}">${icon(c.done ? 'check' : c.ic, 'sm')}</span><div class="grow"><div class="small" style="font-weight:650">${esc(c.t)}</div>${bar(c.p / c.n, c.done ? 'ok thin' : 'thin')}</div>${c.claimed ? `<span class="badge ok">+${c.xp} XP</span>` : c.done ? `<button class="btn sm primary" type="button" data-claim="${c.id}">Resgatar +${c.xp}</button>` : `<span class="tiny muted">${nf(c.p)}/${nf(c.n)}</span>`}</div>`).join('');
}
