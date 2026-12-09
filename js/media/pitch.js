// Espelho de pronúncia: curva de entonação (frequência da voz) da pessoa x do modelo.
import { decodeTo } from './whisper.js';

// Frequência fundamental por janela de 40 ms (passo de 10 ms); null = silêncio ou sem voz.
export function pitchTrack(pcm, rate = 8000) {
  const frame = Math.round(rate * 0.04), hop = Math.round(rate * 0.01);
  const minLag = Math.floor(rate / 400), maxLag = Math.floor(rate / 70);
  const out = [];
  for (let s = 0; s + frame + maxLag < pcm.length; s += hop) {
    let en = 0;
    for (let i = 0; i < frame; i++) en += pcm[s + i] * pcm[s + i];
    if (Math.sqrt(en / frame) < 0.012) { out.push(null); continue; }
    let best = 0, bestLag = 0;
    for (let lag = minLag; lag <= maxLag; lag++) {
      let x = 0, e2 = 0;
      for (let i = 0; i < frame; i++) { const b = pcm[s + i + lag]; x += pcm[s + i] * b; e2 += b * b; }
      const r = x / Math.sqrt(en * e2 + 1e-9);
      if (r > best) { best = r; bestLag = lag; }
    }
    out.push(best > 0.6 ? rate / bestLag : null);
  }
  // Remove saltos de oitava e suaviza.
  const vals = out.filter(v => v).sort((a, b) => a - b);
  const med = vals.length ? vals[vals.length >> 1] : 0;
  const clean = out.map(v => (v && med && v < med * 1.8 && v > med * 0.55 ? v : null));
  return clean.map((v, i) => {
    if (v == null) return null;
    const w = [clean[i - 1], v, clean[i + 1]].filter(x => x != null).sort((a, b) => a - b);
    return w[w.length >> 1];
  });
}
// Curva em semitons relativa à mediana da própria voz (compara a "música", não o tom).
export function toSemitones(track) {
  const vals = track.filter(v => v).sort((a, b) => a - b);
  if (vals.length < 5) return null;
  const med = vals[vals.length >> 1];
  let a = 0, b = track.length - 1;
  while (a < b && track[a] == null) a++;
  while (b > a && track[b] == null) b--;
  return track.slice(a, b + 1).map(v => (v ? 12 * Math.log2(v / med) : null));
}
export async function contourFromBlob(blob) {
  const pcm = await decodeTo(blob, 8000);
  return toSemitones(pitchTrack(pcm, 8000));
}
// Desenha as duas curvas, cada uma esticada para a largura toda.
export function drawContours(canvas, curves) {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const W = canvas.clientWidth || 600, H = canvas.clientHeight || 140;
  canvas.width = W * dpr; canvas.height = H * dpr;
  const g = canvas.getContext('2d');
  g.scale(dpr, dpr);
  g.clearRect(0, 0, W, H);
  const css = getComputedStyle(document.documentElement);
  g.strokeStyle = css.getPropertyValue('--line').trim() || '#888';
  g.lineWidth = 1;
  g.beginPath(); g.moveTo(0, H / 2); g.lineTo(W, H / 2); g.stroke();
  for (const { data, color, width } of curves) {
    if (!data || data.length < 2) continue;
    g.strokeStyle = color; g.lineWidth = width; g.lineJoin = 'round'; g.lineCap = 'round';
    g.beginPath();
    let pen = false;
    data.forEach((v, i) => {
      if (v == null) { pen = false; return; }
      const x = 8 + (i / (data.length - 1)) * (W - 16);
      const y = H / 2 - Math.max(-9, Math.min(9, v)) * (H / 2 - 10) / 9;
      if (pen) g.lineTo(x, y); else { g.moveTo(x, y); pen = true; }
    });
    g.stroke();
  }
}
