// Banco em tempo real (Firebase Realtime Database) pela API REST, sem SDK.
// Leitura/gravação com o token da conta (?auth=) e "escuta ao vivo" por EventSource (put/patch).
// Usado pelo modo online: presença, fila, partidas, chat de mensagens prontas e ranking.
import { FIREBASE } from './config.js';
import { idToken, myUid, cloudUser } from './cloud.js';

export const SV = { '.sv': 'timestamp' };
export const rtEnabled = () => !!(FIREBASE.databaseURL || FIREBASE.emu) && !!FIREBASE.projectId;
export const rtReady = () => rtEnabled() && !!cloudUser();

export class RtError extends Error {
  constructor(code, status = 0) { super(code === 'OFFLINE' ? 'Sem internet.' : code === 'FORBIDDEN' ? 'Sem permissão.' : 'Falha no servidor.'); this.code = code; this.status = status; }
}

function base() {
  if (FIREBASE.emu) return `http://${FIREBASE.emu}:9000`;
  return String(FIREBASE.databaseURL).replace(/\/$/, '');
}
const ns = () => (FIREBASE.emu ? `ns=${FIREBASE.projectId}-default-rtdb&` : '');
// Parâmetros de consulta do REST: orderBy/startAt/endAt/limitToLast/equalTo/shallow (valores em JSON).
function qs(q) {
  return Object.entries(q || {}).filter(([, v]) => v !== undefined && v !== null)
    .map(([k, v]) => `${k}=${encodeURIComponent(k === 'shallow' || k.startsWith('limit') ? v : JSON.stringify(v))}`).join('&');
}
async function url(path, q) {
  const tok = await idToken();
  const extra = qs(q);
  return `${base()}/${path.replace(/^\/+/, '')}.json?${ns()}auth=${encodeURIComponent(tok)}${extra ? '&' + extra : ''}`;
}
async function call(method, path, body, q) {
  let r;
  const u = await url(path, q);
  try { r = await fetch(u, { method, cache: 'no-store', ...(body === undefined ? {} : { body: JSON.stringify(body), headers: { 'Content-Type': 'application/json' } }) }); }
  catch { throw new RtError('OFFLINE'); }
  if (r.status === 401 || r.status === 403) throw new RtError('FORBIDDEN', r.status);
  if (!r.ok) throw new RtError('SERVER', r.status);
  const txt = await r.text();
  return txt ? JSON.parse(txt) : null;
}
export const rtGet = (path, q) => call('GET', path, undefined, q);
export const rtSet = (path, val) => call('PUT', path, val);
// PATCH em '' grava vários caminhos de uma vez (tudo ou nada; as regras valem para todos).
export const rtPatch = (path, obj) => call('PATCH', path, obj);
export const rtDel = path => call('DELETE', path).catch(() => null);
export async function rtPush(path, val) { const j = await call('POST', path, val); return j && j.name; }

// ---------- relógio do servidor ----------
// Todos os aparelhos de uma partida usam a hora do servidor para começar e terminar juntos.
let offset = 0, synced = 0;
export const serverNow = () => Date.now() + offset;
export async function syncClock(force = false) {
  if (!force && synced && Date.now() - synced < 5 * 60000) return offset;
  const uid = myUid();
  if (!uid) return offset;
  const a = Date.now();
  const v = await rtSet(`clock/${uid}`, SV);
  const b = Date.now();
  if (typeof v === 'number') { offset = Math.round(v - (a + b) / 2); synced = Date.now(); }
  return offset;
}

// ---------- escuta ao vivo ----------
// Mantém uma cópia local do caminho e chama onData(cópia) a cada mudança. Reconecta sozinho
// (token novo quando expira, rede que caiu). Devolve a função que encerra a escuta.
const getAt = (o, parts) => parts.reduce((x, k) => (x && typeof x === 'object' ? x[k] : undefined), o);
function setAt(root, parts, val) {
  if (!parts.length) return val;
  const out = root && typeof root === 'object' ? { ...root } : {};
  const [k, ...rest] = parts;
  const nv = setAt(out[k], rest, val);
  if (nv === null || nv === undefined) delete out[k]; else out[k] = nv;
  return Object.keys(out).length ? out : null;
}
export function rtStream(path, onData, { q, onError } = {}) {
  let es = null, closed = false, data = null, retry = 0, timer = null;
  const open = async () => {
    if (closed) return;
    let u;
    try { u = await url(path, q); } catch (e) { onError && onError(e); return again(); }
    if (closed) return;
    es = new EventSource(u);
    const handle = (ev, patch) => {
      retry = 0;
      let msg;
      try { msg = JSON.parse(ev.data); } catch { return; }
      if (!msg) return;
      const parts = String(msg.path || '/').split('/').filter(Boolean);
      if (patch) { for (const [k, v] of Object.entries(msg.data || {})) data = setAt(data, [...parts, ...k.split('/').filter(Boolean)], v); }
      else data = setAt(data, parts, msg.data);
      try { onData(data); } catch (e) { console.error(e); }
    };
    es.addEventListener('put', e => handle(e, false));
    es.addEventListener('patch', e => handle(e, true));
    es.addEventListener('auth_revoked', () => { es.close(); open(); });
    es.addEventListener('cancel', () => { es.close(); onError && onError(new RtError('FORBIDDEN')); });
    es.onerror = () => { if (closed) return; es.close(); again(); };
  };
  const again = () => { if (closed) return; clearTimeout(timer); timer = setTimeout(open, Math.min(15000, 800 * 2 ** retry++)); };
  open();
  return () => { closed = true; clearTimeout(timer); if (es) es.close(); };
}
export { getAt };
