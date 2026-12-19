// Fala rápida (duelo de pronúncia): leia a frase em voz alta; a nota da pronúncia vira pontos.
// Errar (nota baixa) tira uma vida. Funciona sozinho, em desafio com amigo e em sala com amigos.
import { esc } from '../core/util.js';
import { answer, speakScore } from '../state.js';
import { icon } from '../ui/icons.js';
import { sfx } from '../media/sfx.js';
import { sent, sayBtn, mountSpeak } from '../ui/widgets.js';
import { voice } from '../media/voice.js';
import { pool, byLen, intro, starsByGoal, MP } from './engine.js';

export default async function speak(x) {
  if (!voice.available()) {
    x.body.innerHTML = `<div class="gm-empty">${icon('micoff')}<p>Este aparelho não dá acesso ao microfone. Use o Chrome, o Edge ou o Safari atualizados.</p><a class="btn primary" href="#/games">Outros jogos</a></div>`;
    if (MP.cur) x.done({ score: 0, stars: 0 });
    return;
  }
  const items = byLen(await pool(), x.d * 0.7, { need: 12, max: 10 });
  if (items.length < 6) return x.empty();
  const goal = Math.round(40 + x.d * 40), rounds = 8;
  x.goal(`${goal} pontos`);
  x.lives(3);
  await intro(x, { goal: `Meta: ${goal} pontos para 3 estrelas` });
  let n = 0, combo = 0, last = null, ctl = null;
  const end = () => { if (ctl) ctl.cancel(); x.done({ score: x.score, stars: x.left ? starsByGoal(x.score, goal) : 0, label: `pontos em ${n} frases` }); };
  const next = () => {
    if (!x.alive) return;
    if (!MP.cur && n >= rounds) return end();
    let it;
    do it = items[Math.floor(Math.random() * items.length)]; while (items.length > 3 && it === last);
    last = it;
    n++;
    x.bar(MP.cur ? 1 : 1 - (n - 1) / rounds);
    x.body.innerHTML = `<div class="fr">
      <div class="card fr-card"><small>Leia em voz alta</small><div class="big-en" lang="en">${sent(it.en)}</div><div class="fr-pt">${esc(it.pt)}</div>${sayBtn(it.en, { sm: true })}</div>
      <div class="fr-speak"></div></div>`;
    ctl = mountSpeak(x.body.querySelector('.fr-speak'), {
      targets: [it.en, ...(it.alt || [])], maxTries: 1, passAt: 60, hint: 'Toque no microfone e leia a frase',
      onDone: r => {
        if (!x.alive) return;
        const score = r.score == null ? (r.ok ? 60 : 0) : r.score;
        if (!r.skipped) { answer({ ok: !!r.ok, type: 'speak', level: it.lv }); if (r.score != null && !r.self) speakScore(r.score, it.nw); }
        const card = x.body.querySelector('.fr-card');
        // "Continuar sem falar" (microfone bloqueado) passa a frase, mas não vale pontos.
        if (r.ok && !r.skipped) {
          combo++;
          const pts = Math.max(1, Math.round(score / 10)) + (score >= 90 ? 3 : 0) + (combo >= 3 ? 2 : 0);
          x.add(pts, card); sfx.ok(); x.combo(combo);
        } else if (!r.skipped) {
          combo = 0; x.combo(0);
          if (x.hurt() <= 0) return x.later(end, 900);
        }
        x.later(next, r.ok ? 900 : 1500);
      }
    });
  };
  next();
}
