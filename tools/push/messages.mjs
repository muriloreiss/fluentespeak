// Texto do lembrete diário: sempre algo concreto e útil (sequência em risco, frases quase
// esquecidas, a próxima lição), nunca uma mensagem genérica de "tutorial".
// f: campos de push/{uid} (streak, lastDay, due, nx, nc); day: dia de hoje no fuso da pessoa.
export function reminderText(f, day) {
  const streak = f.streak || 0, lastDay = f.lastDay || 0, due = f.due || 0, nx = String(f.nx || '').trim(), nc = f.nc || 0;
  const keep = streak > 1 && lastDay === day - 1;
  const quick = due >= 3 ? `Revise ${due} frases (uns 3 minutos)` : nx ? `Faça a lição “${nx}”` : 'Faça 5 minutos de estudo';
  if (keep) return { title: `🔥 Sua sequência de ${streak} dias acaba hoje`, body: `${quick} e mantenha o fogo aceso.` };
  // Alterna entre revisão e lição nova para a mensagem não ficar sempre igual.
  const preferReview = due >= 5 && (day % 2 === 0 || !nx);
  if (preferReview) return { title: `${due} frases estão quase esquecidas`, body: 'Uma revisão rápida agora fixa elas na memória de vez.' };
  if (nx) return { title: `Próxima lição: ${nx}`, body: lastDay && day - lastDay > 3 ? `Faz ${day - lastDay} dias. Volte com uma lição curta, uns 6 minutos.` : 'Leva uns 6 minutos. Bora continuar?' };
  if (due >= 1) return { title: `${due} ${due === 1 ? 'frase para revisar' : 'frases para revisar'}`, body: 'Revisar no momento certo é o que faz o inglês ficar na memória.' };
  return { title: 'Seu inglês de hoje', body: nc ? `Você já sabe ${nc} frases. 5 minutos hoje e amanhã você lembra de todas.` : '5 minutos hoje já fazem diferença. Comece pela primeira lição.' };
}

// Avisos de amigos (alerts/). n = primeiro nome de quem mandou; x = detalhe curto; age = minutos desde o envio.
// Convite (inv): x = "m:<partida>" (sala com amigo) ou "d:<líder>" (dupla ranqueada).
const FRESH_INV = 10;
export const ALERT_TEXT = {
  friend: n => [`${n} adicionou você`, 'Vocês agora são amigos no Fluente Speak.'],
  req: n => [`${n} mandou um pedido de amizade`, 'Abra Amigos para aceitar.'],
  ok: n => [`${n} aceitou seu pedido`, 'Agora vocês disputam o ranking da semana.'],
  duel: (n, x) => [`${n} desafiou você`, x ? `${x} pontos para bater em 5 perguntas.` : '5 perguntas valendo pontos. Topa?'],
  duelr: n => [`${n} respondeu seu desafio`, 'Abra o app para ver quem ganhou.'],
  pass: n => [`${n} passou você no ranking`, 'Uma lição rápida já pode te colocar na frente de novo.'],
  inv: (n, x, age = 0) => (age > FRESH_INV ? [`${n} te chamou para jogar`, 'Toque para chamar de volta e jogar agora.']
    : String(x || '').startsWith('d:') ? [`${n} te chamou para fazer dupla`, 'Toque para entrar na dupla da ranqueada.']
      : [`${n} te chamou para jogar`, 'A sala está aberta. Toque para entrar!']),
  msg: (n, x) => [n, x || 'Mandou uma mensagem para você.'],
  chal: (n, x) => [`${n} te desafiou`, x ? `${x}: tente bater o placar!` : 'Tente bater o placar!'],
  chalr: n => [`${n} respondeu seu desafio`, 'Veja quem ganhou.']
};
// Onde o aviso abre no app: convite recente abre a sala/dupla; mensagem abre a conversa com a pessoa.
const okId = s => /^[A-Za-z0-9_-]{1,128}$/.test(String(s || ''));
export function alertUrl(kind, x = '', from = '', age = 0) {
  x = String(x || '');
  if (kind === 'inv' && age <= FRESH_INV && x.startsWith('m:') && okId(x.slice(2))) return `#/match/${x.slice(2)}`;
  if (kind === 'inv' && age <= FRESH_INV && x.startsWith('d:') && okId(x.slice(2))) return `#/play/duo/${x.slice(2)}`;
  if ((kind === 'inv' || kind === 'msg') && okId(from)) return `#/chat/${from}`;
  return ['inv', 'msg', 'chal', 'chalr'].includes(kind) ? '#/social' : '#/friends';
}

// Resumo da semana (domingo à noite): p = perfil público (weekXP/week), f = push/{uid}.
export function weeklyText(f, p, wk) {
  const xp = p && p.week === wk ? p.weekXP || 0 : 0, streak = f.streak || 0;
  if (!xp) return { title: 'Sua semana de inglês', body: 'Semana nova começa amanhã. 5 minutos por dia já fazem diferença.' };
  return { title: `Sua semana: ${xp} XP`, body: streak > 1 ? `${streak} dias seguidos de estudo. Continue assim na semana que vem!` : 'Bom trabalho! Na semana que vem, tente estudar todos os dias.' };
}
// Quem está na zona de queda do grupo da liga agora (para avisar no domingo).
// league: { uid: { grp, week, tier } }; xpOf(uid) = XP da semana; zones(n) = { up, down }.
export function dangerZone(league, xpOf, cur, zones) {
  const groups = {};
  for (const [u, L] of Object.entries(league)) if (L && L.grp && L.week === cur) (groups[L.grp] ||= []).push(u);
  const out = {};
  for (const uids of Object.values(groups)) {
    const rows = uids.map(u => ({ u, xp: xpOf(u) })).sort((a, b) => b.xp - a.xp || (a.u < b.u ? -1 : 1));
    const { down } = zones(rows.length);
    if (!down) continue;
    rows.forEach((r, i) => {
      if (i < rows.length - down || !(league[r.u].tier > 0)) return;
      const safe = rows[rows.length - down - 1];
      out[r.u] = { pos: i + 1, n: rows.length, need: Math.max(1, (safe ? safe.xp : 0) - r.xp + 1) };
    });
  }
  return out;
}
export const leagueText = d => ({ title: 'Cuidado: zona de queda na liga', body: `Você está em ${d.pos}º de ${d.n}. Ganhe ${d.need} XP até a meia-noite para não cair de divisão.` });
