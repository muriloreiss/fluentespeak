// Aviso para todos os alunos (escrito no painel do administrador; fica em config/notice na nuvem).
import { cloudUser, fsGetMany } from './cloud.js';

let cache = { at: 0, v: null };
export const NOTICE_TTL = 10 * 60 * 1000;

// { id, text } do aviso atual, ou null. Lê a nuvem no máximo a cada 10 minutos.
export async function getNotice(force = false) {
  if (!cloudUser()) return null;
  if (!force && cache.at && Date.now() - cache.at < NOTICE_TTL) return cache.v;
  try {
    const v = (await fsGetMany(['config/notice']))['config/notice'];
    cache = { at: Date.now(), v: v && v.text && String(v.text).trim() ? { id: String(v.id || ''), text: String(v.text) } : null };
  } catch { /* sem internet ou sem permissão: mantém o que já sabia */ }
  return cache.v;
}
export function setNoticeCache(v) { cache = { at: Date.now(), v }; }
