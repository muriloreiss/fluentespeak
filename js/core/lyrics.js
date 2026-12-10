// Letras sincronizadas: leitura do formato LRC e alinhamento com a letra colada pela pessoa.
import { normalize } from './text.js';

export function parseLRC(txt) {
  const out = [];
  for (const line of String(txt || '').split(/\r?\n/)) {
    const tags = [...line.matchAll(/\[(\d+):(\d+(?:\.\d+)?)\]/g)];
    if (!tags.length) continue;
    const text = line.replace(/\[[^\]]*\]/g, '').trim();
    if (!text) continue;
    for (const m of tags) out.push({ t: Math.round((+m[1] * 60 + +m[2]) * 100) / 100, en: text });
  }
  return out.sort((a, b) => a.t - b.t);
}
const toks = s => normalize(s).split(' ').filter(Boolean);
export function lineSim(a, b) {
  const A = toks(a), B = toks(b);
  if (!A.length || !B.length) return 0;
  const used = new Set();
  let hit = 0;
  for (const w of A) { const k = B.findIndex((x, i) => !used.has(i) && x === w); if (k >= 0) { used.add(k); hit++; } }
  return 2 * hit / (A.length + B.length);
}
// Casa as linhas da pessoa com as linhas sincronizadas (na ordem) e devolve o tempo de cada uma.
export function alignTimes(lines, lrc) {
  const n = lines.length, m = lrc.length;
  const D = Array.from({ length: n + 1 }, () => new Float32Array(m + 1));
  const B = Array.from({ length: n + 1 }, () => new Uint8Array(m + 1));
  for (let i = 1; i <= n; i++) {
    for (let j = 1; j <= m; j++) {
      const s = lineSim(lines[i - 1], lrc[j - 1].en);
      const d = s >= 0.5 ? D[i - 1][j - 1] + s : -1, u = D[i - 1][j], l = D[i][j - 1];
      if (d >= u && d >= l) { D[i][j] = d; B[i][j] = 1; } else if (u >= l) { D[i][j] = u; B[i][j] = 2; } else { D[i][j] = l; B[i][j] = 3; }
    }
  }
  const t = new Array(n).fill(null);
  for (let i = n, j = m; i > 0 && j > 0;) {
    if (B[i][j] === 1) { t[i - 1] = lrc[j - 1].t; i--; j--; } else if (B[i][j] === 2) i--; else j--;
  }
  const matched = t.filter(x => x != null).length;
  // Linhas sem par (uma frase que só a pessoa colou): tempo estimado entre as vizinhas.
  const known = t.slice();
  for (let k = 0; k < n; k++) {
    if (known[k] != null) continue;
    let a = k - 1; while (a >= 0 && known[a] == null) a--;
    let b = k + 1; while (b < n && known[b] == null) b++;
    if (a >= 0 && b < n) t[k] = Math.round((known[a] + (known[b] - known[a]) * (k - a) / (b - a)) * 10) / 10;
  }
  return { t, ratio: n ? matched / n : 0 };
}
export const cleanTitle = s => String(s || '')
  .replace(/[([]([^)\]]*?(official|oficial|video|vídeo|audio|áudio|lyric|lyrics|letra|clipe|clip|hd|4k|remaster|visualizer|legendad|tradu)[^)\]]*)[)\]]/gi, ' ')
  .replace(/\b(official (music )?video|lyric video|lyrics?|legendado|tradução|traducao)\b/gi, ' ')
  .replace(/\s*[|•｜].*$/, '').replace(/["“”]/g, '').replace(/\s{2,}/g, ' ').trim();
export const cleanAuthor = s => String(s || '').replace(/vevo$/i, '').replace(/\s*-\s*topic$/i, '').replace(/\bofficial\b/i, '').trim();
