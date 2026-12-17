// Avisos para o celular de um amigo (alerts/<para>_<de>_<tipo>). O robô do GitHub (tools/push/send.mjs)
// lê esses avisos a cada 15 minutos e manda a notificação para quem ativou os avisos; quem abre o app
// antes disso já vê tudo na tela, então os avisos para mim são apagados ao abrir.
//   friend: adicionou você · req: pediu amizade · ok: aceitou o pedido · duel: desafiou você
//   duelr: respondeu seu desafio · pass: passou você no ranking da semana
import { myUid, fsSet, fsQuery, fsDelete } from './cloud.js';

//   inv: chamou para jogar · msg: mensagem pronta · chal: desafio com minijogo · chalr: respondeu o desafio
export const ALERT_KINDS = ['friend', 'req', 'ok', 'duel', 'duelr', 'pass', 'inv', 'msg', 'chal', 'chalr'];

export async function sendAlert(to, kind, x = '') {
  const me = myUid();
  if (!me || !to || to === me || !ALERT_KINDS.includes(kind)) return false;
  try { await fsSet(`alerts/${to}_${me}_${kind}`, { to, from: me, kind, at: Date.now(), x: String(x).slice(0, 80) }); return true; }
  catch { return false; }
}

// Apaga um aviso para mim que já vi no app (o robô não manda de novo). Se não existe, tudo bem.
export async function dropAlert(from, kind) {
  const me = myUid();
  if (!me || !from || !ALERT_KINDS.includes(kind)) return;
  try { await fsDelete(`alerts/${me}_${from}_${kind}`); } catch { /* já foi enviado ou não existe */ }
}

let lastClear = 0;
export async function clearMyAlerts() {
  const me = myUid();
  if (!me || Date.now() - lastClear < 120000) return;
  lastClear = Date.now();
  try {
    const list = await fsQuery('alerts', 'to', 'EQUAL', me, 30);
    await Promise.all(list.map(a => fsDelete(`alerts/${a.id}`).catch(() => {})));
  } catch { /* sem internet: o robô avisa e apaga depois */ }
}
