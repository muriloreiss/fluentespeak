// Motor dos jogos: tela cheia com vidas, placar e barra; efeitos (pontos voando, confete, tremida);
// fases com estrelas; resultado; e as frases que a pessoa já estudou para usar nos jogos.
import { app, save, addXP, addTime, bump, achievements, activity } from '../state.js';
import { C, ensureItems, loadModule, loadDict, nextStep, glossFocus } from '../content.js';
import { esc, shuffle } from '../core/util.js';
import { normalize } from '../core/text.js';
import { icon } from '../ui/icons.js';
import { sfx } from '../media/sfx.js';
import { say, stopSpeech } from '../media/tts.js';
import { GAMES, N_LV, gameOf, starsAt, unlocked, daily, DAILY_XP } from './list.js';
import { go } from '../app.js';

// Partida online: a tela da partida coloca aqui { items, score(v), done(res, x), quit() }.
// Com ela ligada, todos jogam com as mesmas frases, o placar vai ao vivo para os outros e o fim
// da partida é decidido pela tela da partida (sem estrelas nem fases).
export const MP = { cur: null };

// ---------- frases para os jogos ----------
let poolCache = null;
export async function pool() {
  if (MP.cur && MP.cur.items) return MP.cur.items;
  const s = app.s;
  const key = Object.keys(s.cards).length;
  if (poolCache && poolCache.key === key) return poolCache.items;
  await ensureItems(Object.keys(s.cards));
  await loadDict();
  let items = Object.keys(s.cards).map(id => C.items[id]).filter(x => x && x.en && x.pt);
  if (items.length < 40) {
    // Pouca coisa estudada: completa com os primeiros módulos e o módulo atual.
    const st = nextStep(s);
    const mids = new Set(C.modList.slice(0, 3).map(m => m.id));
    if (st) mids.add(st.type === 'lesson' ? st.lesson.mod : st.mod.id);
    for (const mid of mids) { await loadModule(mid); C.mods[mid].lessons.forEach(l => items.push(...(C.lessons[l.id].items || []))); }
  }
  const u = new Map();
  for (const i of items) { glossFocus(i); u.set(i.id, i); }
  poolCache = { key, items: [...u.values()] };
  return poolCache.items;
}
// Frases do tamanho certo para a dificuldade (d de 0 a 1): fases altas usam frases mais longas.
export function byLen(items, d, { min = 2, max = 14, need = 8 } = {}) {
  let lo = Math.max(min, 2 + Math.round(d * 4)), hi = Math.min(max, 5 + Math.round(d * 7));
  let out = items.filter(i => i.nw >= lo && i.nw <= hi);
  while (out.length < need && (lo > min || hi < max)) { lo = Math.max(min, lo - 1); hi = Math.min(max, hi + 1); out = items.filter(i => i.nw >= lo && i.nw <= hi); }
  return out;
}
// Distrator: outra tradução que não seja igual à certa.
export function other(items, it, key = 'pt') {
  const want = normalize(it[key]);
  const cands = items.filter(x => x !== it && normalize(x[key]) !== want);
  return cands.length ? cands[Math.floor(Math.random() * cands.length)] : null;
}
export const sayEn = (t, rate = 1) => say(t, { rate: rate * (app.s.settings.rate || 1), accent: app.s.settings.accent });

// ---------- tela do jogo ----------
// Cria a tela e devolve o "x" que cada jogo recebe: hud, área do jogo, temporizadores e done().
export function mount(el, g, n, { isDaily = false } = {}) {
  const d = g.lv > 1 ? (n - 1) / (N_LV - 1) : 0;
  el.innerHTML = `<div class="gm gc-${g.c}">
    <div class="gm-top">
      <button class="gm-x" type="button" data-quit aria-label="Sair do jogo">${icon('x')}</button>
      <div class="gm-bar" aria-hidden="true"><i></i></div>
      <div class="gm-lives" aria-label="Vidas"></div>
      <div class="gm-score" aria-live="polite"><b>0</b></div>
    </div>
    <div class="gm-sub"><span>${isDaily ? `${icon('calendar', 'sm')} Desafio do dia · ` : ''}${esc(g.t)}${g.lv > 1 ? ` · Fase ${n}` : ''}</span><span class="gm-goal"></span><span class="gm-combo"></span></div>
    <div class="gm-body"></div>
  </div>`;
  const root = el.querySelector('.gm'), body = root.querySelector('.gm-body');
  const timers = new Set(), frames = new Set(), offs = [];
  let alive = true, score = 0, lives = 0, maxLives = 0, ended = false;
  const x = {
    g, n, d, el, root, body, isDaily, t0: Date.now(),
    get alive() { return alive && root.isConnected; },
    every(fn, ms) { const t = setInterval(() => { if (x.alive) fn(); }, ms); timers.add(t); return t; },
    later(fn, ms) { const t = setTimeout(() => { timers.delete(t); if (x.alive) fn(); }, ms); timers.add(t); return t; },
    stop(t) { clearInterval(t); clearTimeout(t); timers.delete(t); },
    // Ouvinte fora da área do jogo (teclado): sai sozinho quando a partida acaba ou a tela muda.
    on(t, type, fn, opt) { t.addEventListener(type, fn, opt); offs.push(() => t.removeEventListener(type, fn, opt)); },
    frame(fn) {
      let last = performance.now(), id;
      const loop = now => { frames.delete(id); if (!x.alive) return; const dt = Math.min(0.05, (now - last) / 1000); last = now; if (fn(dt) !== false) { id = requestAnimationFrame(loop); frames.add(id); } };
      id = requestAnimationFrame(loop); frames.add(id);
    },
    get score() { return score; },
    set score(v) { score = Math.max(0, Math.round(v)); const b = root.querySelector('.gm-score b'); b.textContent = score; b.classList.remove('bump'); void b.offsetWidth; b.classList.add('bump'); if (MP.cur) MP.cur.score(score); },
    // Pontos com o número voando do lugar do acerto.
    add(pts, at) { x.score = score + pts; if (at && pts) x.pop(`+${pts}`, at, 'up'); },
    lives(nl) {
      maxLives = nl; lives = nl;
      root.querySelector('.gm-lives').innerHTML = Array.from({ length: nl }, () => `<span class="hl">${icon('heart', 'sm')}</span>`).join('');
    },
    get left() { return lives; },
    // Perde uma vida; devolve quantas sobram.
    hurt() {
      if (lives <= 0) return 0;
      lives--;
      const hs = root.querySelectorAll('.gm-lives .hl');
      const h = hs[lives]; if (h) h.classList.add('lost');
      x.shake(); sfx.hit();
      if (navigator.vibrate) try { navigator.vibrate(60); } catch { /* sem vibração */ }
      return lives;
    },
    bar(frac, warn = 0.25) { const i = root.querySelector('.gm-bar i'); i.style.width = Math.max(0, Math.min(1, frac)) * 100 + '%'; root.querySelector('.gm-bar').classList.toggle('low', frac <= warn); },
    goal(t) { root.querySelector('.gm-goal').innerHTML = t ? `${icon('target', 'sm')} ${esc(t)}` : ''; },
    combo(c) { const e = root.querySelector('.gm-combo'); e.innerHTML = c >= 3 ? `${icon('flame', 'sm')} ${c} seguidas` : ''; if (c >= 3 && c % 5 === 0) sfx.combo(); },
    pop(text, at, cls = '') {
      const r = root.getBoundingClientRect(), a = at.getBoundingClientRect ? at.getBoundingClientRect() : at;
      const p = document.createElement('span');
      p.className = 'gm-pop ' + cls; p.textContent = text;
      p.style.left = (a.left - r.left + (a.width || 0) / 2) + 'px'; p.style.top = (a.top - r.top + (a.height || 0) / 2) + 'px';
      root.appendChild(p); setTimeout(() => p.remove(), 900);
    },
    burst(at, k = 14) {
      const r = root.getBoundingClientRect(), a = at.getBoundingClientRect();
      const cx = a.left - r.left + a.width / 2, cy = a.top - r.top + a.height / 2;
      for (let i = 0; i < k; i++) {
        const p = document.createElement('i');
        const ang = (Math.PI * 2 * i) / k + Math.random() * 0.5, dist = 40 + Math.random() * 50;
        p.className = 'gm-bit'; p.style.left = cx + 'px'; p.style.top = cy + 'px';
        p.style.setProperty('--tx', Math.cos(ang) * dist + 'px'); p.style.setProperty('--ty', Math.sin(ang) * dist + 'px');
        p.style.setProperty('--h', Math.floor(Math.random() * 360));
        root.appendChild(p); setTimeout(() => p.remove(), 700);
      }
    },
    shake(t = root) { t.classList.remove('gm-shake'); void t.offsetWidth; t.classList.add('gm-shake'); },
    empty(msg) { body.innerHTML = `<div class="gm-empty">${icon('book')}<p>${esc(msg || 'Aprenda mais algumas frases nas Lições para liberar este jogo.')}</p><a class="btn primary" href="#/path">Ir para as Lições</a></div>`; },
    // Fim da partida: res = { score, stars (0 a 3), label }.
    done(res) {
      if (ended) return; ended = true;
      x.cleanup(false);
      if (MP.cur) return MP.cur.done(res, x);
      finish(x, res);
    },
    cleanup(all = true) {
      alive = alive && !all;
      timers.forEach(t => { clearInterval(t); clearTimeout(t); }); timers.clear();
      frames.forEach(f => cancelAnimationFrame(f)); frames.clear();
      offs.splice(0).forEach(f => f());
      if (all) { alive = false; stopSpeech(); }
    }
  };
  root.querySelector('[data-quit]').addEventListener('click', () => {
    if (MP.cur) return MP.cur.quit();
    if (!ended && score > 0 && !confirm('Sair do jogo? A partida não será salva.')) return;
    location.hash = isDaily || g.lv === 1 ? '#/games' : `#/games/${g.id}`;
  });
  x.bar(1);
  return x;
}

// Tela de começo: explica o jogo e espera o toque (o toque também libera o áudio no celular).
export function intro(x, { goal = '' } = {}) {
  if (MP.cur) return Promise.resolve();
  return new Promise(resolve => {
    const g = x.g;
    const ov = document.createElement('div');
    ov.className = 'gm-ov';
    ov.innerHTML = `<div class="gm-card">
      <div class="gm-ic">${icon(g.ic)}</div>
      <h2>${esc(g.t)}${g.lv > 1 ? `<small>Fase ${x.n} de ${g.lv}</small>` : ''}</h2>
      <p>${esc(g.how)}</p>
      ${goal ? `<p class="gm-goal-big">${icon('target', 'sm')} ${esc(goal)}</p>` : ''}
      <button class="btn primary lg block" type="button" data-go>${icon('play', 'sm')} Começar</button>
    </div>`;
    x.root.appendChild(ov);
    const b = ov.querySelector('[data-go]');
    const go = () => {
      ov.querySelector('.gm-card').innerHTML = '<div class="gm-count">3</div>';
      const c = ov.querySelector('.gm-count');
      let k = 3; sfx.tick();
      const t = x.every(() => {
        k--;
        if (k > 0) { c.textContent = k; c.style.animation = 'none'; void c.offsetWidth; c.style.animation = ''; sfx.tick(); return; }
        x.stop(t); ov.remove(); resolve();
      }, 520);
    };
    b.addEventListener('click', go, { once: true });
    setTimeout(() => b.focus(), 60);
  });
}

// Estrelas por vidas que sobraram (perdeu todas = 0).
export const starsByLives = left => Math.max(0, Math.min(3, left));
// Estrelas por pontos em relação à meta da fase.
export const starsByGoal = (score, goal) => (score >= goal ? 3 : score >= goal * 0.7 ? 2 : score >= goal * 0.4 ? 1 : 0);

// ---------- fim da partida ----------
function finish(x, { score, stars, label = 'pontos' }) {
  const s = app.s, g = x.g, n = x.n;
  s.stats.gameStars = s.stats.gameStars || {};
  s.stats.gameBest = s.stats.gameBest || {};
  s.stats.gameDays = s.stats.gameDays || {};
  const before = starsAt(s, g.id, n), wasOpen = unlocked(s, g.id);
  if (stars > before) s.stats.gameStars[`${g.id}:${n}`] = stars;
  const rec = score > (s.stats.gameBest[g.id] || 0);
  if (rec) s.stats.gameBest[g.id] = score;
  s.stats.games++;
  let gain = stars ? Math.min(40, 6 + stars * 6 + Math.min(10, Math.floor(score / 15))) : 4;
  let bonus = 0;
  if (x.isDaily && stars > 0 && !s.stats.gameDays[app.today]) { s.stats.gameDays[app.today] = stars; bonus = DAILY_XP; }
  addXP(gain + bonus); bump('games'); activity(); addTime(Math.max(5, (Date.now() - x.t0) / 1000)); achievements(); save(true);
  const opened = unlocked(s, g.id) > wasOpen && g.lv > 1;
  const hasNext = g.lv > 1 && n < g.lv && stars > 0;
  const title = stars === 3 ? 'Perfeito!' : stars === 2 ? 'Mandou bem!' : stars === 1 ? 'Fase concluída' : 'Não foi dessa vez';
  const ov = document.createElement('div');
  ov.className = 'gm-ov gm-end';
  ov.innerHTML = `<div class="gm-card">
    <div class="gm-stars">${[1, 2, 3].map(i => `<span class="gs${i <= stars ? ' on' : ''}" style="--i:${i}">${icon('star')}</span>`).join('')}</div>
    <h2>${title}</h2>
    <div class="gm-final">${score}</div>
    <p class="muted">${esc(label)}${rec && score > 0 ? ' · <b class="gm-rec">novo recorde!</b>' : ''}</p>
    <p class="gm-xp">${icon('zap', 'sm')} +${gain} XP${bonus ? ` <span class="gm-bonus">+${bonus} do desafio do dia</span>` : ''}</p>
    ${opened ? `<p class="gm-open">${icon('lock', 'sm')} Fase ${n + 1} liberada!</p>` : ''}
    ${!stars && g.lv > 1 ? '<p class="small muted">Conquiste pelo menos 1 estrela para liberar a próxima fase.</p>' : ''}
    <div class="gm-acts">
      ${hasNext && !x.isDaily ? `<a class="btn primary lg block" href="#/game/${g.id}/${n + 1}">Próxima fase ${icon('right', 'sm')}</a>` : ''}
      <button class="btn ${hasNext && !x.isDaily ? '' : 'primary lg '}block" type="button" data-again>${icon('repeat', 'sm')} Jogar de novo</button>
      <a class="btn ghost block" href="${x.isDaily || g.lv === 1 ? '#/games' : `#/games/${g.id}`}">${x.isDaily || g.lv === 1 ? 'Outros jogos' : 'Ver fases'}</a>
    </div></div>`;
  x.root.appendChild(ov);
  if (stars > 0) { sfx.done(); if (stars === 3) setTimeout(() => sfx.level(), 600); } else sfx.bad();
  if (stars === 3) setTimeout(() => { const st = ov.querySelector('.gm-stars'); if (st && st.isConnected) x.burst(st, 22); }, 700);
  ov.querySelector('[data-again]').addEventListener('click', () => go(location.hash));
}

export { GAMES, gameOf, daily };
