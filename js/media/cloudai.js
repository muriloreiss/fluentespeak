// IA na nuvem (Gemini) pelo Firebase AI Logic: grátis no plano Spark, funciona em qualquer
// aparelho e não expõe nenhuma chave secreta (usa a chave pública do app do Firebase).
import * as CFG from '../config.js';
const FIREBASE = CFG.FIREBASE;
const APP_CHECK = CFG.APP_CHECK || {};

// ---------- App Check ----------
// Com o App Check ligado na Firebase AI Logic, cada pedido precisa de um token que prova que veio
// deste app. O token vem do reCAPTCHA (invisível) trocado no Firebase e vale cerca de 1 hora.
let acToken = null, acExp = 0, acLoading = null;
const acOn = () => !!(APP_CHECK && APP_CHECK.siteKey && FIREBASE.appId);
function loadRecaptcha() {
  if (acLoading) return acLoading;
  const ent = APP_CHECK.provider === 'enterprise';
  acLoading = new Promise((ok, bad) => {
    const g = () => ent ? window.grecaptcha && window.grecaptcha.enterprise : window.grecaptcha;
    if (g() && g().execute) return g().ready(() => ok(g()));
    const sc = document.createElement('script');
    sc.src = `https://www.google.com/recaptcha/${ent ? 'enterprise.js' : 'api.js'}?render=${encodeURIComponent(APP_CHECK.siteKey)}`;
    sc.async = true;
    sc.onload = () => { const x = g(); if (x && x.ready) x.ready(() => ok(x)); else bad(new Error('recaptcha')); };
    sc.onerror = () => { acLoading = null; bad(new Error('recaptcha')); };
    document.head.appendChild(sc);
  });
  return acLoading;
}
async function appCheckToken(force = false) {
  if (!acOn()) return null;
  if (!force && acToken && Date.now() < acExp) return acToken;
  const ent = APP_CHECK.provider === 'enterprise';
  let rc;
  try { rc = await (await loadRecaptcha()).execute(APP_CHECK.siteKey, { action: 'fire_app_check' }); } catch { throw new AIError('offline'); }
  const r = await fetch(`https://content-firebaseappcheck.googleapis.com/v1/projects/${FIREBASE.projectId}/apps/${FIREBASE.appId}:${ent ? 'exchangeRecaptchaEnterpriseToken' : 'exchangeRecaptchaV3Token'}?key=${FIREBASE.apiKey}`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(ent ? { recaptchaEnterpriseToken: rc } : { recaptchaV3Token: rc })
  }).catch(() => { throw new AIError('offline'); });
  if (!r.ok) throw new AIError('blocked', r.status, await r.text().catch(() => ''));
  const j = await r.json();
  acToken = j.token;
  acExp = Date.now() + Math.max(60, (parseInt(j.ttl, 10) || 3600) - 300) * 1000;
  return acToken;
}

// Os apelidos "-latest" acompanham sempre a versão mais nova disponível no plano gratuito.
// Ordem: o mais rápido primeiro; se a cota de um acabar ou ele sair do ar, tenta o próximo.
const MODELS = ['gemini-flash-lite-latest', 'gemini-3.5-flash-lite', 'gemini-flash-latest'];
const THINK = { 'gemini-flash-latest': { thinkingLevel: 'low' } };
let model = null;

export const appCheckOn = () => !!(APP_CHECK.siteKey && FIREBASE.appId);
export const cloudAIPossible = () => !!(FIREBASE.apiKey && FIREBASE.projectId);

export class AIError extends Error {
  constructor(kind, status = 0, detail = '') {
    const MSG = {
      disabled: 'A IA ainda não foi ativada neste app.',
      blocked: 'A IA está temporariamente indisponível (verificação de segurança do app). Tente de novo mais tarde.',
      quota: 'Muita gente usando a IA agora. Espere um minuto e tente de novo.',
      offline: 'Sem internet. Conecte-se para conversar com a IA.',
      safety: 'A IA não respondeu a esta mensagem. Tente dizer de outro jeito.',
      bad: 'A IA respondeu de um jeito inesperado. Tente de novo.',
      server: 'A IA não respondeu agora. Tente de novo em instantes.'
    };
    super(MSG[kind] || MSG.server);
    this.kind = kind; this.status = status; this.detail = String(detail).slice(0, 300);
  }
}

function classify(status, text) {
  if (status === 429) return 'quota';
  if (status === 401 || /app.?check/i.test(text)) return 'blocked';
  if (status === 403 && /(has not been used|disabled|not enabled|SERVICE_DISABLED|API_KEY_SERVICE_BLOCKED|PERMISSION_DENIED)/i.test(text)) return 'disabled';
  if (status === 404 || status === 400) return 'model';
  return 'server';
}

// messages: [{ role: 'user' | 'assistant', content }]. schema: resposta em JSON (objeto) com esse formato.
// audio: { mimeType, data (base64) } vai junto da última mensagem da pessoa.
export async function gemini({ system = '', messages, schema = null, temperature = 0.8, maxTokens = 700, signal, audio = null } = {}) {
  if (!cloudAIPossible()) throw new AIError('disabled');
  const contents = messages.filter(m => m && m.content).map(m => ({ role: m.role === 'assistant' ? 'model' : 'user', parts: [{ text: String(m.content).slice(0, 6000) }] }));
  if (audio && contents.length) contents[contents.length - 1].parts.unshift({ inlineData: { mimeType: audio.mimeType, data: audio.data } });
  const order = model ? [model, ...MODELS.filter(x => x !== model)] : MODELS;
  let last = null, ac = await appCheckToken(), retried = false;
  for (let i = 0; i < order.length; i++) {
    const m = order[i];
    const generationConfig = { temperature, maxOutputTokens: maxTokens };
    if (THINK[m]) generationConfig.thinkingConfig = THINK[m];
    if (schema) { generationConfig.responseMimeType = 'application/json'; generationConfig.responseSchema = schema; }
    const body = { contents, generationConfig };
    if (system) body.systemInstruction = { parts: [{ text: system }] };
    let r;
    try {
      r = await fetch(`https://firebasevertexai.googleapis.com/v1beta/projects/${FIREBASE.projectId}/models/${m}:generateContent`, {
        method: 'POST', signal,
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': FIREBASE.apiKey, ...(ac ? { 'X-Firebase-AppCheck': ac } : {}) },
        body: JSON.stringify(body)
      });
    } catch (e) {
      if (e && e.name === 'AbortError') throw e;
      throw new AIError('offline');
    }
    if (r.ok) {
      const j = await r.json().catch(() => null);
      const cand = j && j.candidates && j.candidates[0];
      const text = cand && cand.content && Array.isArray(cand.content.parts) ? cand.content.parts.map(p => p.text || '').join('') : '';
      if (!text) throw new AIError(cand && /SAFETY|BLOCK|PROHIBITED/.test(cand.finishReason || '') ? 'safety' : 'bad');
      model = m;
      if (!schema) return text.trim();
      try { return JSON.parse(text.replace(/^```(?:json)?\s*|\s*```$/g, '')); } catch { throw new AIError('bad'); }
    }
    const detail = await r.text().catch(() => '');
    const kind = classify(r.status, detail);
    // Token vencido ou recusado: pega um novo e tenta de novo uma vez.
    if (kind === 'blocked' && acOn() && !retried) { retried = true; ac = await appCheckToken(true); i--; continue; }
    last = new AIError(kind === 'model' ? 'server' : kind, r.status, detail);
    if (kind === 'model' || kind === 'quota') continue;
    throw last;
  }
  throw last || new AIError('server');
}

// Formatos de resposta (JSON) usados pelo app.
export const S = {
  chat: {
    type: 'OBJECT',
    properties: {
      reply: { type: 'STRING', description: 'Your reply in English, 1 to 3 short sentences, ending with a question.' },
      reply_pt: { type: 'STRING', description: 'Portuguese (Brazil) translation of reply.' },
      has_mistake: { type: 'BOOLEAN' },
      wrong: { type: 'STRING', description: 'The learner sentence with the mistake (empty if none).' },
      right: { type: 'STRING', description: 'The corrected sentence (empty if none).' },
      why_pt: { type: 'STRING', description: 'Very short explanation in Portuguese (empty if none).' },
      hint: { type: 'STRING', description: 'A short example answer the learner could give to your question (English, at their level).' },
      hint_pt: { type: 'STRING', description: 'Portuguese (Brazil) translation of hint.' }
    },
    required: ['reply', 'reply_pt', 'has_mistake', 'wrong', 'right', 'why_pt', 'hint', 'hint_pt']
  },
  fix: {
    type: 'OBJECT',
    properties: {
      corrected: { type: 'STRING' },
      notes_pt: { type: 'ARRAY', items: { type: 'STRING' }, description: 'Up to 4 short notes in Portuguese about the main corrections.' }
    },
    required: ['corrected', 'notes_pt']
  },
  text: {
    type: 'OBJECT',
    properties: {
      title: { type: 'STRING' },
      title_pt: { type: 'STRING' },
      paragraphs: { type: 'ARRAY', items: { type: 'STRING' } },
      questions: { type: 'ARRAY', items: { type: 'OBJECT', properties: { q: { type: 'STRING' }, options: { type: 'ARRAY', items: { type: 'STRING' } }, answer: { type: 'INTEGER' } }, required: ['q', 'options', 'answer'] } },
      vocab: { type: 'ARRAY', items: { type: 'OBJECT', properties: { en: { type: 'STRING' }, pt: { type: 'STRING' } }, required: ['en', 'pt'] } }
    },
    required: ['title', 'paragraphs', 'questions', 'vocab']
  },
  stt: {
    type: 'OBJECT',
    properties: {
      english: { type: 'BOOLEAN', description: 'false when most of the speech is not English (for example Portuguese) or there is no speech.' },
      text: { type: 'STRING', description: 'Exact word-for-word transcription of the English speech. Empty when english is false.' }
    },
    required: ['english', 'text']
  }
};

// ---------- transcrição da fala (fiel, palavra por palavra, só inglês) ----------
// A pessoa precisa ver exatamente o que disse: nada de corrigir gramática ou trocar palavras.
const STT_SYS = `You are a strict speech-to-text engine inside an English pronunciation app for Brazilian learners.
Transcribe EXACTLY the English words the speaker actually says, in the order they say them, word for word.
- Do NOT correct grammar, verb forms, plurals or word order. Keep mistakes exactly as spoken (e.g. "I goed", "she dont like", "two apple").
- Do NOT add, remove, replace or complete words. Never guess the sentence they probably meant.
- The accent may be Brazilian. Write the English word that the sounds really match; if they pronounce a different word, write that different word.
- If a word is hard to hear, still write the English word it sounds most like. Do not skip words.
- Ignore hesitations like "uh", "um", "hmm". Write numbers as words.
- If most of the speech is in Portuguese or another language that is not English, or there is no speech at all, set english to false and text to "".`;
export async function transcribeSpeech(wavB64, { signal } = {}) {
  const r = await gemini({ system: STT_SYS, messages: [{ role: 'user', content: 'Transcribe this audio.' }], audio: { mimeType: 'audio/wav', data: wavB64 }, schema: S.stt, temperature: 0, maxTokens: 400, signal });
  const text = String((r && r.text) || '').replace(/\s+/g, ' ').trim();
  return { english: !!(r && r.english !== false) && !!text, text, pt: !!(r && r.english === false) };
}
