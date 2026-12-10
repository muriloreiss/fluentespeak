// Parceiro IA (opcional): conversa livre e correção de textos com um modelo local do Ollama.
import { app, save, addXP, addTime, activity, achievements } from '../state.js';
import { currentLevel } from '../content.js';
import { esc, md } from '../core/util.js';
import { icon, glyph, noEmoji } from '../ui/icons.js';
import { toast } from '../ui/dom.js';
import { sayBtn } from '../ui/widgets.js';
import { aiCheck, aiChat } from '../media/ai.js';
import { voice } from '../media/voice.js';
import { stopSpeech } from '../media/tts.js';

const TOPICS = [
  ['free', 'Conversa livre', 'anything the learner wants to talk about'],
  ['travel', 'Viagem', 'travel plans and past trips'],
  ['work', 'Trabalho', 'work, career and the office'],
  ['interview', 'Entrevista', 'a job interview where you are the interviewer'],
  ['daily', 'Dia a dia', 'daily routine, food, hobbies and weekends'],
  ['debate', 'Debate', 'a friendly debate on a current topic, taking the opposite view']
];
const LEVEL_HINT = {
  A1: 'Use very short, simple sentences and only the most common words.',
  A2: 'Use short, simple sentences and common words.',
  B1: 'Use clear, natural sentences of everyday English.',
  B2: 'Use natural English, including some phrasal verbs and idioms.',
  C1: 'Speak naturally, like a native friend, with idioms and nuance.',
  C2: 'Speak like an articulate native speaker, with rich vocabulary.'
};

export async function render(el) {
  const st = await aiCheck(true);
  if (!st.ok || !st.model) return offline(el, st);
  return chat(el, st.model);
}

function offline(el, st) {
  el.innerHTML = `<a class="back" href="#/practice">${icon('left', 'sm')} Praticar</a>
    <div class="page-head"><h1>Parceiro IA</h1><p>Converse livremente em inglês com uma inteligência artificial que funciona no seu próprio computador, gratuitamente e sem internet.</p></div>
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

function chat(el, model) {
  const s = app.s, lv = currentLevel(s), t0 = Date.now();
  let topic = TOPICS[0], mode = 'chat', msgs = [], busy = false, ctrl = null, sent = 0;
  const system = () => `You are a friendly English conversation partner for a Brazilian learner at CEFR level ${lv}. Topic: ${topic[2]}. ${LEVEL_HINT[lv] || LEVEL_HINT.B1}
Rules: reply in English only, in 1 to 3 short sentences, and always end with a question to keep the conversation going.
If the learner's last message has a grammar or vocabulary mistake, add one final line starting with "Tip:" showing the corrected sentence and, in Portuguese, a very short reason. If there is no mistake, do not add a Tip line.`;
  const shell = () => {
    el.innerHTML = `<a class="back" href="#/practice">${icon('left', 'sm')} Praticar</a>
      <div class="page-head"><h1>Parceiro IA</h1><p>Modelo local: ${esc(model)} · nível ${lv}. Respostas de IA podem ter erros: confira com o curso em caso de dúvida.</p></div>
      <div class="seg" id="mode"><button type="button" data-m="chat" class="${mode === 'chat' ? 'on' : ''}">Conversar</button><button type="button" data-m="fix" class="${mode === 'fix' ? 'on' : ''}">Corrigir meu texto</button></div>
      <div id="body" style="margin-top:14px"></div>`;
    mode === 'chat' ? chatUI() : fixUI();
  };
  const body = () => el.querySelector('#body');
  const bubble = (role, text) => {
    const [main, ...rest] = String(text).split(/\n(?=Tip:)/);
    const tip = rest.join('\n').replace(/^Tip:\s*/, '');
    return `<div class="card" style="margin:8px 0;${role === 'user' ? 'margin-left:15%;background:var(--brand-soft, var(--card))' : 'margin-right:10%'}">
      <div class="row" style="gap:8px;align-items:flex-start"><div class="grow" lang="en">${md(main.trim())}</div>${role === 'assistant' && main.trim() ? sayBtn(main.trim(), { sm: true }) : ''}</div>
      ${tip ? `<div class="notice" style="margin-top:8px">${icon('bulb', 'sm')} <div>${md(tip)}</div></div>` : ''}</div>`;
  };
  function chatUI() {
    body().innerHTML = `<div class="chips" id="topics">${TOPICS.map(t => `<button type="button" class="chip ${t === topic ? 'on' : ''}" data-t="${t[0]}">${t[1]}</button>`).join('')}</div>
      <div id="log" style="margin-top:10px">${msgs.length ? msgs.map(m => bubble(m.role, m.content)).join('') : '<div class="empty">Escolha um tema e cumprimente a IA. Exemplo: <i>Hi! How are you today?</i></div>'}</div>
      <div class="row" style="gap:8px;margin-top:10px;align-items:flex-end">
        <textarea class="input grow" id="msg" lang="en" rows="2" placeholder="Escreva em inglês…" style="min-height:52px"></textarea>
        ${voice.understands ? `<button class="btn" type="button" data-mic aria-label="Falar">${icon('mic', 'sm')}</button>` : ''}
        <button class="btn primary" type="button" data-send aria-label="Enviar">${icon('right', 'sm')}</button>
      </div>
      <div class="row between" style="margin-top:8px"><span class="tiny muted" id="st"></span>${msgs.length ? '<button class="btn sm" type="button" data-reset>Recomeçar</button>' : ''}</div>`;
    const log = body().querySelector('#log');
    log.lastElementChild && log.lastElementChild.scrollIntoView({ block: 'nearest' });
  }
  async function send(text) {
    text = text.trim();
    if (!text || busy) return;
    busy = true;
    msgs.push({ role: 'user', content: text });
    msgs.push({ role: 'assistant', content: '' });
    chatUI();
    const log = body().querySelector('#log');
    const last = () => log.lastElementChild;
    last().innerHTML = '<div class="muted small">Pensando…</div>';
    ctrl = new AbortController();
    try {
      const reply = await aiChat([{ role: 'system', content: system() }, ...msgs.slice(-13, -1)], {
        signal: ctrl.signal,
        onText: t => { msgs[msgs.length - 1].content = t; if (last()) last().outerHTML = bubble('assistant', t); }
      });
      msgs[msgs.length - 1].content = reply || '…';
      sent++;
      addXP(5); activity();
    } catch (e) {
      msgs.pop();
      if (e.name !== 'AbortError') toast('A IA não respondeu. Confira se o Ollama está aberto e tente de novo.', { emoji: '⚠️' });
    }
    busy = false; ctrl = null;
    if (el.isConnected && mode === 'chat') chatUI();
  }
  function fixUI() {
    body().innerHTML = `<textarea class="input" id="fx" lang="en" spellcheck="true" style="min-height:150px" placeholder="Cole ou escreva um texto em inglês…"></textarea>
      <div class="row" style="justify-content:flex-end;margin-top:8px"><button class="btn primary" type="button" data-fix>${icon('check', 'sm')} Corrigir</button></div>
      <div id="fxout" class="stack" style="margin-top:10px"></div>`;
  }
  async function fix() {
    const t = (body().querySelector('#fx').value || '').trim();
    const out = body().querySelector('#fxout');
    if (t.length < 3 || busy) return;
    busy = true;
    out.innerHTML = '<div class="muted small">Corrigindo…</div>';
    const prompt = `Correct this English text written by a Brazilian learner (level ${lv}).
Reply in exactly this format:
Corrected: <the full corrected text>
Notes: <up to 4 short bullet points in Portuguese explaining the main corrections; if there are no mistakes, say "Nenhum erro encontrado!">

Text: """${t}"""`;
    try {
      const r = await aiChat([{ role: 'user', content: prompt }], { onText: x => { out.innerHTML = `<div class="card" style="white-space:pre-wrap">${esc(x)}</div>`; } });
      const corr = (r.match(/Corrected:\s*([\s\S]*?)(?:\n\s*Notes:|$)/i) || [])[1];
      const notes = (r.match(/Notes:\s*([\s\S]*)$/i) || [])[1];
      out.innerHTML = corr ? `<div class="card stack"><div class="tiny muted">Versão corrigida</div><div lang="en" style="white-space:pre-wrap">${esc(corr.trim())}</div><div>${sayBtn(corr.trim().slice(0, 400), { sm: true })}</div></div>${notes ? `<div class="card" style="white-space:pre-wrap">${md(notes.trim())}</div>` : ''}` : `<div class="card" style="white-space:pre-wrap">${esc(r)}</div>`;
      addXP(10); activity(); achievements(); save(true);
    } catch { out.innerHTML = '<div class="notice">A IA não respondeu. Confira se o Ollama está aberto e tente de novo.</div>'; }
    busy = false;
  }
  el.addEventListener('click', async e => {
    const t = e.target;
    const m = t.closest('[data-m]');
    if (m && !busy) { mode = m.dataset.m; return shell(); }
    const tp = t.closest('[data-t]');
    if (tp && !busy) { topic = TOPICS.find(x => x[0] === tp.dataset.t) || TOPICS[0]; msgs = []; return chatUI(); }
    if (t.closest('[data-reset]') && !busy) { msgs = []; return chatUI(); }
    if (t.closest('[data-send]')) { const i = body().querySelector('#msg'); return send(i ? i.value : ''); }
    if (t.closest('[data-fix]')) return fix();
    if (t.closest('[data-mic]') && !busy) {
      const st = body().querySelector('#st');
      st.textContent = 'Ouvindo… fale em inglês.';
      let h = voice.listen({ maxMs: 25000, expectWords: 40, onStatus: x => { st.textContent = x; } });
      let r = await h.promise;
      if (!r.ok && r.error === 'switch') { h = voice.listen({ maxMs: 25000, expectWords: 40, onStatus: x => { st.textContent = x; } }); r = await h.promise; }
      st.textContent = '';
      if (r.ok && r.alts && r.alts[0]) { const i = body().querySelector('#msg'); if (i) { i.value = r.alts[0].text; i.focus(); } }
      else toast(r.error === 'wrong-lang' ? 'Seu aparelho entendeu em português. Toque no microfone e fale de novo.' : r.error === 'denied' ? 'O microfone está bloqueado. Libere nas configurações do navegador.' : 'Não foi possível entender. Tente novamente ou digite a mensagem.', { emoji: '🎤' });
    }
  });
  el.addEventListener('keydown', e => {
    if (e.key === 'Enter' && !e.shiftKey && e.target.id === 'msg') { e.preventDefault(); send(e.target.value); }
  });
  shell();
  return () => {
    if (ctrl) ctrl.abort();
    stopSpeech();
    const secs = (Date.now() - t0) / 1000;
    if (sent) { addTime(secs); achievements(); save(true); }
  };
}
