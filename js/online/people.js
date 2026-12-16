// Amigos com nome, foto e se estão online (para o chat, os convites e a aba Amigos).
import { app } from '../state.js';
import { fsGetMany, cloudUser } from '../cloud.js';
import { presenceOf } from './net.js';
import { esc } from '../core/util.js';
import { icon } from '../ui/icons.js';

let cache = { at: 0, list: [] };
export const friendIds = () => ((app.s.social && app.s.social.friends) || []).filter(Boolean);
export async function friends({ force = false, live = true } = {}) {
  const ids = friendIds();
  if (!cloudUser() || !ids.length) return [];
  if (!force && Date.now() - cache.at < 60000 && cache.list.length === ids.length) return cache.list;
  let got = {};
  try { got = await fsGetMany(ids.flatMap(u => [`profiles/${u}`, `people/${u}`])); } catch { /* sem nomes */ }
  const pres = live ? await presenceOf(ids).catch(() => ({})) : {};
  const list = ids.map(uid => {
    const p = got[`profiles/${uid}`] || got[`people/${uid}`] || {};
    const pr = pres[uid] || {};
    return { uid, name: String(p.name || 'Amigo').trim(), first: String(p.name || 'Amigo').trim().split(/\s+/)[0], photo: p.photo || '', level: p.level || '', streak: p.streak || 0, on: !!pr.on, st: pr.st || '', seen: pr.t || 0 };
  }).sort((a, b) => (b.on - a.on) || (b.seen - a.seen) || a.name.localeCompare(b.name));
  cache = { at: Date.now(), list };
  return list;
}
export const friendById = uid => cache.list.find(f => f.uid === uid) || null;

export const safePhoto = p => typeof p === 'string' && /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(p) && p.length < 200000;
const COLORS = ['#7B88FF', '#FF7A59', '#22C55E', '#F5B523', '#EC4899', '#0EA5B7', '#A96BFF'];
const hue = uid => COLORS[[...String(uid)].reduce((a, c) => a + c.charCodeAt(0), 0) % COLORS.length];
// Foto (ou inicial) com o anel de "online" (como as fotos de perfil das redes sociais).
export function face(f, cls = '') {
  const inner = safePhoto(f.photo) ? `<img src="${esc(f.photo)}" alt="">` : `<span>${esc((f.first || f.name || '?')[0].toUpperCase())}</span>`;
  return `<span class="pf ${cls}${f.on ? ' on' : ''}" style="--pc:${hue(f.uid)}">${inner}${f.on ? '<i class="pf-dot" aria-label="online"></i>' : ''}</span>`;
}
export const statusText = f => (f.on ? (f.st === 'match' ? 'Jogando agora' : f.st === 'queue' ? 'Procurando partida' : 'Online') : f.seen ? `Visto ${ago(f.seen)}` : '');
function ago(t) {
  const m = Math.round((Date.now() - t) / 60000);
  if (m < 60) return `há ${Math.max(1, m)} min`;
  const h = Math.round(m / 60);
  if (h < 24) return `há ${h} h`;
  const d = Math.round(h / 24);
  return d === 1 ? 'ontem' : `há ${d} dias`;
}
export const addFriendBtn = () => `<a class="btn primary" href="#/friends/add">${icon('plus', 'sm')} Adicionar amigos</a>`;
