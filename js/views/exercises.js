// Os tipos de exercício do player. Cada um devolve { html, foot, mount(root, api), check?() }.
import { C, glossFocus } from '../content.js';
import { app } from '../state.js';
import { shuffle, esc } from '../core/util.js';
import { normalize, checkAnswer, findFocus, words, lookup, tokens, chunks } from '../core/text.js';
import { twins } from '../core/twins.js';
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
// Alternativas erradas parecidas com a certa (mesmas palavras, mesmo assunto, tamanho parecido),
// para a pessoa precisar entender a frase e não só eliminar as que "não têm nada a ver".
const wset = s => new Set(normalize(s).split(' ').filter(w => w.length > 1));
function likeness(a, b) {
  let n = 0;
  for (const w of a) if (b.has(w)) n++;
  return n / Math.max(1, Math.min(a.size, b.size));
}
function distract(it, n, key) {
  const seen = new Set([normalize(it[key])]);
  const sameEn = new Set([normalize(it.en), ...(it.alt || []).map(normalize)]);
  const L = it[key].length, mine = wset(it[key]);
  const cands = poolFor(it)
    .filter(x => !sameEn.has(normalize(x.en)) && normalize(x.pt) !== normalize(it.pt))
    .map(x => ({ x, sc: likeness(mine, wset(x[key])) * 3 + (x.lesson && x.lesson === it.lesson ? 0.6 : 0) - Math.abs(x[key].length - L) / Math.max(L, 8) + Math.random() * 0.35 }))
    .sort((a, b) => b.sc - a.sc).slice(0, 12).map(c => c.x);
  const out = [];
  for (const x of cands) {
    const k = normalize(x[key]);
    if (!k || seen.has(k)) continue;
    seen.add(k); out.push(x[key]);
    if (out.length >= n) break;
  }
  return out;
}
// Palavras extras para o banco de peças (mantendo maiúsculas corretas).
// Trocas que confundem de verdade (tempo verbal, preposição, artigo, pronome…).
const CONFUSE = {
  was: ['were', 'is'], were: ['was', 'are'], is: ['are', 'was'], are: ['is', 'were'], am: ['is', 'are'], be: ['been', 'being'], been: ['be', 'being'],
  do: ['does', 'did'], does: ['do', 'did'], did: ['does', 'do'], have: ['has', 'had'], has: ['have', 'had'], had: ['has', 'have'],
  in: ['on', 'at'], on: ['in', 'at'], at: ['in', 'on'], to: ['for', 'at'], for: ['to', 'since'], since: ['for', 'from'], from: ['of', 'since'], of: ['from', 'off'],
  a: ['an', 'the'], an: ['a', 'the'], the: ['a', 'an'], this: ['these', 'that'], that: ['this', 'those'], these: ['this', 'those'], those: ['that', 'these'],
  he: ['she', 'his'], she: ['he', 'her'], his: ['her', 'he'], her: ['his', 'she'], they: ['their', 'them'], their: ['there', 'they'], there: ['their', 'here'],
  we: ['our', 'us'], our: ['we', 'us'], you: ['your', 'yours'], your: ['you', "you're"], my: ['me', 'mine'], me: ['my', 'I'], it: ['its', 'it\'s'],
  will: ['would', 'won\'t'], would: ['will', 'should'], can: ['could', 'can\'t'], could: ['can', 'should'], should: ['would', 'must'], must: ['should', 'have'],
  go: ['goes', 'went'], goes: ['go', 'went'], went: ['go', 'gone'], come: ['came', 'comes'], came: ['come', 'comes'], get: ['got', 'gets'], got: ['get', 'gets'],
  make: ['do', 'made'], made: ['make', 'did'], say: ['tell', 'said'], tell: ['say', 'told'], see: ['saw', 'watch'], saw: ['see', 'seen'],
  much: ['many', 'more'], many: ['much', 'more'], very: ['too', 'so'], too: ['very', 'to'], some: ['any', 'much'], any: ['some', 'many'],
  last: ['next', 'past'], next: ['last', 'near'], yesterday: ['tomorrow', 'today'], tomorrow: ['yesterday', 'today'], today: ['yesterday', 'tomorrow'],
  night: ['nights', 'tonight'], morning: ['afternoon', 'evening'], good: ['well', 'better'], well: ['good', 'better'], not: ['no', 'don\'t'], no: ['not', 'none']
};
function distractWords(it, toks, n) {
  const have = new Set(toks.map(t => t.toLowerCase()));
  const pool = [];
  // Primeiro as trocas que confundem (was/were, in/on…), depois palavras de frases parecidas.
  const conf = [];
  for (const t of shuffle(toks.slice())) for (const c of CONFUSE[t.toLowerCase()] || []) if (!have.has(c.toLowerCase())) { conf.push(c); have.add(c.toLowerCase()); }
  pool.push(...shuffle(conf).slice(0, n));
  for (const x of shuffle(poolFor(it)).slice(0, 30)) {
    words(x.en).forEach((w, i) => {
      const k = w.toLowerCase();
      if (have.has(k) || /\d/.test(w)) return;
      if (i === 0 && !/^I($|')/.test(w)) w = low(w);
      pool.push(w); have.add(k);
    });
  }
  return pool.slice(0, n);
}

// Dica "50/50" das perguntas de escolha: apaga duas alternativas erradas (uma só vez).
function fiftyFifty(root, correct) {
  const wrong = shuffle([...root.querySelectorAll('.opts .opt')].filter(b => +b.dataset.i !== correct && !b.disabled));
  wrong.slice(0, Math.max(1, wrong.length - 1)).forEach(b => { b.disabled = true; b.classList.add('gone-hint'); });
  return false;
}

// Gêmeas da frase (a mesma frase com um erro típico), variando o tipo de erro; artigo (a/an) só se faltar.
export function twinsFor(it) {
  const all = twins(it.en, it.alt || []);
  const art = t => /som de (vogal|consoante)/.test(t.why);
  return [...shuffle(all.filter(t => !art(t))), ...shuffle(all.filter(art))];
}

function mcEx(spec, it, key, head, onMount) {
  if (!spec.o) {
    // "Como se diz em inglês?": até 2 alternativas quase iguais à certa, cada uma com um erro típico.
    // Só acerta quem sabe a regra (não dá para ir por eliminação), mas sem exagero: as outras são frases diferentes.
    const tw = key === 'en' && (spec.lvl || 2) >= 2 ? twinsFor(it).slice(0, 2) : [];
    if (tw.length) spec.why = Object.fromEntries(tw.map(t => [t.en, t.why]));
    spec.o = shuffle([it[key], ...tw.map(t => t.en), ...distract(it, 3 - tw.length, key)]);
  }
  const correct = spec.o.indexOf(it[key]);
  let rootEl = null;
  return {
    foot: 'none',
    html: `${head}<div class="opts">${spec.o.map((o, i) => `<button class="opt" type="button" data-i="${i}"><span class="k">${i + 1}</span><span>${esc(o)}</span></button>`).join('')}</div>`,
    mount(root, api) {
      rootEl = root;
      root.querySelectorAll('.opt').forEach(b => b.addEventListener('click', () => {
        const i = +b.dataset.i;
        root.querySelectorAll('.opt').forEach(x => {
          x.disabled = true;
          const k = +x.dataset.i;
          x.classList.add(k === correct ? 'ok' : x === b ? 'bad' : 'dim');
        });
        api.submit({ ok: i === correct, given: key === 'en' ? spec.o[i] : null, why: i !== correct && spec.why ? spec.why[spec.o[i]] || '' : '' });
      }));
      if (onMount) onMount(root, api);
    },
    hint: () => fiftyFifty(rootEl, correct)
  };
}

// Molde da frase: primeira letra de cada palavra ("I h___ b___ h___"); reveal = quantas palavras mostrar inteiras.
export function pattern(en, reveal = 0) {
  let k = 0;
  return tokens(en).map(t => {
    if (!t.w) return esc(t.t);
    const show = k++ < reveal;
    return show ? `<b>${esc(t.t)}</b>` : esc(t.t.replace(/[\p{L}\p{N}]/gu, (c, i) => (i === 0 ? c : '_')));
  }).join('');
}
// Dica em 2 passos para escrever/falar: 1) o molde com as primeiras letras; 2) metade das palavras.
function patternHint(box, en) {
  let level = 0;
  const n = words(en).length;
  return () => {
    level++;
    box.hidden = false;
    box.innerHTML = `${icon('bulb', 'sm')}<span lang="en">${pattern(en, level >= 2 ? Math.ceil(n / 2) : 0)}</span>`;
    return level < 2;
  };
}
const hintBox = '<div class="hint-pat" data-hintbox hidden></div>';

const listenHero = it => `<div class="listen-hero"><button class="say-btn" type="button" data-main data-say="${esc(it.en)}" aria-label="Ouvir">${icon('vol')}</button>${sayBtn(it.en, { slow: true })}</div>`;

// Frase longa: mostrada também em partes (cada parte toca sozinha), para aprender aos pedaços.
const partsBox = it => {
  const cs = words(it.en).length >= 7 ? chunks(it.en) : [];
  return cs.length >= 2 ? `<div class="chunks"><small>${icon('layers', 'sm')} Em partes (toque para ouvir cada uma)</small><div class="chunk-row">${cs.map(c => `<button type="button" class="chunk" data-say="${esc(c)}" lang="en">${esc(c)}</button>`).join('')}</div></div>` : '';
};

function introEx(it, ctx, again = false) {
  return {
    foot: 'continue',
    html: `<div class="ex-label">${again ? `<span class="chip warn">${icon('repeat', 'sm')} Vamos ver de novo, com calma</span>` : `<span class="chip new">${icon('sparkles', 'sm')} Frase nova</span>`}</div>
      <div class="big-en"><button class="say-btn" type="button" data-main data-say="${esc(it.en)}" aria-label="Ouvir">${icon('vol')}</button><div>${sent(it.en, { id: it.id })}</div></div>
      <div class="ex-pt" style="margin:10px 0 0 64px">${esc(it.pt)}</div>
      <div class="row wrap" style="margin:18px 0 0 64px">${sayBtn(it.en, { slow: true, sm: true })}${ctx.speak ? `<button class="btn sm" type="button" data-rep>${icon('mic', 'sm')} Repetir em voz alta</button>` : ''}</div>
      <div data-speak></div>
      ${partsBox(it)}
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
  let rootEl = null;
  return {
    foot: 'none',
    hint: () => fiftyFifty(rootEl, correct),
    html: `<div class="ex-q">Complete a frase</div>
      <div class="gap-sent">${esc(before)}<span class="gap-blank" data-blank>?</span>${esc(after)}</div>
      <div class="ex-pt" style="margin:8px 0 22px">${esc(it.pt)}</div>
      <div class="opts">${spec.o.map((o, i) => `<button class="opt" type="button" data-i="${i}"><span class="k">${i + 1}</span><span>${esc(o)}</span></button>`).join('')}</div>`,
    mount(root, api) {
      rootEl = root;
      root.querySelectorAll('.opt').forEach(b => b.addEventListener('click', () => {
        const i = +b.dataset.i;
        root.querySelector('[data-blank]').textContent = spec.o[i];
        root.querySelectorAll('.opt').forEach(x => { x.disabled = true; const k = +x.dataset.i; x.classList.add(k === correct ? 'ok' : x === b ? 'bad' : 'dim'); });
        api.submit({ ok: i === correct });
      }));
    }
  };
}

// Peças da frase certa, na ordem (palavras, ou partes no modo "em partes").
const firstLow = (w, i) => (i === 0 && isWord(w.toLowerCase()) ? low(w) : w);
const buildPieces = (spec, it) => (spec.ch ? chunks(it.en).map((c, i) => (i === 0 ? firstLow(c.split(' ')[0], 0) + c.slice(c.indexOf(' ') < 0 ? c.length : c.indexOf(' ')) : c)) : words(it.en).map(firstLow));
// Índices das peças certas no banco (usado pela dica e pelos testes automáticos).
export function buildOrder(spec, it) {
  const used = new Set();
  return buildPieces(spec, it).map(w => {
    let k = spec.o.findIndex((x, j) => x === w && !used.has(j));
    if (k < 0) k = spec.o.findIndex((x, j) => x.toLowerCase() === w.toLowerCase() && !used.has(j));
    used.add(k);
    return k;
  });
}
// Uma parte com uma troca que confunde (was/were, in/on…): peça extra que só engana quem não sabe.
function confusedChunk(cs) {
  for (const c of shuffle(cs.slice())) {
    const ws = c.split(' ');
    const i = ws.findIndex(w => CONFUSE[w.toLowerCase()]);
    if (i < 0) continue;
    const sw = CONFUSE[ws[i].toLowerCase()][0];
    ws[i] = /^[A-Z]/.test(ws[i]) && ws[i] !== 'I' ? sw.charAt(0).toUpperCase() + sw.slice(1) : sw;
    const out = ws.join(' ');
    if (!cs.includes(out)) return out;
  }
  return null;
}

function buildEx(spec, it, listen) {
  if (!spec.o) {
    // Frase longa nos primeiros contatos: monta em partes (mais fácil de entender a estrutura), com
    // uma parte "pegadinha". No teste final (nível 3) é palavra por palavra.
    const cs = chunks(it.en);
    spec.ch = (spec.lvl || 2) <= 2 && words(it.en).length >= 9 && cs.length >= 3 ? 1 : 0;
    // A primeira palavra vem sem maiúscula (senão ela entrega o começo da frase).
    const toks = buildPieces(spec, it);
    const extra = spec.ch ? [confusedChunk(toks)].filter(Boolean) : distractWords(it, toks, toks.length <= 4 ? 2 : 3);
    spec.o = shuffle([...toks, ...extra]);
  }
  let picked = [], draw = null, hints = 0;
  return {
    foot: 'check',
    html: `${listen ? `<div class="ex-q">Monte o que você ouviu</div>${listenHero(it)}` : `<div class="ex-q">Monte a frase em inglês</div><div class="big-pt" style="margin-bottom:8px">${esc(it.pt)}</div>`}
      ${spec.ch ? `<p class="tiny muted chunk-note">${icon('layers', 'sm')} Frase longa: monte em partes.</p>` : ''}
      <div class="answer-line" data-line aria-label="Sua resposta"></div>
      <div class="bank${spec.ch ? ' bank-ch' : ''}">${spec.o.map((w, i) => `<button class="wt" type="button" data-w="${i}">${esc(w)}</button>`).join('')}</div>`,
    // Dica: coloca a próxima peça certa (e tira as erradas do fim). Até metade da frase.
    hint() {
      const order = buildOrder(spec, it);
      let ok = 0;
      while (ok < picked.length && picked[ok] === order[ok]) ok++;
      picked = picked.slice(0, ok);
      if (ok < order.length && order[ok] >= 0) picked.push(order[ok]);
      hints++;
      if (draw) draw();
      return hints < Math.max(1, Math.floor(order.length / 2)) && picked.length < order.length - 1;
    },
    mount(root, api) {
      if (listen && app.s.settings.autoplay) playItem(it);
      const line = root.querySelector('[data-line]');
      draw = () => {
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
  let box = null, hint = null;
  return {
    foot: 'check',
    html: `${dictation ? `<div class="ex-q">Escreva o que você ouviu</div>${listenHero(it)}` : `<div class="ex-q">Escreva em inglês</div><div class="big-pt" style="margin-bottom:14px">${esc(it.pt)}</div>`}
      ${hintBox}
      <textarea class="type-box" rows="3" lang="en" autocomplete="off" autocorrect="off" autocapitalize="sentences" spellcheck="false" placeholder="${dictation ? 'Digite em inglês o que ouviu…' : 'Digite a frase em inglês…'}" aria-label="Sua resposta"></textarea>`,
    hint: () => (hint ? hint() : false),
    mount(root, api) {
      if (dictation && app.s.settings.autoplay) playItem(it);
      hint = patternHint(root.querySelector('[data-hintbox]'), it.en);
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
  let sp = null, hint = null;
  return {
    foot: 'none',
    html: fromPt
      ? `<div class="ex-q">Diga em inglês</div><div class="big-pt">${esc(it.pt)}</div>${hintBox}<div data-speak></div>`
      : `<div class="ex-q">Leia em voz alta</div><div class="big-en"><button class="say-btn" type="button" data-main data-say="${esc(it.en)}" aria-label="Ouvir">${icon('vol')}</button><div>${sent(it.en)}</div></div>
         <div class="ex-pt" style="margin:8px 0 0 64px">${esc(it.pt)}</div><div data-speak></div>`,
    // Só no "Diga em inglês" (no "Leia em voz alta" a frase já está na tela).
    hint: fromPt ? () => (hint ? hint() : false) : null,
    mount(root, api) {
      if (!fromPt && app.s.settings.autoplay) playItem(it);
      if (fromPt) hint = patternHint(root.querySelector('[data-hintbox]'), it.en);
      sp = mountSpeak(root.querySelector('[data-speak]'), {
        targets: fromPt ? [it.en, ...it.alt] : [it.en],
        model: it.en,
        noHint: fromPt || !!ctx.boss,
        pt: it.pt,
        hint: fromPt ? 'Toque no microfone e diga a frase em inglês' : 'Ouça, toque no microfone e repita',
        // Microfone bloqueado na avaliação ("Continuar sem falar"): passa para a próxima sem contar como acerto.
        onDone: r => api.submit(r.skipped ? { neutral: true } : { ...r, ok: !!r.ok, expected: it.en, speak: true }),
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
        // Par já acertado (ainda sumindo): tocar de novo não pode contar outra vez.
        if (!b || b.classList.contains('gone') || b.classList.contains('ok')) return;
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
    case 'intro': return introEx(it, ctx, !!spec.again);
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
