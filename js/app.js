// Fluente Speak — inicialização, rotas, layout e proteção contra erros.
import { app, initState, save, on, emit, today, replaceState, grade, hist } from './state.js';
import { initContent, loadDict, userItems, C } from './content.js';
import { initTTS, say, stopSpeech, loadAudioIndex, unlockPlayer } from './media/tts.js';
import { setSfx, unlockAudio, sfx } from './media/sfx.js';
import { toast, confetti, popover, closePop } from './ui/dom.js';
import { icon } from './ui/icons.js';
import { esc } from './core/util.js';
import { streakNow, levelInfo, missionDef } from './core/gamify.js';
import { lookup, lookupPhrase, words } from './core/text.js';
import { sanitize, mergeStates, isBlank, studyAmount } from './core/store.js';
import { voice } from './media/voice.js';
import { openStreak, openLevel } from './ui/panels.js';
import { fafa } from './ui/fafa.js';
import { cloudEnabled, cloudUser, pull, push, signOut, knowsCloud } from './cloud.js';
import { keepInvite, readInvite } from './core/social.js';

const VIEWS = {
  login: () => import('./views/login.js'),
  onboarding: () => import('./views/onboarding.js'),
  placement: () => import('./views/placement.js'),
  home: () => import('./views/home.js'),
  path: () => import('./views/path.js'),
  run: () => import('./views/run.js'),
  practice: () => import('./views/practice.js'),
  talk: () => import('./views/talk.js'),
  listen: () => import('./views/listen.js'),
  read: () => import('./views/read.js'),
  write: () => import('./views/write.js'),
  games: () => import('./views/games.js'),
  game: () => import('./views/game.js'),
  yt: () => import('./views/youtube.js'),
  free: () => import('./views/handsfree.js'),
  ai: () => import('./views/ai.js'),
  pron: () => import('./views/pron.js'),
  themes: () => import('./views/themes.js'),
  progress: () => import('./views/progress.js'),
  settings: () => import('./views/settings.js'),
  me: () => import('./views/me.js'),
  words: () => import('./views/words.js'),
  play: () => import('./views/play.js'),
  match: () => import('./views/match.js'),
  chat: () => import('./views/chat.js'),
  social: () => import('./views/social.js'),
  chal: () => import('./views/chal.js'),
  cert: () => import('./views/cert.js'),
  friends: () => import('./views/friends.js'),
  duel: () => import('./views/duel.js'),
  exam: () => import('./views/exam.js'),
  legal: () => import('./views/legal.js'),
  admin: () => import('./views/admin.js'),
  search: () => import('./views/search.js')
};
// Abas como numa rede social: Início, Aprender (trilha e prática), Jogar (botão do meio),
// Amigos (conversas e rankings) e Perfil.
const TABS = [
  { k: 'home', label: 'Início', ic: 'home' }, { k: 'path', label: 'Aprender', ic: 'book' },
  { k: 'play', label: 'Jogar', ic: 'gamepad', big: true },
  { k: 'social', label: 'Amigos', ic: 'users' }, { k: 'me', label: 'Perfil', ic: 'user' }
];
const TAB_OF = { home: 'home', path: 'path', practice: 'path', games: 'play', game: '', play: 'play', match: '', chat: '', chal: '', cert: 'me', social: 'social', friends: 'social', duel: 'social', me: 'me', words: 'me', progress: 'me', settings: 'me', admin: 'me', exam: 'me', legal: 'me', placement: 'me' };
const IS_LOCAL = /^(localhost|127\.0\.0\.1)$/.test(location.hostname);

export const go = hash => { if (location.hash === hash) route(); else location.hash = hash; };

// ---------- tema ----------
export function applyTheme() {
  const pref = app.s.settings.theme;
  let t = pref;
  if (pref !== 'dark' && pref !== 'light') t = matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark';
  document.documentElement.setAttribute('data-theme', t);
  const m = document.querySelector('meta[name="theme-color"]');
  if (m) m.setAttribute('content', t === 'dark' ? '#0b0d12' : '#f5f6fa');
  try { localStorage.setItem('fluente2027.theme', pref); } catch { /* ok */ }
}
export function applySettings() { setSfx(app.s.settings.sound, app.s.settings.volume); voice.setEngine(app.s.settings.stt); applyTheme(); applyA11y(); }
// Acessibilidade: tamanho do texto, menos movimento, alto contraste e letras espaçadas.
export function applyA11y() {
  const st = app.s.settings, h = document.documentElement;
  h.style.setProperty('--ts', String(st.textSize || 1));
  h.classList.toggle('a11y-big', (st.textSize || 1) > 1);
  h.classList.toggle('a11y-calm', !!st.calm);
  h.classList.toggle('a11y-contrast', !!st.contrast);
  h.classList.toggle('a11y-spaced', !!st.spaced);
}

// ---------- layout ----------
// Topo: marca à esquerda; à direita, a sequência de dias (fogo) e o nível (estrela), que abrem
// painéis com os detalhes. O tema claro/escuro fica nas Configurações.
export function refreshTop() {
  const s = app.s, top = document.getElementById('top');
  if (!top || !s) return;
  const st = streakNow(s.streak, today()), lv = levelInfo(s.xp.total);
  const chips = `<button class="stat fire ${st ? '' : 'off'}${s.streak.lastDay === app.today ? ' today' : ''}" type="button" data-act="streak" aria-label="Sequência: ${st} ${st === 1 ? 'dia seguido' : 'dias seguidos'}. Ver detalhes">${icon('flame')}${st}</button>
    <button class="stat xp" type="button" data-act="level" aria-label="Nível de XP ${lv.level}, ${s.xp.total} XP. Ver detalhes">${icon('star')}${lv.level}</button>`;
  top.innerHTML = '';
  const hs = document.getElementById('hstats');
  if (hs) hs.innerHTML = chips;
  if (document.getElementById('tabs').children.length) renderTabs();
}
let curTab = 'home';
export const socialBadge = () => Object.keys(app.inbox || {}).length + (app.friendReqs || 0);
export function renderTabs() {
  const tab = curTab, nb = socialBadge();
  document.getElementById('tabs').innerHTML = TABS.map(t => `<a class="tab${t.big ? ' big' : ''} ${t.k === tab ? 'on' : ''}" href="#/${t.k}"${t.k === tab ? ' aria-current="page"' : ''}>`
    + `<span class="tab-ic">${icon(t.ic)}${t.k === 'social' && nb ? `<i class="tab-n" aria-label="${nb} novidades">${nb > 9 ? '9+' : nb}</i>` : ''}</span><span>${t.label}</span></a>`).join('');
}
function renderShell(key) {
  curTab = key in TAB_OF ? TAB_OF[key] : (['talk', 'listen', 'read', 'write', 'yt', 'free', 'pron', 'practice', 'themes', 'ai'].includes(key) ? 'path' : 'home');
  renderTabs();
  refreshTop();
}

// ---------- rotas ----------
let cleanup = null, navToken = 0, inviteShown = false;
async function route() {
  const token = ++navToken;
  const raw = location.hash.replace(/^#\/?/, '');
  const [name, ...args] = raw.split('/').map(x => { try { return decodeURIComponent(x); } catch { return x; } });
  let key = name || 'home';
  // Link de convite: guarda o código antes de qualquer desvio (entrar na conta, apresentação).
  if (name === 'friends' && args[0] === 'add' && args[1]) keepInvite(args[1]);
  if (cloudEnabled() && !cloudUser()) key = 'login';
  else if (key === 'login') key = 'home';
  if (key !== 'login' && !app.s.profile.onboarded && key !== 'onboarding' && key !== 'placement') key = 'onboarding';
  // Quem chegou por um convite e acabou de entrar vai direto para Amigos (uma vez por abertura do app).
  if (key === 'home' && !inviteShown && cloudUser() && readInvite()) { inviteShown = true; location.replace('#/friends'); return; }
  if (!VIEWS[key]) key = 'home';
  try { if (cleanup) cleanup(); } catch (e) { report(e); }
  cleanup = null;
  stopSpeech(); closePop();
  let mod;
  try { mod = await loadView(key); }
  catch (e) { report(e); if (token === navToken) showError(); return; }
  if (token !== navToken) return;
  const full = !!(mod.meta && mod.meta.full);
  document.body.classList.toggle('full', full);
  renderShell(key);
  // Troca o elemento da tela por um novo, sem ouvintes antigos.
  const old = document.getElementById('view');
  const el = old.cloneNode(false);
  old.replaceWith(el);
  window.scrollTo(0, 0);
  { const m = document.querySelector('.main'); if (m) m.scrollTop = 0; }
  try {
    const c = await mod.render(el, args);
    refreshTop();
    if (token === navToken) cleanup = typeof c === 'function' ? c : null;
    else if (typeof c === 'function') c();
  } catch (e) { report(e); if (token === navToken) showError(); }
}
// Tela que não carregou: tenta de novo; se continuar falhando com internet (o app foi atualizado no meio do uso),
// recarrega uma vez para pegar os arquivos novos. Sem internet, mostra o aviso.
const chunkErr = e => /dynamically imported module|Importing a module script failed|error loading dynamically imported module/i.test(String((e && e.message) || e));
async function loadView(key) {
  try { return await VIEWS[key](); }
  catch (e) {
    if (!chunkErr(e)) throw e;
    await new Promise(r => setTimeout(r, 700));
    try { return await VIEWS[key](); }
    catch (e2) {
      if (navigator.onLine !== false) {
        try {
          const K = 'fluente2027.reload', last = +sessionStorage.getItem(K) || 0;
          if (Date.now() - last > 60000) { sessionStorage.setItem(K, String(Date.now())); location.reload(); return new Promise(() => {}); }
        } catch { /* ok */ }
      }
      throw e2;
    }
  }
}
function showError() {
  document.body.classList.remove('full');
  const off = navigator.onLine === false;
  document.getElementById('view').innerHTML = `<div class="empty stack" style="align-items:center"><div class="big-ic">${icon(off ? 'globe' : 'tool')}</div>
    <h2>${off ? 'Sem internet para abrir esta tela' : 'Ops! Algo deu errado nesta tela.'}</h2><p class="muted">Seu progresso está salvo. ${off ? 'Conecte-se e toque em Recarregar.' : 'Tente de novo ou volte ao início.'}</p>
    <div class="row"><a class="btn" href="#/home">Início</a><button class="btn primary" type="button" onclick="location.reload()">Recarregar</button></div></div>`;
}

// ---------- erros ----------
export function report(e) {
  console.error(e);
  try { app.s.errors.push({ t: Date.now(), m: String((e && (e.stack || e.message)) || e).slice(0, 400) }); save(); } catch { /* ok */ }
}
let lastFriendly = 0;
function friendly() {
  if (Date.now() - lastFriendly < 5000) return;
  lastFriendly = Date.now();
  toast('Ocorreu um erro inesperado, mas seu progresso está salvo.', { kind: 'bad', emoji: '⚠️' });
}
const benign = r => r && /AbortError|NotAllowedError|NotSupportedError|interrupted|The play\(\) request/.test(String(r.name || '') + String(r.message || r));
// "Script error." vem de script de outro site (login do Google, proteção): sem detalhe e sem efeito no app.
window.addEventListener('error', e => { if (benign(e.error || e.message) || /ResizeObserver|^Script error\.?$/.test(e.message || '')) return; report(e.error || e.message); friendly(); });
window.addEventListener('unhandledrejection', e => { if (benign(e.reason)) { e.preventDefault(); return; } report(e.reason); friendly(); });

// ---------- tradução ao tocar ----------
async function showGloss(w) {
  const sentEl = w.closest('.sent');
  const en = sentEl.dataset.en || '';
  const ws = words(en), i = +w.dataset.wi;
  if (!ws[i]) return;
  let dict = null;
  try { dict = await loadDict(); } catch { /* offline sem dicionário */ }
  const ph = dict && lookupPhrase(dict, ws, i);
  const one = dict && lookup(dict, ws[i]);
  let head = ws[i], pt = '', sub = '';
  if (ph) { head = ws.slice(ph.start, ph.end + 1).join(' '); pt = ph.pt; sub = one ? `${ws[i]}: ${one.pt}` : ''; }
  else if (one) { pt = one.pt; if (one.lemma !== ws[i].toLowerCase()) sub = `forma de "${one.lemma}"`; }
  else pt = /^\p{Lu}/u.test(ws[i]) && i > 0 ? 'Nome próprio' : 'Sem tradução no dicionário offline';
  const spans = sentEl.querySelectorAll('.w');
  const a = ph ? ph.start : i, b = ph ? ph.end : i;
  const canSave = (ph || one) && pt && head.length <= 80;
  const saved = canSave && (app.s.saved || []).some(x => x.id === savedId(head));
  const el = popover(w, `<div class="pw">${esc(head)}</div><div class="pp">${esc(pt)}</div>${sub ? `<div class="tiny muted">${esc(sub)}</div>` : ''}<div class="row"><button class="btn sm" type="button" data-say="${esc(head)}">${icon('vol', 'sm')} Ouvir</button>${canSave ? (saved ? `<span class="chip ok">${icon('check', 'sm')} Salva</span>` : `<button class="btn sm primary" type="button" data-savew="${esc(head)}" data-pt="${esc(pt)}">${icon('save', 'sm')} Salvar</button>`) : ''}</div>`);
  for (let k = a; k <= b; k++) if (spans[k]) spans[k].classList.add('hl');
  if (el) say(head, { rate: app.s.settings.rate, accent: app.s.settings.accent });
}
// Palavras salvas: viram frases de revisão (aparecem em Minhas frases e nas revisões).
const fnv = t => { let h = 0x811c9dc5; for (let i = 0; i < t.length; i++) { h ^= t.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; } return h.toString(36); };
export const savedId = en => 'sv:' + fnv(String(en).toLowerCase().replace(/\s+/g, ' ').trim());
export function saveWord(en, pt) {
  const s = app.s, id = savedId(en);
  if (s.saved.some(x => x.id === id)) return false;
  s.saved.push({ id, en: String(en).trim().slice(0, 200), pt: String(pt).trim().slice(0, 200), t: Date.now() });
  userItems(s);
  if (!s.cards[id]) grade(id, 2);
  hist('words');
  save(true);
  return true;
}
// Botão de ouvir: tocar de novo enquanto fala PARA o áudio. Em textos longos o botão vira "Parar".
let sayCur = null, sayRun = 0;
function resetSay(btn) {
  if (!btn) return;
  btn.classList.remove('playing');
  if (btn.dataset.html0 != null) { btn.innerHTML = btn.dataset.html0; delete btn.dataset.html0; }
  if (btn.dataset.al0 != null) { if (btn.dataset.al0) btn.setAttribute('aria-label', btn.dataset.al0); else btn.removeAttribute('aria-label'); delete btn.dataset.al0; }
  if (sayCur === btn) sayCur = null;
}
function playSay(btn) {
  if (btn.classList.contains('playing')) { stopSpeech(); resetSay(btn); return; }
  if (sayCur && sayCur !== btn) { stopSpeech(); resetSay(sayCur); }
  sayCur = btn;
  const run = String(++sayRun);
  btn.dataset.run = run;
  btn.classList.add('playing');
  // Só botões trocam o texto por "Parar" (um balão ou linha de texto com data-say não perde o conteúdo).
  if (btn.tagName === 'BUTTON' && (btn.dataset.say || '').length > 60) {
    btn.dataset.html0 = btn.innerHTML;
    btn.dataset.al0 = btn.getAttribute('aria-label') || '';
    btn.innerHTML = btn.textContent.trim() ? `${icon('stop', 'sm')} Parar` : icon('stop', 'sm');
    btn.setAttribute('aria-label', 'Parar o áudio');
  }
  const rate = (parseFloat(btn.dataset.rate) || 1) * (app.s.settings.rate || 1);
  say(btn.dataset.say, { rate, lang: btn.dataset.lang || 'en-US', accent: btn.dataset.accent || app.s.settings.accent, voice: +(btn.dataset.voice || 0) })
    .finally(() => { if (btn.dataset.run === run) resetSay(btn); });
}

// ---------- salvamento em disco (somente no PC, via servidor local) ----------
async function diskLoad() {
  if (!IS_LOCAL) return;
  try {
    const ctl = new AbortController();
    const t = setTimeout(() => ctl.abort(), 1500);
    const r = await fetch('__api/load', { cache: 'no-store', signal: ctl.signal, headers: { 'X-Fluente': '1' } });
    clearTimeout(t);
    if (!r.ok) return;
    const txt = await r.text();
    if (!txt || txt.length < 20) return;
    const disk = sanitize(JSON.parse(txt));
    const local = app.s;
    const localEmpty = isBlank(local);
    if ((localEmpty && disk.profile.onboarded) || disk.updated > local.updated + 5000) {
      const before = studyAmount(local);
      // Junta as duas cópias (nunca troca uma pela outra).
      replaceState(localEmpty ? disk : { ...mergeStates(local, disk), active: local.active || disk.active });
      if (studyAmount(app.s) > before) setTimeout(() => toast('Progresso recuperado do arquivo salvo neste computador.', { emoji: '💾' }), 600);
    }
  } catch { /* sem servidor: tudo bem */ }
}
let lastDisk = 0, diskTimer = null;
function diskSave(force = false) {
  if (!IS_LOCAL) return;
  const run = () => {
    lastDisk = Date.now();
    const body = JSON.stringify(app.s);
    fetch('__api/save', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Fluente': '1' }, body, keepalive: body.length < 60000 }).catch(() => {});
  };
  clearTimeout(diskTimer);
  if (force) return run();
  diskTimer = setTimeout(run, Math.max(0, 15000 - (Date.now() - lastDisk)));
}

// ---------- conta na nuvem ----------
export const sync = { state: 'idle', last: 0 };
let cloudTimer = null;
function setSync(st) { sync.state = st; if (st === 'ok') sync.last = Date.now(); emit('sync', st); }
export async function cloudPush(opts = {}) {
  if (!cloudUser()) return false;
  clearTimeout(cloudTimer);
  // Sem ter lido a nuvem ainda, nunca grava às cegas: primeiro lê e junta.
  if (!knowsCloud()) { if (opts.keepalive) return false; if (!opts.retried) return cloudPull({ retried: true }); }
  try { await push(app.s, opts); setSync('ok'); return true; }
  catch (err) {
    let e = err;
    // Outro aparelho salvou antes: junta as duas cópias e envia de novo (ao fechar o app, deixa para a próxima abertura).
    if (e.code === 'CONFLICT' && !opts.keepalive) {
      if (!opts.retried) return cloudPull({ retried: true });
      try { await push(app.s, { force: true }); setSync('ok'); return true; } catch (e2) { e = e2; }
    }
    if (e.code === 'TOKEN_EXPIRED') expired(); else setSync('fail');
    return false;
  }
}
function cloudSoon() { if (!cloudUser()) return; clearTimeout(cloudTimer); cloudTimer = setTimeout(cloudPush, 20000); }
function expired() { setSync('fail'); app.authMsg = 'Sua sessão expirou. Entre de novo.'; route(); }
// Busca a versão da conta e junta com a deste aparelho (nada do que foi feito em um aparelho se
// perde quando o outro salva depois).
let lastPull = 0;
const sameState = (x, y) => JSON.stringify({ ...x, updated: 0 }) === JSON.stringify({ ...y, updated: 0 });
export async function cloudPull(opts = {}) {
  if (!cloudUser()) return false;
  lastPull = Date.now();
  const again = opts.retried ? { retried: true } : {};
  try {
    const remote = await pull();
    if (!remote) return cloudPush(again);
    const local = sanitize(app.s), r = sanitize(remote);
    const merged = mergeStates(local, r);
    if (!sameState(merged, local)) {
      replaceState({ ...merged, active: app.s.active || merged.active });
      applySettings();
      if (window.__fluenteBooted) {
        userItems(app.s); refreshTop();
        if (!document.body.classList.contains('full')) route();
        toast('Progresso sincronizado com a sua conta.', { emoji: '☁️' });
      }
    }
    if (!sameState(app.s, r)) return cloudPush(again);
    setSync('ok');
    return true;
  } catch (e) { if (e.code === 'TOKEN_EXPIRED') expired(); else setSync('fail'); return false; }
}
// Depois de entrar: junta o progresso da conta com o deste aparelho e com a cópia guardada quando
// a pessoa saiu. Nada é substituído. Só o progresso de OUTRA conta fica guardado à parte, para ela.
export async function afterLogin(isNew) {
  const u = cloudUser();
  let remote = null;
  if (!isNew) { try { remote = await pull(); } catch { remote = null; } }
  const owner = app.store.owner(), local = sanitize(app.s);
  const mine = !owner || owner === u.uid;
  if (!mine) {
    const p = app.store.preRestore();
    try { if (!isBlank(local) || p) app.store.archive(owner, p ? mergeStates(local, p) : local); } catch { /* sem espaço: segue */ }
    app.store.dropPreRestore();
  }
  let next = mine && !isBlank(local) ? local : null;
  const kept = app.store.readArchive(u.uid);
  if (kept) next = next ? mergeStates(next, kept) : kept;
  if (remote) { const r = sanitize(remote); next = next ? mergeStates(next, r) : r; }
  if (remote && mine) app.store.keepPreRestore();
  app.store.setOwner(u.uid);
  replaceState({ ...(next || local), active: mine ? app.s.active : null });
  if (!app.saveFailed) app.store.dropArchive(u.uid);
  userItems(app.s);
  applySettings();
  await cloudPush();
  startOnline();
  toast(isNew ? 'Conta criada! Seu progresso fica salvo nela.' : 'Bem-vindo de volta!', { emoji: '👋', kind: 'ok' });
  go(app.s.profile.onboarded ? '#/home' : '#/onboarding');
}
// Sair: envia o progresso para a conta e guarda uma cópia neste aparelho (volta ao entrar de novo,
// mesmo que a internet tenha falhado na hora de sair).
export async function logout() {
  save(true);
  const sent = await cloudPush();
  const u = cloudUser();
  let kept = false;
  if (u) { try { app.store.archive(u.uid, app.s); kept = true; } catch { kept = false; } }
  if (!sent && !kept) { toast('Sem internet e sem espaço no aparelho: não dá para sair agora sem perder progresso. Tente de novo com internet.', { kind: 'bad', ms: 7000 }); return false; }
  signOut();
  app.store.setOwner('');
  app.frozen = true;
  app.store.clear();
  try { localStorage.removeItem('fluente2027.theme'); } catch { /* ok */ }
  location.hash = '#/login';
  location.reload();
  return true;
}
// Recupera, uma vez, o progresso que uma versão antiga deixou guardado à parte ao entrar na conta
// (ou antes de restaurar um backup) e o junta ao atual. Também marca de qual conta é o progresso.
function recoverSaved() {
  const u = cloudUser(), owner = app.store.owner();
  if (u && !owner) app.store.setOwner(u.uid);
  const p = app.store.preRestore();
  if (!p) return;
  if (owner && u && owner !== u.uid) return;
  const before = studyAmount(app.s);
  const merged = mergeStates(app.s, p);
  if (studyAmount(merged) > before) {
    replaceState({ ...merged, active: app.s.active || merged.active });
    if (app.saveFailed) return;
    setTimeout(() => toast('Recuperamos o progresso que estava guardado neste aparelho.', { emoji: '💾', kind: 'ok', ms: 6000 }), 700);
  }
  app.store.dropPreRestore();
}

// ---------- serviço offline ----------
function registerSW() {
  if (!('serviceWorker' in navigator) || /[?&]nosw/.test(location.search)) return;
  if (location.protocol !== 'https:' && !IS_LOCAL) return;
  const had = !!navigator.serviceWorker.controller;
  // Versão nova já baixada: troca sozinha quando ninguém está no meio de uma lição (logo ao abrir o app
  // ou ao voltar para ele depois de um tempo). No meio de uma lição, só oferece o botão Atualizar.
  // Antes, quem perdia o aviso ficava preso na versão velha até fechar o app de vez.
  const busy = () => document.body.classList.contains('full');
  const apply = w => { save(true); w.postMessage('skip'); };
  let offered = null, hiddenAt = 0, quietUntil = 15000, lastCheck = Date.now();
  const offer = (reg, quiet) => {
    const w = reg.waiting;
    if (!w || !navigator.serviceWorker.controller) return;
    if (quiet && !busy()) return apply(w);
    if (offered === w) return;
    offered = w;
    toast('Nova versão do app disponível. Seu progresso continua salvo.', { action: 'Atualizar', ms: 30000, emoji: '✨', onAction: () => apply(w) });
  };
  navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).then(reg => {
    offer(reg, true);
    // O navegador às vezes só informa a versão que ficou esperando um pouco depois de abrir: confere de novo.
    [800, 2500, 6000, 12000].forEach(ms => setTimeout(() => offer(reg, performance.now() < quietUntil), ms));
    reg.addEventListener('updatefound', () => {
      const nw = reg.installing;
      if (!nw) return;
      nw.addEventListener('statechange', () => { if (nw.state === 'installed') offer(reg, performance.now() < quietUntil); });
    });
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden') { hiddenAt = Date.now(); return; }
      // App da tela de início (iPhone) quase nunca é fechado de verdade: toda vez que volta para a frente
      // procura versão nova, e se ficou fora 30 s ou mais já troca sozinho (fora do meio de uma lição).
      const away = hiddenAt && Date.now() - hiddenAt > 30000;
      if (away) quietUntil = performance.now() + 15000;
      if (reg.waiting) offer(reg, away);
      else if (Date.now() - lastCheck > 20000) { lastCheck = Date.now(); reg.update().catch(() => {}); }
    });
  }).catch(() => {});
  let reloading = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (!had || reloading) return; reloading = true; save(true); location.reload(); });
}

// ---------- online: convites e mensagens chegando ----------
function startOnline() {
  if (!cloudUser()) return;
  import('./online/net.js').then(m => { if (!m.online()) return; m.startInbox(); m.presence('idle'); m.syncFriends(true); import('./online/feed.js').then(m => m.pruneFeed()).catch(() => {}); import('./online/feed.js').then(m => m.pushDayXP(true)).catch(() => {}); }).catch(e => report(e));
}
let ibSeen = null;
async function handleInbox(ib) {
  renderTabs();
  const first = ibSeen === null;
  ibSeen = ibSeen || {};
  const fresh = [];
  for (const [from, x] of Object.entries(ib || {})) {
    if (ibSeen[from] === x.t) continue;
    ibSeen[from] = x.t;
    if (first && Date.now() - (x.t || 0) > 120000) continue;
    fresh.push([from, x]);
  }
  if (!fresh.length) return;
  try {
    const [{ friends, friendById }, { render: renderMsg }, { gameName }] = await Promise.all([import('./online/people.js'), import('./online/phrases.js'), import('./online/net.js')]);
    if (fresh.some(([u]) => !friendById(u))) await friends().catch(() => []);
    let shown = 0;
    for (const [from, x] of fresh) {
      const nm = (friendById(from) || {}).first || 'Seu amigo';
      // { texto, botão, para onde vai, tipo do aviso no celular (alerts/) }
      let a = null;
      if (x.k === 'inv' && x.m) a = { t: `${nm} te chamou para jogar!`, e: '🎮', act: 'Entrar', ms: 15000, to: `#/match/${x.m}`, kind: 'inv' };
      else if (x.k === 'duo' && x.m) a = { t: `${nm} te chamou para fazer dupla!`, e: '🤝', act: 'Entrar', ms: 15000, to: `#/play/duo/${x.m}`, kind: 'inv' };
      else if (x.k === 'chal' && x.a) a = { t: `${nm} te desafiou!`, e: '⚔️', act: 'Jogar', ms: 15000, to: `#/chal/${x.a}`, kind: 'chal' };
      else if (x.k === 'chalr' && x.a) a = { t: `${nm} respondeu seu desafio!`, e: '⚔️', act: 'Ver', ms: 10000, to: `#/chal/${x.a}`, kind: 'chalr' };
      else if (x.k === 'react' && x.a) { const { REACT } = await import('./online/feed.js'); a = { t: `${nm} reagiu ${REACT[x.a] || '👏'} à sua novidade`, e: '💬', act: 'Ver', ms: 5000, to: '#/social' }; }
      else { const r = renderMsg(x.k, x.a, gameName); if (r) a = { t: `${nm}: ${r.en}`, e: '💬', act: 'Ver', ms: 6000, to: `#/chat/${from}`, kind: 'msg' }; }
      if (!a) continue;
      // App aberto mas em segundo plano (outra aba, outro app): aviso do sistema na hora.
      if (document.visibilityState === 'hidden') { if (await osNotify(a, from)) dropAlert(from, a.kind); continue; }
      if (location.hash === `#/chat/${from}` || location.hash.startsWith('#/match')) continue;
      toast(a.t, { emoji: a.e, action: a.act, ms: a.ms, onAction: () => go(a.to) });
      dropAlert(from, a.kind); shown++;
    }
    if (shown) sfx.tap();
  } catch (e) { report(e); }
}
// Notificação do sistema com o app em segundo plano (precisa da permissão de avisos).
async function osNotify(a, from) {
  try {
    if (typeof Notification === 'undefined' || Notification.permission !== 'granted' || !('serviceWorker' in navigator)) return false;
    const reg = await navigator.serviceWorker.getRegistration();
    if (!reg || !reg.showNotification) return false;
    await reg.showNotification('Fluente Speak', { body: a.t, icon: 'icons/fafa-192.png', badge: 'icons/fafa-192.png', tag: `amigos-${a.kind || 'x'}-${from.slice(0, 6)}`, data: { url: location.pathname + a.to } });
    return true;
  } catch { return false; }
}
// A pessoa já viu na hora: o robô não precisa mandar o mesmo aviso depois.
function dropAlert(from, kind) {
  if (!kind) return;
  setTimeout(() => import('./alerts.js').then(m => m.dropAlert(from, kind)).catch(() => {}), 6000);
}

// Comemoração com a Fafá (nível novo, marca de sequência). Durante uma lição fica só o aviso.
function celebrate(title, sub) {
  if (document.body.classList.contains('full') || document.querySelector('.celebrate')) return false;
  const w = document.createElement('div');
  w.className = 'celebrate';
  w.setAttribute('role', 'dialog');
  w.innerHTML = `<div class="cel-card">${fafa({ mood: 'party', size: 150 })}<h2>${esc(title)}</h2><p>${esc(sub)}</p><button class="btn primary lg block" type="button">Continuar</button></div>`;
  document.body.appendChild(w);
  requestAnimationFrame(() => w.classList.add('in'));
  const close = () => { w.classList.remove('in'); setTimeout(() => w.remove(), 250); };
  w.addEventListener('click', e => { if (e.target === w || e.target.closest('button')) close(); });
  setTimeout(() => { if (w.isConnected) close(); }, 4500);
  try { if (navigator.vibrate) navigator.vibrate([20, 40, 20]); } catch { /* ok */ }
  return true;
}

// ---------- eventos de gamificação ----------
function bindEvents() {
  on('inbox', handleInbox);
  import('./online/autoalerts.js').then(m => m.armAutoAlerts()).catch(() => {});
  on('levelup', L => { sfx.level(); confetti(90); if (!celebrate(`Nível ${L}!`, 'Você subiu de nível de XP. Continue assim!')) toast(`Você subiu para o nível ${L} de XP!`, { emoji: '⭐', kind: 'ok' }); refreshTop(); import('./online/feed.js').then(m => m.postFeed('level', '', L)).catch(() => {}); });
  // Conquistas: junta as que chegam juntas num aviso só; no resumo da lição elas já aparecem na tela.
  let achQ = [], achT = null;
  on('achievement', a => {
    import('./online/feed.js').then(m => m.postFeed('ach', a.id)).catch(() => {});
    achQ.push(a);
    clearTimeout(achT);
    achT = setTimeout(() => {
      const list = achQ; achQ = [];
      if (document.querySelector('.ach-it')) return;
      sfx.unlock();
      if (list.length === 1) toast(`Conquista nova: ${list[0].t}`, { emoji: list[0].ic, kind: 'ok', ms: 4000 });
      else toast(`${list.length} conquistas novas: ${list.map(x => x.t).slice(0, 3).join(', ')}${list.length > 3 ? '…' : ''}`, { emoji: '🏆', kind: 'ok', ms: 5000 });
    }, 300);
  });
  on('mission', m => { const d = missionDef(m.id); toast(`Meta cumprida: ${d ? d.txt(m.n) : ''} (+20 XP)`, { emoji: '🎯', kind: 'ok' }); });
  on('allmissions', () => { toast('Todas as metas de hoje foram cumpridas. Você ganhou uma proteção de sequência.', { emoji: '🛡️', kind: 'ok', ms: 4500 }); import('./online/feed.js').then(m => m.postFeed('goal')).catch(() => {}); });
  on('streak', r => {
    refreshTop();
    if (r.used) toast(`Sua proteção manteve a sequência: ${r.count} dias.`, { emoji: '🛡️' });
    else if (r.count > 1 && !([3, 7, 14, 30, 50, 100, 150, 200, 365, 500, 1000].includes(r.count) && celebrate(`${r.count} dias seguidos!`, 'Sua sequência de estudo está pegando fogo.'))) toast(`Sequência de ${r.count} dias de estudo!`, { emoji: '🔥' });
    if (!r.used) import('./online/feed.js').then(m => m.isMilestone(r.count) && m.postFeed('streak', '', r.count)).catch(() => {});
  });
  on('savefail', () => toast('Não consegui salvar no aparelho (memória cheia?). Faça um backup em Configurações.', { kind: 'bad', ms: 6000 }));
  let remindKey = '';
  on('saved', () => {
    diskSave(false); cloudSoon();
    if (cloudUser()) import('./online/feed.js').then(m => m.pushDayXP()).catch(() => {});
    if (cloudUser()) import('./online/net.js').then(m => m.syncFriends()).catch(() => {});
    const s = app.s;
    if (s.social.on && cloudUser()) import('./views/friends.js').then(m => m.publishSoon()).catch(() => {});
    const k = `${s.settings.notify}|${s.settings.remind}|${s.streak.lastDay}|${cloudUser() ? cloudUser().uid : ''}`;
    if (s.settings.notify && k !== remindKey) { remindKey = k; import('./reminder.js').then(m => m.writeReminderMeta()).catch(() => {}); }
  });
}

async function boot() {
  initState();
  applySettings();
  initTTS();
  await diskLoad();
  try { recoverSaved(); } catch (e) { report(e); }
  const pulling = cloudUser() ? cloudPull() : null;
  try { await initContent(); }
  catch (e) {
    report(e);
    document.getElementById('boot').innerHTML = '<div class="boot-logo"><img src="icons/fafa.svg" alt=""></div><p>Não foi possível carregar o conteúdo do app.<br>Verifique a conexão e tente novamente.</p><button class="btn primary" onclick="location.reload()">Tentar novamente</button>';
    return;
  }
  if (pulling) await Promise.race([pulling, new Promise(r => setTimeout(r, 4000))]);
  userItems(app.s);
  await loadAudioIndex();
  window.__fluenteBooted = true;
  window.__fluente = { app, C, go };
  bindEvents();
  startOnline();
  document.addEventListener('click', e => {
    const t = e.target;
    const svw = t.closest('[data-savew]');
    if (svw) { e.preventDefault(); if (saveWord(svw.dataset.savew, svw.dataset.pt)) { sfx.ok(); toast('Palavra salva! Ela vai aparecer nas suas revisões.', { emoji: '💾', kind: 'ok' }); } svw.outerHTML = `<span class="chip ok">${icon('check', 'sm')} Salva</span>`; return; }
    const sb = t.closest('[data-say]');
    if (sb) { e.preventDefault(); playSay(sb); return; }
    const w = t.closest('.sent .w');
    if (w && !w.closest('[data-notap]')) { showGloss(w); return; }
    if (t.closest('.stat[data-act="streak"]')) { sfx.tap(); openStreak(app.s, today()); return; }
    if (t.closest('.stat[data-act="level"]')) { sfx.tap(); openLevel(app.s, today()).then(v => { if (v === 'ach') go('#/progress/conquistas'); }); }
  });
  document.addEventListener('pointerdown', () => {
    unlockAudio();
    unlockPlayer();
    try { if (window.speechSynthesis && !window.__ttsUnlocked) { const u = new SpeechSynthesisUtterance(' '); u.volume = 0; window.speechSynthesis.speak(u); window.__ttsUnlocked = true; } } catch { /* ok */ }
  }, { once: true, capture: true });
  matchMedia('(prefers-color-scheme: light)').addEventListener?.('change', () => { if (app.s.settings.theme === 'system') { applyTheme(); refreshTop(); } });
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') { save(true); diskSave(true); if (!app.frozen) cloudPush({ keepalive: true }); }
    else {
      const before = app.today; today(); if (app.today !== before) route();
      // Voltou ao app: traz o que foi feito em outro aparelho nesse meio-tempo.
      if (cloudUser() && !app.frozen && Date.now() - lastPull > 60000) cloudPull();
      if (cloudUser()) import('./views/friends.js').then(m => m.checkInvites()).catch(() => {});
    }
  });
  window.addEventListener('pagehide', () => { save(true); diskSave(true); });
  window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); app.installPrompt = e; });
  window.addEventListener('hashchange', route);
  try { if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {}); } catch { /* ok */ }
  const b = document.getElementById('boot');
  b.classList.add('out');
  setTimeout(() => b.remove(), 350);
  await route();
  // Alguém adicionou esta conta como amiga (ou pediu amizade) enquanto o app estava fechado?
  if (cloudUser()) setTimeout(() => import('./views/friends.js').then(m => m.checkInvites()).catch(() => {}), 2500);
  loadDict().catch(() => {});
  registerSW();
  if (app.from === 'backup') toast('Seu progresso foi recuperado da cópia de segurança automática.', { emoji: '💾', ms: 5000 });
  if (app.memoryOnly) toast('Este navegador está bloqueando o armazenamento (modo anônimo?). O progresso não ficará salvo.', { kind: 'bad', ms: 8000 });
}
boot();
