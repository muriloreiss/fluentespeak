// Escrita: proposta, checklist, corretor offline e resposta modelo.
import { backTo } from './practice.js';
import { app, save, today, addXP, answer, addTime, bump, achievements, activity } from '../state.js';
import { extra, currentLevel } from '../content.js';
import { checkWriting, wordCount, usedPhrases } from '../core/writecheck.js';
import { LEVELS } from '../core/stats.js';
import { esc } from '../core/util.js';
import { icon, glyph, noEmoji } from '../ui/icons.js';
import { sent, sayBtn } from '../ui/widgets.js';
import { sfx } from '../media/sfx.js';
import { stopSpeech } from '../media/tts.js';

export async function render(el, [id]) {
  const all = await extra('writing');
  if (!id) return list(el, all);
  const w = all.find(x => x.id === id);
  if (!w) { location.hash = '#/write'; return; }
  return editor(el, w);
}

function list(el, all) {
  const s = app.s, cur = currentLevel(s);
  el.innerHTML = `${backTo('escrita')}
    <div class="page-head"><h1>Redação</h1><p>Escreva, receba correções de erros comuns e compare com uma resposta modelo. Seu nível: ${cur}.</p></div>
    ${LEVELS.map(L => [L, all.filter(w => w.level === L)]).filter(([, a]) => a.length).map(([L, ws]) => `<div class="sec-title"><h2>${L}</h2></div><div class="list">${ws.map(w => `<a class="li click" href="#/write/${w.id}" style="text-decoration:none;color:inherit"><span class="emo">${icon('pen')}</span><div class="grow"><b>${esc(w.title)}</b><div class="sub">${esc(w.prompt)}</div></div>${s.done.writes[w.id] ? `<span class="done">${icon('check')}</span>` : icon('right')}</a>`).join('')}</div>`).join('')}`;
}

function editor(el, w) {
  const s = app.s, t0 = Date.now();
  const draft = (s.writings.slice().reverse().find(x => x.id === w.id && !x.final) || {}).text || '';
  el.innerHTML = `<a class="back" href="#/write">${icon('left', 'sm')} Escrita</a>
    <span class="chip">${w.level}</span><h1 style="margin:8px 0 6px">${esc(w.title)}</h1>
    <div class="card stack"><p>${esc(w.prompt)}</p>${w.use.length ? `<div><div class="tiny muted" style="margin-bottom:6px">Tente usar:</div><div class="chips" id="use">${w.use.map((u, i) => `<span class="chip" data-u="${i}">${esc(u)}</span>`).join('')}</div></div>` : ''}</div>
    <textarea class="input" id="txt" lang="en" spellcheck="true" autocapitalize="sentences" style="margin-top:14px;min-height:170px" placeholder="Escreva aqui em inglês…">${esc(draft)}</textarea>
    <div class="row between" style="margin:8px 2px 14px"><span class="small muted" id="wc">0 palavras</span><button class="btn primary" type="button" id="chk">${icon('check', 'sm')} Corrigir</button></div>
    <div id="out" class="stack"></div>`;
  const txt = el.querySelector('#txt'), out = el.querySelector('#out');
  const upd = () => {
    el.querySelector('#wc').textContent = `${wordCount(txt.value)} palavras`;
    const used = usedPhrases(txt.value, w.use);
    el.querySelectorAll('#use [data-u]').forEach(c => c.classList.toggle('ok', used[+c.dataset.u]));
  };
  let saveTimer = null;
  txt.addEventListener('input', () => {
    upd();
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => {
      s.writings = s.writings.filter(x => !(x.id === w.id && !x.final));
      if (txt.value.trim()) s.writings.push({ id: w.id, text: txt.value.slice(0, 4000), d: today() });
      save();
    }, 600);
  });
  upd();
  el.querySelector('#chk').addEventListener('click', () => {
    const text = txt.value.trim();
    if (wordCount(text) < 3) { out.innerHTML = '<div class="notice">Escreva pelo menos uma frase completa antes de corrigir.</div>'; return; }
    const issues = checkWriting(text), errs = issues.filter(i => !i.tip), tips = issues.filter(i => i.tip);
    const used = usedPhrases(text, w.use).filter(Boolean).length;
    out.innerHTML = `<div class="card stack"><h3>${errs.length ? `${errs.length} ${errs.length === 1 ? 'ponto para corrigir' : 'pontos para corrigir'}` : 'Nenhum erro comum encontrado'}</h3>
      ${issues.map(i => `<div class="li" style="align-items:flex-start"><span class="emo">${icon(i.tip ? 'bulb' : 'pen', 'sm')}</span><div class="grow"><div><b>${esc(i.hit)}</b></div><div class="small">${esc(i.msg)}</div><div class="small muted">Exemplo: ${esc(i.fix)}</div></div></div>`).join('')}
      <p class="tiny muted">O corretor offline procura os erros mais comuns de brasileiros. Compare também com a resposta modelo.</p></div>
      <div class="card stack"><div class="row between"><h3>Resposta modelo</h3>${sayBtn(w.model, { sm: true })}</div><p style="font-size:17px;line-height:1.6">${sent(w.model)}</p><p class="small muted">${esc(w.modelpt)}</p></div>
      <div class="card stack"><h3>Como ficou o seu texto?</h3><p class="small muted">Você usou ${used} de ${w.use.length} expressões sugeridas.</p>
      <div class="row wrap"><button class="btn" type="button" data-self="0">Preciso treinar</button><button class="btn" type="button" data-self="1">Ficou bom</button><button class="btn ok" type="button" data-self="2">Ficou ótimo</button></div></div>`;
    out.scrollIntoView({ behavior: 'smooth', block: 'start' });
    out.querySelectorAll('[data-self]').forEach(b => b.addEventListener('click', () => {
      const v = +b.dataset.self;
      const gain = 15 + used * 3 + (errs.length ? 0 : 10);
      s.writings = s.writings.filter(x => !(x.id === w.id && !x.final));
      s.writings.push({ id: w.id, text: text.slice(0, 4000), d: today(), final: 1, self: v });
      s.done.writes[w.id] = { d: today(), self: v };
      s.stats.writes++;
      answer({ ok: v >= 1, type: 'type', level: w.level, skills: ['write'] });
      addXP(gain); bump('extra'); activity(); addTime((Date.now() - t0) / 1000); achievements(); save(true); sfx.done();
      b.closest('.card').innerHTML = `<div class="center stack" style="align-items:center"><div class="big-ic">${icon('pen')}</div><h3>Texto salvo! +${gain} XP</h3><a class="btn primary" href="#/write">Outras propostas</a></div>`;
    }));
  });
  return () => stopSpeech();
}
