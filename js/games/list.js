// Lista dos jogos e o progresso de cada um (fases liberadas e estrelas).
// Fica separado dos jogos para a tela de jogos abrir sem carregar o código de todos eles.
export const N_LV = 12;

// c: cor do jogo (classe gc-*); lv: quantas fases (1 = jogo sem fases, só recorde).
export const GAMES = [
  { id: 'rain', t: 'Chuva de palavras', d: 'Destrua as palavras antes que cheguem ao chão', ic: 'cloud', c: 'sky', lv: N_LV, novo: true,
    how: 'Palavras em inglês caem do céu. Toque na tradução certa da palavra mais baixa antes que ela chegue ao chão.' },
  { id: 'flash', t: 'Tradução rápida', d: 'A tradução está certa? Responda antes do tempo acabar', ic: 'zap', c: 'gold', lv: N_LV,
    how: 'Aparece uma frase em inglês e uma tradução. Toque em Certo ou Errado (ou arraste o cartão). Acertos dão mais tempo.' },
  { id: 'pairs', t: 'Jogo da memória', d: 'Vire as cartas e encontre os pares', ic: 'layers', c: 'pink', lv: N_LV,
    how: 'Vire duas cartas por vez e encontre cada palavra em inglês com a sua tradução. Quanto menos jogadas, mais estrelas.' },
  { id: 'gap', t: 'Corrida das frases', d: 'Complete as frases e chegue antes do rival', ic: 'rocket', c: 'orange', lv: N_LV,
    how: 'Cada frase completada leva o seu foguete para frente. O rival não para: chegue primeiro!' },
  { id: 'build', t: 'Montar frases', d: 'Monte a frase em inglês com os blocos', ic: 'puzzle', c: 'violet', lv: N_LV,
    how: 'Toque nos blocos na ordem certa para montar a frase em inglês. Nas fases altas aparecem blocos que sobram.' },
  { id: 'dictation', t: 'Ditado relâmpago', d: 'Ouça e monte a frase sem ver o texto', ic: 'headphones', c: 'brand', lv: N_LV, novo: true, audio: true,
    how: 'Você só ouve a frase. Monte com os blocos o que ouviu. Dá para ouvir de novo poucas vezes.' },
  { id: 'errors', t: 'Caça ao erro', d: 'Ache o erro que todo brasileiro comete', ic: 'search', c: 'red', lv: N_LV,
    how: 'Cada frase tem uma palavra errada. Toque nela antes do tempo acabar e veja a explicação.' },
  { id: 'ear', t: 'Sons parecidos', d: 'Ship ou sheep? O áudio vai acelerando', ic: 'ear', c: 'teal', lv: N_LV, audio: true,
    how: 'Ouça a palavra e escolha qual foi dita. A cada rodada o áudio fica mais rápido.' },
  { id: 'spell', t: 'Ortografia', d: 'Ouça a palavra e escreva letra por letra', ic: 'type', c: 'green', lv: N_LV, audio: true,
    how: 'Ouça a palavra e escreva. Os quadrinhos mostram quantas letras ela tem. Dicas custam pontos.' },
  { id: 'speak', t: 'Fala rápida', d: 'Leia em voz alta e ganhe pontos pela pronúncia', ic: 'mic', c: 'violet', lv: N_LV, novo: true, mic: true,
    how: 'Leia a frase em voz alta. Quanto melhor a pronúncia, mais pontos. Pronúncia ruim tira uma vida.' },
  { id: 'survival', t: 'Sobrevivência', d: 'Perguntas sem fim, 3 vidas e cada vez mais rápido', ic: 'flame', c: 'fire', lv: 1, novo: true,
    how: 'Perguntas de todos os tipos, uma atrás da outra, com cada vez menos tempo. Você tem 3 vidas. Até onde você chega?' }
];
export const gameOf = id => GAMES.find(g => g.id === id);

const stars = s => (s && s.stats && s.stats.gameStars) || {};
export const starsAt = (s, id, n) => stars(s)[`${id}:${n}`] || 0;
// Fase liberada mais alta: a primeira ainda sem estrela (a fase 1 está sempre liberada).
export function unlocked(s, id) {
  const g = gameOf(id), max = g ? g.lv : N_LV;
  let n = 1;
  while (n < max && starsAt(s, id, n) > 0) n++;
  return n;
}
export function totalStars(s, id) {
  const g = gameOf(id);
  if (!g) return 0;
  let t = 0;
  for (let n = 1; n <= g.lv; n++) t += starsAt(s, id, n);
  return t;
}
export const maxStars = () => GAMES.reduce((t, g) => t + g.lv * 3, 0);
export const allStars = s => GAMES.reduce((t, g) => t + totalStars(s, g.id), 0);

// Desafio do dia: um jogo diferente a cada dia, numa fase um pouco acima de onde a pessoa está.
export function daily(s, day) {
  const noA = !!(s && s.settings && s.settings.noAudio);
  const list = GAMES.filter(g => g.lv > 1 && !g.mic && !(noA && g.audio));
  const g = list[((day % list.length) + list.length) % list.length];
  const n = Math.min(g.lv, Math.max(3, unlocked(s, g.id)));
  const got = ((s && s.stats && s.stats.gameDays) || {})[day] || 0;
  return { g, n, done: got > 0, stars: got };
}
export const DAILY_XP = 30;
// Aviso no cartão do jogo quando ele depende de algo que a pessoa desligou (áudio ou microfone).
export function needNote(s, g) {
  if (g.audio && s && s.settings && s.settings.noAudio) return 'precisa de áudio';
  if (g.mic && s && s.ui && (s.ui.micOffUntil || 0) > Date.now() + 86400000) return 'precisa de microfone';
  return '';
}
