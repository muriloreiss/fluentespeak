// Conta e sincronização na nuvem (Firebase Auth + Firestore pela API REST, sem SDK).
// Login por e-mail e senha; o e-mail de "esqueci minha senha" é enviado pelo próprio Firebase.
import { FIREBASE } from './config.js';
import { safeName } from './core/names.js';

const KEY = 'fluente2027.auth';
// FIREBASE.emu = '127.0.0.1' usa o simulador local do Firebase (testes automáticos com vários jogadores).
const EMU = FIREBASE.emu ? `http://${FIREBASE.emu}` : '';
const AUTH = EMU ? `${EMU}:9099/identitytoolkit.googleapis.com/v1/accounts:` : 'https://identitytoolkit.googleapis.com/v1/accounts:';
const TOKEN = EMU ? `${EMU}:9099/securetoken.googleapis.com/v1/token` : 'https://securetoken.googleapis.com/v1/token';
const FS = EMU ? `${EMU}:8080/v1` : 'https://firestore.googleapis.com/v1';

export const cloudEnabled = () => !!(FIREBASE.apiKey && FIREBASE.projectId);

let session = null;
// Versão (updateTime) do progresso na nuvem que este aparelho já juntou. Cada envio só grava se a nuvem
// ainda estiver nessa versão; se outro aparelho salvou antes, o app junta as duas cópias e envia de novo.
let docTime = null;
try { session = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch { session = null; }
function keep(s) {
  if (!s || !session || s.uid !== session.uid) docTime = null;
  session = s;
  try { if (s) localStorage.setItem(KEY, JSON.stringify(s)); else localStorage.removeItem(KEY); } catch { /* ok */ }
}
export const cloudUser = () => (cloudEnabled() && session && session.uid ? { uid: session.uid, email: session.email } : null);

const MSG = {
  EMAIL_EXISTS: 'Já existe uma conta com este e-mail. Toque em "Entrar".',
  EMAIL_NOT_FOUND: 'Não existe cadastro com este e-mail. Crie sua conta abaixo.',
  INVALID_PASSWORD: 'Senha incorreta. Tente de novo ou toque em "Esqueci minha senha".',
  INVALID_LOGIN_CREDENTIALS: 'E-mail ou senha incorretos. Se ainda não tem cadastro, toque em "Criar conta".',
  INVALID_EMAIL: 'Este e-mail não é válido.',
  MISSING_PASSWORD: 'Digite a senha.',
  MISSING_EMAIL: 'Digite o e-mail.',
  WEAK_PASSWORD: 'A senha precisa ter pelo menos 6 caracteres.',
  TOO_MANY_ATTEMPTS_TRY_LATER: 'Muitas tentativas. Espere alguns minutos e tente de novo.',
  USER_DISABLED: 'Esta conta foi desativada.',
  OPERATION_NOT_ALLOWED: 'O login por e-mail ainda não foi ativado no Firebase.',
  TOKEN_EXPIRED: 'Sua sessão expirou. Entre de novo.',
  USER_NOT_FOUND: 'Sua sessão expirou. Entre de novo.',
  INVALID_REFRESH_TOKEN: 'Sua sessão expirou. Entre de novo.'
};
export class CloudError extends Error {
  constructor(code, offline = false) {
    const c = String(code || '').split(/[ :]/)[0];
    super(offline ? 'Sem internet. Conecte-se e tente de novo.' : MSG[c] || 'Não foi possível falar com o servidor. Tente de novo.');
    this.code = c; this.offline = offline;
  }
}
async function call(url, opts) {
  let r;
  try { r = await fetch(url, opts); } catch { throw new CloudError('NETWORK', true); }
  let j = null;
  try { j = await r.json(); } catch { /* sem corpo */ }
  if (!r.ok) { const e = new CloudError(j && j.error && (j.error.message || j.error.status)); e.status = r.status; e.fsStatus = j && j.error && j.error.status; throw e; }
  return j || {};
}
const post = (path, body) => call(`${AUTH}${path}?key=${FIREBASE.apiKey}`, {
  method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Firebase-Locale': 'pt-BR' }, body: JSON.stringify(body)
});
function start(j) {
  keep({ uid: j.localId, email: j.email, idToken: j.idToken, refreshToken: j.refreshToken, exp: Date.now() + (+j.expiresIn || 3600) * 1000 });
  return cloudUser();
}

export async function signUp(email, password) {
  const u = start(await post('signUp', { email: email.trim(), password, returnSecureToken: true }));
  docTime = 'none'; // conta nova: ainda não há progresso na nuvem
  return u;
}
export async function signIn(email, password) {
  return start(await post('signInWithPassword', { email: email.trim(), password, returnSecureToken: true }));
}
export async function sendReset(email) {
  await post('sendOobCode', { requestType: 'PASSWORD_RESET', email: email.trim() });
}
export function signOut() { keep(null); }
// Exclui a conta de vez: confirma a senha, apaga os dados na nuvem e depois o cadastro.
export async function deleteAccount(password) {
  const u = cloudUser();
  if (!u) throw new CloudError('TOKEN_EXPIRED');
  const j = await post('signInWithPassword', { email: u.email, password, returnSecureToken: true });
  start(j);
  for (const p of [`profiles/${u.uid}`, `people/${u.uid}`, `push/${u.uid}`, `users/${u.uid}`]) { try { await fsDelete(p); } catch { /* já não existe */ } }
  await post('delete', { idToken: j.idToken });
  keep(null);
}

export async function idToken() {
  if (!session) throw new CloudError('TOKEN_EXPIRED');
  if (session.exp - 60000 > Date.now()) return session.idToken;
  try {
    const j = await call(`${TOKEN}?key=${FIREBASE.apiKey}`, {
      method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: `grant_type=refresh_token&refresh_token=${encodeURIComponent(session.refreshToken)}`
    });
    keep({ ...session, idToken: j.id_token, refreshToken: j.refresh_token, exp: Date.now() + (+j.expires_in || 3600) * 1000 });
    return session.idToken;
  } catch (e) {
    if (!e.offline && e.status >= 400 && e.status < 500) { keep(null); throw new CloudError('TOKEN_EXPIRED'); }
    throw e;
  }
}
const docUrl = () => `${FS}/projects/${FIREBASE.projectId}/databases/(default)/documents/users/${session.uid}`;
const DOCS = () => `${FS}/projects/${FIREBASE.projectId}/databases/(default)/documents`;

// ---------- documentos públicos (amigos e ranking) ----------
const enc = v => (Array.isArray(v) ? { arrayValue: { values: v.map(enc) } } : typeof v === 'number' ? (Number.isInteger(v) ? { integerValue: String(v) } : { doubleValue: v }) : typeof v === 'boolean' ? { booleanValue: v } : { stringValue: String(v ?? '') });
const decV = v => (!v || typeof v !== 'object' ? null : 'integerValue' in v ? +v.integerValue : 'doubleValue' in v ? v.doubleValue : 'booleanValue' in v ? v.booleanValue : 'arrayValue' in v ? ((v.arrayValue && v.arrayValue.values) || []).map(decV) : v.stringValue ?? null);
const dec = f => { const o = {}; for (const [k, v] of Object.entries(f || {})) o[k] = decV(v); return o; };
async function fsCall(url, opts = {}) {
  const tok = await idToken();
  let r;
  try { r = await fetch(url, { ...opts, headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + tok, ...(opts.headers || {}) } }); }
  catch { throw new CloudError('NETWORK', true); }
  if (r.status === 404) return null;
  const j = await r.json().catch(() => ({}));
  if (!r.ok) { const e = new CloudError(r.status === 403 ? 'FORBIDDEN' : 'SERVER'); e.status = r.status; throw e; }
  return j;
}
export const myUid = () => (session ? session.uid : null);
// true quando este aparelho já leu a versão atual do progresso na nuvem.
export const knowsCloud = () => docTime !== null;
// Perfis públicos de outras pessoas: nome com xingamento aparece como "Estudante".
const cleanDoc = (path, d) => { if (d && typeof d.name === 'string' && /^(profiles|people)\//.test(path)) d.name = safeName(d.name, 'Estudante'); return d; };
export async function fsGet(path) { const j = await fsCall(`${DOCS()}/${path}`); return j ? cleanDoc(path, dec(j.fields)) : null; }
export async function fsSet(path, data) { await fsCall(`${DOCS()}/${path}`, { method: 'PATCH', body: JSON.stringify({ fields: Object.fromEntries(Object.entries(data).map(([k, v]) => [k, enc(v)])) }) }); }
// Cria só se ainda não existir (false = já existe).
export async function fsCreate(path, data) {
  try { await fsCall(`${DOCS()}/${path}?currentDocument.exists=false`, { method: 'PATCH', body: JSON.stringify({ fields: Object.fromEntries(Object.entries(data).map(([k, v]) => [k, enc(v)])) }) }); return true; }
  catch (e) { if (e.status === 400 || e.status === 409 || e.status === 403) return false; throw e; }
}
// Altera só os campos citados; os de `remove` são apagados do documento.
export async function fsPatch(path, data, remove = []) {
  const mask = [...Object.keys(data), ...remove].map(k => 'updateMask.fieldPaths=' + encodeURIComponent(k)).join('&');
  await fsCall(`${DOCS()}/${path}?${mask}`, { method: 'PATCH', body: JSON.stringify({ fields: Object.fromEntries(Object.entries(data).map(([k, v]) => [k, enc(v)])) }) });
}
export async function fsDelete(path) { await fsCall(`${DOCS()}/${path}`, { method: 'DELETE' }); }
export async function fsGetMany(paths) {
  if (!paths.length) return {};
  const base = `projects/${FIREBASE.projectId}/databases/(default)/documents/`;
  const j = await fsCall(`${DOCS()}:batchGet`, { method: 'POST', body: JSON.stringify({ documents: paths.map(p => base + p) }) });
  const out = {};
  for (const x of Array.isArray(j) ? j : []) if (x.found) { const p = x.found.name.slice(base.length); out[p] = cleanDoc(p, dec(x.found.fields)); }
  return out;
}

// Consulta com um filtro (op: 'EQUAL' | 'ARRAY_CONTAINS'). Resultado: [{ id, data }]
export async function fsQuery(col, field, op, value, limit = 20) {
  const j = await fsCall(`${DOCS()}:runQuery`, { method: 'POST', body: JSON.stringify({ structuredQuery: { from: [{ collectionId: col }], where: { fieldFilter: { field: { fieldPath: field }, op, value: enc(value) } }, limit } }) });
  return (Array.isArray(j) ? j : []).filter(x => x && x.document).map(x => ({ id: x.document.name.split('/').pop(), data: cleanDoc(col + '/', dec(x.document.fields)) }));
}

// Lista uma coleção inteira (página a página). Só o administrador tem permissão para listar.
export async function fsList(col, mask = []) {
  const out = [];
  let token = '';
  for (let i = 0; i < 50; i++) {
    const q = ['pageSize=300', ...mask.map(f => 'mask.fieldPaths=' + encodeURIComponent(f)), token ? 'pageToken=' + encodeURIComponent(token) : ''].filter(Boolean).join('&');
    const j = await fsCall(`${DOCS()}/${col}?${q}`);
    for (const d of (j && j.documents) || []) out.push({ id: d.name.split('/').pop(), fields: d.fields || {}, createTime: d.createTime, updateTime: d.updateTime });
    token = j && j.nextPageToken;
    if (!token) break;
  }
  return out;
}
// Esta conta é de administrador? (existe admins/<uid>; cada pessoa só consegue ler o próprio).
let adminCache = { uid: null, v: null };
export async function isAdmin() {
  const uid = myUid();
  if (!uid) return false;
  if (adminCache.uid === uid && adminCache.v !== null) return adminCache.v;
  let v = false;
  // batchGet: documento que não existe volta como "missing" (sem erro 404 no console).
  try { v = !!(await fsGetMany([`admins/${uid}`]))[`admins/${uid}`]; }
  catch (e) { if (e.offline) return false; v = false; }
  adminCache = { uid, v };
  return v;
}

// Baixa o progresso da conta (null se a conta ainda não tem nada salvo).
export async function pull() {
  const tok = await idToken();
  let r;
  try { r = await fetch(docUrl(), { headers: { Authorization: 'Bearer ' + tok }, cache: 'no-store' }); }
  catch { throw new CloudError('NETWORK', true); }
  if (r.status === 404) { docTime = 'none'; return null; }
  if (!r.ok) throw new CloudError('SERVER');
  const j = await r.json();
  docTime = j.updateTime || null;
  const txt = j.fields && j.fields.data && j.fields.data.stringValue;
  return txt ? JSON.parse(txt) : null;
}
// Envia o progresso para a conta.
export async function push(state, { keepalive = false, force = false } = {}) {
  const tok = await idToken();
  const body = JSON.stringify({ fields: {
    data: { stringValue: JSON.stringify(state) },
    updated: { integerValue: String(state.updated || Date.now()) },
    email: { stringValue: session.email || '' }
  } });
  const pre = force || !docTime ? '' : docTime === 'none' ? '?currentDocument.exists=false' : '?currentDocument.updateTime=' + encodeURIComponent(docTime);
  try {
    const j = await call(docUrl() + pre, { method: 'PATCH', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + tok }, body, keepalive: keepalive && body.length < 60000 });
    docTime = j.updateTime || null;
  } catch (e) {
    // Outro aparelho salvou depois da última leitura (ou o servidor recusou a condição): não sobrescreve.
    // O app lê de novo, junta e reenvia; se ainda assim for recusado, envia sem condição (nunca trava).
    if (pre && !e.offline && e.status >= 400 && e.status < 500 && e.status !== 401 && e.status !== 403) e.code = 'CONFLICT';
    throw e;
  }
}
