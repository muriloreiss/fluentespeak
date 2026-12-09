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
let audioEl = null;
export function stopSpeech() {
  token++;
  try { if (synth && (synth.speaking || synth.pending)) synth.cancel(); } catch { /* sem voz */ }
  if (audioEl) { try { audioEl.pause(); } catch { /* ok */ } }
}

// Fala com a voz do navegador. Resolve true ao terminar (ou false se não houver voz).
export function speak(text, { rate = 1, lang = 'en-US', accent = null, voice = 0, pitch = 1 } = {}) {
  return new Promise(resolve => {
    if (!synth || !text) return resolve(false);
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

// Ponto único para tocar uma frase (na Fase de vozes neurais, tenta o arquivo de áudio primeiro).
export function say(text, opts = {}) { return speak(text, opts); }
export function setAudioEl(el) { audioEl = el; }
