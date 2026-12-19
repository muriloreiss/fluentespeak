// Componentes de interface: avisos, janelas, confete, balão de tradução, anel e barra.
import { esc } from '../core/util.js';
import { icon, emoName } from './icons.js';

export const $ = (s, r = document) => r.querySelector(s);
export const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));

let box = null;
export function toast(msg, { kind = '', ms = 3000, action = null, onAction = null, emoji = '' } = {}) {
  box = box || document.getElementById('toasts');
  if (!box) return () => {};
  while (box.children.length >= 3) box.firstChild.remove();
  const el = document.createElement('div');
  el.className = 'toast ' + kind;
  el.setAttribute('role', 'status');
  const ic = emoji ? emoName(emoji, 'info') : kind === 'ok' ? 'check' : kind === 'bad' ? 'alert' : '';
  el.innerHTML = `${ic ? `<span class="t-ic">${icon(ic, 'sm')}</span>` : ''}<span class="t-msg">${esc(msg)}</span>${action ? `<button class="t-act">${esc(action)}</button>` : ''}`;
  box.appendChild(el);
  let closed = false;
  const close = () => { if (closed) return; closed = true; el.classList.add('out'); setTimeout(() => el.remove(), 260); };
  if (action) el.querySelector('.t-act').addEventListener('click', () => { close(); if (onAction) onAction(); });
  setTimeout(close, ms);
  return close;
}

export function modal({ title = '', body = '', actions = [{ label: 'OK', kind: 'primary', value: true }], dismiss = true, onMount = null }) {
  return new Promise(resolve => {
    const wrap = document.createElement('div');
    wrap.className = 'modal-wrap';
    wrap.innerHTML = `<div class="modal" role="dialog" aria-modal="true">${title ? `<h3>${esc(title)}</h3>` : ''}<div class="m-body">${body}</div>${actions.length ? `<div class="m-actions">${actions.map((a, i) => `<button class="btn ${a.kind || ''}" data-mi="${i}">${esc(a.label)}</button>`).join('')}</div>` : ''}</div>`;
    document.body.appendChild(wrap);
    const prev = document.activeElement;
    requestAnimationFrame(() => wrap.classList.add('in'));
    let done = false;
    const close = v => {
      if (done) return;
      done = true;
      wrap.classList.remove('in');
      document.removeEventListener('keydown', onKey, true);
      window.removeEventListener('hashchange', onHash);
      setTimeout(() => wrap.remove(), 220);
      try { if (prev && prev.focus) prev.focus({ preventScroll: true }); } catch { /* ok */ }
      resolve(v);
    };
    const onKey = e => { if (e.key === 'Escape' && dismiss) { e.stopPropagation(); close(null); } };
    document.addEventListener('keydown', onKey, true);
    // Voltar (botão do celular) ou trocar de tela com a janela aberta: ela fecha junto (não fica por cima da outra tela).
    const onHash = () => close(null);
    window.addEventListener('hashchange', onHash);
    wrap.addEventListener('click', e => {
      const b = e.target.closest('[data-mi]');
      if (b) {
        const a = actions[+b.dataset.mi];
        const v = typeof a.value === 'function' ? a.value(wrap) : a.value;
        if (v === undefined) return;
        close(v);
      } else if (dismiss && e.target === wrap) close(null);
    });
    if (onMount) onMount(wrap, close);
    const f = wrap.querySelector('input, textarea') || wrap.querySelector('.btn.primary') || wrap.querySelector('.btn');
    if (f) setTimeout(() => { try { f.focus({ preventScroll: true }); } catch { /* ok */ } }, 60);
  });
}
export function confirmBox(title, text, ok = 'Confirmar', danger = false) {
  return modal({ title, body: `<p>${esc(text)}</p>`, actions: [{ label: 'Cancelar', value: false }, { label: ok, kind: danger ? 'bad' : 'primary', value: true }] });
}

export function confetti(n = 120) {
  try { if (matchMedia('(prefers-reduced-motion: reduce)').matches) return; } catch { /* ok */ }
  const c = document.createElement('canvas');
  c.id = 'confetti';
  document.body.appendChild(c);
  const dpr = Math.min(2, window.devicePixelRatio || 1), W = innerWidth, H = innerHeight;
  c.width = W * dpr; c.height = H * dpr; c.style.width = W + 'px'; c.style.height = H + 'px';
  const x = c.getContext('2d');
  if (!x) { c.remove(); return; }
  x.scale(dpr, dpr);
  const colors = ['#7C5CFF', '#4F8CFF', '#22C55E', '#FFC83D', '#FF5D8F', '#FF7A2F'];
  const ps = Array.from({ length: n }, () => ({ x: W / 2 + (Math.random() - 0.5) * W * 0.4, y: H * 0.38, vx: (Math.random() - 0.5) * 13, vy: -Math.random() * 14 - 4, r: Math.random() * 6 + 4, a: Math.random() * 6, va: (Math.random() - 0.5) * 0.3, c: colors[(Math.random() * colors.length) | 0] }));
  let t = 0;
  const step = () => {
    t++;
    x.clearRect(0, 0, W, H);
    for (const p of ps) {
      p.vy += 0.35; p.vx *= 0.99; p.x += p.vx; p.y += p.vy; p.a += p.va;
      x.save(); x.translate(p.x, p.y); x.rotate(p.a); x.globalAlpha = Math.max(0, 1 - t / 110); x.fillStyle = p.c;
      x.fillRect(-p.r / 2, -p.r / 3, p.r, p.r * 0.66); x.restore();
    }
    if (t < 110) requestAnimationFrame(step); else c.remove();
  };
  requestAnimationFrame(step);
}

let pop = null;
export function closePop() {
  if (pop) { pop.remove(); pop = null; }
  $$('.w.hl').forEach(w => w.classList.remove('hl'));
}
export function popover(anchor, html) {
  closePop();
  const el = document.createElement('div');
  el.className = 'pop';
  el.innerHTML = html;
  document.body.appendChild(el);
  pop = el;
  const r = anchor.getBoundingClientRect(), pw = el.offsetWidth, ph = el.offsetHeight;
  const left = Math.min(Math.max(12, r.left + r.width / 2 - pw / 2), innerWidth - pw - 12);
  let top = r.bottom + 8;
  if (top + ph > innerHeight - 12) top = Math.max(12, r.top - ph - 8);
  el.style.left = left + 'px';
  el.style.top = top + 'px';
  return el;
}
if (typeof document !== 'undefined') {
  document.addEventListener('pointerdown', e => { if (pop && !pop.contains(e.target) && !e.target.closest('.w')) closePop(); }, true);
  window.addEventListener('scroll', () => closePop(), { passive: true, capture: true });
  window.addEventListener('resize', () => closePop());
}

export function ring(p, label = '', { size = 64, w = 7, cls = '' } = {}) {
  const r = (size - w) / 2, c = 2 * Math.PI * r, off = c * (1 - Math.max(0, Math.min(1, p || 0)));
  return `<div class="ring ${cls}" style="width:${size}px;height:${size}px"><svg viewBox="0 0 ${size} ${size}"><circle class="rb" cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke-width="${w}"/><circle class="rf" cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke-width="${w}" stroke-linecap="round" stroke-dasharray="${c.toFixed(1)}" stroke-dashoffset="${off.toFixed(1)}"/></svg><b>${label}</b></div>`;
}
export const bar = (p, cls = '') => `<div class="bar ${cls}"><i style="width:${Math.round(Math.max(0, Math.min(1, p || 0)) * 100)}%"></i></div>`;
export function xpFloat(n, anchor) {
  try {
    const r = anchor ? anchor.getBoundingClientRect() : { left: innerWidth / 2, top: innerHeight / 2, width: 0 };
    const el = document.createElement('div');
    el.className = 'xp-float';
    el.textContent = `+${n} XP`;
    el.style.left = (r.left + r.width / 2 - 30) + 'px';
    el.style.top = (r.top - 10) + 'px';
    document.body.appendChild(el);
    setTimeout(() => el.remove(), 1000);
  } catch { /* ok */ }
}
// Baixa um arquivo gerado no aparelho.
export function downloadText(name, text, type = 'application/json') {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = document.createElement('a');
  a.href = url; a.download = name; a.rel = 'noopener';
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}
