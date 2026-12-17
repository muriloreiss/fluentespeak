// "Ative os avisos": aparece na conversa e na tela social quando os avisos deste aparelho estão
// desligados, para a pessoa saber na hora quando um amigo manda mensagem ou chama para jogar.
// A permissão de avisos é de cada aparelho, então "Agora não" fica guardado só neste aparelho.
import { app, save } from '../state.js';
import { icon } from '../ui/icons.js';
import { toast } from '../ui/dom.js';
import { enableFriendAlerts, notifySupport, NOTIFY_HELP } from '../reminder.js';

const KEY = 'fluente2027.alcta';
export const alertsOn = () => app.s.social.alerts !== false && typeof Notification !== 'undefined' && Notification.permission === 'granted';
const snoozed = () => { try { return Date.now() - (+localStorage.getItem(KEY) || 0) < 3 * 86400000; } catch { return false; } };

export function mountAlertsCta(box) {
  if (!box || alertsOn() || snoozed() || notifySupport() === 'unsupported') return;
  box.hidden = false;
  box.innerHTML = `<div class="al-cta">${icon('bell')}<div class="grow"><b>Ative os avisos</b><span class="tiny muted">Saiba na hora quando um amigo mandar mensagem ou te chamar para jogar.</span></div>
    <button class="btn sm primary" type="button" data-alon>Ativar</button><button class="icon-btn sm" type="button" data-aloff aria-label="Agora não">${icon('x', 'sm')}</button></div>`;
  box.querySelector('[data-aloff]').addEventListener('click', () => { try { localStorage.setItem(KEY, String(Date.now())); } catch { /* ok */ } box.hidden = true; box.innerHTML = ''; });
  box.querySelector('[data-alon]').addEventListener('click', async e => {
    e.currentTarget.disabled = true;
    const r = await enableFriendAlerts();
    save(true);
    if (r.ok) { toast('Avisos ligados! Você vai saber quando seus amigos te chamarem.', { kind: 'ok', emoji: '🔔', ms: 4500 }); box.hidden = true; box.innerHTML = ''; return; }
    toast(NOTIFY_HELP[r.why] || NOTIFY_HELP.error, { ms: 9000 });
    const b = box.querySelector('[data-alon]'); if (b) b.disabled = false;
  });
}
