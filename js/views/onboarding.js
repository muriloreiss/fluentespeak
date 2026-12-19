// Boas-vindas e configuração inicial.
import { app, save, today, adoptState, freshMissions } from '../state.js';
import { readBackup } from '../core/store.js';
import { userItems } from '../content.js';
import { esc } from '../core/util.js';
import { icon, glyph, noEmoji, emoName } from '../ui/icons.js';
import { toast } from '../ui/dom.js';
import { badName } from '../core/names.js';

export const meta = { full: true };
export const GOALS = [[5, 'Leve', '5 minutos por dia'], [10, 'Regular', '10 minutos por dia'], [15, 'Sério', '15 minutos por dia'], [20, 'Intenso', '20 minutos por dia'], [30, 'Máximo', '30 minutos ou mais']];
export const INTERESTS = [['music', '🎵', 'Música'], ['series', '🎬', 'Séries e filmes'], ['games', '🎮', 'Jogos'], ['sports', '⚽', 'Esportes'], ['travel', '✈️', 'Viagem'], ['work', '💼', 'Trabalho e carreira'], ['tech', '💻', 'Tecnologia'], ['food', '🍕', 'Comida']];

export function render(el) {
  const p = app.s.profile;
  const draft = { name: p.name || '', goal: p.goal || 10, interests: [...(p.interests || [])] };
  let step = 0;
  const dots = () => `<div class="dots">${[0, 1, 2, 3, 4].map(i => `<i class="${i === step ? 'on' : ''}"></i>`).join('')}</div>`;
  const bodies = [
    () => `<div class="center stack" style="align-items:center"><div class="boot-logo" style="width:84px;height:84px;border-radius:24px"><img src="icons/fafa.svg" alt=""></div>
      <h1>Fluente Speak</h1><p class="muted" style="font-size:17px">Inglês para quem quer falar de verdade. Uns 10 minutos por dia, do primeiro "hello" até conversar sem travar.</p></div>
      <div class="list">
        <div class="li"><span class="emo">${icon('mic')}</span><div><b>Você fala desde a primeira lição</b><div class="sub">O app escuta e mostra, palavra por palavra, o que saiu bem.</div></div></div>
        <div class="li"><span class="emo">${icon('puzzle')}</span><div><b>Gramática sem decoreba</b><div class="sub">Você aprende a estrutura montando frases de verdade.</div></div></div>
        <div class="li"><span class="emo">${icon('repeat')}</span><div><b>Revisão na hora certa</b><div class="sub">Cada frase volta quando você está quase esquecendo.</div></div></div>
      </div>`,
    () => `<h1>Como podemos te chamar?</h1><p class="muted">Opcional. É o nome que aparece para os seus amigos, se você estudar ou jogar com eles.</p>
      <input class="input" id="nm" maxlength="30" autocomplete="given-name" placeholder="Seu nome ou apelido" value="${esc(draft.name)}">`,
    () => `<h1>Qual é a sua meta diária?</h1><p class="muted">Dá para mudar depois. Constância vale mais que intensidade.</p>
      <div class="pick">${GOALS.map(([m, t, d]) => `<button type="button" data-goal="${m}" class="${draft.goal === m ? 'on' : ''}"><span class="e">${icon(m >= 30 ? 'rocket' : m >= 20 ? 'flame' : m >= 15 ? 'dumbbell' : m >= 10 ? 'clock' : 'leaf')}</span><div><b>${t}</b><small>${d}</small></div></button>`).join('')}</div>`,
    () => `<h1>Quais são seus interesses?</h1><p class="muted">Usamos isso para sugerir conversas, textos e temas. Escolha quantos quiser.</p>
      <div class="chips">${INTERESTS.map(([k, e, t]) => `<button type="button" class="chip ${draft.interests.includes(k) ? 'on' : ''}" data-int="${k}">${icon(emoName(e), 'sm')} ${t}</button>`).join('')}</div>`,
    () => `<h1>Qual é o seu nível de inglês?</h1>
      <div class="pick">
        <button type="button" data-lv="zero"><span class="e">${icon('leaf')}</span><div><b>Estou começando do zero</b><small>Começar pela primeira lição do A1</small></div></button>
        <button type="button" data-lv="test"><span class="e">${icon('target')}</span><div><b>Já sei um pouco</b><small>Fazer o teste de nivelamento (até 5 minutos)</small></div></button>
      </div>`
  ];
  const footer = () => {
    if (step === 0) return `<button class="btn primary lg block" type="button" data-next>Começar</button>
      <label class="btn ghost block" style="position:relative">${icon('upload', 'sm')} Já tenho um backup<input type="file" accept=".json,application/json" id="rf" style="position:absolute;inset:0;opacity:0;cursor:pointer"></label>`;
    if (step === 4) return `<button class="btn ghost block" type="button" data-back>Voltar</button>`;
    return `<div class="row"><button class="btn ghost" type="button" data-back>Voltar</button><button class="btn primary lg grow" type="button" data-next>Continuar</button></div>`;
  };
  // Nome com xingamento não passa (ele aparece para amigos e no ranking).
  const nameBlocked = () => {
    if (step !== 1 || !badName(draft.name)) return false;
    toast('Esse nome tem palavra ofensiva. Escolha outro nome ou apelido.', { kind: 'bad', ms: 5000 });
    return true;
  };
  const draw = () => {
    el.innerHTML = `<div class="onb">${dots()}<div class="grow">${bodies[step]()}</div>${footer()}</div>`;
    const nm = el.querySelector('#nm');
    if (nm) { nm.addEventListener('input', () => { draft.name = nm.value; }); nm.addEventListener('keydown', e => { if (e.key === 'Enter') { if (nameBlocked()) return; step++; draw(); } }); setTimeout(() => nm.focus(), 50); }
    const rf = el.querySelector('#rf');
    if (rf) rf.addEventListener('change', async () => {
      const f = rf.files && rf.files[0];
      if (!f) return;
      const r = readBackup(await f.text());
      if (!r.ok) { toast(r.error, { kind: 'bad', ms: 5000 }); rf.value = ''; return; }
      adoptState(r.state);
      userItems(app.s);
      toast('Progresso restaurado!', { emoji: '✅', kind: 'ok' });
      location.hash = '#/home';
    });
  };
  const finish = test => {
    p.name = badName(draft.name) ? '' : draft.name.trim().slice(0, 30);
    p.goal = draft.goal;
    p.interests = draft.interests;
    p.onboarded = true;
    app.s.missions = { day: today(), list: freshMissions(today()) };
    save(true);
    location.hash = test ? '#/placement' : '#/home';
  };
  el.addEventListener('click', e => {
    const t = e.target;
    if (t.closest('[data-next]')) { if (nameBlocked()) return; step = Math.min(4, step + 1); return draw(); }
    if (t.closest('[data-back]')) { step = Math.max(0, step - 1); return draw(); }
    const g = t.closest('[data-goal]');
    if (g) { draft.goal = +g.dataset.goal; return draw(); }
    const i = t.closest('[data-int]');
    if (i) { const k = i.dataset.int; draft.interests = draft.interests.includes(k) ? draft.interests.filter(x => x !== k) : [...draft.interests, k]; i.classList.toggle('on'); return; }
    const lv = t.closest('[data-lv]');
    if (lv) finish(lv.dataset.lv === 'test');
  });
  draw();
}
