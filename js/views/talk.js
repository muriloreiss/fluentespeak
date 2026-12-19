// Conversas simuladas por voz, com caminhos diferentes conforme a resposta.
import { backTo } from './practice.js';
import { app, save, today, addXP, answer, addTime, bump, grade, achievements, activity } from '../state.js';
import { extra, currentLevel } from '../content.js';
import { bestOption } from '../core/scoring.js';
import { LEVELS } from '../core/stats.js';
import { esc } from '../core/util.js';
import { icon, glyph, noEmoji } from '../ui/icons.js';
import { areaList } from '../ui/progress.js';
import { toast, confetti } from '../ui/dom.js';
import { sent, sayBtn, lvl } from '../ui/widgets.js';
import { say, stopSpeech } from '../media/tts.js';
import { voice } from '../media/voice.js';
import { sfx } from '../media/sfx.js';
import { go } from '../app.js';

export async function render(el, [id]) {
  const dialogs = await extra('dialogs');
  if (!id) return list(el, dialogs);
  const d = dialogs.find(x => x.id === id);
  if (!d) { location.hash = '#/talk'; return; }
  return chat(el, d);
}

function list(el, dialogs) {
  const s = app.s, cur = currentLevel(s);
  el.innerHTML = '';
  areaList(el, {
    head: `${backTo('conversa')}<div class="page-head"><h1>Diálogos do dia a dia</h1><p>Responda falando (ou tocando). Cada resposta leva a um caminho diferente. Seu nível: ${cur}.</p></div>`,
    cur, noun: ['diálogo', 'diálogos'],
    // Terminou bem = 3 estrelas; terminou num final alternativo = 2.
    items: dialogs.map(d => { const done = s.done.talks[d.id]; return { id: d.id, level: d.level, title: d.title, href: `#/talk/${d.id}`, ic: glyph(d.icon, 'chat'), sub: esc(d.scene), stars: done ? (done.e === 'good' ? 3 : 2) : 0 }; })
  });
}

function chat(el, d) {
  const s = app.s;
  let key = d.start, fails = 0, busy = false, handle = null, t0 = Date.now(), turns = 0, said = [];
  let showPt = LEVELS.indexOf(d.level) <= 1;
  const canSpeak = voice.understands && (s.ui.micOffUntil || 0) < Date.now();
  el.innerHTML = `<a class="back" href="#/talk">${icon('left', 'sm')} Diálogos do dia a dia</a>
    <div class="row between" style="margin-bottom:10px"><h1 style="font-size:22px">${esc(d.title)}</h1><button class="chip ${showPt ? 'on' : ''}" type="button" data-pt>PT</button></div>
    <div class="scene">${esc(d.scene)}</div>
    <div class="chat" id="chat" style="margin-top:14px"></div>
    <div id="ctl"></div>`;
  const chatEl = el.querySelector('#chat'), ctl = el.querySelector('#ctl');
  const scroll = () => setTimeout(() => ctl.scrollIntoView({ block: 'end', behavior: 'smooth' }), 30);
  const bubble = (who, en, pt, extraCls = '') => {
    const b = document.createElement('div');
    b.className = `bubble ${who} ${extraCls}`;
    b.innerHTML = `${who === 'npc' ? `<div class="who">${esc(d.npc)}</div>` : ''}<div class="row" style="align-items:flex-start;gap:8px"><div class="grow">${sent(en)}</div>${who === 'npc' ? sayBtn(en, { sm: true }) : ''}</div><div class="bpt ${showPt ? '' : 'hidden'}">${esc(pt)}</div>`;
    chatEl.appendChild(b);
    scroll();
  };
  const npcSay = n => { bubble('npc', n.en, n.pt); say(n.en, { rate: s.settings.rate, accent: s.settings.accent, voice: 1 }); };
  const ending = n => {
    const good = n.end === 'good';
    const gain = good ? 30 : 20;
    addXP(gain); bump('extra'); activity();
    s.stats.talks++;
    s.done.talks[d.id] = { e: n.end, d: today() };
    addTime((Date.now() - t0) / 1000);
    achievements(); save(true);
    sfx.done(); if (good) confetti(80);
    ctl.innerHTML = `<div class="card center stack" style="margin-top:14px;align-items:center"><div class="big-ic">${icon(good ? 'trophy' : 'chat')}</div><h2>${good ? 'Conversa concluída!' : 'Fim da conversa'}</h2><p class="muted">${turns} respostas · +${gain} XP. Tente de novo e escolha outras respostas para ver outro caminho.</p>
      <div class="row wrap" style="justify-content:center"><button class="btn" type="button" data-again>${icon('repeat', 'sm')} De novo</button>${said.length ? '<button class="btn" type="button" data-add>Adicionar minhas frases à revisão</button>' : ''}<a class="btn primary" href="#/talk">Outras conversas</a></div></div>`;
    scroll();
  };
  const choose = (i, spoken) => {
    const n = d.nodes[key], o = n.opts[i];
    if (!o) return;
    bubble('me', o.en, o.pt);
    turns++; said.push(o.id);
    answer({ ok: true, type: spoken ? 'speak' : 'read_pick', level: d.level, skills: spoken ? ['speak', 'listen'] : ['read', 'listen'] });
    addXP(spoken ? 6 : 3);
    sfx.ok();
    key = o.next; fails = 0;
    // Escolheu tocando enquanto o microfone ouvia: o que ele ouvir depois não vale para a próxima fala.
    if (handle) { handle.stop(); }
    ctl.innerHTML = '';
    setTimeout(() => turn(), 650);
  };
  const turn = () => {
    // Saiu da conversa logo depois de responder: a próxima fala não pode tocar em outra tela.
    if (!el.isConnected) return;
    const n = d.nodes[key];
    if (!n) return;
    npcSay(n);
    if (n.end) return ending(n);
    ctl.innerHTML = `<div class="stack" style="margin-top:16px">
      ${canSpeak ? `<div class="center stack" style="align-items:center"><button class="mic sm" type="button" data-mic aria-label="Responder falando">${icon('mic')}</button><div class="mic-status small" data-st>Toque e responda falando, ou escolha abaixo</div><div class="live" data-live></div></div>` : `<p class="small muted center">Leia a resposta em voz alta e toque nela.</p>`}
      <div class="sugg">${n.opts.map((o, i) => `<button class="opt" type="button" data-o="${i}"><span>${esc(o.en)}<small>${esc(o.pt)}</small></span></button>`).join('')}</div>
      <div class="row"><input class="input" data-txt aria-label="Sua resposta em inglês" placeholder="Ou digite sua resposta em inglês" lang="en" autocomplete="off" style="min-height:44px;font-size:16px"><button class="btn sm" type="button" data-send aria-label="Enviar resposta">${icon('arrow', 'sm')}</button></div></div>`;
    scroll();
  };
  const tryMatch = (alts, spoken) => {
    const n = d.nodes[key];
    const m = bestOption(alts, n.opts, 0.5);
    if (m) return choose(m.i, spoken);
    fails++;
    const heard = alts[0] ? alts[0].text : '';
    bubble('npc', "Sorry, I didn't catch that. Could you say it again?", 'Desculpe, não entendi. Pode repetir?');
    say("Sorry, I didn't catch that. Could you say it again?", { rate: s.settings.rate, accent: s.settings.accent, voice: 1 });
    const st = ctl.querySelector('[data-st]');
    if (st) st.textContent = heard ? `Você disse: “${heard}”. Tente uma das respostas abaixo.` : 'Tente uma das respostas abaixo.';
    if (fails >= 2) ctl.querySelectorAll('.sugg .opt').forEach(b => b.classList.add('sel'));
  };
  el.addEventListener('click', async e => {
    const t = e.target;
    if (t.closest('[data-pt]')) { showPt = !showPt; t.closest('[data-pt]').classList.toggle('on', showPt); el.querySelectorAll('.bpt').forEach(x => x.classList.toggle('hidden', !showPt)); return; }
    const o = t.closest('[data-o]');
    if (o) return choose(+o.dataset.o, false);
    if (t.closest('[data-send]')) { const inp = ctl.querySelector('[data-txt]'); if (inp && inp.value.trim()) tryMatch([{ text: inp.value }], false); return; }
    if (t.closest('[data-again]')) { stopSpeech(); return go(`#/talk/${d.id}`); }
    if (t.closest('[data-add]')) { let n = 0; for (const id of said) if (!s.cards[id]) { grade(id, 2); n++; } save(); toast(n ? `${n} frases adicionadas à revisão.` : 'Essas frases já estão na sua revisão.', { emoji: '🧠' }); t.closest('[data-add]').remove(); return; }
    const mic = t.closest('[data-mic]');
    if (mic) {
      if (busy) { if (handle) handle.stop(); return; }
      busy = true; mic.classList.add('on');
      const askedAt = key;
      const st = ctl.querySelector('[data-st]'), lv = ctl.querySelector('[data-live]');
      if (st) st.textContent = 'Abrindo o microfone…';
      handle = voice.listen({ onInterim: x => { if (lv) lv.textContent = x; }, onLevel: lvl(mic), onReady: () => { if (st && busy) st.textContent = 'Ouvindo… pode falar. Toque de novo quando terminar.'; }, maxMs: 15000, expectWords: 8, onStatus: x => { if (st) st.textContent = x; } });
      const r = await handle.promise;
      handle = null; busy = false; mic.classList.remove('on', 'lvl');
      if (lv) lv.textContent = '';
      if (key !== askedAt || !el.isConnected) return;
      if (r.ok) return tryMatch(r.alts, true);
      if (st) st.textContent = r.error === 'denied' ? 'Microfone bloqueado. Responda tocando nas opções.' : r.error === 'switch' && voice.local ? 'Toque no microfone novamente para usar o reconhecimento do aparelho.' : ['wrong-lang', 'no-speech', 'aborted', 'retry', 'switch'].includes(r.error) ? voice.explain(r) : 'O reconhecimento de voz não está disponível agora. Responda tocando nas opções.';
    }
  });
  el.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.matches('[data-txt]') && e.target.value.trim()) tryMatch([{ text: e.target.value }], false); });
  turn();
  return () => { if (handle) handle.stop(); stopSpeech(); };
}
