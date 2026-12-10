// Reconhecimento de fala no próprio aparelho (Whisper base.en em WebAssembly, com o tiny.en de reserva).
// Funciona offline depois do primeiro uso e em qualquer navegador moderno, inclusive no iPhone.
const BASE = new URL('../../vendor/', import.meta.url).href;
let pipeP = null;
let ready = false;

export function localSupported() {
  return typeof WebAssembly === 'object' && !!(window.AudioContext || window.webkitAudioContext) && !!(window.OfflineAudioContext || window.webkitOfflineAudioContext);
}
export const localReady = () => ready;

// Modelo "base" (mais preciso com sotaque brasileiro); se o aparelho não der conta, usa o "tiny".
const MODELS = ['whisper-base.en', 'whisper-tiny.en'];
export function loadWhisper(onProgress) {
  if (!pipeP) {
    pipeP = (async () => {
      const T = await import(BASE + 'transformers/transformers.min.js');
      T.env.allowRemoteModels = false;
      T.env.allowLocalModels = true;
      T.env.localModelPath = BASE + 'models/';
      T.env.useBrowserCache = false;
      T.env.backends.onnx.wasm.wasmPaths = BASE + 'transformers/';
      T.env.backends.onnx.wasm.numThreads = self.crossOriginIsolated ? Math.min(4, navigator.hardwareConcurrency || 2) : 1;
      let last = null;
      for (const name of MODELS) {
        const files = {};
        try {
          const asr = await T.pipeline('automatic-speech-recognition', name, {
            dtype: { encoder_model: 'q8', decoder_model_merged: 'q8' },
            device: 'wasm',
            progress_callback: p => {
              if (!onProgress || !p || !p.file) return;
              if (p.total) files[p.file] = [p.loaded || 0, p.total];
              const tot = Object.values(files).reduce((a, [, t]) => a + t, 0), got = Object.values(files).reduce((a, [l]) => a + l, 0);
              if (tot) onProgress(got / tot);
            }
          });
          ready = true;
          return asr;
        } catch (e) { last = e; console.warn('Modelo de voz indisponível:', name, e); }
      }
      throw last || new Error('whisper');
    })().catch(e => { pipeP = null; throw e; });
  }
  return pipeP;
}

const toPCM16k = blob => decodeTo(blob, 16000);
// Decodifica um áudio (gravação ou arquivo) para mono na taxa pedida.
export async function decodeTo(blob, rate = 16000) {
  const buf = await blob.arrayBuffer();
  const AC = window.AudioContext || window.webkitAudioContext;
  const ctx = new AC();
  let audio;
  try { audio = await new Promise((res, rej) => { const p = ctx.decodeAudioData(buf, res, rej); if (p && p.then) p.then(res, rej); }); }
  finally { try { ctx.close(); } catch { /* ok */ } }
  const len = Math.max(1, Math.ceil(audio.duration * rate));
  const OAC = window.OfflineAudioContext || window.webkitOfflineAudioContext;
  const off = new OAC(1, len, rate);
  const src = off.createBufferSource();
  src.buffer = audio; src.connect(off.destination); src.start(0);
  const out = await new Promise((res, rej) => { off.oncomplete = e => res(e.renderedBuffer); const p = off.startRendering(); if (p && p.then) p.then(res, rej); });
  return out.getChannelData(0);
}

// Ajusta o volume (fala baixa vira fala clara) e corta o silêncio do começo e do fim,
// que é onde o reconhecimento costuma inventar palavras.
export function tidy(pcm) {
  let peak = 0;
  for (let i = 0; i < pcm.length; i++) { const a = Math.abs(pcm[i]); if (a > peak) peak = a; }
  if (peak < 0.003) return pcm;
  const thr = Math.max(0.01, peak * 0.06), pad = 4000;
  let a = 0, b = pcm.length - 1;
  while (a < pcm.length && Math.abs(pcm[a]) < thr) a++;
  while (b > a && Math.abs(pcm[b]) < thr) b--;
  const out = pcm.slice(Math.max(0, a - pad), Math.min(pcm.length, b + pad));
  const g = Math.min(10, 0.9 / peak);
  if (g > 1.05) for (let i = 0; i < out.length; i++) out[i] *= g;
  return out;
}

// Transcreve uma gravação. Retorna '' se não houver fala.
export async function transcribe(blob, onProgress) {
  const asr = await loadWhisper(onProgress);
  const pcm = tidy(await toPCM16k(blob));
  if (pcm.length < 4000) return '';
  const opts = pcm.length > 16000 * 28 ? { chunk_length_s: 30, stride_length_s: 5 } : {};
  const out = await asr(pcm, opts);
  const text = String((out && out.text) || '').replace(/\[[^\]]*\]|\([^)]*\)/g, ' ').replace(/\s+/g, ' ').trim();
  return /^[^a-z0-9]*$/i.test(text) ? '' : text;
}
