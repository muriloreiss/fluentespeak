// Robô do Fluente Speak (roda no GitHub Actions a cada 15 minutos, de graça).
// Entra no Google sem chave guardada (o GitHub prova quem é: "Workload Identity Federation") e faz 3 coisas:
//  1. lembrete diário: avisa quem passou do horário escolhido sem estudar (push/{uid}, campo rem);
//  2. avisos de amigos: entrega os avisos de alerts/ (pedido, desafio, ranking...) para quem quer (campo fr);
//  3. ligas semanais: monta os grupos da semana e, quando a semana vira, sobe e desce as pessoas (league/).
// As chaves VAPID dos avisos são criadas na primeira execução e ficam no Firestore:
// config/vapid (privada, inacessível ao app) e config/vapidpub (pública, lida pelo app).
//   node send.mjs [--dry | --test]     (GOOGLE_TOKEN = token de acesso do Google)
import fs from 'node:fs';
import webpush from 'web-push';
import { rollover, assign, weekId, zones, xpIn } from './league.mjs';
import { reminderText, ALERT_TEXT, alertUrl, weeklyText, dangerZone, leagueText } from './messages.mjs';
import { safeName } from '../../js/core/names.js';

const PROJECT = 'fluente-2027';
const APP = 'https://muriloreiss.github.io/fluentespeak/';
const LATE_MAX = 180; // não avisa se o robô atrasou mais de 3 horas
const ALERT_MAX_AGE = 2 * 86400000; // aviso de amigo com mais de 2 dias perde o sentido
const DRY = process.argv.includes('--dry'), TEST = process.argv.includes('--test');
const TOKEN = process.env.GOOGLE_TOKEN;
if (!TOKEN) { console.error('GOOGLE_TOKEN ausente.'); process.exit(1); }
const DOCS = `https://firestore.googleapis.com/v1/projects/${PROJECT}/databases/(default)/documents`;
const H = { Authorization: 'Bearer ' + TOKEN, 'Content-Type': 'application/json' };
const val = v => (!v ? null : 'integerValue' in v ? +v.integerValue : 'doubleValue' in v ? v.doubleValue : 'booleanValue' in v ? v.booleanValue : v.stringValue ?? null);
const enc = v => (typeof v === 'number' ? { integerValue: String(Math.round(v)) } : typeof v === 'boolean' ? { booleanValue: v } : { stringValue: String(v ?? '') });
const fields = doc => Object.fromEntries(Object.entries(doc.fields || {}).map(([k, v]) => [k, val(v)]));

// Mesmo "dia de estudo" do app: o dia vira às 4h da manhã, no fuso da pessoa.
function local(tz, ts = Date.now()) {
  const parts = t => Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(new Date(t)).map(p => [p.type, p.value]));
  const n = parts(ts), d = parts(ts - 4 * 3600000);
  return { minutes: +n.hour * 60 + +n.minute, day: Math.floor(Date.UTC(+d.year, +d.month - 1, +d.day) / 86400000) };
}

async function listAll(col) {
  let docs = [], page = '';
  do {
    const r = await fetch(`${DOCS}/${col}?pageSize=300${page ? '&pageToken=' + page : ''}`, { headers: H });
    const j = await r.json();
    if (!r.ok) throw new Error(`Firestore ${col}: ` + JSON.stringify(j).slice(0, 200));
    docs = docs.concat(j.documents || []);
    page = j.nextPageToken || '';
  } while (page);
  return docs;
}
const idOf = doc => doc.name.split('/').pop();
const del = path => (DRY ? Promise.resolve() : fetch(`${DOCS}/${path}`, { method: 'DELETE', headers: H }));
const put = (path, data) => (DRY ? Promise.resolve({ ok: true }) : fetch(`${DOCS}/${path}`, { method: 'PATCH', headers: H, body: JSON.stringify({ fields: Object.fromEntries(Object.entries(data).map(([k, v]) => [k, enc(v)])) }) }));

async function vapidKeys() {
  const r = await fetch(`${DOCS}/config/vapid`, { headers: H });
  if (r.ok) { const f = (await r.json()).fields; return { pub: f.pub.stringValue, priv: f.priv.stringValue }; }
  if (r.status !== 404) throw new Error('Firestore config: ' + r.status);
  const k = webpush.generateVAPIDKeys();
  const create = (path, f) => fetch(`${DOCS}/${path}?currentDocument.exists=false`, { method: 'PATCH', headers: H, body: JSON.stringify({ fields: f }) });
  const a = await create('config/vapid', { pub: { stringValue: k.publicKey }, priv: { stringValue: k.privateKey } });
  if (!a.ok) return vapidKeys(); // outra execução criou ao mesmo tempo
  await create('config/vapidpub', { key: { stringValue: k.publicKey } });
  console.log('chaves de aviso criadas');
  return { pub: k.publicKey, priv: k.privateKey };
}

// Envia para todos os aparelhos de uma inscrição; devolve as inscrições mortas (para apagar).
async function sendAll(uid, f, payload) {
  let sent = 0;
  const dead = [];
  for (const k of Object.keys(f).filter(x => x.startsWith('s_'))) {
    let sub;
    try { sub = JSON.parse(f[k]); } catch { dead.push(k); continue; }
    if (DRY) { console.log('enviaria para', uid.slice(0, 6), k, payload.slice(0, 80)); continue; }
    try { await webpush.sendNotification({ endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } }, payload, { TTL: 4 * 3600, urgency: 'high' }); sent++; }
    catch (e) { if (e.statusCode === 404 || e.statusCode === 410) dead.push(k); else console.log('falha', uid.slice(0, 6), e.statusCode || e.message); }
  }
  return { sent, dead };
}
const hasSubs = f => Object.keys(f).some(k => k.startsWith('s_'));
async function dropDead(uid, f, dead) {
  if (!dead.length) return;
  if (!DRY) await fetch(`${DOCS}/push/${uid}?${dead.map(k => 'updateMask.fieldPaths=' + k).join('&')}`, { method: 'PATCH', headers: H, body: JSON.stringify({ fields: {} }) });
  for (const k of dead) delete f[k];
}

// 1) Lembrete diário
async function reminders(push) {
  let sent = 0, skipped = 0;
  for (const [uid, f] of Object.entries(push)) {
    if (!hasSubs(f) || (f.rem === false && !TEST)) { skipped++; continue; }
    let tz = f.tz || 'America/Sao_Paulo';
    try { new Intl.DateTimeFormat('en', { timeZone: tz }); } catch { tz = 'America/Sao_Paulo'; }
    const L = local(tz), at = (f.h ?? 19) * 60 + (f.m ?? 0);
    const lastDay = f.lastDay || 0, streak = f.streak || 0;
    const due = TEST || (lastDay !== L.day && f.sent !== L.day && L.minutes >= at && L.minutes - at <= LATE_MAX);
    if (!due) { skipped++; continue; }
    const payload = JSON.stringify(TEST
      ? { title: 'Fluente Speak', body: 'Teste do lembrete: os avisos no horário estão funcionando!', url: APP }
      : { ...reminderText(f, L.day), url: APP });
    const r = await sendAll(uid, f, payload);
    sent += r.sent;
    await dropDead(uid, f, r.dead);
    if (!DRY && !TEST) await fetch(`${DOCS}/push/${uid}?updateMask.fieldPaths=sent`, { method: 'PATCH', headers: H, body: JSON.stringify({ fields: { sent: { integerValue: String(L.day) } } }) });
  }
  console.log(`lembretes enviados: ${sent} · fora do horário: ${skipped}`);
}

// Vários documentos de uma vez (até 100 por pedido): { id: campos }.
async function getMany(col, ids) {
  const out = {};
  for (let i = 0; i < ids.length; i += 100) {
    const r = await fetch(`${DOCS}:batchGet`, { method: 'POST', headers: H, body: JSON.stringify({ documents: ids.slice(i, i + 100).map(u => `projects/${PROJECT}/databases/(default)/documents/${col}/${u}`) }) });
    const j = await r.json().catch(() => []);
    for (const x of Array.isArray(j) ? j : []) if (x.found) out[idOf(x.found)] = fields(x.found);
  }
  return out;
}

// 2) Avisos de amigos (textos em messages.mjs). Roda em toda execução e lê só as inscrições de quem
// tem aviso para receber (barato). push = inscrições já lidas nesta execução (se houver).
async function alerts(push = null) {
  const docs = await listAll('alerts');
  if (!docs.length) return 0;
  const list = docs.map(d => ({ id: idOf(d), ...fields(d) }));
  const froms = [...new Set(list.map(a => a.from).filter(Boolean))];
  const tos = [...new Set(list.map(a => a.to).filter(Boolean))];
  const [profs, subs] = await Promise.all([getMany('profiles', froms), push ? Promise.resolve(push) : getMany('push', tos)]);
  // Primeiro nome de quem mandou; nome ofensivo (ou vazio) vira "Um amigo".
  const names = Object.fromEntries(Object.entries(profs).map(([u, p]) => { const n = safeName(p.name, ''); return [u, n ? n.split(/\s+/)[0] : 'Um amigo']; }));
  let sent = 0;
  for (const a of list) {
    const f = subs[a.to], txt = ALERT_TEXT[a.kind], age = Math.max(0, (Date.now() - (a.at || 0)) / 60000);
    if (txt && f && f.fr !== false && hasSubs(f) && age * 60000 < ALERT_MAX_AGE) {
      const [title, body] = txt(names[a.from] || 'Um amigo', a.x, age);
      const r = await sendAll(a.to, f, JSON.stringify({ title, body, url: APP + alertUrl(a.kind, a.x, a.from, age), tag: 'amigos-' + a.kind + '-' + (a.from || '').slice(0, 6) }));
      sent += r.sent;
      await dropDead(a.to, f, r.dead);
    }
    await del(`alerts/${a.id}`);
  }
  console.log(`avisos de amigos: ${list.length} · enviados: ${sent}`);
  return list.length;
}

// Tarefas pesadas (lembrete, ligas, domingo, novidades) leem todos os perfis: no máximo a cada ~14 min,
// mesmo que o GitHub rode o robô mais vezes (o limite grátis do banco é de 50 mil leituras por dia).
const HEAVY_EVERY = 14 * 60000;
async function heavyDue() {
  const r = await fetch(`${DOCS}/config/robot`, { headers: H });
  const at = r.ok ? +(((await r.json()).fields || {}).at || {}).integerValue || 0 : 0;
  if (Date.now() - at < HEAVY_EVERY) { console.log(`tarefas pesadas: última há ${Math.round((Date.now() - at) / 60000)} min, pula`); return false; }
  if (!DRY) await fetch(`${DOCS}/config/robot?updateMask.fieldPaths=at`, { method: 'PATCH', headers: H, body: JSON.stringify({ fields: { at: { integerValue: String(Date.now()) } } }) });
  return true;
}

// 3) Ligas semanais
async function leagues() {
  const cur = weekId(local('America/Sao_Paulo').day);
  const [pd, ld] = await Promise.all([listAll('profiles'), listAll('league')]);
  const profiles = {}, league = {};
  for (const d of pd) profiles[idOf(d)] = fields(d);
  for (const d of ld) league[idOf(d)] = fields(d);
  const closed = rollover(league, profiles, cur);
  Object.assign(league, closed);
  const placed = assign(league, profiles, cur);
  const changes = { ...closed, ...placed };
  for (const [u, L] of Object.entries(changes)) {
    const doc = { tier: L.tier || 0, grp: L.grp || '', week: L.week || '' };
    for (const k of ['lastWeek', 'lastPos', 'lastN', 'lastMove', 'lastTier']) if (L[k] !== undefined && L[k] !== null) doc[k] = L[k];
    const r = await put(`league/${u}`, doc);
    if (!r.ok) console.log('falha na liga', u.slice(0, 6), r.status);
  }
  console.log(`ligas: semana ${cur} · fechados ${Object.keys(closed).length} · colocados ${Object.keys(placed).length}`);
}

// 4) Domingo: aviso de zona de queda na liga (à tarde) e resumo da semana (à noite), uma vez por semana.
async function sunday(push) {
  // Fora do domingo à tarde/noite de todo mundo: nem lê os perfis.
  const tzOf = f => { try { new Intl.DateTimeFormat('en', { timeZone: f.tz }); return f.tz; } catch { return 'America/Sao_Paulo'; } };
  if (!Object.values(push).some(f => { if (!hasSubs(f)) return false; const L = local(tzOf(f)); return new Date(L.day * 86400000).getUTCDay() === 0 && L.minutes >= 14 * 60 && L.minutes < 22 * 60; })) { console.log('domingo: fora do horário'); return; }
  const cur = weekId(local('America/Sao_Paulo').day);
  const [pd, ld] = await Promise.all([listAll('profiles'), listAll('league')]);
  const profiles = {}, league = {};
  for (const d of pd) profiles[idOf(d)] = fields(d);
  for (const d of ld) league[idOf(d)] = fields(d);
  const danger = dangerZone(league, u => xpIn(profiles[u], cur), cur, zones);
  let sent = 0;
  for (const [uid, f] of Object.entries(push)) {
    if (!hasSubs(f)) continue;
    let tz = f.tz || 'America/Sao_Paulo';
    try { new Intl.DateTimeFormat('en', { timeZone: tz }); } catch { tz = 'America/Sao_Paulo'; }
    const L = local(tz);
    if (new Date(L.day * 86400000).getUTCDay() !== 0) continue;
    const wk = weekId(L.day), mark = {};
    let payload = null;
    if (danger[uid] && f.fr !== false && f.lw !== wk && L.minutes >= 14 * 60 && L.minutes < 20 * 60) { payload = leagueText(danger[uid]); mark.lw = wk; }
    else if (f.rem !== false && f.ws !== wk && L.minutes >= 19 * 60 && L.minutes < 22 * 60) { payload = weeklyText(f, profiles[uid], wk); mark.ws = wk; }
    if (!payload) continue;
    const r = await sendAll(uid, f, JSON.stringify({ ...payload, url: APP, tag: 'semana' }));
    sent += r.sent;
    await dropDead(uid, f, r.dead);
    if (!DRY) await fetch(`${DOCS}/push/${uid}?${Object.keys(mark).map(k => 'updateMask.fieldPaths=' + k).join('&')}`, { method: 'PATCH', headers: H, body: JSON.stringify({ fields: Object.fromEntries(Object.entries(mark).map(([k, v]) => [k, enc(v)])) }) });
  }
  console.log(`domingo: avisos enviados ${sent}`);
}

// 5) App atualizado: quando novidades.json muda de versão, avisa no celular (uma vez por pessoa,
// só de dia no fuso dela, e só para quem não desligou todos os avisos).
async function news(push) {
  let n = null;
  try { n = JSON.parse(fs.readFileSync(new URL('../../novidades.json', import.meta.url), 'utf8')); } catch { n = null; }
  if (!n || !n.v || !n.title) { console.log('novidades: nenhuma'); return; }
  let sent = 0, waiting = 0;
  for (const [uid, f] of Object.entries(push)) {
    if (!hasSubs(f) || f.nv === n.v || (f.rem === false && f.fr === false)) continue;
    let tz = f.tz || 'America/Sao_Paulo';
    try { new Intl.DateTimeFormat('en', { timeZone: tz }); } catch { tz = 'America/Sao_Paulo'; }
    const L = local(tz);
    if (L.minutes < 9 * 60 || L.minutes >= 21 * 60) { waiting++; continue; }
    const r = await sendAll(uid, f, JSON.stringify({ title: n.title, body: n.body || '', url: APP, tag: 'novidades' }));
    sent += r.sent;
    await dropDead(uid, f, r.dead);
    if (!DRY) await fetch(`${DOCS}/push/${uid}?updateMask.fieldPaths=nv`, { method: 'PATCH', headers: H, body: JSON.stringify({ fields: { nv: { stringValue: n.v } } }) });
  }
  console.log(`novidades ${n.v}: enviadas ${sent} · esperando o dia ${waiting}`);
}

async function main() {
  const V = await vapidKeys();
  webpush.setVapidDetails(APP, V.pub, V.priv);
  let failed = false;
  const run = async (name, fn) => { try { return await fn(); } catch (e) { failed = true; console.error(`erro em ${name}:`, e.message || e); return 0; } };
  const loadPush = async () => { const push = {}; for (const d of await listAll('push')) push[idOf(d)] = fields(d); return push; };
  if (TEST) { const push = await loadPush(); await run('lembrete', () => reminders(push)); if (failed) process.exit(1); return; }
  // Avisos de amigos primeiro (mensagem e convite para jogar não podem esperar).
  let n = await run('avisos', () => alerts());
  if (await run('pesadas', heavyDue)) {
    const push = await loadPush();
    for (const [name, fn] of [['lembrete', () => reminders(push)], ['ligas', () => leagues()], ['domingo', () => sunday(push)], ['novidades', () => news(push)]]) await run(name, fn);
  }
  // Conversa acontecendo agora: confere de novo por uns 2 minutos (só quando houve aviso nesta execução).
  for (let k = 0; n && k < 4 && !DRY; k++) {
    await new Promise(r => setTimeout(r, 30000));
    n = await run('avisos', () => alerts()) || (k < 2 ? 1 : 0);
  }
  if (failed) process.exit(1);
}
main().catch(e => { console.error(e.message || e); process.exit(1); });
