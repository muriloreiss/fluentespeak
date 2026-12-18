// Dificuldade de um texto em inglês (fórmula de Flesch-Kincaid: tamanho das frases e das palavras).
// Usada para conferir se o texto que a IA criou combina com o nível escolhido.
export function syllables(w) {
  w = String(w).toLowerCase().replace(/[^a-z]/g, '');
  if (!w) return 0;
  if (w.length <= 3) return 1;
  w = w.replace(/(?:[^laeiouy]es|ed|[^laeiouy]e)$/, '').replace(/^y/, '');
  const m = w.match(/[aeiouy]{1,2}/g);
  return Math.max(1, m ? m.length : 1);
}
export function grade(text) {
  const t = String(text || '');
  const sents = t.split(/[.!?]+(?:\s|$)/).map(x => x.trim()).filter(x => /[a-z]/i.test(x));
  const words = t.match(/[A-Za-z][A-Za-z'-]*/g) || [];
  if (!words.length || !sents.length) return { grade: 0, wps: 0, spw: 0, long: 0 };
  const syl = words.reduce((a, w) => a + syllables(w), 0);
  const wps = words.length / sents.length, spw = syl / words.length;
  const long = words.filter(w => syllables(w) >= 3).length / words.length;
  return { grade: 0.39 * wps + 11.8 * spw - 15.59, wps, spw, long };
}
// Limite de dificuldade por nível (C1 e C2 não têm teto).
export const MAX_GRADE = { A1: 4.5, A2: 6.5, B1: 9, B2: 12 };
// Parte das palavras com 3 sílabas ou mais (palavras "difíceis").
export const MAX_LONG = { A1: 0.12, A2: 0.15, B1: 0.19, B2: 0.24 };
export function fits(text, lv) {
  const g = grade(text), max = MAX_GRADE[lv];
  return { ...g, ok: !max || (g.grade <= max && g.long <= MAX_LONG[lv]) };
}
// Perguntas em que a resposta certa é claramente a maior opção (fica fácil "chutar").
export function longestGiveaway(qs) {
  let n = 0;
  for (const q of qs || []) {
    const len = (q.options || []).map(o => String(o).length);
    const c = len[q.answer], others = len.filter((_, i) => i !== q.answer);
    if (others.length && c > Math.max(...others) * 1.15) n++;
  }
  return n;
}
