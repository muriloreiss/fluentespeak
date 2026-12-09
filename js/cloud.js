// Conta e sincronização na nuvem (Firebase Auth + Firestore pela API REST, sem SDK).
// Login por e-mail e senha; o e-mail de "esqueci minha senha" é enviado pelo próprio Firebase.
import { FIREBASE } from './config.js';

const KEY = 'fluente2027.auth';
const AUTH = 'https://identitytoolkit.googleapis.com/v1/accounts:';
const TOKEN = 'https://securetoken.googleapis.com/v1/token';

export const cloudEnabled = () => !!(FIREBASE.apiKey && FIREBASE.projectId);

let session = null;
try { session = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch { session = null; }
function keep(s) {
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
  if (!r.ok) { const e = new CloudError(j && j.error && (j.error.message || j.error.status)); e.status = r.status; throw e; }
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
  return start(await post('signUp', { email: email.trim(), password, returnSecureToken: true }));
}
export async function signIn(email, password) {
  return start(await post('signInWithPassword', { email: email.trim(), password, returnSecureToken: true }));
}
export async function sendReset(email) {
  await post('sendOobCode', { requestType: 'PASSWORD_RESET', email: email.trim() });
}
export function signOut() { keep(null); }

async function idToken() {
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
const docUrl = () => `https://firestore.googleapis.com/v1/projects/${FIREBASE.projectId}/databases/(default)/documents/users/${session.uid}`;

// Baixa o progresso da conta (null se a conta ainda não tem nada salvo).
export async function pull() {
  const tok = await idToken();
  let r;
  try { r = await fetch(docUrl(), { headers: { Authorization: 'Bearer ' + tok }, cache: 'no-store' }); }
  catch { throw new CloudError('NETWORK', true); }
  if (r.status === 404) return null;
  if (!r.ok) throw new CloudError('SERVER');
  const j = await r.json();
  const txt = j.fields && j.fields.data && j.fields.data.stringValue;
  return txt ? JSON.parse(txt) : null;
}
// Envia o progresso para a conta.
export async function push(state, { keepalive = false } = {}) {
  const tok = await idToken();
  const body = JSON.stringify({ fields: {
    data: { stringValue: JSON.stringify(state) },
    updated: { integerValue: String(state.updated || Date.now()) },
    email: { stringValue: session.email || '' }
  } });
  await call(docUrl(), { method: 'PATCH', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + tok }, body, keepalive: keepalive && body.length < 60000 });
}
