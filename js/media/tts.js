// Voz: arquivos de áudio gerados (quando existirem) e, como reserva, a voz do navegador.
const synth = typeof window !== 'undefined' && 'speechSynthesis' in window ? window.speechSynthesis : null;
let voices = [];
export const ACCENTS = [
  { id: 'us', label: 'Americano', lang: 'en-US' }, { id: 'gb', label: 'Britânico', lang: 'en-GB' },
  { id: 'au', label: 'Australiano', lang: 'en-AU' }, { id: 'ca', label: 'Canadense', lang: 'en-CA' },
  { id: 'ie', label: 'Irlandês', lang: 'en-IE' }, { id: 'in', label: 'Indiano', lang: 'en-IN' },
  { id: 'za', label: 'Sul-africano', lang: 'en-ZA' }, { id: 'nz', label: 'Neozelandês', lang: 'en-NZ' }
];
const norm = l => String(l || '').replace('_', '-').toLowerCase();
function loadVoices() { try { voices = synth ? synth.getVoices() || [] : []; } catch { voices = []; } }
export function initTTS() {
  if (!synth) return;
  loadVoices();
  try { synth.addEventListener('voiceschanged', loadVoices); } catch { synth.onvoiceschanged = loadVoices; }
  let n = 0;
  const iv = setInterval(() => { loadVoices(); if (voices.length || ++n > 24) clearInterval(iv); }, 250);
}
const BAD = /compact|eloquence|espeak|zarvox|albert|bad news|bells|boing|bubbles|cellos|good news|jester|organ|superstar|trinoids|whisper|wobble|fred|junior|ralph|kathy|bahh|grandma|grandpa|rocko|shelley|sandy|flo|reed|eddy/i;
function rank(v) {
  const n = v.name || '';
  let s = 0;
  if (/natural|neural/i.test(n)) s += 60;
  if (/premium|enhanced|siri/i.test(n)) s += 45;
  if (/google/i.test(n)) s += 30;
  if (/samantha|aria|jenny|ava|daniel|karen|moira|serena|libby|sonia|guy|andrew|emma|brian|allison|susan|tom|nicky|evan|zoe|catherine|lee|rishi|veena|tessa/i.test(n)) s += 15;
  if (BAD.test(n)) s -= 200;
  return s;
}
export function voicesFor(lang) { const L = norm(lang); return voices.filter(v => norm(v.lang) === L).sort((a, b) => rank(b) - rank(a)); }
export function availableAccents() { return ACCENTS.filter(a => voicesFor(a.lang).some(v => rank(v) > -100)); }
export const hasTTS = () => !!synth;
function pickVoice(lang, idx = 0) {
  let list = voicesFor(lang).filter(v => rank(v) > -100);
  if (!list.length && lang.startsWith('en')) list = voices.filter(v => norm(v.lang).startsWith('en') && rank(v) > -100).sort((a, b) => rank(b) - rank(a));
  if (!list.length) list = voicesFor(lang);
  return list.length ? list[idx % list.length] : null;
}
function chunks(t) {
  if (t.length < 180) return [t];
  return (t.match(/[^.!?]+[.!?]*\s*/g) || [t]).map(x => x.trim()).filter(Boolean);
}
let token = 0;
let audioEl = null, audioDone = null;
export function stopSpeech() {
  token++;
  // Áudio gravado parado no meio: avisa quem esperava o fim (o botão volta a "Ouvir").
  if (audioDone) { const d = audioDone; audioDone = null; try { d(false); } catch { /* ok */ } }
  try { if (synth && (synth.speaking || synth.pending)) synth.cancel(); } catch { /* sem voz */ }
  if (audioEl) { try { audioEl.pause(); } catch { /* ok */ } }
}

// Fala com a voz do navegador. Resolve true ao terminar (ou false se não houver voz).
export function speak(text, { rate = 1, lang = 'en-US', accent = null, voice = 0, pitch = 1 } = {}) {
  return new Promise(resolve => {
    if (!synth || !text) return resolve(false);
    // Áudio gravado tocando (ex.: a frase) e agora a voz do aparelho (ex.: uma palavra tocada):
    // para o áudio antes, senão as duas vozes falam ao mesmo tempo.
    if (audioEl) { try { if (!audioEl.paused) audioEl.pause(); } catch { /* ok */ } }
    if (audioDone) { const d = audioDone; audioDone = null; try { d(false); } catch { /* ok */ } }
    const my = ++token;
    const acc = accent && ACCENTS.find(a => a.id === accent);
    const L = lang.startsWith('en') && acc ? acc.lang : lang;
    const parts = chunks(String(text));
    let i = 0, safety = null;
    const finish = ok => { clearTimeout(safety); resolve(ok); };
    const next = () => {
      if (my !== token) return finish(false);
      if (i >= parts.length) return finish(true);
      const part = parts[i++];
      const u = new SpeechSynthesisUtterance(part);
      const v = pickVoice(L, voice);
      if (v) { u.voice = v; u.lang = v.lang; } else u.lang = L;
      u.rate = Math.max(0.5, Math.min(1.6, rate));
      u.pitch = pitch;
      u.onend = () => { clearTimeout(safety); next(); };
      u.onerror = () => finish(false);
      clearTimeout(safety);
      safety = setTimeout(() => { if (my === token) next(); }, 2500 + part.length * 110 / u.rate);
      speak._u = u;
      try { synth.speak(u); } catch { finish(false); }
    };
    let busy = false;
    try { busy = synth.speaking || synth.pending; if (busy) synth.cancel(); } catch { /* ok */ }
    busy ? setTimeout(next, 80) : next();
  });
}

// ---------- Arquivos de áudio neurais (Kokoro), com a voz do aparelho como reserva ----------
const FNV = s => { let h = 0x811c9dc5; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193); } return (h >>> 0).toString(16).padStart(8, '0'); };
const FILE_VOICES = { us: ['af_heart', 'am_michael', 'af_bella'], gb: ['bf_emma', 'bm_george', 'bf_isabella'], pt: ['pf_dora'] };
let audioIndex = null;
export async function loadAudioIndex() {
  try {
    const r = await fetch('data/audio.json', { cache: 'no-cache' });
    if (!r.ok) return;
    const j = await r.json();
    const idx = {};
    for (const [v, list] of Object.entries(j.voices || {})) idx[v] = new Set(list);
    audioIndex = idx;
  } catch { /* sem índice: usa a voz do aparelho */ }
}
// Caminho do arquivo de áudio para este texto, ou null.
export function audioFile(text, { lang = 'en-US', accent = 'us', voice = 0 } = {}) {
  if (!audioIndex || !text) return null;
  let set;
  if (String(lang).toLowerCase().startsWith('pt')) set = FILE_VOICES.pt;
  else if (accent === 'gb') set = FILE_VOICES.gb;
  else if (!accent || accent === 'us') set = FILE_VOICES.us;
  else return null;
  const h = FNV(String(text).trim());
  for (const v of [set[voice % set.length], set[0]]) if (audioIndex[v] && audioIndex[v].has(h)) return `audio/${v}/${h}.mp3`;
  return null;
}
export const hasAudioFile = (text, opts) => !!audioFile(text, opts);
// Existe alguma voz gravada para este idioma? (usado para não mostrar avisos de “sem voz” à toa)
export function hasFileVoice(lang = 'en-US') {
  if (!audioIndex) return false;
  const set = String(lang).toLowerCase().startsWith('pt') ? FILE_VOICES.pt : FILE_VOICES.us.concat(FILE_VOICES.gb);
  return set.some(v => audioIndex[v] && audioIndex[v].size > 0);
}
const blobs = new Map();
// Sem internet, só usa áudios já guardados no aparelho (evita pedidos que falhariam).
async function getAudio(url) {
  if (typeof navigator !== 'undefined' && navigator.onLine === false && typeof caches !== 'undefined') {
    const c = await caches.match(url, { ignoreSearch: true });
    if (!c) throw new Error('offline');
    return c;
  }
  const r = await fetch(url);
  if (!r.ok) throw new Error('áudio indisponível');
  return r;
}
async function blobUrl(url) {
  if (blobs.has(url)) return blobs.get(url);
  const r = await getAudio(url);
  const u = URL.createObjectURL(await r.blob());
  blobs.set(url, u);
  if (blobs.size > 300) { const [k, v] = blobs.entries().next().value; URL.revokeObjectURL(v); blobs.delete(k); }
  return u;
}
export async function fetchAudioBlob(url) { const r = await getAudio(url); return r.blob(); }
function player() {
  if (!audioEl) { audioEl = new Audio(); audioEl.preload = 'auto'; }
  return audioEl;
}
// Libera o tocador no primeiro toque (exigência do iPhone).
export function unlockPlayer() {
  try {
    const n = 400, b = new ArrayBuffer(44 + n * 2), v = new DataView(b);
    const w = (o, s) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
    w(0, 'RIFF'); v.setUint32(4, 36 + n * 2, true); w(8, 'WAVE'); w(12, 'fmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
    v.setUint32(24, 8000, true); v.setUint32(28, 16000, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); w(36, 'data'); v.setUint32(40, n * 2, true);
    const p = player();
    p.src = URL.createObjectURL(new Blob([b], { type: 'audio/wav' }));
    const pr = p.play();
    if (pr && pr.then) pr.then(() => p.pause()).catch(() => {});
  } catch { /* ok */ }
}

// Ponto único para tocar uma frase: arquivo neural se existir, senão a voz do aparelho.
export function say(text, opts = {}) {
  const url = audioFile(text, opts);
  if (!url) return speak(text, opts);
  const my = ++token;
  return new Promise(resolve => {
    blobUrl(url).then(src => {
      if (my !== token) return resolve(false);
      try { if (synth && (synth.speaking || synth.pending)) synth.cancel(); } catch { /* ok */ }
      const p = player();
      const rate = Math.max(0.5, Math.min(2, opts.rate || 1));
      try { p.pause(); } catch { /* ok */ }
      p.src = src;
      p.defaultPlaybackRate = rate; p.playbackRate = rate;
      try { p.preservesPitch = true; p.webkitPreservesPitch = true; } catch { /* ok */ }
      let finished = false;
      const done = ok => { if (finished) return; finished = true; if (audioDone === done) audioDone = null; p.onended = null; p.onerror = null; resolve(ok); };
      if (audioDone) { const d = audioDone; audioDone = null; try { d(false); } catch { /* ok */ } }
      audioDone = done;
      p.onended = () => done(true);
      p.onerror = () => done(false);
      const pr = p.play();
      // O áudio não tocou: a voz do aparelho fala no lugar (e este "say" só termina quando ela terminar).
      if (pr && pr.catch) pr.catch(() => { if (audioDone === done) audioDone = null; if (my === token) speak(text, opts).then(done); else done(false); });
    }).catch(() => { if (my === token) speak(text, opts).then(resolve); else resolve(false); });
  });
}
export function setAudioEl(el) { audioEl = el; }
