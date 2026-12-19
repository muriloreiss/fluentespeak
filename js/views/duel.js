// Tela do desafio entre amigos: #/duel/new/<amigo> (desafiar) ou #/duel/<id> (jogar / ver resultado).
import { app, save, addXP, activity, addTime, achievements, answer, bump } from '../state.js';
import { currentLevel } from '../content.js';
import { esc, nf } from '../core/util.js';
import { icon } from '../ui/icons.js';
import { confirmBox, confetti } from '../ui/dom.js';
import { avatar } from '../ui/panels.js';
import { sfx } from '../media/sfx.js';
import { cloudUser, myUid, fsGetMany } from '../cloud.js';
import { BANDS, bandOf, N_Q, Q_MS, points, makeQuestions, createDuel, getDuel, answerDuel, dropDuel, outcome, recordDuel, duelsAllowed } from '../duels.js';
import { go } from '../app.js';

export const meta = { full: true };
const first = p => String((p && p.name) || 'Seu amigo').trim().split(/\s+/)[0];
const meP = () => ({ name: app.s.profile.name || 'Você', photo: app.s.profile.photo });

async function profileOf(uid) {
  try { const p = await fsGetMany([`profiles/${uid}`, `people/${uid}`]); return p[`profiles/${uid}`] || p[`people/${uid}`] || { name: 'Seu amigo' }; }
  catch { return { name: 'Seu amigo' }; }
}

export async function render(el, [a, b]) {
  if (!cloudUser()) { go('#/friends'); return; }
  let cleanup = () => {};
  const shell = html => { el.innerHTML = `<div class="onb duel">${html}</div>`; };
  shell('<div class="grow center"><p class="muted">Carregando o desafio…</p></div>');

  // ---------- jogo (as mesmas 5 perguntas para os dois) ----------
  function play(qs, level, done) {
    let i = 0, total = 0, right = 0, t0 = 0, timer = null, locked = false, dead = false;
    const t1 = Date.now();
    const show = () => {
      // Saiu do desafio no meio: a partida não continua sozinha (nem conta respostas, nem envia placar).
      if (dead || !el.isConnected) return;
      const q = qs[i];
      locked = false;
      el.innerHTML = `<div class="run duel"><div class="run-top"><button class="icon-btn" type="button" data-quit aria-label="Sair">${icon('x')}</button>
        <div class="duel-dots" aria-label="Pergunta ${i + 1} de ${qs.length}">${qs.map((_, k) => `<i class="${k < i ? 'done' : k === i ? 'on' : ''}"></i>`).join('')}</div>
        <span class="chip duel-pts">${nf(total)} pts</span></div>
        <div class="run-body">
          <div class="duel-timer" aria-hidden="true"><i style="animation-duration:${Q_MS}ms"></i></div>
          <p class="small muted duel-ask">${q.t === 'en' ? 'O que significa?' : 'Como se diz em inglês?'}</p>
          <div class="ex-q"${q.t === 'en' ? ' lang="en"' : ''}>${esc(q.s)}</div>
          <div class="opts">${q.o.map((o, k) => `<button class="opt" type="button" data-o="${k}"${q.t === 'pt' ? ' lang="en"' : ''}><span class="k">${k + 1}</span>${esc(o)}</button>`).join('')}</div>
        </div></div>`;
      t0 = performance.now();
      timer = setTimeout(() => pick(-1), Q_MS);
    };
    const pick = k => {
      if (locked || dead || !el.isConnected) return;
      locked = true;
      clearTimeout(timer);
      const q = qs[i], ok = k === q.a, pts = points(ok, performance.now() - t0);
      total += pts; if (ok) right++;
      answer({ ok, type: 'read_pick', level });
      ok ? sfx.ok() : sfx.bad();
      el.querySelectorAll('.opt').forEach(b => { b.disabled = true; const o = +b.dataset.o; if (o === q.a) b.classList.add('ok'); else if (o === k) b.classList.add('bad'); else b.classList.add('dim'); });
      const bar = el.querySelector('.duel-timer i'); if (bar) bar.style.animationPlayState = 'paused';
      const chip = el.querySelector('.duel-pts'); if (chip) chip.innerHTML = `${nf(total)} pts${pts ? ` <b class="duel-plus">+${pts}</b>` : ''}`;
      setTimeout(() => { if (dead || !el.isConnected) return; i++; if (i < qs.length) show(); else { cleanup(); done(total, right, (Date.now() - t1) / 1000); } }, ok ? 700 : 1400);
    };
    const onClick = async e => {
      const o = e.target.closest('[data-o]');
      if (o) return pick(+o.dataset.o);
      if (e.target.closest('[data-quit]')) {
        clearTimeout(timer);
        if (await confirmBox('Sair do desafio?', 'Os pontos desta partida não contam.', 'Sair', true)) { cleanup(); go('#/friends'); }
        else if (!locked) timer = setTimeout(() => pick(-1), Math.max(1000, Q_MS - (performance.now() - t0)));
      }
    };
    const onKey = e => { if (/^[1-4]$/.test(e.key) && el.querySelector('.opt:not(:disabled)')) pick(+e.key - 1); };
    el.addEventListener('click', onClick);
    document.addEventListener('keydown', onKey);
    cleanup = () => { dead = true; clearTimeout(timer); el.removeEventListener('click', onClick); document.removeEventListener('keydown', onKey); };
    show();
  }
  const reward = (right, win, secs) => {
    const gain = 10 + right * 2 + (win ? 10 : 0);
    addXP(gain); activity(); addTime(secs); achievements(); save(true);
    return gain;
  };
  const vs = (pA, sA, pB, sB, win) => `<div class="duel-vs">
      <div class="${win === 1 ? 'won' : ''}">${avatar(pA, 'lg')}<b>${esc(first(pA))}</b><span class="pts">${sA >= 0 ? `${nf(sA)} pts` : 'ainda não jogou'}</span></div>
      <span class="duel-x">×</span>
      <div class="${win === 2 ? 'won' : ''}">${avatar(pB, 'lg')}<b>${esc(first(pB))}</b><span class="pts">${sB >= 0 ? `${nf(sB)} pts` : 'ainda não jogou'}</span></div>
    </div>`;

  // ---------- desafiar um amigo ----------
  if (a === 'new') {
    const uid = b;
    if (!uid || uid === myUid() || !app.s.social.friends.includes(uid)) { go('#/friends'); return; }
    const fp = await profileOf(uid);
    if (!el.isConnected) return;
    let band = bandOf(currentLevel(app.s));
    const intro = () => {
      shell(`<div class="grow center stack" style="align-items:center">
        ${vs(meP(), -2, fp, -2, 0).replace(/<span class="pts">ainda não jogou<\/span>/g, '')}
        <h1>Desafiar ${esc(first(fp))}</h1>
        <p class="muted">São ${N_Q} perguntas de tradução. Cada acerto vale 100 pontos, e quem responde rápido ganha até 50 a mais. Depois ${esc(first(fp))} joga as mesmas perguntas e vocês veem quem ganhou.</p>
        <div class="duel-band" role="radiogroup" aria-label="Dificuldade">${BANDS.map(x => `<button type="button" role="radio" aria-checked="${x.id === band}" class="${x.id === band ? 'on' : ''}" data-band="${x.id}"><b>${x.name}</b><small>${x.levels.join('–')}</small></button>`).join('')}</div>
      </div>
      <button class="btn primary lg block" type="button" data-go>${icon('swords', 'sm')} Começar</button>
      <a class="btn ghost block" href="#/friends">Voltar</a>`);
    };
    intro();
    const onIntro = async e => {
      const bd = e.target.closest('[data-band]');
      if (bd) { band = bd.dataset.band; return intro(); }
      if (!e.target.closest('[data-go]')) return;
      el.removeEventListener('click', onIntro);
      const soon = () => shell(`<div class="grow center stack" style="align-items:center"><div class="big-ic">${icon('swords')}</div><h2>Os desafios estão quase prontos</h2><p class="muted">Eles ainda estão sendo liberados no servidor. Volte daqui a pouco.</p></div><a class="btn primary block" href="#/friends">Voltar para Amigos</a>`);
      if (await duelsAllowed().catch(() => true) === false) return soon();
      let qs;
      try { qs = await makeQuestions(band); }
      catch { shell(`<div class="grow center stack" style="align-items:center"><p class="muted">Não consegui montar as perguntas agora. Confira a internet e tente de novo.</p></div><a class="btn primary block" href="#/friends">Voltar</a>`); return; }
      const level = BANDS.find(x => x.id === band).levels[0];
      play(qs, level, async (total, right, secs) => {
        const gain = reward(right, false, secs);
        const send = async () => {
          shell('<div class="grow center"><p class="muted">Enviando o desafio…</p></div>');
          try { await createDuel(uid, band, qs, total, right); bump('social'); save(); }
          catch (err) {
            shell(`<div class="grow center stack" style="align-items:center"><div class="big-ic">${icon('alert')}</div><h2>O desafio não foi enviado</h2>
              <p class="muted">${err && err.offline ? 'Parece que a internet caiu.' : 'O servidor não respondeu.'} Seus ${nf(total)} pontos estão guardados: toque para tentar de novo.</p></div>
              <button class="btn primary lg block" type="button" data-retry>Tentar de novo</button><a class="btn ghost block" href="#/friends">Desistir</a>`);
            el.querySelector('[data-retry]').addEventListener('click', send);
            return;
          }
          sfx.done();
          shell(`<div class="grow center stack" style="align-items:center">
            <div class="result-hero"><div class="e">${icon('swords')}</div></div>
            <h1>Desafio enviado</h1>
            <div class="score-big">${nf(total)}</div><p class="muted">pontos · ${right} de ${N_Q} certas · +${gain} XP</p>
            <p>${esc(first(fp))} recebe um aviso para jogar as mesmas perguntas. O resultado aparece na tela de Amigos.</p></div>
            <a class="btn primary lg block" href="#/friends">Voltar para Amigos</a>`);
        };
        send();
      });
    };
    el.addEventListener('click', onIntro);
    return () => { cleanup(); el.removeEventListener('click', onIntro); };
  }

  // ---------- desafio existente ----------
  let d = null;
  try { d = await getDuel(a); } catch (e) { d = e && e.offline ? 'offline' : null; }
  if (!el.isConnected) return;
  if (!d || d === 'offline' || !Array.isArray(d.q) || d.q.length !== N_Q) {
    shell(`<div class="grow center stack" style="align-items:center"><div class="big-ic">${icon('swords')}</div><h2>${d === 'offline' ? 'Sem internet agora' : 'Esse desafio não existe mais'}</h2>
      <p class="muted">${d === 'offline' ? 'Abra de novo quando a conexão voltar.' : 'Ele pode ter expirado (os desafios valem por 7 dias).'}</p></div><a class="btn primary block" href="#/friends">Voltar para Amigos</a>`);
    return;
  }
  const me = myUid(), other = d.a === me ? d.b : d.a, op = await profileOf(other);
  if (!el.isConnected) return;
  const showResult = () => {
    const r = outcome(d, me), mineA = d.a === me;
    const pA = mineA ? meP() : op, pB = mineA ? op : meP();
    const win = d.sa > d.sb ? 1 : d.sa < d.sb ? 2 : 0;
    const title = r === 1 ? 'Você ganhou!' : r === 2 ? `${first(op)} ganhou desta vez` : 'Deu empate';
    const sub = r === 1 ? 'Boa! Quer desafiar de novo?' : r === 2 ? 'Na próxima você pega. Que tal uma revanche?' : 'Mesma pontuação. Só uma revanche resolve.';
    if (r === 1) confetti(80);
    shell(`<div class="grow center stack" style="align-items:center">
      <h1>${esc(title)}</h1>
      ${vs(pA, d.sa, pB, d.sb, win)}
      <p class="muted">${esc(sub)}</p>
      <p class="tiny muted">${esc(first(pA))}: ${d.ca} de ${N_Q} certas · ${esc(first(pB))}: ${d.cb} de ${N_Q} certas</p></div>
      ${app.s.social.friends.includes(other) ? `<a class="btn primary lg block" href="#/duel/new/${esc(other)}">${icon('swords', 'sm')} Revanche</a>` : ''}
      <a class="btn ghost block" href="#/friends">Voltar para Amigos</a>`);
  };
  if (d.b === me && !(d.sb >= 0)) {
    shell(`<div class="grow center stack" style="align-items:center">
      ${vs(op, d.sa, meP(), -1, 0)}
      <h1>${esc(first(op))} desafiou você</h1>
      <p class="muted">${N_Q} perguntas de tradução (${esc((BANDS.find(x => x.id === d.lv) || BANDS[0]).name.toLowerCase())}). Faça mais de <b>${nf(d.sa)} pontos</b> para ganhar: cada acerto vale 100 e a rapidez vale até 50.</p></div>
      <button class="btn primary lg block" type="button" data-go>${icon('swords', 'sm')} Jogar agora</button>
      <a class="btn ghost block" href="#/friends">Depois</a>`);
    const onGo = e => {
      if (!e.target.closest('[data-go]')) return;
      el.removeEventListener('click', onGo);
      const level = (BANDS.find(x => x.id === d.lv) || BANDS[0]).levels[0];
      play(d.q, level, async (total, right, secs) => {
        d.sb = total; d.cb = right;
        const win = total > d.sa;
        reward(right, win, secs);
        recordDuel(d);
        shell('<div class="grow center"><p class="muted">Enviando seu resultado…</p></div>');
        const send = async () => {
          try { await answerDuel(d, total, right); showResult(); sfx.done(); }
          catch {
            shell(`<div class="grow center stack" style="align-items:center"><div class="big-ic">${icon('alert')}</div><h2>Resultado não enviado</h2><p class="muted">Você fez ${nf(total)} pontos. Toque para enviar quando a internet voltar.</p></div>
              <button class="btn primary lg block" type="button" data-retry>Enviar de novo</button>`);
            el.querySelector('[data-retry]').addEventListener('click', send);
          }
        };
        send();
      });
    };
    el.addEventListener('click', onGo);
    return () => { cleanup(); el.removeEventListener('click', onGo); };
  }
  if (d.a === me && !(d.sb >= 0)) {
    shell(`<div class="grow center stack" style="align-items:center">${vs(meP(), d.sa, op, -1, 0)}<h1>Esperando ${esc(first(op))}</h1>
      <p class="muted">Você fez ${nf(d.sa)} pontos. Assim que ${esc(first(op))} jogar, o resultado aparece aqui e na tela de Amigos.</p></div>
      <a class="btn primary block" href="#/friends">Voltar para Amigos</a>`);
    return;
  }
  // Resultado pronto: quem desafiou vê agora e o desafio sai do servidor (os dois já viram).
  if (recordDuel(d) && outcome(d, me) === 1) { addXP(10); save(true); }
  showResult();
  if (d.a === me) dropDuel(d.id);
  return () => cleanup();
}
