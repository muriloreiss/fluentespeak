// Chat só com mensagens prontas: protege (ninguém escreve o que quiser) sem ficar chato.
// Cada mensagem está em inglês com a tradução: conversar também ensina.
// {modo} é trocado pelo nome do jogo escolhido (k termina em "_g").

export const CATS = [
  { id: 'convite', t: 'Convidar', ic: 'gamepad' },
  { id: 'partida', t: 'Partida', ic: 'zap' },
  { id: 'reacao', t: 'Reações', ic: 'flame' },
  { id: 'estudo', t: 'Estudo', ic: 'book' },
  { id: 'oi', t: 'Conversa', ic: 'chat' }
];

export const MSGS = [
  // convites
  { k: 'play', c: 'convite', en: 'Wanna play?', pt: 'Bora jogar?' },
  { k: 'free', c: 'convite', en: 'Are you free now?', pt: 'Está disponível agora?' },
  { k: 'play_g', c: 'convite', en: "Let's play {mode}!", pt: 'Vamos jogar {modo}!' },
  { k: 'ranked', c: 'convite', en: 'Ranked match together?', pt: 'Bora uma ranqueada?' },
  { k: 'duo', c: 'convite', en: 'Be my duo?', pt: 'Faz dupla comigo?' },
  { k: 'quick', c: 'convite', en: 'Quick match?', pt: 'Partida rápida?' },
  { k: 'vsbots', c: 'convite', en: "Let's team up against the bots!", pt: 'Vamos jogar juntos contra os robôs!' },
  { k: 'online', c: 'convite', en: "I'm online now!", pt: 'Estou online agora!' },
  { k: 'in5', c: 'convite', en: 'Give me 5 minutes.', pt: 'Me dá 5 minutos.' },
  { k: 'later', c: 'convite', en: "Let's play later!", pt: 'Jogamos mais tarde!' },
  { k: 'tonight', c: 'convite', en: 'Tonight?', pt: 'Hoje à noite?' },
  { k: 'yes', c: 'convite', en: "Yes, let's go!", pt: 'Sim, bora!' },
  { k: 'notnow', c: 'convite', en: 'Not now, sorry.', pt: 'Agora não, desculpa.' },
  { k: 'imin', c: 'convite', en: "I'm in!", pt: 'Tô dentro!' },
  // partida (lobby e votação)
  { k: 'vote_g', c: 'partida', en: 'Vote for {mode}!', pt: 'Vota em {modo}!' },
  { k: 'ready', c: 'partida', en: 'Ready!', pt: 'Pronto!' },
  { k: 'luck', c: 'partida', en: 'Good luck!', pt: 'Boa sorte!' },
  { k: 'fun', c: 'partida', en: 'Have fun!', pt: 'Divirta-se!' },
  { k: 'letsgo', c: 'partida', en: "Let's go!", pt: 'Vamos nessa!' },
  { k: 'wait', c: 'partida', en: 'Wait for me!', pt: 'Me espera!' },
  { k: 'brb', c: 'partida', en: 'Be right back.', pt: 'Já volto.' },
  { k: 'rematch', c: 'partida', en: 'Rematch?', pt: 'Revanche?' },
  { k: 'onemore', c: 'partida', en: 'One more?', pt: 'Mais uma?' },
  { k: 'gg', c: 'partida', en: 'Good game!', pt: 'Bom jogo!' },
  { k: 'wellplayed', c: 'partida', en: 'Well played!', pt: 'Mandou bem!' },
  { k: 'nexttime', c: 'partida', en: "I'll get you next time!", pt: 'Na próxima eu ganho!' },
  { k: 'youwin', c: 'partida', en: 'You win this time.', pt: 'Dessa vez foi você.' },
  { k: 'wasfun', c: 'partida', en: 'That was fun!', pt: 'Foi divertido!' },
  // reações
  { k: 'nice', c: 'reacao', en: 'Nice!', pt: 'Boa!' },
  { k: 'wow', c: 'reacao', en: 'Wow!', pt: 'Uau!' },
  { k: 'close', c: 'reacao', en: 'So close!', pt: 'Quase!' },
  { k: 'comeback', c: 'reacao', en: "Let's turn it around!", pt: 'Vamos virar!' },
  { k: 'fast', c: 'reacao', en: 'So fast!', pt: 'Que rapidez!' },
  { k: 'oops', c: 'reacao', en: 'Oops!', pt: 'Ops!' },
  { k: 'team', c: 'reacao', en: 'Great teamwork!', pt: 'Que time!' },
  { k: 'gopartner', c: 'reacao', en: 'Go, partner!', pt: 'Vai, dupla!' },
  { k: 'haha', c: 'reacao', en: 'Haha!', pt: 'Kkkk!' },
  { k: 'e_clap', c: 'reacao', en: '👏', pt: 'Aplausos' },
  { k: 'e_fire', c: 'reacao', en: '🔥', pt: 'Pegando fogo' },
  { k: 'e_wow', c: 'reacao', en: '😮', pt: 'Surpresa' },
  { k: 'e_lol', c: 'reacao', en: '😂', pt: 'Risada' },
  { k: 'e_strong', c: 'reacao', en: '💪', pt: 'Força' },
  { k: 'e_heart', c: 'reacao', en: '❤️', pt: 'Coração' },
  { k: 'e_ok', c: 'reacao', en: '👍', pt: 'Joinha' },
  // estudo
  { k: 'study', c: 'estudo', en: "Let's study together?", pt: 'Vamos estudar juntos?' },
  { k: 'studied', c: 'estudo', en: 'Did you study today?', pt: 'Já estudou hoje?' },
  { k: 'streak', c: 'estudo', en: "Don't lose your streak!", pt: 'Não perde a sequência!' },
  { k: 'lesson', c: 'estudo', en: 'I just finished a lesson!', pt: 'Acabei de terminar uma lição!' },
  { k: 'levelup', c: 'estudo', en: 'I leveled up!', pt: 'Subi de nível!' },
  { k: 'keepgoing', c: 'estudo', en: 'Keep going!', pt: 'Continua assim!' },
  { k: 'onfire', c: 'estudo', en: "You're on fire!", pt: 'Você está voando!' },
  { k: 'congrats', c: 'estudo', en: 'Congratulations!', pt: 'Parabéns!' },
  { k: 'proud', c: 'estudo', en: "I'm proud of you!", pt: 'Tenho orgulho de você!' },
  { k: 'learning', c: 'estudo', en: "I'm learning a lot!", pt: 'Estou aprendendo muito!' },
  { k: 'review', c: 'estudo', en: 'Time to review!', pt: 'Hora de revisar!' },
  { k: 'goal', c: 'estudo', en: 'I hit my daily goal!', pt: 'Bati minha meta do dia!' },
  // conversa
  { k: 'hi', c: 'oi', en: 'Hi!', pt: 'Oi!' },
  { k: 'morning', c: 'oi', en: 'Good morning!', pt: 'Bom dia!' },
  { k: 'afternoon', c: 'oi', en: 'Good afternoon!', pt: 'Boa tarde!' },
  { k: 'night', c: 'oi', en: 'Good night!', pt: 'Boa noite!' },
  { k: 'howru', c: 'oi', en: 'How are you?', pt: 'Tudo bem?' },
  { k: 'good', c: 'oi', en: "I'm good, thanks!", pt: 'Tudo ótimo, valeu!' },
  { k: 'thanks', c: 'oi', en: 'Thanks!', pt: 'Valeu!' },
  { k: 'welcome', c: 'oi', en: "You're welcome!", pt: 'De nada!' },
  { k: 'missyou', c: 'oi', en: 'Long time no see!', pt: 'Quanto tempo!' },
  { k: 'bye', c: 'oi', en: 'See you!', pt: 'Até mais!' },
  { k: 'ok', c: 'oi', en: 'OK!', pt: 'Beleza!' },
  { k: 'sorry', c: 'oi', en: 'Sorry!', pt: 'Foi mal!' }
];
export const MSG = Object.fromEntries(MSGS.map(m => [m.k, m]));
// Reações rápidas que aparecem durante a partida (um toque).
export const QUICK_MATCH = ['nice', 'wow', 'close', 'comeback', 'gg', 'e_clap', 'e_fire', 'e_lol'];

// Texto de uma mensagem com o nome do jogo (gameName: id → nome).
export function render(k, a = '', gameName = x => x) {
  const m = MSG[k];
  if (!m) return null;
  const g = a ? gameName(a) : '';
  return { en: m.en.replace('{mode}', g), pt: m.pt.replace('{modo}', g), emoji: k.startsWith('e_'), m };
}
