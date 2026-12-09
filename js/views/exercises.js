// Os tipos de exercício do player. Cada um devolve { html, foot, mount(root, api), check?() }.
import { C, glossFocus } from '../content.js';
import { app } from '../state.js';
import { shuffle, esc } from '../core/util.js';
import { normalize, checkAnswer, findFocus, words, lookup } from '../core/text.js';
import { sent, sayBtn, grammarCard, mountSpeak } from '../ui/widgets.js';
import { icon, glyph, noEmoji } from '../ui/icons.js';
import { say } from '../media/tts.js';
import { sfx } from '../media/sfx.js';

const isWord = w => !!(C.dict && lookup(C.dict, w));
export const playItem = (it, rate = 1) => say(it.en, { rate: rate * (app.s.settings.rate || 1), accent: app.s.settings.accent });
const cap = s => s.charAt(0).toUpperCase() + s.slice(1);
const low = s => (/^I($|['’ ])/.test(s) ? s : s.charAt(0).toLowerCase() + s.slice(1));

function poolFor(it) {
  const all = Object.values(C.items).filter(x => x.id !== it.id && x.en && x.pt && !x.id.startsWith('yt:'));
  const same = all.filter(x => x.mod && x.mod === it.mod);
  return same.length >= 6 ? same : all;
}
function distract(it, n, key) {
  const seen = new Set([normalize(it[key])]);
  const L = it[key].length;
  const cands = shuffle(poolFor(it)).sort((a, b) => Math.abs(a[key].length - L) - Math.abs(b[key].length - L)).slice(0, 16);
  const out = [];
  for (const x of shuffle(cands)) {
    const k = normalize(x[key]);
    if (!k || seen.has(k)) continue;
    seen.add(k); out.push(x[key]);
    if (out.length >= n) break;
  }
  return out;
}
// Palavras extras para o banco de peças (mantendo maiúsculas corretas).
function distractWords(it, toks, n) {
  const have = new Set(toks.map(t => t.toLowerCase()));
  const pool = [];
  for (const x of shuffle(poolFor(it)).slice(0, 30)) {
    words(x.en).forEach((w, i) => {
      const k = w.toLowerCase();
      if (have.has(k) || /\d/.test(w)) return;
      if (i === 0 && !/^I($|')/.test(w)) w = low(w);
      pool.push(w); have.add(k);
    });
  }
  return shuffle(pool).slice(0, n);
}

function mcEx(spec, it, key, head, onMount) {
  if (!spec.o) spec.o = shuffle([it[key], ...distract(it, 3, key)]);
  const correct = spec.o.indexOf(it[key]);
  return {
    foot: 'none',
    html: `${head}<div class="opts">${spec.o.map((o, i) => `<button class="opt" type="button" data-i="${i}"><span class="k">${i + 1}</span><span>${esc(o)}</span></button>`).join('')}</div>`,
    mount(root, api) {
      root.querySelectorAll('.opt').forEach(b => b.addEventListener('click', () => {
        const i = +b.dataset.i;
        root.querySelectorAll('.opt').forEach(x => {
          x.disabled = true;
          const k = +x.dataset.i;
          x.classList.add(k === correct ? 'ok' : x === b ? 'bad' : 'dim');
        });
        api.submit({ ok: i === correct, given: key === 'en' ? spec.o[i] : null });
      }));
      if (onMount) onMount(root, api);
    }
  };
}

const listenHero = it => `<div class="listen-hero"><button class="say-btn" type="button" data-main data-say="${esc(it.en)}" aria-label="Ouvir">${icon('vol')}</button>${sayBtn(it.en, { slow: true })}</div>`;

function introEx(it, ctx) {
  return {
    foot: 'continue',
    html: `<div class="ex-label"><span class="chip new">${icon('sparkles', 'sm')} Frase nova</span></div>
      <div class="big-en"><button class="say-btn" type="button" data-main data-say="${esc(it.en)}" aria-label="Ouvir">${icon('vol')}</button><div>${sent(it.en, { id: it.id })}</div></div>
      <div class="ex-pt" style="margin:10px 0 0 64px">${esc(it.pt)}</div>
      <div class="row wrap" style="margin:18px 0 0 64px">${sayBtn(it.en, { slow: true, sm: true })}${ctx.speak ? `<button class="btn sm" type="button" data-rep>${icon('mic', 'sm')} Repetir em voz alta</button>` : ''}</div>
      <div data-speak></div>
      <p class="tiny muted" style="margin:18px 0 0 64px">Dica: toque em qualquer palavra para ver a tradução.</p>`,
    mount(root) {
      if (app.s.settings.autoplay) playItem(it);
      const rep = root.querySelector('[data-rep]');
      if (rep) rep.addEventListener('click', () => {
        rep.remove();
        const box = root.querySelector('[data-speak]');
        const sp = mountSpeak(box, { targets: [it.en], maxTries: 3, onDone: () => {} });
        sp.start();
      });
    }
  };
}

function gapEx(spec, it) {
  const f = findFocus(it.en, it.f);
  const before = it.en.slice(0, f.start), after = it.en.slice(f.end);
  const atStart = !/[\p{L}\p{N}]/u.test(before);
  if (!spec.o) {
    const group = (C.lessons[it.lesson] && C.lessons[it.lesson].opts || []).find(g => g.some(o => o.toLowerCase() === it.f.toLowerCase()));
    let others;
    if (group) others = group.filter(o => o.toLowerCase() !== it.f.toLowerCase()).map(o => (atStart ? cap(o) : low(o)));
    else {
      const seen = new Set([it.f.toLowerCase()]);
      const fg = (it.fpt || '').toLowerCase();
      others = [];
      for (const x of shuffle(poolFor(it))) {
        if (!x.f || !x.gap || seen.has(x.f.toLowerCase())) continue;
        if (fg && x.fpt && x.fpt.toLowerCase().split(/[,;\s]+/).some(w => w.length > 2 && fg.includes(w))) continue;
        const xf = findFocus(x.en, x.f);
        let disp = xf ? xf.text : x.f;
        if (xf && xf.start === 0) disp = low(disp);
        disp = atStart ? cap(disp) : disp;
        seen.add(x.f.toLowerCase()); others.push(disp);
        if (others.length >= 3) break;
      }
    }
    spec.o = shuffle([f.text, ...others.slice(0, 3)]);
  }
  const correct = spec.o.indexOf(f.text);
  return {
    foot: 'none',
    html: `<div class="ex-q">Complete a frase</div>
      <div class="gap-sent">${esc(before)}<span class="gap-blank" data-blank>?</span>${esc(after)}</div>
      <div class="ex-pt" style="margin:8px 0 22px">${esc(it.pt)}</div>
      <div class="opts">${spec.o.map((o, i) => `<button class="opt" type="button" data-i="${i}"><span class="k">${i + 1}</span><span>${esc(o)}</span></button>`).join('')}</div>`,
    mount(root, api) {
      root.querySelectorAll('.opt').forEach(b => b.addEventListener('click', () => {
        const i = +b.dataset.i;
        root.querySelector('[data-blank]').textContent = spec.o[i];
        root.querySelectorAll('.opt').forEach(x => { x.disabled = true; const k = +x.dataset.i; x.classList.add(k === correct ? 'ok' : x === b ? 'bad' : 'dim'); });
        api.submit({ ok: i === correct });
      }));
    }
  };
}

function buildEx(spec, it, listen) {
  if (!spec.o) {
    const toks = words(it.en);
    spec.o = shuffle([...toks, ...distractWords(it, toks, toks.length <= 4 ? 2 : 3)]);
  }
  let picked = [];
  return {
    foot: 'check',
    html: `${listen ? `<div class="ex-q">Monte o que você ouviu</div>${listenHero(it)}` : `<div class="ex-q">Monte a frase em inglês</div><div class="big-pt" style="margin-bottom:8px">${esc(it.pt)}</div>`}
      <div class="answer-line" data-line aria-label="Sua resposta"></div>
      <div class="bank">${spec.o.map((w, i) => `<button class="wt" type="button" data-w="${i}">${esc(w)}</button>`).join('')}</div>`,
    mount(root, api) {
      if (listen && app.s.settings.autoplay) playItem(it);
      const line = root.querySelector('[data-line]');
      const draw = () => {
        line.innerHTML = picked.map((i, k) => `<button class="wt" type="button" data-k="${k}">${esc(spec.o[i])}</button>`).join('');
        root.querySelectorAll('.bank .wt').forEach(b => b.classList.toggle('used', picked.includes(+b.dataset.w)));
        api.ready(picked.length > 0);
      };
      root.querySelector('.bank').addEventListener('click', e => {
        const b = e.target.closest('.wt');
        if (!b || b.classList.contains('used')) return;
        picked.push(+b.dataset.w); sfx.tap(); draw();
      });
      line.addEventListener('click', e => {
        const b = e.target.closest('.wt');
        if (!b) return;
        picked.splice(+b.dataset.k, 1); draw();
      });
      draw();
    },
    check() {
      const given = picked.map(i => spec.o[i]).join(' ');
      const acc = listen ? [it.en] : [it.en, ...it.alt];
      const hit = acc.find(a => normalize(a) === normalize(given));
      return { ok: !!hit, given, expected: hit || it.en };
    }
  };
}

function typeEx(spec, it, dictation) {
  let box = null;
  return {
    foot: 'check',
    html: `${dictation ? `<div class="ex-q">Escreva o que você ouviu</div>${listenHero(it)}` : `<div class="ex-q">Escreva em inglês</div><div class="big-pt" style="margin-bottom:14px">${esc(it.pt)}</div>`}
      <textarea class="type-box" rows="3" lang="en" autocomplete="off" autocorrect="off" autocapitalize="sentences" spellcheck="false" placeholder="${dictation ? 'Digite em inglês o que ouviu…' : 'Digite a frase em inglês…'}" aria-label="Sua resposta"></textarea>`,
    mount(root, api) {
      if (dictation && app.s.settings.autoplay) playItem(it);
      box = root.querySelector('textarea');
      box.addEventListener('input', () => api.ready(box.value.trim().length > 0));
      box.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); if (box.value.trim()) api.check(); } });
      if (matchMedia('(pointer: fine)').matches) setTimeout(() => box.focus(), 60);
    },
    check() {
      const v = box ? box.value : '';
      const acc = dictation ? [it.en] : [it.en, ...it.alt];
      const r = checkAnswer(v, acc, { isWord });
      return { ok: r.ok, typo: !!r.typo, fixes: r.fixes, given: v.trim(), expected: r.expected };
    }
  };
}

function speakEx(spec, it, fromPt, ctx) {
  let sp = null;
  return {
    foot: 'none',
    html: fromPt
      ? `<div class="ex-q">Diga em inglês</div><div class="big-pt">${esc(it.pt)}</div><div data-speak></div>`
      : `<div class="ex-q">Leia em voz alta</div><div class="big-en"><button class="say-btn" type="button" data-main data-say="${esc(it.en)}" aria-label="Ouvir">${icon('vol')}</button><div>${sent(it.en)}</div></div>
         <div class="ex-pt" style="margin:8px 0 0 64px">${esc(it.pt)}</div><div data-speak></div>`,
    mount(root, api) {
      if (!fromPt && app.s.settings.autoplay) playItem(it);
      sp = mountSpeak(root.querySelector('[data-speak]'), {
        targets: fromPt ? [it.en, ...it.alt] : [it.en],
        model: it.en,
        hint: fromPt ? 'Toque no microfone e diga a frase em inglês' : 'Ouça, toque no microfone e repita',
        onDone: r => api.submit({ ...r, ok: !!r.ok, expected: it.en, speak: true }),
        onSkip: ctx.boss ? null : () => api.skipSpeak()
      });
    },
    destroy() { if (sp) sp.cancel(); }
  };
}

function matchEx(spec) {
  const items = spec.ids.map(id => C.items[id]).filter(Boolean);
  items.forEach(glossFocus);
  const seenPt = new Set();
  const pairs = [];
  for (const i of items) {
    if (!i.fpt) continue;
    const pt = i.fpt.split(/[;,(]/)[0].trim();
    if (!pt || seenPt.has(pt.toLowerCase())) continue;
    seenPt.add(pt.toLowerCase());
    pairs.push({ en: findFocus(i.en, i.f) ? (findFocus(i.en, i.f).start === 0 ? low(findFocus(i.en, i.f).text) : findFocus(i.en, i.f).text) : i.f, pt });
  }
  if (!spec.l || spec.l.length !== pairs.length) { spec.l = shuffle(pairs.map((_, i) => i)); spec.r = shuffle(pairs.map((_, i) => i)); }
  return {
    foot: 'none',
    html: `<div class="ex-q">Toque nos pares</div><div class="match">
      <div class="stack" style="gap:10px">${spec.l.map(i => `<button class="opt" type="button" data-s="l" data-p="${i}">${esc(pairs[i].en)}</button>`).join('')}</div>
      <div class="stack" style="gap:10px">${spec.r.map(i => `<button class="opt" type="button" data-s="r" data-p="${i}">${esc(pairs[i].pt)}</button>`).join('')}</div></div>`,
    mount(root, api) {
      let sel = null, mistakes = 0, matched = 0;
      root.querySelector('.match').addEventListener('click', e => {
        const b = e.target.closest('.opt');
        if (!b || b.classList.contains('gone')) return;
        if (!sel || sel.dataset.s === b.dataset.s) {
          if (sel) sel.classList.remove('sel');
          sel = b; b.classList.add('sel');
          if (b.dataset.s === 'l') say(pairs[+b.dataset.p].en, { rate: app.s.settings.rate, accent: app.s.settings.accent });
          return;
        }
        const a = sel; sel = null; a.classList.remove('sel');
        if (a.dataset.p === b.dataset.p) {
          [a, b].forEach(x => x.classList.add('ok'));
          sfx.tap();
          setTimeout(() => [a, b].forEach(x => x.classList.add('gone')), 260);
          if (++matched === pairs.length) setTimeout(() => api.submit({ ok: mistakes <= 1 }), 380);
        } else {
          mistakes++; sfx.bad();
          [a, b].forEach(x => x.classList.add('bad'));
          setTimeout(() => [a, b].forEach(x => x.classList.remove('bad')), 450);
        }
      });
    }
  };
}

export function matchPairsCount(spec) {
  const seen = new Set();
  let n = 0;
  for (const id of spec.ids || []) { const i = C.items[id]; if (!i) continue; glossFocus(i); if (!i.fpt) continue; const k = i.fpt.split(/[;,(]/)[0].trim().toLowerCase(); if (k && !seen.has(k)) { seen.add(k); n++; } }
  return n;
}

export function buildExercise(spec, ctx) {
  const it = C.items[spec.id];
  switch (spec.t) {
    case 'grammar': return { foot: 'continue', contLabel: 'Entendi!', html: grammarCard(C.lessons[spec.lesson].g), mount() {} };
    case 'intro': return introEx(it, ctx);
    case 'listen_pick': return mcEx(spec, it, 'pt', `<div class="ex-q">O que você ouviu?</div>${listenHero(it)}`, () => { if (app.s.settings.autoplay) playItem(it); });
    case 'read_pick': return mcEx(spec, it, 'pt', `<div class="ex-q">O que significa?</div><div class="big-en" style="margin-bottom:22px">${sayBtn(it.en, { sm: true })}<div>${sent(it.en)}</div></div>`);
    case 'pt_pick': return mcEx(spec, it, 'en', `<div class="ex-q">Como se diz em inglês?</div><div class="big-pt" style="margin-bottom:20px">${esc(it.pt)}</div>`);
    case 'gap': return gapEx(spec, it);
    case 'build': return buildEx(spec, it, false);
    case 'listen_build': return buildEx(spec, it, true);
    case 'type': return typeEx(spec, it, false);
    case 'dictation': return typeEx(spec, it, true);
    case 'speak': return speakEx(spec, it, false, ctx);
    case 'speak_pt': return speakEx(spec, it, true, ctx);
    case 'match': return matchEx(spec);
    default: return mcEx(spec, it, 'pt', `<div class="ex-q">O que significa?</div><div class="big-en" style="margin-bottom:22px">${sent(it.en)}</div>`);
  }
}
