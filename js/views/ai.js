// IA: conversa por voz com correções, correção de textos e textos/áudios sob medida
// (qualquer nível, até o C2). Na nuvem usa o Gemini (Firebase AI Logic); sem conta, usa o Ollama do PC.
import { app, save, addXP, addTime, activity, achievements, bump } from '../state.js';
import { currentLevel } from '../content.js';
import { esc, md } from '../core/util.js';
import { icon } from '../ui/icons.js';
import { toast } from '../ui/dom.js';
import { sayBtn, sent, lvl } from '../ui/widgets.js';
import { aiCheck, aiChat } from '../media/ai.js';
import { gemini, cloudAIPossible, appCheckOn, S } from '../media/cloudai.js';
import { voice } from '../media/voice.js';
import { say, stopSpeech } from '../media/tts.js';
import { sfx } from '../media/sfx.js';
import { INTERESTS } from './onboarding.js';
import { fits, longestGiveaway } from '../core/readability.js';
import { backTo } from './practice.js';

const LEVELS = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'];
const LEVEL_HINT = {
  A1: 'Use very short sentences (5 to 8 words), present simple only and only the 500 most common English words. No idioms or rare words.',
  A2: 'Use short sentences (up to 12 words), present and past simple, and only the 1500 most common English words. No idioms, no rare or academic words.',
  B1: 'Use clear, natural sentences of everyday English with common words; avoid rare or literary words.',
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
// Regras de escrita por nível para os textos e áudios (a IA tende a escrever difícil demais).
const TEXT_RULES = {
  A1: 'STRICT A1: sentences of 5 to 8 words; present simple, "can" and "there is/are" only; only the 500 most common English words; no idioms, no phrasal verbs, no rare or academic words. The title must be 2 to 5 easy words.',
  A2: 'STRICT A2: sentences of 6 to 12 words; present simple, past simple, "going to" and "can"; only the 1500 most common English words; no idioms, no academic, literary or rare words (for example never use words like "profound", "sustenance", "archive" or "palimpsest"). The title must be short and easy.',
  B1: 'B1: clear sentences of up to about 16 words; everyday vocabulary (the 3000 most common words), a few common phrasal verbs; explain any less common word in simple words. Avoid literary or academic vocabulary. The title must be simple.',
  B2: 'B2: natural English with varied grammar, some phrasal verbs and common idioms; avoid rare literary words.',
  C1: 'C1: rich, natural English with idioms, phrasal verbs and nuanced language.',
  C2: 'C2: sophisticated, precise English like an articulate native speaker.'
};
// "Surpreenda-me": temas variados (mostrados em português no campo).
const SURPRISE = ['curiosidades sobre animais', 'um dia na vida de um astronauta', 'a história da pizza', 'como os videogames são feitos', 'festas diferentes pelo mundo', 'dicas para dormir melhor', 'invenções criadas por acidente', 'a vida numa cidade pequena', 'criaturas do fundo do mar', 'comidas de rua pelo mundo', 'como a música mexe com o cérebro', 'uma viagem para a Islândia', 'como funciona um aeroporto', 'cachorros que viraram heróis', 'os maiores recordes do mundo', 'como era a escola há 100 anos', 'um passeio pela Amazônia', 'por que bocejamos'];

export async function render(el, [m] = []) {
  if (cloudAIPossible()) return cloud(el, m);
  const st = await aiCheck(true);
  if (!st.ok || !st.model) return offline(el, st);
  return chatOllama(el, st.model);
}

// ===================== IA na nuvem (Gemini) =====================
// Cada função tem a sua tela: conversa (Conversação), textos (Leitura), áudios (Escuta) e correção (Escrita).
const SAVE_KEY = 'fluente2027.aichat';
const loadChat = () => { try { const c = JSON.parse(sessionStorage.getItem(SAVE_KEY) || 'null'); return c && Date.now() - c.at < 3 * 3600e3 ? c : null; } catch { return null; } };
const storeChat = c => { try { if (c) sessionStorage.setItem(SAVE_KEY, JSON.stringify({ ...c, at: Date.now() })); else sessionStorage.removeItem(SAVE_KEY); } catch { /* ok */ } };

function cloud(el, start) {
  const mode = ['talk', 'text', 'audio', 'fix'].includes(start) ? start : 'talk';
  if (mode === 'talk') return talk(el);
  if (mode === 'fix') return fixer(el);
  return texts(el, mode === 'audio' ? 'listen' : 'read');
}
const fail = e => {
  if (e && e.name === 'AbortError') return;
  toast(e && e.message ? e.message : 'A IA não respondeu. Tente de novo.', { kind: 'bad', ms: 5000 });
};
// O selo do reCAPTCHA fica escondido; o aviso exigido pelo Google aparece nas telas da IA.
const acNote = () => appCheckOn() ? '<p class="tiny muted center" style="margin-top:12px">Protegido pelo reCAPTCHA do Google (<a class="link" href="https://policies.google.com/privacy" target="_blank" rel="noopener">Privacidade</a> e <a class="link" href="https://policies.google.com/terms" target="_blank" rel="noopener">Termos</a>).</p>' : '';
const levelSelect = lv => `<label class="lv-pick"><span class="small muted">Nível</span><select class="input sm" data-lvsel aria-label="Nível do inglês">${LEVELS.map(L => `<option ${L === lv ? 'selected' : ''}>${L}</option>`).join('')}</select></label>`;

// ---------- conversa ----------
function talk(el) {
  const s = app.s, t0 = Date.now();
  const prefs = s.ui.aiPrefs || (s.ui.aiPrefs = { speak: true, hands: false, pt: false });
  const saved = loadChat();
  let lv = saved ? saved.lv : currentLevel(s);
  let scene = (saved && SCENES.find(x => x[0] === saved.scene)) || SCENES[0];
  let custom = saved ? saved.custom || '' : '';
  let msgs = saved ? saved.msgs : [], fixes = saved ? saved.fixes : [], turns = saved ? saved.turns : 0;
  let counted = saved ? saved.counted : false, busy = false, ctrl = null, handle = null, err = null, showHint = false;
  const keep = () => storeChat(msgs.length ? { lv, scene: scene[0], custom, msgs, fixes, turns, counted } : null);
  const topic = () => custom ? `a conversation about: ${custom}` : scene[3];
  const system = () => `You are "Sam", a friendly, curious and patient English conversation partner in an app for Brazilian learners. You talk like a real person, not like a textbook.
Learner level: ${lv} (CEFR). ${LEVEL_HINT[lv]}
Scenario: ${topic()}. Stay in the scenario.
How to talk:
- React to what the learner actually said (show interest, comment briefly, sometimes share a short opinion or experience of your own), then ask ONE follow-up question. Do not repeat questions already asked. Never list several questions.
- "reply": English only, 1 to 3 short sentences, natural spoken style.
- If the learner seems stuck, says they don't know, or answers in Portuguese, make it easier: ask a simpler question or offer two options to choose from.
- If the learner says goodbye, say goodbye warmly without a question.
Corrections:
- The learner's messages come from speech recognition: ignore capital letters, punctuation and obvious recognition slips.
- If the learner's LAST message has a real grammar or word-choice mistake, or sounds unnatural: has_mistake=true, wrong=their sentence, right=the most natural way to say it (keep their meaning), why_pt=one short reason in Brazilian Portuguese. Correct only what matters. Otherwise has_mistake=false and wrong/right/why_pt empty.
Also:
- "reply_pt": Brazilian Portuguese translation of your reply.
- "hint": a short, natural example answer the learner could give to your question, at level ${lv} (English). "hint_pt": its Portuguese translation.`;

  const lastAI = () => { for (let i = msgs.length - 1; i >= 0; i--) if (msgs[i].role === 'assistant') return i; return -1; };
  const bubble = (m, i) => {
    if (m.hidden) return '';
    if (m.role === 'user') return `<div class="chat-b me"><div>${esc(m.content)}</div>${m.fix ? `<div class="chat-fix">${icon('bulb', 'sm')}<div class="grow"><b>Mais natural:</b> <span lang="en">${esc(m.fix.right)}</span>${m.fix.why ? `<div class="tiny muted">${esc(m.fix.why)}</div>` : ''}</div>${sayBtn(m.fix.right, { sm: true })}</div>` : ''}</div>`;
    const isLast = i === lastAI();
    return `<div class="chat-b ai"><div class="row" style="gap:8px;align-items:flex-start"><div class="grow" lang="en">${sent(m.content)}</div>${sayBtn(m.content, { sm: true })}</div>
      ${m.pt ? `<div class="chat-pt ${prefs.pt || m.showPt ? '' : 'hidden'}">${esc(m.pt)}</div>` : ''}
      <div class="chat-acts">${m.pt && !prefs.pt ? `<button type="button" class="link tiny" data-pt="${i}">${m.showPt ? 'Esconder tradução' : 'Traduzir'}</button>` : ''}${isLast && m.hint ? `<button type="button" class="link tiny" data-hint>${showHint ? 'Esconder sugestão' : 'Não sabe o que dizer?'}</button>` : ''}</div>
      ${isLast && m.hint && showHint ? `<div class="chat-hint"><div class="tiny muted">Você pode dizer:</div><div class="row" style="gap:8px"><b class="grow" lang="en">${esc(m.hint)}</b>${sayBtn(m.hint, { sm: true })}</div>${m.hint_pt ? `<div class="tiny muted">${esc(m.hint_pt)}</div>` : ''}${voice.understands ? '' : `<button type="button" class="btn sm" data-usehint style="margin-top:6px">Usar esta resposta</button>`}</div>` : ''}</div>`;
  };

  function setup() {
    el.innerHTML = `${backTo('conversa')}
      <div class="page-head"><h1>Conversar com a IA</h1><p>Converse em inglês falando ou escrevendo. A IA responde no seu nível e mostra como dizer melhor o que você errou.</p></div>
      <div class="sec-title"><h2>Sobre o que vamos conversar?</h2>${levelSelect(lv)}</div>
      <div class="scene-grid">${SCENES.map(x => `<button type="button" class="scene ${x === scene && !custom ? 'on' : ''}" data-sc="${x[0]}">${icon(x[2], 'sm')}<span>${x[1]}</span></button>`).join('')}</div>
      <div class="field" style="margin-top:12px"><label for="cust">Ou escolha o seu assunto</label><input class="input" id="cust" maxlength="100" value="${esc(custom)}" placeholder="Ex.: meu time de futebol, minha viagem dos sonhos…"></div>
      <div class="stack" style="gap:8px;margin-top:12px">
        <label class="switch-row"><span class="grow"><b>Falar as respostas</b><span class="tiny muted">A IA lê em voz alta o que escreve</span></span><input type="checkbox" data-pref="speak" ${prefs.speak ? 'checked' : ''}></label>
        ${voice.understands ? `<label class="switch-row"><span class="grow"><b>Conversa contínua</b><span class="tiny muted">O microfone abre sozinho quando a IA termina de falar</span></span><input type="checkbox" data-pref="hands" ${prefs.hands ? 'checked' : ''}></label>` : ''}
        <label class="switch-row"><span class="grow"><b>Sempre mostrar a tradução</b><span class="tiny muted">Português embaixo de cada resposta</span></span><input type="checkbox" data-pref="pt" ${prefs.pt ? 'checked' : ''}></label>
      </div>
      <button class="btn primary lg block" type="button" data-start style="margin-top:16px">${icon('chat', 'sm')} Começar a conversa</button>${acNote()}`;
  }
  function chat() {
    const name = custom ? custom : scene[1];
    el.innerHTML = `<div class="chat-head"><a class="icon-btn" href="#/practice/conversa" aria-label="Voltar">${icon('left')}</a><div class="grow"><b>${esc(name)}</b><div class="tiny muted">Conversa com IA · nível ${lv}</div></div><button class="btn sm" type="button" data-end>Encerrar</button></div>
      <div id="log" class="chat-log">${msgs.map(bubble).join('')}${busy ? '<div class="chat-b ai typing"><span></span><span></span><span></span></div>' : ''}${err ? `<div class="chat-err">${icon('alert', 'sm')}<div class="grow small">${esc(err)}</div><button class="btn sm" type="button" data-retry>Tentar de novo</button></div>` : ''}</div>
      <div class="composer">
        <div class="tiny muted center" id="aist">${busy ? 'A IA está respondendo…' : voice.understands ? 'Toque no microfone e responda em inglês' : 'Escreva sua resposta em inglês'}</div>
        <div class="live small center" id="ailive"></div>
        <div class="row" style="gap:8px;align-items:center">
          ${voice.understands ? `<button class="mic sm" type="button" data-mic aria-label="Falar">${icon('mic')}</button>` : ''}
          <input class="input grow" id="msg" lang="en" autocomplete="off" enterkeyhint="send" placeholder="Escreva em inglês…">
          <button class="btn primary" type="button" data-send aria-label="Enviar">${icon('right', 'sm')}</button>
        </div>
      </div>`;
    const log = el.querySelector('#log');
    if (log && log.lastElementChild) log.lastElementChild.scrollIntoView({ block: 'nearest' });
  }
  const draw = () => (msgs.length ? chat() : setup());
  const status = t => { const x = el.querySelector('#aist'); if (x) x.textContent = t || ''; };

  async function ask() {
    busy = true; err = null; showHint = false;
    chat();
    ctrl = new AbortController();
    try {
      const r = await gemini({ system: system(), messages: msgs.slice(-20).map(m => ({ role: m.role, content: m.content })), schema: S.chat, temperature: 0.8, maxTokens: 500, signal: ctrl.signal });
      const last = [...msgs].reverse().find(m => m.role === 'user' && !m.hidden);
      if (last && !last.fix && r.has_mistake && r.right && r.right.trim() && normalizeCmp(r.right) !== normalizeCmp(last.content)) {
        last.fix = { right: r.right.trim(), why: (r.why_pt || '').trim() };
        fixes.push({ wrong: last.content, right: last.fix.right, why: last.fix.why });
      }
      msgs.push({ role: 'assistant', content: String(r.reply || '').trim() || '…', pt: String(r.reply_pt || '').trim(), hint: String(r.hint || '').trim(), hint_pt: String(r.hint_pt || '').trim() });
      busy = false; ctrl = null; keep();
      if (!el.isConnected) return;
      chat();
      if (prefs.speak) {
        try { await say(msgs[msgs.length - 1].content, { rate: s.settings.rate, accent: s.settings.accent }); } catch { /* ok */ }
        if (prefs.hands && el.isConnected && !busy && voice.understands && msgs.length) listen();
      }
    } catch (e) {
      busy = false; ctrl = null;
      if (e && e.name === 'AbortError') return;
      err = e && e.message ? e.message : 'A IA não respondeu. Tente de novo.';
      if (el.isConnected) chat();
    }
  }
  function userSays(text) {
    text = String(text || '').trim();
    if (!text || busy) return;
    stopSpeech();
    err = null;
    msgs.push({ role: 'user', content: text.slice(0, 600) });
    turns++;
    addXP(5); activity();
    if (turns === 1) bump('extra');
    if (turns >= 6 && !counted) { counted = true; s.stats.talks++; achievements(); }
    save(); keep();
    ask();
  }
  async function listen() {
    if (busy) return;
    if (handle) { handle.stop(); return; }
    const mic = el.querySelector('[data-mic]');
    stopSpeech();
    if (mic) mic.classList.add('on');
    status('Abrindo o microfone…');
    handle = voice.listen({ expectWords: 40, maxMs: 30000, onLevel: lvl(mic), onReady: () => status('Ouvindo… fale e toque de novo quando terminar'), onInterim: x => { const l = el.querySelector('#ailive'); if (l) l.textContent = x; }, onStatus: x => status(x) });
    const r = await handle.promise;
    handle = null;
    if (!el.isConnected) return;
    const m2 = el.querySelector('[data-mic]'); if (m2) m2.classList.remove('on', 'lvl');
    const l = el.querySelector('#ailive'); if (l) l.textContent = '';
    if (r.ok && r.alts && r.alts[0]) return userSays(r.alts[0].text);
    status(r.error === 'denied' ? 'O microfone está bloqueado. Libere nas configurações do navegador ou escreva.' : r.error === 'switch' && voice.local ? 'Toque no microfone de novo para usar o reconhecimento do aparelho.' : `${voice.explain(r)} Se preferir, escreva.`);
  }
  function summary() {
    stopSpeech();
    const secs = (Date.now() - t0) / 1000;
    el.innerHTML = `${backTo('conversa')}
      <div class="card stack" style="align-items:center;text-align:center;margin-top:8px"><div class="big-ic">${icon('trophy')}</div><h2>Conversa concluída</h2>
      <p class="muted">${turns} ${turns === 1 ? 'resposta sua' : 'respostas suas'} · +${turns * 5} XP</p></div>
      ${fixes.length ? `<div class="sec-title"><h2>Revise estas frases</h2><span class="small muted">${fixes.length}</span></div><div class="list">${fixes.map(f => `<div class="li" style="align-items:flex-start"><span class="emo">${icon('bulb', 'sm')}</span><div class="grow"><div class="small muted"><s>${esc(f.wrong)}</s></div><div lang="en"><b>${esc(f.right)}</b></div>${f.why ? `<div class="tiny muted">${esc(f.why)}</div>` : ''}</div>${sayBtn(f.right, { sm: true })}</div>`).join('')}</div>` : '<p class="small muted center" style="margin-top:12px">Nenhuma frase para corrigir nesta conversa. Muito bem!</p>'}
      <button class="btn primary lg block" type="button" data-again style="margin-top:14px">Nova conversa</button>`;
    addTime(secs); achievements(); save(true);
    msgs = []; fixes = []; turns = 0; counted = false; err = null; storeChat(null);
  }

  el.addEventListener('click', e => {
    const t = e.target;
    const sc = t.closest('[data-sc]');
    if (sc) { scene = SCENES.find(x => x[0] === sc.dataset.sc) || SCENES[0]; custom = ''; const i = el.querySelector('#cust'); if (i) i.value = ''; el.querySelectorAll('[data-sc]').forEach(x => x.classList.toggle('on', x === sc)); return; }
    if (t.closest('[data-start]')) {
      const i = el.querySelector('#cust'); custom = i ? i.value.trim().slice(0, 100) : '';
      msgs = [{ role: 'user', hidden: true, content: '(Start the conversation now: a short, friendly greeting and a first question about the scenario.)' }];
      return ask();
    }
    if (t.closest('[data-mic]')) return listen();
    if (t.closest('[data-send]')) { const i = el.querySelector('#msg'); const v = i ? i.value : ''; if (i) i.value = ''; return userSays(v); }
    if (t.closest('[data-retry]')) { err = null; return ask(); }
    const pt = t.closest('[data-pt]');
    if (pt) { const m = msgs[+pt.dataset.pt]; if (m) { m.showPt = !m.showPt; keep(); chat(); } return; }
    if (t.closest('[data-hint]')) { showHint = !showHint; return chat(); }
    if (t.closest('[data-usehint]')) { const m = msgs[lastAI()]; if (m && m.hint) userSays(m.hint); return; }
    if (t.closest('[data-end]')) { if (handle) handle.stop(); if (ctrl) ctrl.abort(); busy = false; if (turns) return summary(); msgs = []; err = null; storeChat(null); return setup(); }
    if (t.closest('[data-again]')) return setup();
  });
  el.addEventListener('change', e => {
    const p = e.target.closest('[data-pref]');
    if (p) { prefs[p.dataset.pref] = p.checked; save(); return; }
    if (e.target.closest('[data-lvsel]')) lv = e.target.value;
  });
  el.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.id === 'msg') { e.preventDefault(); const v = e.target.value; e.target.value = ''; userSays(v); } });
  draw();
  if (msgs.length && msgs[msgs.length - 1].role === 'user') ask();
  return () => {
    if (ctrl) ctrl.abort();
    if (handle) handle.stop();
    stopSpeech();
    if (turns) { addTime((Date.now() - t0) / 1000); achievements(); save(true); }
  };
}

// ---------- correção de textos (Escrita) ----------
function fixer(el) {
  const s = app.s;
  let lv = currentLevel(s), busy = false;
  el.innerHTML = `${backTo('escrita')}
    <div class="page-head"><h1>Corrigir meu texto</h1><p>Cole ou escreva um texto em inglês. A IA corrige mantendo o seu estilo e explica as principais mudanças.</p></div>
    <div class="row between" style="margin-bottom:8px"><span class="small muted">Seu nível</span>${levelSelect(lv)}</div>
    <textarea class="input" id="fx" lang="en" spellcheck="true" style="min-height:160px" placeholder="Ex.: Yesterday I go to the beach with my friends and we eat a lot of food…"></textarea>
    <button class="btn primary lg block" type="button" data-fix style="margin-top:10px">${icon('check', 'sm')} Corrigir meu texto</button>
    <div id="fxout" class="stack" style="margin-top:12px"></div>${acNote()}`;
  el.addEventListener('change', e => { if (e.target.closest('[data-lvsel]')) lv = e.target.value; });
  el.addEventListener('click', async e => {
    if (!e.target.closest('[data-fix]')) return;
    const t = (el.querySelector('#fx').value || '').trim();
    const out = el.querySelector('#fxout');
    if (t.length < 3) { toast('Escreva pelo menos uma frase em inglês.', { kind: 'bad' }); return; }
    if (busy) return;
    busy = true;
    out.innerHTML = '<div class="card"><p class="muted small">Corrigindo…</p></div>';
    try {
      const r = await gemini({ system: `You are an English teacher correcting a text by a Brazilian learner at CEFR level ${lv}. Keep the learner's meaning and style; fix grammar, word choice and naturalness. If the text has no mistakes, return it unchanged and say so in notes_pt. Write notes_pt in Brazilian Portuguese, quoting the corrected words in English.`, messages: [{ role: 'user', content: t }], schema: S.fix, temperature: 0.3, maxTokens: 1200 });
      const fixed = String(r.corrected || t);
      out.innerHTML = `<div class="card stack"><div class="row between"><b>Versão corrigida</b>${sayBtn(fixed.slice(0, 400), { sm: true })}</div><div lang="en" style="white-space:pre-wrap">${esc(fixed)}</div></div>
        ${(r.notes_pt || []).length ? `<div class="card stack"><b>O que mudou</b><ul class="small" style="margin:0 0 0 18px;line-height:1.6">${r.notes_pt.slice(0, 6).map(n => `<li>${md(n)}</li>`).join('')}</ul></div>` : ''}`;
      addXP(10); bump('extra'); activity(); s.stats.writes++; achievements(); save(true);
    } catch (er) { out.innerHTML = ''; fail(er); }
    busy = false;
  });
}

// ---------- textos (Leitura) e áudios (Escuta) sob medida ----------
function texts(el, tKind) {
  const s = app.s;
  let lv = currentLevel(s), busy = false, topic = '';
  const isRead = tKind === 'read';
  const mine = INTERESTS.filter(i => s.profile.interests.includes(i[0]));
  const opts = (mine.length ? mine : INTERESTS).slice(0, 8);
  el.innerHTML = `${backTo(isRead ? 'leitura' : 'escuta')}
    <div class="page-head"><h1>${isRead ? 'Textos novos com IA' : 'Áudios novos com IA'}</h1><p>${isRead ? 'Um texto novo do seu nível sobre o assunto que você escolher, com perguntas e vocabulário.' : 'Um áudio novo do seu nível sobre o assunto que você escolher. Ouça, responda às perguntas e só depois veja o texto.'}</p></div>
    <div class="card stack">
      <div class="row between"><label for="tp" class="small" style="font-weight:650">Sobre o quê?</label>${levelSelect(lv)}</div>
      <input class="input" id="tp" maxlength="120" placeholder="Ex.: a história do futebol, viagem ao Japão, carreira em tecnologia">
      <div class="chips">${opts.map(i => `<button type="button" class="chip" data-tp="${esc(i[2])}">${esc(i[2])}</button>`).join('')}<button type="button" class="chip" data-surprise>${icon('sparkles', 'sm')} Surpreenda-me</button></div>
      <button class="btn primary lg block" type="button" data-gen>${icon('sparkles', 'sm')} Criar ${isRead ? 'texto' : 'áudio'}</button>
    </div>
    <div id="tout" style="margin-top:12px"></div>${acNote()}`;
  async function generate() {
    if (busy) return;
    const inp = el.querySelector('#tp');
    if (inp) topic = inp.value || '';
    const out = el.querySelector('#tout');
    busy = true;
    out.innerHTML = `<div class="card"><p class="muted small">Criando ${isRead ? 'um texto' : 'um áudio'} nível ${lv}…</p></div>`;
    const subject = topic.trim() || 'an interesting everyday topic chosen by you (surprise the learner)';
    const easy = ['A1', 'A2', 'B1'].includes(lv);
    const prompt = extra => `Write an original ${isRead ? 'magazine-style article' : 'podcast-style monologue (one speaker, spoken style, no speaker labels)'} for a Brazilian learner of English at CEFR level ${lv}, about: ${subject}. The topic may be written in Portuguese; write everything in English except title_pt and the translations.
Length: about ${WORDS[lv]} words in 3 to 5 paragraphs.
Level rules (very important, the learner must understand it): ${TEXT_RULES[lv]}${extra ? '\n' + extra : ''}
Then: 4 multiple-choice comprehension questions in English, written at the same level (4 options each; "answer" is the index of the correct option; put it in a different position in each question).
Make the questions fair: all 4 options of a question must have about the same length and the same grammatical form; the correct option must NOT be the longest or the most detailed one; the wrong options must be believable and mention people, places or ideas from the text, so only someone who understood the text gets it right.
Finally, 8 useful words or expressions from the text with Brazilian Portuguese translations. "title_pt" is the title in Portuguese.`;
    const clean = r => {
      const paras = (r.paragraphs || []).map(p => String(p).trim()).filter(Boolean);
      const qs = (r.questions || []).filter(q => q && q.q && Array.isArray(q.options) && q.options.length >= 2 && Number.isInteger(q.answer) && q.answer >= 0 && q.answer < q.options.length).slice(0, 5);
      const f = fits(paras.join(' '), lv);
      // Nota: quanto menor, melhor (texto acima do nível e perguntas fáceis de chutar pesam).
      return { r, paras, qs, f, bad: (f.ok ? 0 : 10 + f.grade) + longestGiveaway(qs) * 2 };
    };
    try {
      let best = clean(await gemini({ messages: [{ role: 'user', content: prompt('') }], schema: S.text, temperature: easy ? 0.6 : 0.85, maxTokens: 1800 }));
      // Saiu difícil demais para o nível (ou com a resposta certa sempre a maior): pede de novo uma vez, mais simples.
      if (best.paras.length && (!best.f.ok || longestGiveaway(best.qs) >= 2)) {
        const why = [!best.f.ok ? `Your previous attempt was far too difficult for ${lv} (sentences too long and too many long, rare words). Use shorter sentences and much simpler, very common words.` : '', longestGiveaway(best.qs) >= 2 ? 'In your previous attempt the correct option was usually the longest one; keep all options the same length.' : ''].filter(Boolean).join(' ');
        if (out.isConnected) out.innerHTML = `<div class="card"><p class="muted small">Deixando no nível ${lv}…</p></div>`;
        try {
          const again = clean(await gemini({ messages: [{ role: 'user', content: prompt(why) }], schema: S.text, temperature: 0.5, maxTokens: 1800 }));
          if (again.paras.length && again.bad < best.bad) best = again;
        } catch { /* fica com a primeira */ }
      }
      const { r, paras, qs } = best;
      if (!paras.length) throw new Error('A IA não criou o texto. Tente de novo.');
      showText({ title: r.title || 'Text', title_pt: r.title_pt || '', paras, qs, vocab: (r.vocab || []).slice(0, 10) }, out);
      if (out.scrollIntoView) out.scrollIntoView({ block: 'start', behavior: 'smooth' });
    } catch (e) { out.innerHTML = ''; fail(e); }
    busy = false;
  }
  function showText(T, out) {
    const full = T.paras.join(' ');
    const hidden = !isRead;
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
      if (ok) { right++; addXP(5); sfx.ok(); if (!isRead) bump('listen'); } else sfx.bad();
      const sc = el.querySelector('#qsc'); if (sc) sc.textContent = `${right}/${T.qs.length}`;
      if (answered === T.qs.length) {
        addXP(10); bump('extra'); activity();
        if (isRead) s.stats.reads++;
        achievements(); save(true);
        const at = el.querySelector('#atx'); if (at) at.classList.remove('hidden');
        const sb = el.querySelector('[data-show]'); if (sb) sb.remove();
        toast(`${right} de ${T.qs.length} certas · +${right * 5 + 10} XP`, { kind: 'ok' });
      }
    }));
  }
  el.addEventListener('change', e => { if (e.target.closest('[data-lvsel]')) lv = e.target.value; });
  el.addEventListener('click', e => {
    const t = e.target;
    const tp = t.closest('[data-tp]');
    const chipOn = c => el.querySelectorAll('[data-tp], [data-surprise]').forEach(x => x.classList.toggle('on', x === c));
    if (tp) { const i = el.querySelector('#tp'); if (i) i.value = tp.dataset.tp; chipOn(tp); return; }
    const sp = t.closest('[data-surprise]');
    if (sp) {
      // Sorteia um tema diferente do atual, mostra no campo e já cria.
      const i = el.querySelector('#tp'), cur = i ? i.value : '';
      const pool = SURPRISE.filter(x => x !== cur);
      if (i) i.value = pool[Math.floor(Math.random() * pool.length)];
      chipOn(sp);
      return generate();
    }
    if (t.closest('[data-gen]')) return generate();
    if (t.closest('[data-show]')) { const at = el.querySelector('#atx'); if (at) at.classList.remove('hidden'); t.closest('[data-show]').remove(); return; }
    if (t.closest('[data-again]')) { el.querySelector('#tout').innerHTML = ''; window.scrollTo({ top: 0, behavior: 'smooth' }); { const m = document.querySelector('.main'); if (m && m.scrollTo) m.scrollTo({ top: 0, behavior: 'smooth' }); } return generate(); }
  });
  return () => stopSpeech();
}
const normalizeCmp = x => String(x || '').toLowerCase().replace(/[^a-z0-9' ]+/g, ' ').replace(/\s+/g, ' ').trim();

// ===================== Ollama no PC (sem conta) =====================
function offline(el, st) {
  el.innerHTML = `${backTo('conversa')}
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
  // O botão mostra que está verificando e avisa se continua desligado (antes parecia não fazer nada).
  const btn = el.querySelector('[data-retry]');
  btn.addEventListener('click', async () => {
    btn.disabled = true; btn.innerHTML = `${icon('refresh', 'sm')} Verificando…`;
    const now = await aiCheck(true).catch(() => ({ ok: false }));
    if (!el.isConnected) return;
    if (now.ok && now.model) return chatOllama(el, now.model);
    offline(el, now);
    toast(now.ok ? 'O Ollama está ligado, mas ainda falta baixar o modelo.' : 'Ainda não encontrei o Ollama neste computador.', { emoji: 'ℹ️' });
  });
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
    el.innerHTML = `${backTo('conversa')}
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
