// Modo online: presença, ranking, fila ranqueada (solo e dupla), dupla com amigo, convites,
// partidas (no servidor ou locais contra robôs) e chat de mensagens prontas.
import { app, emit } from '../state.js';
import { myUid } from '../cloud.js';
import { rtGet, rtSet, rtPatch, rtDel, rtPush, rtStream, SV, serverNow, syncClock, rtReady } from '../rt.js';
import { C, currentLevel, loadModule, glossFocus } from '../content.js';
import { LEVELS } from '../core/stats.js';
import { GAMES } from '../games/list.js';
import * as L from './logic.js';
import * as R from './rank.js';
import { sendAlert } from '../alerts.js';
import { render as renderMsg } from './phrases.js';
import { safeName } from '../core/names.js';

export const online = () => rtReady();
const me = () => myUid();
export const MODES = GAMES.filter(g => !g.mic).map(g => g.id);
export const gameName = id => (GAMES.find(g => g.id === id) || {}).t || id;
export const myName = () => safeName(app.s && app.s.profile.name, 'Estudante').split(/\s+/)[0].slice(0, 20) || 'Estudante';
// Nomes dos jogadores de uma partida (quem usa um app antigo pode ter um nome ofensivo).
const cleanPl = d => { if (d && d.pl) for (const p of Object.values(d.pl)) if (p && typeof p.n === 'string') p.n = safeName(p.n); return d; };
export const myLv = () => Math.max(0, LEVELS.indexOf(currentLevel(app.s)));
const uid36 = p => p + serverNow().toString(36) + Math.random().toString(36).slice(2, 7);
export const BOT_NAMES = ['Robô Byte', 'Robô Pixel', 'Robô Chip', 'Robô Bit'];

// ---------- amigos no servidor ----------
// A lista de amigos vai para o banco (só o dono grava): as regras usam para liberar presença,
// novidades, conversa, avisos e desafios SÓ entre amigos.
let friendsKey = null;
export async function syncFriends(force = false) {
  if (!online()) return;
  const ids = [...new Set(((app.s.social && app.s.social.friends) || []).filter(u => typeof u === 'string' && /^[A-Za-z0-9_-]{1,128}$/.test(u) && u !== me()))].sort();
  const key = ids.join(',');
  if (!force && key === friendsKey) return;
  friendsKey = key;
  try { await rtSet(`friends/${me()}`, ids.length ? Object.fromEntries(ids.map(u => [u, true])) : null); }
  catch { friendsKey = null; }
}

// ---------- presença ----------
let presT = null, presSt = 'idle';
export function presence(st = presSt) {
  presSt = st;
  if (!online()) return;
  const beat = () => rtSet(`presence/${me()}`, { t: SV, st: presSt }).catch(() => {});
  beat();
  clearInterval(presT);
  presT = setInterval(() => { if (document.visibilityState === 'visible') beat(); }, 60000);
}
export const ONLINE_MS = 150000;
export async function presenceOf(uids) {
  const out = {};
  if (!online()) return out;
  await Promise.all(uids.map(async u => {
    try { const p = await rtGet(`presence/${u}`); if (p) out[u] = { on: serverNow() - p.t < ONLINE_MS, st: p.st || 'idle', t: p.t }; } catch { /* sem acesso */ }
  }));
  return out;
}

// ---------- ranking ----------
export const season = () => R.seasonOf(new Date(serverNow()));
export async function rating(q, uid = me()) {
  const s = season();
  const cur = await rtGet(`ratings/${s}/${uid}/${q}`).catch(() => null);
  if (cur) return { ...cur, t: Number.isFinite(cur.t) ? cur.t : 0, fresh: false, season: s };
  const n = +s.slice(1);
  const prev = n > 1 ? await rtGet(`ratings/s${n - 1}/${uid}/${q}`).catch(() => null) : null;
  const r = R.seasonStart(prev && prev.r, uid === me() ? myLv() : 2);
  // Temporada nova: troféus e patente voltam para o zero (Bronze III). A nota escondida só se
  // aproxima do meio, para a pessoa continuar enfrentando gente do nível dela.
  return { r, rb: r, t: R.trophyStart(), n: 0, w: 0, l: 0, pend: false, fresh: true, season: s };
}
// Como a pessoa terminou a temporada passada (troféus finais), ou null se não jogou.
export async function lastSeason(q, uid = me()) {
  const n = +season().slice(1);
  if (n <= 1 || !online()) return null;
  const p = await rtGet(`ratings/s${n - 1}/${uid}/${q}`).catch(() => null);
  return p && (p.n || 0) > 0 ? { t: Number.isFinite(p.t) ? p.t : 0, w: p.w || 0, l: p.l || 0, season: `s${n - 1}` } : null;
}
export async function leaderboard(q, limit = 50) {
  const j = await rtGet(`ratings/${season()}`, { orderBy: `${q}/t`, limitToLast: limit });
  return Object.entries(j || {}).filter(([, v]) => v && v[q]).map(([uid, v]) => ({ uid, ...v[q], nm: safeName(v[q].nm), t: Number.isFinite(v[q].t) ? v[q].t : 0 }))
    .sort((a, b) => b.t - a.t || b.r - a.r);
}
function sides(m) {
  const mine = (m.tm || {})[me()] ?? 0;
  const opp = Object.keys(m.pl || {}).filter(u => (m.tm || {})[u] !== mine);
  const oppR = opp.length ? opp.reduce((a, u) => a + (m.pl[u].r || 1000), 0) / opp.length : 1000;
  const pre = m.pre || {};
  return { mine, oppR, opts: { premade: !!pre[mine], vsRandom: m.q === 'duo' && !pre[1 - mine] } };
}
// Fase 1: ao entrar numa ranqueada a derrota já fica descontada (quem abandona perde).
export async function chargeStart(m, id) {
  if (!m.rk || !online()) return null;
  const cur = await rating(m.q);
  if (cur.last === id) return cur;
  const { oppR, opts } = sides(m);
  const d = R.delta(cur.r, oppR, 0, cur.n, opts);
  const td = R.trophyDelta(cur.t, cur.r, oppR, 0, opts);
  const doc = { r: cur.r + d, rb: cur.r, t: cur.t + td, tb: cur.t, n: cur.n + 1, w: cur.w || 0, l: (cur.l || 0) + 1, last: id, pend: true, nm: myName(), best: Math.max(cur.best || 0, cur.r) };
  await rtSet(`ratings/${season()}/${me()}/${m.q}`, doc);
  return doc;
}
// Fase 2: resultado (s = 1 vitória, 0 derrota, 0.5 empate). Devolve { before, after, d }.
export async function settle(m, id, s) {
  if (!m.rk || !online()) return null;
  const path = `ratings/${season()}/${me()}/${m.q}`;
  let cur = null;
  for (let i = 0; i < 6; i++) {
    cur = await rtGet(path).catch(() => null);
    if (cur && cur.last === id) break;
    await new Promise(r => setTimeout(r, 1000));
  }
  if (!cur || cur.last !== id) return null;
  const { oppR, opts } = sides(m);
  const d = R.delta(cur.rb, oppR, s, cur.n - 1, opts);
  // O que aparece para a pessoa são os troféus (before/after/d); a nota escondida fica em r.
  const tb = Number.isFinite(cur.tb) ? cur.tb : 0;
  const td = R.trophyDelta(tb, cur.rb, oppR, s, opts);
  const res = { before: tb, after: tb + td, d: td, n: cur.n };
  if (!cur.pend) { const t = Number.isFinite(cur.t) ? cur.t : tb; return { ...res, after: t, d: t - tb }; }
  const doc = { ...cur, r: cur.rb + d, t: tb + td, tb, pend: false, w: (cur.w || 0) + (s === 1 ? 1 : 0), l: Math.max(0, (cur.l || 0) - 1 + (s === 0 ? 1 : 0)), best: Math.max(cur.best || 0, cur.rb + d) };
  // Partida começada numa versão antiga do app (sem troféus): fecha só a nota.
  if (!Number.isFinite(cur.tb)) { delete doc.t; delete doc.tb; res.after = res.before; res.d = 0; }
  for (let i = 0; i < 8; i++) {
    const wait = (m.t0 || 0) + 31000 - serverNow();
    if (wait > 0) await new Promise(r => setTimeout(r, wait));
    try { await rtSet(path, doc); return res; } catch (e) { if (e.code !== 'FORBIDDEN') throw e; await new Promise(r => setTimeout(r, 2000)); }
  }
  return res;
}

// ---------- fila ----------
// q = 'solo' | 'duo'. partner: { uid, name } quando é dupla formada (só quem lidera chama).
// on: { tick({ wait, range, others }), match(id), error(e) }. Devolve { cancel() }.
export function queue(q, { partner = null } = {}, on = {}) {
  const key = me();
  let stop = false, close = null, keep = null, ticker = null, last = null, busy = false;
  const finish = () => { stop = true; clearInterval(keep); clearInterval(ticker); if (close) close(); };
  const evaluate = async () => {
    if (stop || !last) return;
    const mine = last[key];
    if (!mine) return;
    if (mine.m) { finish(); rtDel(`queue/${q}/${key}`); return on.match && on.match(mine.m); }
    const now = serverNow();
    on.tick && on.tick({ wait: now - (mine.t0 || now), range: L.range(now - (mine.t0 || now)), others: Object.keys(last).filter(k => k !== key && !last[k].m).length });
    if (busy) return;
    const pick = q === 'solo' ? (k => (k ? { other: [k], random: false } : null))(L.pickSolo(key, last, now)) : L.pickDuo(key, last, now);
    if (!pick) return;
    busy = true;
    try { await createRanked(q, key, pick, last); } catch { /* outro aparelho pareou antes: segue esperando */ }
    busy = false;
  };
  (async () => {
    await syncClock(true);
    const rt = await rating(q);
    let r = rt.r;
    let tr = rt.t || 0;
    if (partner) { const pr = await rating(q, partner.uid).catch(() => null); if (pr) { r = Math.round((r + pr.r) / 2); tr = Math.round((tr + (pr.t || 0)) / 2); } }
    if (stop) return;
    const entry = { u: partner ? [key, partner.uid] : [key], r, tr, lv: myLv(), t: SV, t0: SV, n: myName(), pre: !!partner, ...(partner ? { n2: String(partner.name || 'Dupla').slice(0, 40) } : {}) };
    await rtSet(`queue/${q}/${key}`, entry);
    presence('queue');
    keep = setInterval(() => rtPatch(`queue/${q}/${key}`, { t: SV }).catch(() => {}), 15000);
    ticker = setInterval(evaluate, 2500);
    close = rtStream(`queue/${q}`, data => { last = data || {}; evaluate(); }, { onError: e => on.error && on.error(e) });
  })().catch(e => { finish(); on.error && on.error(e); });
  return {
    async cancel() { finish(); presence('idle'); await rtDel(`queue/${q}/${key}`); }
  };
}
async function createRanked(q, key, pick, data) {
  const seed = L.newSeed(), id = uid36('m');
  const mineE = data[key];
  const pl = {}, tm = {};
  const add = (e, team) => e.u.forEach((u, i) => { pl[u] = { n: String((i ? e.n2 : e.n) || 'Jogador').slice(0, 40), r: e.r, ...(Number.isFinite(e.tr) ? { tr: e.tr } : {}), lv: e.lv || 0 }; tm[u] = team; });
  add(mineE, 0);
  pick.other.forEach(k => add(data[k], 1));
  const lvs = Object.values(pl).map(p => p.lv || 0);
  const m = { q, rk: true, seed, t0: SV, lv: Math.round(lvs.reduce((a, b) => a + b, 0) / lvs.length), host: key, opts: L.seededShuffle(MODES, seed).slice(0, 4), tm, pl, pre: [!!mineE.pre, q === 'duo' && !pick.random] };
  const patch = { [`matches/${id}`]: m, [`queue/${q}/${key}/m`]: id };
  for (const k of pick.other) patch[`queue/${q}/${k}/m`] = id;
  await rtPatch('', patch);
}
// Quem está na dupla (sem liderar) só espera a partida que o líder encontrar.
export function followLeader(leader, onMatch) {
  return rtStream(`queue/duo/${leader}`, e => { if (e && e.m) onMatch(e.m); });
}

// ---------- dupla com amigo ----------
export async function partyCreate(friend) {
  await rtSet(`parties/${me()}`, { u: { [me()]: true, [friend.uid]: false }, n: { [me()]: myName(), [friend.uid]: String(friend.name || 'Amigo').slice(0, 40) }, t: SV });
  await notify(friend.uid, { k: 'duo', m: me() }).catch(() => {});
  sendAlert(friend.uid, 'inv', `d:${me()}`);
}
export const partyWatch = (leader, cb) => rtStream(`parties/${leader}`, p => { if (p && p.n) for (const k of Object.keys(p.n)) p.n[k] = safeName(p.n[k], 'Seu amigo'); cb(p); });
export const partyAccept = leader => rtSet(`parties/${leader}/u/${me()}`, true);
export const partyLeave = leader => (leader === me() ? rtDel(`parties/${me()}`) : rtSet(`parties/${leader}/u/${me()}`, false).catch(() => {}));

// ---------- convites (amistoso com amigos, amigos x robôs) ----------
// friends: [{ uid, name }]. Times: 1 amigo = 1 contra 1; vários = times alternados; bots = todos contra 2 robôs.
export async function invite(friends, { bots = false, game = '', d = 'm' } = {}) {
  await syncClock(true);
  const seed = L.newSeed(), id = uid36('c');
  const tm = { [me()]: 0 }, inv = {};
  friends.forEach((f, i) => { inv[f.uid] = true; tm[f.uid] = bots ? 0 : friends.length === 1 ? 1 : (i + 1) % 2; });
  let opts = L.seededShuffle(MODES, seed).slice(0, 4);
  if (game && MODES.includes(game)) opts = [game, ...opts.filter(g => g !== game)].slice(0, 4);
  const m = { q: bots ? 'bots2' : 'casual', rk: false, seed, t0: SV, lv: myLv(), host: me(), opts, inv, tm, pl: { [me()]: { n: myName(), lv: myLv() } } };
  if (bots) { const lv = L.botLevel(d); m.bots = { b1: { n: BOT_NAMES[0], tm: 1, k: 1, d: lv }, b2: { n: BOT_NAMES[1], tm: 1, k: 2, d: lv } }; }
  await rtSet(`matches/${id}`, m);
  await Promise.all(friends.map(f => notify(f.uid, { k: 'inv', m: id, a: bots ? 'bots2' : 'casual' }).catch(() => {})));
  friends.forEach(f => sendAlert(f.uid, 'inv', `m:${id}`));
  return id;
}
export async function acceptInvite(id) {
  const pl = await rtGet(`matches/${id}/pl/${me()}`).catch(() => null);
  if (!pl) await rtSet(`matches/${id}/pl/${me()}`, { n: myName(), lv: myLv() });
  return id;
}
export const startInvite = id => rtSet(`matches/${id}/go`, SV);

// ---------- sessão de partida ----------
// Remota (servidor, para jogar com pessoas) ou local (contra robôs, funciona até sem internet).
export class Session {
  constructor(id, local = null) {
    this.id = id; this.local = local; this.subs = new Set(); this.close = null; this.raw = local || null;
    if (!local) this.close = rtStream(`matches/${id}`, d => { this.raw = cleanPl(d); this.fire(); }, { onError: e => { this.err = e; this.fire(); } });
  }
  static bot(n = 1, d = 'm') {
    const seed = L.newSeed(), now = Date.now(), u = me() || 'eu', lv = L.botLevel(d);
    const bots = {};
    for (let k = 1; k <= n; k++) bots['b' + k] = { n: BOT_NAMES[k - 1], tm: 1, k, d: lv };
    return new Session('local-' + seed, { q: 'bot', rk: false, seed, t0: now, lv: myLv(), host: u, opts: L.seededShuffle(MODES, seed).slice(0, 4), tm: { [u]: 0 }, pl: { [u]: { n: myName(), lv: myLv() } }, bots, j: { [u]: now } });
  }
  get me() { return this.local ? this.local.host : me(); }
  now() { return this.local ? Date.now() : serverNow(); }
  get m() { return this.raw ? L.withBots(this.raw, this.now()) : null; }
  on(fn) { this.subs.add(fn); return () => this.subs.delete(fn); }
  fire() { for (const f of this.subs) try { f(this.m); } catch (e) { console.error(e); } }
  set(path, val) {
    if (this.local) {
      const parts = path.split('/'); let o = this.local;
      parts.slice(0, -1).forEach(p => { o[p] = o[p] || {}; o = o[p]; });
      const fix = v => (v && typeof v === 'object' ? (v['.sv'] ? Date.now() : Object.fromEntries(Object.entries(v).map(([k, w]) => [k, fix(w)]))) : v);
      o[parts[parts.length - 1]] = fix(val);
      this.fire(); return Promise.resolve();
    }
    return rtSet(`matches/${this.id}/${path}`, val);
  }
  join() { return this.set(`j/${this.me}`, SV); }
  vote(g) { return this.set(`v/${this.me}`, { g, t: SV }); }
  score(v) { return this.set(`s/${this.me}`, Math.max(0, Math.round(v))); }
  final(v) { return this.set(`f/${this.me}`, Math.max(0, Math.round(v))); }
  go() { return this.set('go', SV); }
  react(k, a = '') {
    const msg = { u: this.me, k, t: SV, ...(a ? { a } : {}) };
    if (this.local) { const key = 'x' + Date.now(); this.local.ch = { ...(this.local.ch || {}), [key]: { ...msg, t: Date.now() } }; this.fire(); return Promise.resolve(); }
    return rtPush(`matches/${this.id}/ch`, msg);
  }
  rematch(id) { return this.set(`re/${this.me}`, id); }
  stop() { if (this.close) this.close(); this.subs.clear(); }
}

// Frases da partida: todos usam o mesmo conteúdo (3 módulos do nível da partida, pela semente).
export async function matchItems(m) {
  const lvName = LEVELS[Math.max(0, Math.min(5, m.lv || 0))];
  let mods = C.modList.filter(x => x.level === lvName);
  if (mods.length < 3) mods = C.modList.slice(0, 6);
  mods = L.seededShuffle(mods, m.seed).slice(0, 3);
  await Promise.all(mods.map(x => loadModule(x.id)));
  const seen = new Set(), items = [];
  for (const x of mods) for (const l of x.lessons) for (const it of (C.lessons[l.id] && C.lessons[l.id].items) || []) {
    const k = String(it.en || '').toLowerCase();
    if (!it.en || !it.pt || seen.has(k)) continue;
    seen.add(k); glossFocus(it); items.push(it);
  }
  return items;
}

// ---------- caixa de avisos (convites e mensagens chegando) ----------
export const notify = (to, x) => rtSet(`inbox/${to}/${me()}`, { ...x, t: SV });
let inboxClose = null;
export function startInbox() {
  if (inboxClose || !online()) return;
  inboxClose = rtStream(`inbox/${me()}`, data => { app.inbox = data || {}; emit('inbox', app.inbox); });
}
export function stopInbox() { if (inboxClose) inboxClose(); inboxClose = null; app.inbox = {}; }
export const clearInbox = from => rtDel(`inbox/${me()}/${from}`);

// ---------- chat de mensagens prontas ----------
export const chatId = (a, b) => [a, b].sort().join('_');
export function watchChat(friend, cb) {
  return rtStream(`chats/${chatId(me(), friend)}/m`, d => cb(Object.entries(d || {}).map(([id, x]) => ({ id, ...x })).sort((a, b) => (a.t || 0) - (b.t || 0))), { q: { orderBy: 't', limitToLast: 80 } });
}
export async function sendMsg(friend, k, a = '') {
  const msg = { u: me(), k, t: SV, ...(a ? { a } : {}) };
  await rtPush(`chats/${chatId(me(), friend)}/m`, msg);
  notify(friend, { k, ...(a ? { a } : {}) }).catch(() => {});
  if (k === 'chal') sendAlert(friend, 'chal', '');
  else if (k === 'chalr') sendAlert(friend, 'chalr', '');
  else { const r = renderMsg(k, a, gameName); if (r) sendAlert(friend, 'msg', r.emoji ? r.en : `${r.en} (${r.pt})`); }
}
export const markRead = friend => rtSet(`chats/${chatId(me(), friend)}/r/${me()}`, SV).catch(() => {});
