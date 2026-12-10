// Conversa com IA: conversa por voz com correções, correção de textos e textos/áudios sob medida
// (qualquer nível, até o C2). Na nuvem usa o Gemini (Firebase AI Logic); sem conta, usa o Ollama do PC.
import { app, save, addXP, addTime, activity, achievements, bump } from '../state.js';
import { currentLevel } from '../content.js';
import { esc, md } from '../core/util.js';
import { icon } from '../ui/icons.js';
import { toast } from '../ui/dom.js';
import { sayBtn, sent } from '../ui/widgets.js';
import { aiCheck, aiChat } from '../media/ai.js';
import { gemini, cloudAIPossible, S } from '../media/cloudai.js';
import { voice } from '../media/voice.js';
import { say, stopSpeech } from '../media/tts.js';
import { sfx } from '../media/sfx.js';
import { INTERESTS } from './onboarding.js';

const LEVELS = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'];
const LEVEL_HINT = {
  A1: 'Use very short, simple sentences and only the most common words. Speak slowly and clearly.',
  A2: 'Use short, simple sentences and common words.',
  B1: 'Use clear, natural sentences of everyday English.',
  B2: 'Use natural English, including some phrasal verbs and common idioms.',
  C1: 'Speak naturally, like a native friend, with idioms, phrasal verbs and nuance.',
  C2: 'Speak like an articulate native speaker, with rich, precise vocabulary and natural idioms.'
};
const SCENES = [
  ['free', 'Conversa livre', 'chat', 'a friendly chat about anything the learner wants to talk about'],
  ['day', 'Dia a dia', 'home', "the learner's daily routine, food, hobbies and weekend"],
  ['travel', 'Viagem', 'plane', 'travel: you are a friendly local or hotel receptionist and the learner is a tourist'],
  ['rest', 'Restaurante', 'utensils', 'you are a waiter in a restaurant and the learner is the customer ordering a meal'],
  ['job', 'Entrevista de emprego', 'briefcase', 'a job interview: you are the interviewer and ask one question at a time'],
  ['work', 'Trabalho', 'building', 'small talk with a work colleague about projects, meetings and career'],
  ['doc', 'Médico', 'steth', 'you are a doctor and the learner is a patient describing how they feel'],
  ['shop', 'Compras', 'cart', 'you are a shop assistant helping the learner buy clothes or electronics'],
  ['music', 'Música e séries', 'music', 'music, movies and TV series the learner likes'],
  ['debate', 'Debate', 'scale', 'a friendly debate on a current topic, politely taking the opposite view']
];
const WORDS = { A1: 90, A2: 130, B1: 180, B2: 240, C1: 300, C2: 350 };

export async function render(el, [m] = []) {
  if (cloudAIPossible()) return cloud(el, m);
  const st = await aiCheck(true);
  if (!st.ok || !st.model) return offline(el, st);
  return chatOllama(el, st.model);
}

// ===================== IA na nuvem (Gemini) =====================
function cloud(el, start) {
  const s = app.s, t0 = Date.now();
  let mode = ['talk', 'text', 'fix'].includes(start) ? start : 'talk';
  let lv = currentLevel(s);
  let scene = SCENES[0], msgs = [], fixes = [], busy = false, ctrl = null, handle = null, turns = 0, counted = false;
  const prefs = s.ui.aiPrefs || (s.ui.aiPrefs = { speak: true, hands: false, pt: false });
  const system = () => `You are "Sam", a warm, patient English conversation partner inside a language-learning app for Brazilian learners.
Learner level: ${lv} (CEFR). ${LEVEL_HINT[lv]}
Scenario: ${scene[3]}. Stay in the scenario and keep the conversation going.
Rules:
- "reply": English only, 1 to 3 short sentences in a natural spoken style, ending with a question (unless the learner says goodbye).
- If the learner writes in Portuguese, answer in simple English and encourage them to try in English.
- The learner's messages come from speech recognition: ignore missing punctuation, capital letters and obvious recognition slips; only correct real grammar or word-choice mistakes.
- If the learner's LAST message has a real mistake: has_mistake=true, wrong=the learner's sentence, right=the natural corrected sentence, why_pt=a very short reason in Brazilian Portuguese. Otherwise has_mistake=false and wrong/right/why_pt empty.
- "reply_pt": Brazilian Portuguese translation of your reply.`;

  const shell = () => {
    el.innerHTML = `<a class="back" href="#/practice">${icon('left', 'sm')} Praticar</a>
      <div class="page-head"><h1>Conversa com IA</h1><p>Converse em inglês por voz, receba correções na hora e gere textos e áudios do seu nível, sobre o que você quiser.</p></div>
      <div class="seg" id="mode">${[['talk', 'Conversar'], ['text', 'Ler e ouvir'], ['fix', 'Corrigir texto']].map(([k, l]) => `<button type="button" data-m="${k}" class="${mode === k ? 'on' : ''}">${l}</button>`).join('')}</div>
      <div class="row wrap" style="margin-top:10px;gap:6px"><span class="small muted">Nível:</span>${LEVELS.map(L => `<button type="button" class="chip ${L === lv ? 'on' : ''}" data-lv="${L}">${L}</button>`).join('')}</div>
      <div id="body" style="margin-top:14px"></div>`;
    if (mode === 'talk') talkUI(); else if (mode === 'text') textForm(); else fixUI();
  };
  const body = () => el.querySelector('#body');
  const status = t => { const x = el.querySelector('#aist'); if (x) x.textContent = t || ''; };
  const fail = e => {
    if (e && e.name === 'AbortError') return;
    toast(e && e.message ? e.message : 'A IA não respondeu. Tente de novo.', { kind: 'bad', ms: 5000 });
  };

  // ---------- conversa ----------
  const bubble = (m, i) => {
    if (m.hidden) return '';
    if (m.role === 'user') return `<div class="chat-b me"><div>${esc(m.content)}</div>${m.fix ? `<div class="chat-fix">${icon('bulb', 'sm')}<div><b>Melhor dizer:</b> <span lang="en">${esc(m.fix.right)}</span>${m.fix.why ? `<div class="tiny muted">${esc(m.fix.why)}</div>` : ''}</div></div>` : ''}</div>`;
    return `<div class="chat-b ai"><div class="row" style="gap:8px;align-items:flex-start"><div class="grow" lang="en">${sent(m.content)}</div>${sayBtn(m.content, { sm: true })}</div>${m.pt ? `<div class="chat-pt ${prefs.pt ? '' : 'hidden'}" data-pt="${i}">${esc(m.pt)}</div>` : ''}</div>`;
  };
  function talkUI() {
    body().innerHTML = `<div class="chips" id="scenes">${SCENES.map(x => `<button type="button" class="chip ${x === scene ? 'on' : ''}" data-sc="${x[0]}">${icon(x[2], 'sm')} ${x[1]}</button>`).join('')}</div>
      <div id="log" class="chat-log">${msgs.length ? msgs.map(bubble).join('') : `<div class="empty">Escolha uma situação e toque em <b>Começar</b>. A IA fala primeiro; depois é só responder falando ou escrevendo.</div>`}</div>
      ${msgs.length ? `<div class="chat-bar">
        <button class="mic" type="button" data-mic aria-label="Falar">${icon('mic')}</button>
        <div class="grow stack" style="gap:6px"><div class="tiny muted" id="aist">${voice.understands ? 'Toque no microfone e responda em inglês.' : 'Escreva sua resposta em inglês.'}</div><div class="live small" id="ailive"></div>
          <div class="row" style="gap:6px"><input class="input grow" id="msg" lang="en" autocomplete="off" placeholder="Ou escreva aqui…"><button class="btn primary" type="button" data-send aria-label="Enviar">${icon('right', 'sm')}</button></div></div>
      </div>
      <div class="row wrap" style="gap:8px;margin-top:10px">
        <label class="chip ${prefs.speak ? 'on' : ''}"><input type="checkbox" data-pref="speak" ${prefs.speak ? 'checked' : ''} hidden>${icon('vol', 'sm')} Falar as respostas</label>
        <label class="chip ${prefs.hands ? 'on' : ''}"><input type="checkbox" data-pref="hands" ${prefs.hands ? 'checked' : ''} hidden>${icon('repeat', 'sm')} Ouvir sozinho depois</label>
        <label class="chip ${prefs.pt ? 'on' : ''}"><input type="checkbox" data-pref="pt" ${prefs.pt ? 'checked' : ''} hidden>PT Tradução</label>
        <span class="grow"></span><button class="btn sm" type="button" data-end>Encerrar</button>
      </div>` : `<button class="btn primary lg block" type="button" data-start style="margin-top:12px">${icon('chat', 'sm')} Começar a conversa</button>`}`;
    const log = el.querySelector('#log');
    if (log && log.lastElementChild) log.lastElementChild.scrollIntoView({ block: 'nearest' });
  }
  async function ask() {
    busy = true;
    const log = el.querySelector('#log');
    log.insertAdjacentHTML('beforeend', '<div class="chat-b ai typing"><span></span><span></span><span></span></div>');
    log.lastElementChild.scrollIntoView({ block: 'nearest' });
    ctrl = new AbortController();
    try {
      const r = await gemini({ system: system(), messages: msgs.slice(-16).map(m => ({ role: m.role, content: m.content })), schema: S.chat, temperature: 0.85, maxTokens: 400, signal: ctrl.signal });
      const last = [...msgs].reverse().find(m => m.role === 'user' && !m.hidden);
      if (last && r.has_mistake && r.right && r.right.trim() && normalizeCmp(r.right) !== normalizeCmp(last.content)) {
        last.fix = { right: r.right.trim(), why: (r.why_pt || '').trim() };
        fixes.push({ wrong: last.content, right: last.fix.right, why: last.fix.why });
      }
      msgs.push({ role: 'assistant', content: String(r.reply || '').trim() || '…', pt: String(r.reply_pt || '').trim() });
      busy = false; ctrl = null;
      if (!el.isConnected || mode !== 'talk') return;
      talkUI();
      const reply = msgs[msgs.length - 1].content;
      if (prefs.speak) {
        try { await say(reply, { rate: s.settings.rate, accent: s.settings.accent }); } catch { /* ok */ }
        if (prefs.hands && el.isConnected && mode === 'talk' && voice.understands) listen();
      }
    } catch (e) {
      busy = false; ctrl = null;
      if (el.isConnected && mode === 'talk') talkUI();
      fail(e);
    }
  }
  function userSays(text) {
    text = String(text || '').trim();
    if (!text || busy) return;
    stopSpeech();
    msgs.push({ role: 'user', content: text.slice(0, 600) });
    turns++;
    addXP(5); activity();
    if (turns === 1) bump('extra');
    if (turns >= 6 && !counted) { counted = true; s.stats.talks++; achievements(); }
    save();
    talkUI();
    ask();
  }
  async function listen() {
    if (busy) return;
    if (handle) { handle.stop(); return; }
    const mic = el.querySelector('[data-mic]');
    stopSpeech();
    if (mic) mic.classList.add('on');
    status('Abrindo o microfone…');
    handle = voice.listen({ expectWords: 40, maxMs: 25000, onReady: () => status('Ouvindo… pode falar. Toque de novo quando terminar.'), onInterim: x => { const lv2 = el.querySelector('#ailive'); if (lv2) lv2.textContent = x; }, onStatus: x => status(x) });
    const r = await handle.promise;
    handle = null;
    if (mic) mic.classList.remove('on');
    const lv2 = el.querySelector('#ailive'); if (lv2) lv2.textContent = '';
    if (!el.isConnected) return;
    if (r.ok && r.alts && r.alts[0]) return userSays(r.alts[0].text);
    status(r.error === 'wrong-lang' ? 'Seu aparelho entendeu em português. Toque no microfone e fale de novo.' : r.error === 'denied' ? 'O microfone está bloqueado. Libere nas configurações do navegador ou escreva.' : r.error === 'switch' ? 'Toque no microfone de novo para usar o reconhecimento do aparelho.' : 'Não entendi. Toque no microfone e fale de novo, ou escreva.');
  }
  function summary() {
    stopSpeech();
    const secs = (Date.now() - t0) / 1000;
    body().innerHTML = `<div class="card stack" style="align-items:center;text-align:center"><div class="big-ic">${icon('trophy')}</div><h2>Conversa concluída</h2>
      <p class="muted">${turns} ${turns === 1 ? 'resposta sua' : 'respostas suas'} · ${Math.max(1, Math.round(secs / 60))} min · +${turns * 5} XP</p></div>
      ${fixes.length ? `<div class="sec-title"><h2>Revise estas frases</h2></div><div class="list">${fixes.map(f => `<div class="li" style="align-items:flex-start"><span class="emo">${icon('bulb', 'sm')}</span><div class="grow"><div class="small muted"><s>${esc(f.wrong)}</s></div><div lang="en"><b>${esc(f.right)}</b></div>${f.why ? `<div class="tiny muted">${esc(f.why)}</div>` : ''}</div>${sayBtn(f.right, { sm: true })}</div>`).join('')}</div>` : '<p class="small muted center" style="margin-top:12px">Nenhum erro corrigido nesta conversa. Muito bem!</p>'}
      <button class="btn primary lg block" type="button" data-again style="margin-top:14px">Nova conversa</button>`;
    addTime(secs); achievements(); save(true);
    msgs = []; fixes = []; turns = 0; counted = false;
  }

  // ---------- correção de textos ----------
  function fixUI() {
    body().innerHTML = `<textarea class="input" id="fx" lang="en" spellcheck="true" style="min-height:150px" placeholder="Cole ou escreva um texto em inglês…"></textarea>
      <div class="row" style="justify-content:flex-end;margin-top:8px"><button class="btn primary" type="button" data-fix>${icon('check', 'sm')} Corrigir</button></div>
      <div id="fxout" class="stack" style="margin-top:10px"></div>`;
  }
  async function fix() {
    const t = (el.querySelector('#fx').value || '').trim();
    const out = el.querySelector('#fxout');
    if (t.length < 3 || busy) return;
    busy = true;
    out.innerHTML = '<div class="muted small">Corrigindo…</div>';
    try {
      const r = await gemini({ system: `You are an English teacher correcting a text by a Brazilian learner at CEFR level ${lv}. Keep the learner's meaning and style; fix grammar, word choice and naturalness. If the text has no mistakes, return it unchanged and say so in notes_pt.`, messages: [{ role: 'user', content: t }], schema: S.fix, temperature: 0.3, maxTokens: 900 });
      out.innerHTML = `<div class="card stack"><div class="tiny muted">Versão corrigida</div><div lang="en" style="white-space:pre-wrap">${esc(r.corrected || t)}</div><div>${sayBtn(String(r.corrected || t).slice(0, 400), { sm: true })}</div></div>
        ${(r.notes_pt || []).length ? `<div class="card"><ul class="small" style="margin:0 0 0 18px;line-height:1.6">${r.notes_pt.slice(0, 5).map(n => `<li>${md(n)}</li>`).join('')}</ul></div>` : ''}`;
      addXP(10); bump('extra'); activity(); s.stats.writes++; achievements(); save(true);
    } catch (e) { out.innerHTML = ''; fail(e); }
    busy = false;
  }

  // ---------- textos e áudios sob medida ----------
  let tKind = 'read', topic = '';
  function textForm() {
    const mine = INTERESTS.filter(i => s.profile.interests.includes(i[0]));
    const opts = (mine.length ? mine : INTERESTS).slice(0, 8);
    body().innerHTML = `<div class="card stack">
      <div class="seg" id="tk"><button type="button" data-k="read" class="${tKind === 'read' ? 'on' : ''}">${icon('book', 'sm')} Leitura</button><button type="button" data-k="listen" class="${tKind === 'listen' ? 'on' : ''}">${icon('headphones', 'sm')} Escuta</button></div>
      <div class="field"><label for="tp">Sobre o quê?</label><input class="input" id="tp" maxlength="120" value="${esc(topic)}" placeholder="Ex.: a história do futebol, viagem ao Japão, carreira em tecnologia"></div>
      <div class="chips">${opts.map(i => `<button type="button" class="chip" data-tp="${esc(i[2])}">${esc(i[2])}</button>`).join('')}<button type="button" class="chip" data-tp="">Surpreenda-me</button></div>
      <button class="btn primary lg block" type="button" data-gen>${icon('sparkles', 'sm')} Criar ${tKind === 'read' ? 'texto' : 'áudio'} nível ${lv}</button>
      <p class="tiny muted">Textos novos e originais a cada vez, do A1 ao C2, com perguntas e vocabulário.</p></div>
      <div id="tout" style="margin-top:12px"></div>`;
  }
  async function generate() {
    if (busy) return;
    const inp = el.querySelector('#tp');
    if (inp) topic = inp.value || '';
    const out = el.querySelector('#tout');
    busy = true;
    out.innerHTML = `<div class="card"><p class="muted small">Escrevendo um ${tKind === 'read' ? 'texto' : 'áudio'} nível ${lv}…</p></div>`;
    const subject = topic.trim() || 'an interesting everyday topic chosen by you (surprise the learner)';
    const prompt = `Write an original ${tKind === 'listen' ? 'podcast-style monologue (one speaker, spoken style, no speaker labels)' : 'magazine-style article'} for a Brazilian learner of English at CEFR level ${lv}, about: ${subject}.
Length: about ${WORDS[lv]} words in 3 to 5 paragraphs. Use vocabulary and grammar typical of ${lv}${lv === 'C1' || lv === 'C2' ? ', including idioms, phrasal verbs and nuanced language' : ''}.
Then: 4 multiple-choice comprehension questions in English (4 options each; "answer" is the index of the correct option; vary its position), and 8 useful words or expressions from the text with Brazilian Portuguese translations. "title_pt" is the title in Portuguese.`;
    try {
      const r = await gemini({ messages: [{ role: 'user', content: prompt }], schema: S.text, temperature: 0.9, maxTokens: 1800 });
      const paras = (r.paragraphs || []).map(p => String(p).trim()).filter(Boolean);
      const qs = (r.questions || []).filter(q => q && q.q && Array.isArray(q.options) && q.options.length >= 2 && Number.isInteger(q.answer) && q.answer >= 0 && q.answer < q.options.length).slice(0, 5);
      if (!paras.length) throw new Error('vazio');
      showText({ title: r.title || 'Text', title_pt: r.title_pt || '', paras, qs, vocab: (r.vocab || []).slice(0, 10) }, out);
    } catch (e) { out.innerHTML = ''; fail(e); }
    busy = false;
  }
  function showText(T, out) {
    const full = T.paras.join(' ');
    const hidden = tKind === 'listen';
    let answered = 0, right = 0;
    out.innerHTML = `<div class="card stack">
        <div><h2 style="font-size:21px" lang="en">${esc(T.title)}</h2>${T.title_pt ? `<div class="small muted">${esc(T.title_pt)}</div>` : ''}</div>
        <div class="row wrap"><button class="btn primary" type="button" data-say="${esc(full.slice(0, 4000))}">${icon('vol', 'sm')} Ouvir</button><button class="btn" type="button" data-say="${esc(full.slice(0, 4000))}" data-rate="0.8">${icon('gauge', 'sm')} Devagar</button>${hidden ? `<button class="btn ghost" type="button" data-show>${icon('eye', 'sm')} Mostrar texto</button>` : ''}</div>
        <div class="ai-text ${hidden ? 'hidden' : ''}" id="atx" lang="en">${T.paras.map(p => `<p>${sent(p)}</p>`).join('')}</div>
      </div>
      ${T.vocab.length ? `<div class="sec-title"><h2>Vocabulário</h2></div><div class="chips">${T.vocab.map(v => `<button type="button" class="chip" data-say="${esc(v.en)}" title="${esc(v.pt)}"><b lang="en">${esc(v.en)}</b>&nbsp;· ${esc(v.pt)}</button>`).join('')}</div>` : ''}
      ${T.qs.length ? `<div class="sec-title"><h2>Perguntas</h2><span class="small muted" id="qsc">0/${T.qs.length}</span></div>
      <div class="stack">${T.qs.map((q, i) => `<div class="card stack" data-q="${i}"><b lang="en">${esc(q.q)}</b><div class="opts">${q.options.map((o, k) => `<button type="button" class="opt" data-o="${k}" lang="en">${esc(o)}</button>`).join('')}</div></div>`).join('')}</div>` : ''}
      <button class="btn block" type="button" data-again style="margin-top:12px">${icon('sparkles', 'sm')} Criar outro</button>`;
    out.querySelectorAll('[data-q]').forEach(box => box.addEventListener('click', e => {
      const b = e.target.closest('.opt');
      if (!b || box.dataset.done) return;
      const q = T.qs[+box.dataset.q], ok = +b.dataset.o === q.answer;
      box.dataset.done = '1'; answered++;
      box.querySelectorAll('.opt').forEach((x, k) => { x.disabled = true; if (k === q.answer) x.classList.add('ok'); });
      if (!ok) b.classList.add('bad');
      if (ok) { right++; addXP(5); sfx.ok(); if (tKind === 'listen') bump('listen'); } else sfx.bad();
      const sc = el.querySelector('#qsc'); if (sc) sc.textContent = `${right}/${T.qs.length}`;
      if (answered === T.qs.length) {
        addXP(10); bump('extra'); activity();
        if (tKind === 'read') s.stats.reads++;
        achievements(); save(true);
        const at = el.querySelector('#atx'); if (at) at.classList.remove('hidden');
        toast(`${right} de ${T.qs.length} certas · +${right * 5 + 10} XP`, { kind: 'ok' });
      }
    }));
  }

  el.addEventListener('click', async e => {
    const t = e.target;
    const m = t.closest('[data-m]');
    if (m && !busy) { if (handle) handle.stop(); stopSpeech(); mode = m.dataset.m; return shell(); }
    const lb = t.closest('[data-lv]');
    if (lb && !busy) { lv = lb.dataset.lv; el.querySelectorAll('[data-lv]').forEach(x => x.classList.toggle('on', x === lb)); if (mode === 'text') textForm(); return; }
    if (mode === 'talk') {
      const sc = t.closest('[data-sc]');
      if (sc && !busy) { scene = SCENES.find(x => x[0] === sc.dataset.sc) || SCENES[0]; if (handle) handle.stop(); stopSpeech(); msgs = []; fixes = []; turns = 0; counted = false; return talkUI(); }
      if (t.closest('[data-start]') && !busy) { msgs = [{ role: 'user', hidden: true, content: '(Start the conversation now: a short, friendly greeting and a first question about the scenario.)' }]; talkUI(); return ask(); }
      if (t.closest('[data-mic]')) return listen();
      if (t.closest('[data-send]')) { const i = el.querySelector('#msg'); const v = i ? i.value : ''; if (i) i.value = ''; return userSays(v); }
      if (t.closest('[data-end]')) { if (handle) handle.stop(); if (turns) return summary(); msgs = []; return talkUI(); }
      if (t.closest('[data-again]')) { msgs = []; return talkUI(); }
    }
    if (mode === 'fix' && t.closest('[data-fix]')) return fix();
    if (mode === 'text') {
      const k = t.closest('#tk [data-k]');
      if (k) { tKind = k.dataset.k; return textForm(); }
      const tp = t.closest('[data-tp]');
      if (tp) { const i = el.querySelector('#tp'); if (i) i.value = tp.dataset.tp; return; }
      if (t.closest('[data-gen]')) return generate();
      if (t.closest('[data-show]')) { const at = el.querySelector('#atx'); if (at) at.classList.remove('hidden'); t.closest('[data-show]').remove(); return; }
      if (t.closest('[data-again]')) { el.querySelector('#tout').innerHTML = ''; window.scrollTo({ top: 0, behavior: 'smooth' }); return generate(); }
    }
  });
  el.addEventListener('change', e => {
    const p = e.target.closest('[data-pref]');
    if (!p) return;
    prefs[p.dataset.pref] = p.checked;
    p.closest('.chip').classList.toggle('on', p.checked);
    if (p.dataset.pref === 'pt') el.querySelectorAll('.chat-pt').forEach(x => x.classList.toggle('hidden', !p.checked));
    save();
  });
  el.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.id === 'msg') { e.preventDefault(); const v = e.target.value; e.target.value = ''; userSays(v); } });
  shell();
  return () => {
    if (ctrl) ctrl.abort();
    if (handle) handle.stop();
    stopSpeech();
    if (turns) { addTime((Date.now() - t0) / 1000); achievements(); save(true); }
  };
}
const normalizeCmp = x => String(x || '').toLowerCase().replace(/[^a-z0-9' ]+/g, ' ').replace(/\s+/g, ' ').trim();

// ===================== Ollama no PC (sem conta) =====================
function offline(el, st) {
  el.innerHTML = `<a class="back" href="#/practice">${icon('left', 'sm')} Praticar</a>
    <div class="page-head"><h1>IA no computador</h1><p>Converse à vontade em inglês com uma inteligência artificial que roda no seu próprio computador, gratuitamente e sem internet.</p></div>
    <div class="card stack">
      <div class="notice">${st.ok ? 'O Ollama está ligado, mas ainda não tem nenhum modelo baixado.' : 'O Ollama não está rodando neste computador.'}</div>
      <p><b>Como ativar (uma vez só):</b></p>
      <ol class="small" style="margin:0 0 0 18px;line-height:1.7">
        <li>Na pasta do aplicativo (Fluente 2027), abra a pasta <b>tools</b>.</li>
        <li>Clique com o botão direito em <b>instalar-ollama.ps1</b> e escolha <b>Executar com o PowerShell</b>.</li>
        <li>Espere o download terminar (cerca de 3 GB) e volte aqui.</li>
      </ol>
      <p class="small muted">Recurso opcional: todo o resto do app funciona sem ele. Precisa de um computador com pelo menos 8 GB de memória.</p>
      <button class="btn primary" type="button" data-retry>${icon('refresh', 'sm')} Verificar de novo</button>
    </div>`;
  el.addEventListener('click', e => { if (e.target.closest('[data-retry]')) render(el); }, { once: true });
}

function chatOllama(el, model) {
  const s = app.s, lv = currentLevel(s), t0 = Date.now();
  let topic = SCENES[0], msgs = [], busy = false, ctrl = null, sentN = 0;
  const system = () => `You are a friendly English conversation partner for a Brazilian learner at CEFR level ${lv}. Topic: ${topic[3]}. ${LEVEL_HINT[lv] || LEVEL_HINT.B1}
Rules: reply in English only, in 1 to 3 short sentences, and always end with a question to keep the conversation going.
If the learner's last message has a grammar or vocabulary mistake, add one final line starting with "Tip:" showing the corrected sentence and, in Portuguese, a very short reason. If there is no mistake, do not add a Tip line.`;
  const bubble = (role, text) => {
    const [main, ...rest] = String(text).split(/\n(?=Tip:)/);
    const tip = rest.join('\n').replace(/^Tip:\s*/, '');
    return `<div class="chat-b ${role === 'user' ? 'me' : 'ai'}"><div class="row" style="gap:8px;align-items:flex-start"><div class="grow" lang="en">${md(main.trim())}</div>${role === 'assistant' && main.trim() ? sayBtn(main.trim(), { sm: true }) : ''}</div>${tip ? `<div class="chat-fix">${icon('bulb', 'sm')}<div>${md(tip)}</div></div>` : ''}</div>`;
  };
  const draw = () => {
    el.innerHTML = `<a class="back" href="#/practice">${icon('left', 'sm')} Praticar</a>
      <div class="page-head"><h1>IA no computador</h1><p>Modelo local: ${esc(model)} · nível ${lv}.</p></div>
      <div class="chips">${SCENES.map(t => `<button type="button" class="chip ${t === topic ? 'on' : ''}" data-t="${t[0]}">${t[1]}</button>`).join('')}</div>
      <div id="log" class="chat-log">${msgs.length ? msgs.map(m => bubble(m.role, m.content)).join('') : '<div class="empty">Escolha um tema e cumprimente a IA. Exemplo: <i>Hi! How are you today?</i></div>'}</div>
      <div class="row" style="gap:8px;margin-top:10px"><input class="input grow" id="msg" lang="en" placeholder="Escreva em inglês…"><button class="btn primary" type="button" data-send aria-label="Enviar">${icon('right', 'sm')}</button></div>`;
  };
  async function send(text) {
    text = text.trim();
    if (!text || busy) return;
    busy = true;
    msgs.push({ role: 'user', content: text }, { role: 'assistant', content: '' });
    draw();
    const log = el.querySelector('#log');
    ctrl = new AbortController();
    try {
      const reply = await aiChat([{ role: 'system', content: system() }, ...msgs.slice(-13, -1)], { signal: ctrl.signal, onText: t => { msgs[msgs.length - 1].content = t; if (log.lastElementChild) log.lastElementChild.outerHTML = bubble('assistant', t); } });
      msgs[msgs.length - 1].content = reply || '…';
      sentN++; addXP(5); activity();
    } catch (e) { msgs.pop(); if (e.name !== 'AbortError') toast('A IA não respondeu. Confira se o Ollama está aberto e tente de novo.', { emoji: '⚠️' }); }
    busy = false; ctrl = null;
    if (el.isConnected) draw();
  }
  el.addEventListener('click', e => {
    const tp = e.target.closest('[data-t]');
    if (tp && !busy) { topic = SCENES.find(x => x[0] === tp.dataset.t) || SCENES[0]; msgs = []; return draw(); }
    if (e.target.closest('[data-send]')) { const i = el.querySelector('#msg'); return send(i ? i.value : ''); }
  });
  el.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.id === 'msg') { e.preventDefault(); send(e.target.value); } });
  draw();
  return () => { if (ctrl) ctrl.abort(); stopSpeech(); if (sentN) { addTime((Date.now() - t0) / 1000); achievements(); save(true); } };
}
