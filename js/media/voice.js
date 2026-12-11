// Microfone: transcrição fiel pela IA (principal), reconhecimento de voz do navegador,
// reconhecimento no aparelho (Whisper), gravação e alternativas quando algo falha.
import { localSupported, localReady, transcribe } from './whisper.js';
import { cloudAIPossible, transcribeSpeech } from './cloudai.js';

const W = typeof window !== 'undefined' ? window : {};
const N = typeof navigator !== 'undefined' ? navigator : {};
const UA = N.userAgent || '';
const PAGE_LANG = (typeof document !== 'undefined' && document.documentElement.getAttribute('lang')) || 'pt-BR';
let forceApple = null;
// iPhone, iPad e Safari do Mac usam o reconhecimento da Apple (WebKit), que tem regras próprias.
export const appleSpeech = () => (forceApple != null ? forceApple
  : /iPad|iPhone|iPod/.test(UA) || (N.platform === 'MacIntel' && N.maxTouchPoints > 1)
    || (/Safari\//.test(UA) && /Apple/.test(N.vendor || '') && !/Chrome|Chromium|CriOS|FxiOS|Edg\//.test(UA)));
const ctor = () => (appleSpeech() ? (W.webkitSpeechRecognition || W.SpeechRecognition) : (W.SpeechRecognition || W.webkitSpeechRecognition)) || null;
let webOK = !!ctor();
let denied = false;

const ERR = { 'not-allowed': 'denied', 'service-not-allowed': 'service', 'no-speech': 'no-speech', 'audio-capture': 'nomic', network: 'network', aborted: 'aborted', 'language-not-supported': 'service', 'bad-grammar': 'service' };

// ---------- fala reconhecida em português ----------
// Alguns aparelhos (principalmente iPhone) ignoram o pedido de inglês e transcrevem em português.
const PT_ONLY = new Set(('que não nao você voce vocês voces uma umas eu ele ela eles elas isso isto aquilo está estou estava estão tá pra para com mas meu minha meus minhas seu sua seus suas muito muita muitos sim também tambem então entao tudo nada onde quando porque porquê obrigado obrigada olá tchau bom boa dia noite tarde ainda agora depois aqui lá já só mais menos foi vai vou tem tenho ter ser são sao quem qual quais pelo pela pelos pelas nos nas dos das ao aos às num numa dele dela essa esse este esta gente coisa assim cara né vamos').split(' '));
const PT_CHARS = /[ãõçâêôáéíóúà]/i;
// Palavras com acento que também aparecem em textos em inglês.
const EN_LOANS = new Set('café cafés résumé resumé cliché fiancé fiancée naïve déjà rosé entrée touché protégé sauté soufflé crème brûlée piñata jalapeño señor señora josé zoë beyoncé pokémon'.split(' '));
function ptScore(text) {
  const toks = String(text || '').toLowerCase().split(/[^a-zà-ÿ']+/i).filter(Boolean);
  const accents = toks.filter(w => PT_CHARS.test(w) && !EN_LOANS.has(w)).length;
  const score = toks.filter(w => PT_ONLY.has(w) || (PT_CHARS.test(w) && !EN_LOANS.has(w))).length;
  return { n: toks.length, score, accents };
}
export function looksPortuguese(text) {
  const s = ptScore(text);
  return s.n > 0 && (s.score >= 2 || (s.score >= 1 && s.score / s.n >= 0.34));
}
// Certeza maior (acento do português ou várias palavras em português): o aparelho está em português.
const surelyPortuguese = text => { const s = ptScore(text); return looksPortuguese(text) && (s.accents >= 1 || s.score >= 2); };
const PT_KEY = 'fluente2027.sttPt';
const readPt = () => { try { const v = JSON.parse(localStorage.getItem(PT_KEY) || 'null'); return !!v && Date.now() - v.at < 30 * 864e5; } catch { return false; } };
let webSaysPt = readPt();
function markPt() { webSaysPt = true; try { localStorage.setItem(PT_KEY, JSON.stringify({ at: Date.now() })); } catch { /* ok */ } }

// Junta trechos reconhecidos, sem repetir texto (alguns aparelhos devolvem o trecho acumulado).
export function joinParts(parts) {
  const out = [];
  for (const raw of parts) {
    const s = String(raw || '').replace(/\s+/g, ' ').trim();
    if (!s) continue;
    const last = out[out.length - 1];
    const a = last ? last.toLowerCase() : '', b = s.toLowerCase();
    if (last && b.startsWith(a)) out[out.length - 1] = s;
    else if (last && a.endsWith(b)) continue;
    else out.push(s);
  }
  return out.join(' ');
}

// ---------- reconhecedor do navegador ----------
let appleRec = null, appleIdle = true;
// O Safari escolhe o idioma pelo idioma da página no momento em que o reconhecedor é criado e
// depois ignora a troca (a página do app é pt-BR). Por isso, no iPhone, a página fica em inglês
// enquanto o microfone está aberto e o mesmo reconhecedor é sempre reaproveitado.
function makeRec(lang, fresh = false) {
  const C = ctor();
  if (!C) return null;
  if (!appleSpeech()) { const r = new C(); r.lang = lang; return { r, release() {} }; }
  const root = document.documentElement;
  root.setAttribute('lang', lang);
  // Se o anterior ainda está fechando, cria outro (já nasce em inglês) para não receber o fim dele.
  if (!appleRec || fresh || !appleIdle) appleRec = new C();
  appleRec.lang = lang;
  appleIdle = false;
  return { r: appleRec, release() { root.setAttribute('lang', PAGE_LANG); } };
}

// Reconhecimento pelo navegador (Chrome, Edge, Safari).
// expectWords: quantas palavras a frase esperada tem. Quem está aprendendo costuma pausar no meio
// da frase; o app continua ouvindo até a pessoa ficar em silêncio por endSilenceMs.
export function recognize({ lang = 'en-US', maxMs = 9000, continuous = false, onInterim = null, onReady = null, expectWords = 0, endSilenceMs = 1800 } = {}) {
  const none = error => ({ promise: Promise.resolve({ ok: false, error }), stop() {} });
  let h;
  try { h = makeRec(lang); } catch { h = null; }
  if (!h) return none('unsupported');
  let r = h.r;
  const keepGoing = expectWords > 0 && !continuous;
  // No iPhone o reconhecimento só pode ser reiniciado com um toque; então ele já começa no modo
  // contínuo e quem decide o fim é o silêncio da pessoa.
  const appleLong = keepGoing && appleSpeech();
  const past = [];
  let cur = [], done = false, timer = null, stopAsked = false, stopRef = null, watch = 0, readyT = 0, lastHeard = 0, resumed = false, readyFired = false;
  const segs = () => past.concat(cur.map(x => (x.final ? x.alts : [{ text: x.alts[0].text, conf: 0 }])));
  const text = () => joinParts(segs().map(a => a[0].text));
  const heardWords = () => text().split(/\s+/).filter(Boolean).length;
  const ready = () => { if (readyFired) return; readyFired = true; if (onReady) onReady(); };
  const promise = new Promise(resolve => {
    const finish = (res, ended = false) => {
      if (done) return;
      done = true; clearTimeout(timer); clearInterval(watch); clearTimeout(readyT);
      const mine = r;
      mine.onresult = mine.onerror = mine.onstart = mine.onaudiostart = null;
      const idle = () => { mine.onend = null; if (mine === appleRec) appleIdle = true; };
      if (ended) idle();
      else {
        mine.onend = idle;
        try { mine.abort(); } catch { /* ok */ }
        setTimeout(idle, 1200);
      }
      h.release();
      resolve(res);
    };
    // Combina as alternativas de cada trecho (até 8 versões completas da frase).
    const result = () => {
      const ss = segs();
      if (ss.length === 1) return ss[0].map(a => ({ text: a.text.trim(), conf: a.conf }));
      let combos = [{ parts: [], conf: 0, n: 0 }];
      for (const alts of ss) {
        const next = [];
        for (const c of combos) for (const a of alts.slice(0, 3)) next.push({ parts: c.parts.concat(a.text), conf: c.conf + (a.conf || 0), n: c.n + 1 });
        next.sort((x, y) => y.conf - x.conf);
        combos = next.slice(0, 8);
      }
      return combos.map(c => ({ text: joinParts(c.parts), conf: c.n ? c.conf / c.n : 0 }));
    };
    const heardSomething = () => cur.length > 0 || past.length > 0;
    const bind = () => {
      r.interimResults = true; r.maxAlternatives = 5; r.continuous = continuous || appleLong;
      r.onstart = ready;
      r.onaudiostart = ready;
      r.onresult = e => {
        lastHeard = Date.now();
        ready();
        const list = [];
        for (let i = 0; i < e.results.length; i++) {
          const res = e.results[i];
          const alts = [];
          for (let k = 0; k < res.length; k++) alts.push({ text: res[k].transcript, conf: res[k].confidence || 0 });
          if (alts.length) list.push({ final: !!res.isFinal, alts });
        }
        cur = list;
        if (onInterim) onInterim(text());
      };
      r.onerror = e => {
        if ((resumed || appleLong || e.error === 'aborted' || e.error === 'no-speech') && heardSomething()) return finish({ ok: true, alts: result() });
        if (resumed && e.error !== 'audio-capture') return finish({ ok: false, error: 'no-speech' });
        finish({ ok: false, error: ERR[e.error] || 'service' });
      };
      r.onend = () => {
        if (done) return;
        const left = maxMs - (Date.now() - t0);
        if (continuous && !stopAsked && left > 500) { try { r.start(); return; } catch { /* encerra */ } }
        // Parou numa pausa antes de a frase acabar: continua ouvindo.
        if (keepGoing && !appleLong && !stopAsked && left > 800 && heardWords() > 0 && heardWords() < Math.ceil(expectWords * 0.75) && Date.now() - lastHeard < endSilenceMs) {
          past.push(...cur.map(x => (x.final ? x.alts : [{ text: x.alts[0].text, conf: 0 }])));
          cur = [];
          try { r.start(); resumed = true; return; } catch { /* encerra */ }
        }
        if (heardSomething()) finish({ ok: true, alts: result() }, true);
        else finish({ ok: false, error: stopAsked ? 'aborted' : 'no-speech' }, true);
      };
    };
    const t0 = Date.now();
    // Fim pelo silêncio: depois que a pessoa falou, espera endSilenceMs sem nada novo.
    // Se ela já disse a frase inteira, basta uma pausa menor.
    if (keepGoing) watch = setInterval(() => {
      if (stopAsked || done || !lastHeard || !(resumed || appleLong)) return;
      const quiet = Date.now() - lastHeard;
      if (quiet > endSilenceMs || (quiet > 1100 && heardWords() >= expectWords)) {
        stopAsked = true;
        try { r.stop(); } catch { /* ok */ }
        setTimeout(() => finish(heardSomething() ? { ok: true, alts: result() } : { ok: false, error: 'no-speech' }), 1500);
      }
    }, 200);
    // Se o serviço travar e não responder depois de parar, encerra mesmo assim.
    const hardStop = () => {
      stopAsked = true;
      try { r.stop(); } catch { /* ok */ }
      setTimeout(() => finish(heardSomething() ? { ok: true, alts: result() } : { ok: false, error: 'timeout' }), 2500);
    };
    bind();
    try { r.start(); }
    catch {
      // No iPhone o reconhecedor reaproveitado pode ainda estar fechando: cria outro e tenta de novo.
      let ok = false;
      if (appleSpeech()) { try { h = makeRec(lang, true); r = h.r; bind(); r.start(); ok = true; } catch { /* falhou */ } }
      if (!ok) { finish({ ok: false, error: 'service' }); return; }
    }
    readyT = setTimeout(ready, 700);
    timer = setTimeout(hardStop, maxMs);
    stopRef = hardStop;
  });
  return { promise, stop: () => (stopRef ? stopRef() : null) };
}

// ---------- gravação (para ouvir a própria voz e para o reconhecimento no aparelho) ----------
// autoStop: para sozinho quando a pessoa termina de falar. O volume de fala e o de silêncio são
// medidos no próprio ambiente (o primeiro instante define o ruído de fundo).
export function record({ maxMs = 9000, onLevel = null, autoStop = false, minMs = 900, endSilenceMs = 1900, onReady = null } = {}) {
  let stopAsked = false, doStop = () => { stopAsked = true; };
  const promise = (async () => {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia || typeof MediaRecorder === 'undefined') return { ok: false, error: 'nomic' };
    let stream;
    try { stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 } }); }
    catch (e) { const d = e && (e.name === 'NotAllowedError' || e.name === 'SecurityError'); if (d) denied = true; return { ok: false, error: d ? 'denied' : 'nomic' }; }
    const type = ['audio/webm;codecs=opus', 'audio/mp4', 'audio/webm', 'audio/ogg;codecs=opus'].find(t => { try { return MediaRecorder.isTypeSupported(t); } catch { return false; } }) || '';
    let mr;
    try { mr = new MediaRecorder(stream, type ? { mimeType: type } : undefined); }
    catch { stream.getTracks().forEach(t => t.stop()); return { ok: false, error: 'nomic' }; }
    const parts = [];
    mr.ondataavailable = e => { if (e.data && e.data.size) parts.push(e.data); };
    let ac = null, raf = 0, iv = 0;
    const t0 = Date.now();
    if (onLevel || autoStop) {
      try {
        const A = window.AudioContext || window.webkitAudioContext;
        ac = new A();
        const an = ac.createAnalyser(); an.fftSize = 1024;
        ac.createMediaStreamSource(stream).connect(an);
        const buf = new Uint8Array(an.fftSize);
        let spoke = false, quietSince = 0, floor = 0.02, nFloor = 0;
        const level = () => { an.getByteTimeDomainData(buf); let s = 0; for (const v of buf) { const x = (v - 128) / 128; s += x * x; } return Math.min(1, Math.sqrt(s / buf.length) * 3); };
        if (onLevel) { const tick = () => { onLevel(level()); raf = requestAnimationFrame(tick); }; tick(); }
        if (autoStop) iv = setInterval(() => {
          const l = level(), now = Date.now();
          if (now - t0 < 350) { floor = (floor * nFloor + l) / (nFloor + 1); nFloor++; return; }
          const talk = Math.max(0.05, floor * 3), calm = Math.max(0.03, floor * 1.7);
          if (l > talk) { spoke = true; quietSince = 0; }
          else if (spoke && l < calm) { if (!quietSince) quietSince = now; else if (now - quietSince > endSilenceMs && now - t0 > minMs) doStop(); }
        }, 100);
      } catch { /* sem medidor */ }
    }
    const stopped = new Promise(res => { mr.onstop = res; });
    mr.start(250);
    if (onReady) onReady();
    doStop = () => { if (mr.state !== 'inactive') mr.stop(); };
    if (stopAsked) doStop();
    const timer = setTimeout(doStop, maxMs);
    await stopped;
    clearTimeout(timer); cancelAnimationFrame(raf); clearInterval(iv);
    stream.getTracks().forEach(t => t.stop());
    if (ac) ac.close().catch(() => {});
    const blob = new Blob(parts, { type: mr.mimeType || type || 'audio/webm' });
    return { ok: true, blob, url: URL.createObjectURL(blob), ms: Date.now() - t0 };
  })();
  return { promise, stop: () => doStop() };
}

// ---------- gravação em WAV para a transcrição pela IA ----------
// WAV 16 kHz mono funciona em qualquer navegador (Chrome, Safari, Firefox) e a IA aceita direto.
export function encodeWav(chunks, rate, outRate = 16000, peak = 1) {
  let n = 0;
  for (const c of chunks) n += c.length;
  const all = new Float32Array(n);
  let o = 0;
  for (const c of chunks) { all.set(c, o); o += c.length; }
  const ratio = Math.max(1, rate / outRate), len = Math.floor(all.length / ratio);
  // Fala baixa demais atrapalha o reconhecimento: aumenta o volume (até 8×) sem distorcer.
  const gain = peak > 0 ? Math.min(8, Math.max(1, 0.9 / peak)) : 1;
  const buf = new ArrayBuffer(44 + len * 2), v = new DataView(buf);
  const str = (p, s) => { for (let i = 0; i < s.length; i++) v.setUint8(p + i, s.charCodeAt(i)); };
  str(0, 'RIFF'); v.setUint32(4, 36 + len * 2, true); str(8, 'WAVE'); str(12, 'fmt ');
  v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, outRate, true);
  v.setUint32(28, outRate * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); str(36, 'data'); v.setUint32(40, len * 2, true);
  for (let i = 0; i < len; i++) {
    const a = Math.floor(i * ratio), b = Math.min(all.length, Math.max(a + 1, Math.floor((i + 1) * ratio)));
    let s = 0;
    for (let k = a; k < b; k++) s += all[k];
    const x = Math.max(-1, Math.min(1, (s / (b - a)) * gain));
    v.setInt16(44 + i * 2, Math.round(x * 0x7fff), true);
  }
  return new Blob([buf], { type: 'audio/wav' });
}
async function blobB64(blob) {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
}
const canCapture = () => !!(N.mediaDevices && N.mediaDevices.getUserMedia && (W.AudioContext || W.webkitAudioContext));
// Grava a fala e para sozinho quando a pessoa termina (o ruído do ambiente é medido no começo).
// Resultado: { ok, blob (WAV), url, ms } | { ok:false, error: 'no-speech' | 'denied' | 'nomic' }
export function captureWav({ maxMs = 9000, onLevel = null, autoStop = true, minMs = 900, endSilenceMs = 1500, onReady = null } = {}) {
  let stopAsked = false, doStop = () => { stopAsked = true; };
  // Criado agora, ainda dentro do toque no microfone (antes de qualquer espera).
  let actx = null;
  try { const A = W.AudioContext || W.webkitAudioContext; if (A) { actx = new A(); if (actx.state === 'suspended' && actx.resume) actx.resume().catch(() => {}); } } catch { actx = null; }
  const promise = (async () => {
    if (!canCapture()) { if (actx) actx.close().catch(() => {}); return { ok: false, error: 'nomic' }; }
    let stream, src, proc;
    // O áudio precisa nascer no toque da pessoa (iPhone e Android só liberam o som nesse momento).
    const ac = actx;
    if (!ac) return { ok: false, error: 'nomic' };
    try { stream = await N.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 } }); }
    catch (e) { const d = e && (e.name === 'NotAllowedError' || e.name === 'SecurityError'); if (d) denied = true; ac.close().catch(() => {}); return { ok: false, error: d ? 'denied' : 'nomic' }; }
    try {
      if (ac.state === 'suspended') await ac.resume().catch(() => {});
      src = ac.createMediaStreamSource(stream);
      proc = ac.createScriptProcessor(4096, 1, 1);
    } catch { stream.getTracks().forEach(t => t.stop()); ac.close().catch(() => {}); return { ok: false, error: 'nomic' }; }
    const chunks = [], t0 = Date.now();
    let spoke = false, quietSince = 0, floor = 0.02, nFloor = 0, peak = 0, talkMs = 0, release;
    const stopped = new Promise(res => { release = res; });
    proc.onaudioprocess = e => {
      const d = e.inputBuffer.getChannelData(0);
      chunks.push(new Float32Array(d));
      let s = 0;
      for (let i = 0; i < d.length; i++) { const x = d[i]; s += x * x; const a = x < 0 ? -x : x; if (a > peak) peak = a; }
      const l = Math.min(1, Math.sqrt(s / d.length) * 3), now = Date.now();
      if (onLevel) onLevel(l);
      if (now - t0 < 300) { floor = Math.min(0.06, (floor * nFloor + l) / (nFloor + 1)); nFloor++; return; }
      const talk = Math.max(0.05, floor * 3), calm = Math.max(0.03, floor * 1.7);
      if (l > talk) { if (!spoke) spoke = true; talkMs += (d.length / ac.sampleRate) * 1000; quietSince = 0; }
      else if (autoStop && spoke && l < calm) {
        if (!quietSince) quietSince = now;
        else if (now - quietSince > endSilenceMs && now - t0 > minMs) doStop();
      }
    };
    src.connect(proc);
    proc.connect(ac.destination);
    doStop = () => release();
    if (onReady) onReady();
    if (stopAsked) doStop();
    const timer = setTimeout(doStop, maxMs);
    await stopped;
    clearTimeout(timer);
    proc.onaudioprocess = null;
    try { src.disconnect(); proc.disconnect(); } catch { /* ok */ }
    stream.getTracks().forEach(t => t.stop());
    const rate = ac.sampleRate;
    ac.close().catch(() => {});
    if (onLevel) onLevel(0);
    // Sem fala de verdade (só silêncio ou ruído): não manda para a IA, que poderia "inventar" palavras.
    if (!spoke || talkMs < 120) return { ok: false, error: 'no-speech' };
    const blob = encodeWav(chunks, rate, 16000, peak);
    return { ok: true, blob, url: URL.createObjectURL(blob), ms: Date.now() - t0 };
  })();
  return { promise, stop: () => doStop() };
}

let engine = 'auto';
let localOK = true;
// A IA ficou fora (sem internet, cota, erro): por alguns minutos usa o reconhecimento do navegador.
let aiDownUntil = 0, aiCaptureOK = true;
export const voice = {
  // Transcrição pela IA: a mais fiel (escreve exatamente o que a pessoa disse, só em inglês).
  get ai() { return engine === 'auto' && aiCaptureOK && !denied && cloudAIPossible() && Date.now() > aiDownUntil && N.onLine !== false && canCapture(); },
  // Usa o reconhecimento do navegador? (não usa se ele insiste em transcrever em português)
  get recognition() { return webOK && engine !== 'local' && !(engine === 'auto' && webSaysPt && this.local); },
  get canRecord() { return typeof navigator !== 'undefined' && !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia) && typeof MediaRecorder !== 'undefined'; },
  get local() { return localOK && this.canRecord && localSupported(); },
  get denied() { return denied; },
  get wrongLang() { return webSaysPt; },
  // Algum jeito de reconhecer a fala (navegador ou no aparelho)?
  get understands() { return !denied && (this.ai || this.recognition || this.local); },
  setEngine(e) { engine = ['auto', 'web', 'local'].includes(e) ? e : 'auto'; },
  get engine() { return engine; },
  // A pessoa trocou o reconhecimento nos Ajustes: esquece o aviso de português.
  resetLang() { webSaysPt = false; try { localStorage.removeItem(PT_KEY); } catch { /* ok */ } },
  available() { return !denied && (this.ai || this.recognition || this.canRecord); },
  _test: { apple(v) { forceApple = v; appleRec = null; }, pt(v) { webSaysPt = !!v; }, aiDown(ms) { aiDownUntil = ms ? Date.now() + ms : 0; } },
  // Mensagem para a pessoa quando não deu para entender a fala.
  explain(r) {
    const e = r && r.error;
    if (e === 'wrong-lang') return r.engine === 'ai' ? 'Não reconheci inglês nessa fala. Fale em inglês, perto do microfone, e tente de novo.' : 'Seu aparelho entendeu a fala em português. Toque no microfone e fale de novo em inglês.';
    if (e === 'no-speech' || e === 'aborted') return 'Não ouvi nenhuma fala. Toque no microfone e fale de novo, mais perto do aparelho.';
    if (e === 'denied') return 'O microfone está bloqueado. Libere o microfone nas permissões do navegador (cadeado ao lado do endereço).';
    if (e === 'retry') return 'Não consegui analisar sua fala agora. Toque no microfone e fale de novo.';
    if (e === 'switch') return this.local ? 'O reconhecimento do navegador não respondeu. Toque no microfone novamente para usar o reconhecimento do próprio aparelho.' : 'O reconhecimento de voz não respondeu (verifique a internet). Toque no microfone e tente de novo.';
    return 'Não foi possível usar o microfone agora.';
  },
  // Ouve a pessoa. Resultado: {ok, alts, engine?} | {ok:false, error, rec?, heard?, engine?}
  listen(opts = {}) {
    if (denied) return { promise: Promise.resolve({ ok: false, error: 'denied' }), stop() {} };
    if (this.ai) {
      const nw = opts.expectWords || 0;
      const h = captureWav({ maxMs: opts.maxMs || 15000, onLevel: opts.onLevel, onReady: opts.onReady, autoStop: opts.autoStop !== false, minMs: Math.max(900, nw * 300), endSilenceMs: nw > 12 ? 2000 : 1500 });
      const promise = h.promise.then(async r => {
        if (!r.ok) {
          // Sem acesso ao microfone por este caminho: tenta o reconhecimento do navegador na próxima vez.
          if (r.error === 'nomic') { aiCaptureOK = false; return { ok: false, error: 'retry' }; }
          return r;
        }
        if (opts.onStatus) opts.onStatus('Entendendo a sua fala…');
        const ctl = typeof AbortController !== 'undefined' ? new AbortController() : null;
        const t = ctl ? setTimeout(() => ctl.abort(), 15000) : 0;
        try {
          const res = await transcribeSpeech(await blobB64(r.blob), { signal: ctl ? ctl.signal : undefined });
          if (!res.english) return { ok: false, error: res.pt ? 'wrong-lang' : 'no-speech', engine: 'ai', rec: r };
          return { ok: true, alts: [{ text: res.text, conf: 0.95 }], rec: r, engine: 'ai' };
        } catch (e) {
          aiDownUntil = Date.now() + (e && e.kind === 'quota' ? 60000 : 180000);
          // Reconhecimento no aparelho já baixado: usa a mesma gravação.
          if (this.local && localReady()) {
            try { const text = await transcribe(r.blob); if (text) return { ok: true, alts: [{ text, conf: 0.85 }], rec: r, engine: 'local' }; } catch { /* segue */ }
          }
          return { ok: false, error: 'retry', rec: r };
        } finally { clearTimeout(t); }
      });
      return { promise, stop: h.stop };
    }
    if (this.recognition) {
      const h = recognize(opts);
      const promise = h.promise.then(r => {
        if (r.ok) {
          if (r.alts.length && r.alts.every(a => looksPortuguese(a.text))) {
            if (engine === 'auto' && surelyPortuguese(r.alts[0].text)) markPt();
            return { ok: false, error: 'wrong-lang', heard: r.alts[0].text };
          }
          return r;
        }
        if (r.error === 'denied') denied = true;
        if (r.error === 'service' || r.error === 'network' || r.error === 'unsupported' || r.error === 'timeout') { webOK = false; return { ok: false, error: 'switch' }; }
        return r;
      });
      return { promise, stop: h.stop };
    }
    if (this.canRecord) {
      const useLocal = this.local && engine !== 'web';
      const nw = opts.expectWords || 0;
      const h = record({ ...opts, autoStop: useLocal ? opts.autoStop !== false : !!opts.autoStop, minMs: Math.max(900, nw * 330) });
      const promise = h.promise.then(async r => {
        if (!r.ok) return r;
        if (!useLocal) return { ok: false, error: 'selfcheck', rec: r };
        try {
          if (opts.onStatus) opts.onStatus(localReady() ? 'Analisando a sua fala…' : 'Preparando o reconhecimento no aparelho (só na primeira vez)…');
          const text = await transcribe(r.blob, p => { if (opts.onStatus) opts.onStatus(`Preparando o reconhecimento no aparelho (só na primeira vez)… ${Math.round(p * 100)}%`); });
          if (!text) return { ok: false, error: 'no-speech', rec: r };
          return { ok: true, alts: [{ text, conf: 0.85 }], rec: r, engine: 'local' };
        } catch (e) {
          console.warn('Reconhecimento no aparelho indisponível:', e);
          localOK = false;
          return { ok: false, error: 'selfcheck', rec: r };
        }
      });
      return { promise, stop: h.stop };
    }
    return { promise: Promise.resolve({ ok: false, error: 'nomic' }), stop() {} };
  }
};
