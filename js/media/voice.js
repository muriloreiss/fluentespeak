// Microfone: reconhecimento de voz do navegador, reconhecimento no aparelho (Whisper),
// gravação e alternativas quando algo falha.
import { localSupported, localReady, transcribe } from './whisper.js';
const SR = typeof window !== 'undefined' ? (window.SpeechRecognition || window.webkitSpeechRecognition) : null;
let webOK = !!SR;
let denied = false;

const ERR = { 'not-allowed': 'denied', 'service-not-allowed': 'service', 'no-speech': 'no-speech', 'audio-capture': 'nomic', network: 'network', aborted: 'aborted', 'language-not-supported': 'service', 'bad-grammar': 'service' };

// Reconhecimento pelo navegador (Chrome, Edge, Safari).
// expectWords: quantas palavras a frase esperada tem. O reconhecedor do navegador encerra na
// primeira pausa; quem está aprendendo costuma pausar no meio da frase. Se ele parar cedo demais,
// voltamos a ouvir e juntamos os pedaços, até a pessoa ficar em silêncio por endSilenceMs.
export function recognize({ lang = 'en-US', maxMs = 9000, continuous = false, onInterim = null, expectWords = 0, endSilenceMs = 1800 } = {}) {
  if (!SR) return { promise: Promise.resolve({ ok: false, error: 'unsupported' }), stop() {} };
  let r;
  try { r = new SR(); } catch { return { promise: Promise.resolve({ ok: false, error: 'unsupported' }), stop() {} }; }
  r.lang = lang; r.interimResults = true; r.maxAlternatives = 5; r.continuous = continuous;
  const finals = [];
  let interim = '', done = false, timer = null, stopAsked = false, stopRef = null, watch = 0, lastHeard = 0, resumed = false;
  const keepGoing = expectWords > 0 && !continuous;
  const text = () => (finals.map(a => a[0].text).join(' ') + ' ' + interim).trim();
  const heardWords = () => text().split(/\s+/).filter(Boolean).length;
  const promise = new Promise(resolve => {
    const finish = res => { if (done) return; done = true; clearTimeout(timer); clearInterval(watch); try { r.abort(); } catch { /* ok */ } resolve(res); };
    // Combina as alternativas de cada trecho (até 8 versões completas da frase).
    const result = () => {
      const segs = finals.slice();
      if (interim) segs.push([{ text: interim, conf: 0 }]);
      if (segs.length === 1) return segs[0];
      let combos = [{ text: '', conf: 0, n: 0 }];
      for (const alts of segs) {
        const next = [];
        for (const c of combos) for (const a of alts.slice(0, 3)) next.push({ text: (c.text + ' ' + a.text).trim(), conf: c.conf + (a.conf || 0), n: c.n + 1 });
        next.sort((x, y) => y.conf - x.conf);
        combos = next.slice(0, 8);
      }
      return combos.map(c => ({ text: c.text, conf: c.n ? c.conf / c.n : 0 }));
    };
    r.onresult = e => {
      interim = '';
      lastHeard = Date.now();
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const res = e.results[i];
        if (res.isFinal) {
          const alts = [];
          for (let k = 0; k < res.length; k++) alts.push({ text: res[k].transcript, conf: res[k].confidence || 0 });
          finals.push(alts);
        } else interim += res[0].transcript;
      }
      if (onInterim) onInterim(text());
    };
    r.onerror = e => {
      if ((e.error === 'aborted' || e.error === 'no-speech') && (finals.length || interim)) return finish({ ok: true, alts: result() });
      finish({ ok: false, error: ERR[e.error] || 'service' });
    };
    r.onend = () => {
      if (done) return;
      const left = maxMs - (Date.now() - t0);
      if (continuous && !stopAsked && left > 500) { try { r.start(); return; } catch { /* encerra */ } }
      // Parou numa pausa antes de a frase acabar: continua ouvindo.
      if (keepGoing && !stopAsked && left > 800 && heardWords() > 0 && heardWords() < Math.ceil(expectWords * 0.75) && Date.now() - lastHeard < endSilenceMs) {
        if (interim) { finals.push([{ text: interim, conf: 0 }]); interim = ''; }
        try { r.start(); resumed = true; return; } catch { /* encerra */ }
      }
      if (finals.length || interim) finish({ ok: true, alts: result() });
      else finish({ ok: false, error: stopAsked ? 'aborted' : 'no-speech' });
    };
    const t0 = Date.now();
    if (keepGoing) watch = setInterval(() => {
      if (resumed && !stopAsked && Date.now() - lastHeard > endSilenceMs) { stopAsked = true; try { r.stop(); } catch { /* ok */ } setTimeout(() => finish(finals.length || interim ? { ok: true, alts: result() } : { ok: false, error: 'no-speech' }), 1500); }
    }, 250);
    // Se o serviço travar e não responder depois de parar, encerra mesmo assim.
    const hardStop = () => {
      stopAsked = true;
      try { r.stop(); } catch { /* ok */ }
      setTimeout(() => finish(finals.length || interim ? { ok: true, alts: result() } : { ok: false, error: 'timeout' }), 2500);
    };
    try { r.start(); } catch { finish({ ok: false, error: 'service' }); }
    timer = setTimeout(hardStop, maxMs);
    stopRef = hardStop;
  });
  return { promise, stop: () => (stopRef ? stopRef() : null) };
}

// Gravação do microfone (para ouvir a própria voz e para o reconhecimento no aparelho).
// autoStop: para sozinho ~1,7 s depois que a pessoa termina de falar.
export function record({ maxMs = 9000, onLevel = null, autoStop = false } = {}) {
  let stopAsked = false, doStop = () => { stopAsked = true; };
  const promise = (async () => {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia || typeof MediaRecorder === 'undefined') return { ok: false, error: 'nomic' };
    let stream;
    try { stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } }); }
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
        const an = ac.createAnalyser(); an.fftSize = 512;
        ac.createMediaStreamSource(stream).connect(an);
        const buf = new Uint8Array(an.fftSize);
        let spoke = false, quietSince = 0;
        const level = () => { an.getByteTimeDomainData(buf); let m = 0; for (const v of buf) m = Math.max(m, Math.abs(v - 128)); return m / 128; };
        if (onLevel) { const tick = () => { onLevel(level()); raf = requestAnimationFrame(tick); }; tick(); }
        if (autoStop) iv = setInterval(() => {
          const l = level(), now = Date.now();
          if (l > 0.1) { spoke = true; quietSince = 0; }
          else if (spoke && l < 0.04) { if (!quietSince) quietSince = now; else if (now - quietSince > 1700 && now - t0 > 900) doStop(); }
        }, 100);
      } catch { /* sem medidor */ }
    }
    const stopped = new Promise(res => { mr.onstop = res; });
    mr.start(250);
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

let engine = 'auto';
let localOK = true;
export const voice = {
  get recognition() { return webOK && engine !== 'local'; },
  get canRecord() { return typeof navigator !== 'undefined' && !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia) && typeof MediaRecorder !== 'undefined'; },
  get local() { return localOK && this.canRecord && localSupported(); },
  get denied() { return denied; },
  // Algum jeito de reconhecer a fala (navegador ou no aparelho)?
  get understands() { return !denied && (this.recognition || this.local); },
  setEngine(e) { engine = ['auto', 'web', 'local'].includes(e) ? e : 'auto'; },
  get engine() { return engine; },
  available() { return !denied && (this.recognition || this.canRecord); },
  // Ouve a pessoa. Resultado: {ok, alts} | {ok:false, error, rec?}
  listen(opts = {}) {
    if (denied) return { promise: Promise.resolve({ ok: false, error: 'denied' }), stop() {} };
    if (this.recognition) {
      const h = recognize(opts);
      const promise = h.promise.then(r => {
        if (r.ok) return r;
        if (r.error === 'denied') denied = true;
        if (r.error === 'service' || r.error === 'network' || r.error === 'unsupported' || r.error === 'timeout') { webOK = false; return { ok: false, error: 'switch' }; }
        return r;
      });
      return { promise, stop: h.stop };
    }
    if (this.canRecord) {
      const useLocal = this.local && engine !== 'web';
      const h = record({ ...opts, autoStop: useLocal ? opts.autoStop !== false : !!opts.autoStop });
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
