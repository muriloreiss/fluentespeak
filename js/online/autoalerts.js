// Avisos de amigos sem a pessoa precisar ligar nada: no primeiro toque numa tela de amigos,
// conversa ou partida, o app já pede a permissão do aparelho (o celular sempre mostra o
// "Permitir" uma vez — é regra do sistema) e inscreve o aparelho. Quem já permitiu antes é
// inscrito sozinho (syncPush). Se a pessoa fechar o pedido, pergunta de novo só depois de 3 dias.
import { app, save } from '../state.js';
import { toast } from '../ui/dom.js';
import { enableFriendAlerts, notifySupport } from '../reminder.js';

const KEY = 'fluente2027.alask';
const SOCIAL = /^#\/(social|friends|chat|play|match)/;
const recent = () => { try { return Date.now() - (+localStorage.getItem(KEY) || 0) < 3 * 86400000; } catch { return false; } };
const mark = () => { try { localStorage.setItem(KEY, String(Date.now())); } catch { /* ok */ } };

export function shouldAsk(s = app.s, hash = location.hash) {
  if (!s || !s.social || !s.social.on || s.social.alerts === false) return false;
  if (!SOCIAL.test(hash || '')) return false;
  if (notifySupport() !== 'ok' || Notification.permission !== 'default') return false;
  return !recent();
}

let armed = false;
export function armAutoAlerts() {
  if (armed || typeof document === 'undefined') return;
  armed = true;
  // Fase de captura: o pedido sai dentro do próprio toque (Safari e Firefox exigem isso).
  document.addEventListener('click', e => {
    // Na janela de "Privacidade e avisos" a pessoa decide pelo botão de lá.
    if (e.target && e.target.closest && e.target.closest('[role="dialog"], .modal')) return;
    if (!shouldAsk()) return;
    mark();
    enableFriendAlerts().then(r => {
      save(true);
      if (r.ok) toast('Pronto! Você vai saber na hora quando um amigo te chamar.', { kind: 'ok', emoji: '🔔', ms: 4000 });
    }).catch(() => {});
  }, true);
}
