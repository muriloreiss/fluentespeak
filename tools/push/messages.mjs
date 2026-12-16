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
