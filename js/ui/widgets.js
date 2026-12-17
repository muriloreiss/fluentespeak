// Peças reutilizáveis: frase tocável, botão de áudio, blocos de gramática e o fluxo de fala.
import { esc, md } from '../core/util.js';
import { tokens, words } from '../core/text.js';
import { scoreSpeech, wordClass } from '../core/scoring.js';
import { voice } from '../media/voice.js';
import { say } from '../media/tts.js';
import { icon } from './icons.js';

export function sent(en, { id = '', cls = '' } = {}) {
  let wi = 0;
  return `<span class="sent ${cls}" data-en="${esc(en)}"${id ? ` data-id="${esc(id)}"` : ''}>${tokens(en).map(t => (t.w ? `<span class="w" data-wi="${wi++}">${esc(t.t)}</span>` : esc(t.t))).join('')}</span>`;
}
export function sayBtn(text, { slow = false, sm = false, lang = '', accent = '', voiceIdx = '' } = {}) {
  return `<button class="say-btn${slow ? ' slow' : ''}${sm ? ' sm' : ''}" type="button" data-say="${esc(text)}"${slow ? ' data-rate="0.7"' : ''}${lang ? ` data-lang="${esc(lang)}"` : ''}${accent ? ` data-accent="${esc(accent)}"` : ''}${voiceIdx !== '' ? ` data-voice="${voiceIdx}"` : ''} aria-label="${slow ? 'Ouvir devagar' : 'Ouvir'}">${slow ? '0.7×' : icon('vol', sm ? 'sm' : '')}</button>`;
}
const ROLE = { S: 'sujeito', V: 'verbo', A: 'auxiliar', N: 'negação', C: 'complemento', T: 'tempo/lugar', Q: 'pergunta', D: 'artigo', X: 'palavra' };
export function blocks(p) {
  if (!p || !p.length) return '';
  return `<div class="blocks">${p.map(([r, w]) => `<span class="blk ${esc(r)}">${esc(w)}<small>${ROLE[r] || ''}</small></span>`).join('')}</div>`;
}
export function grammarCard(g) {
  return `<div class="ex-label"><span class="chip new">${icon('blocks', 'sm')} Peça nova</span></div>
  <h2 style="font-size:23px">${esc(g.t)}</h2>
  ${blocks(g.p)}
  <p class="gram-text">${md(g.x)}</p>
  ${g.e && g.e.length ? `<div class="ex-list">${g.e.map(([en, pt]) => `<div class="ex-row">${sayBtn(en, { sm: true })}<div><div class="en">${sent(en)}</div><div class="pt">${esc(pt)}</div></div></div>`).join('')}</div>` : ''}`;
}
export function scoredWords(words) {
  return `<div class="scored">${words.map(w => `<span class="${wordClass(w.s)}">${esc(w.w)}</span>`).join(' ')}</div>`;
}
// Botão do microfone acompanha o volume da voz enquanto grava.
export const lvl = mic => l => { if (!mic) return; mic.classList.add('lvl'); mic.style.setProperty('--lvl', (Math.round(l * 100) / 100).toString()); };
export const scorePill = score => `<span class="score-pill ${score >= 85 ? 'good' : score >= 60 ? 'ok' : 'bad'}">${score}%</span>`;

// Fluxo completo de fala: ouvir a pessoa, dar nota palavra por palavra e lidar com falhas.
// targets: frases aceitas; onDone({ok, score, words, heard, self, skipped})
// A pessoa falou em português em vez de inglês? (acentos, ou a maioria das palavras é do português)
const PT_WORDS = new Set('eu voce voces ele ela eles elas nos um uma uns umas de da dos das em na nas com por para pra que nao sim esta estao sao sou foi era tem tenho meu minha seu sua isso isto aqui ali muito obrigado obrigada oi ola tchau bom boa dia noite tarde casa quero gosto vou vamos ontem hoje amanha onde quando porque como qual quem'.split(' '));
const deacc = t => String(t || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
export function looksPortuguese(heard, pt, score = 0) {
  if (!heard || score >= 60) return false;
  if (/[ãõçáéíóúâêôà]/i.test(heard)) return true;
  const hw = deacc(heard).split(/[^a-z]+/).filter(Boolean);
  if (!hw.length) return false;
  const pw = new Set([...PT_WORDS, ...deacc(pt).split(/[^a-z]+/).filter(w => w.length > 2)]);
  return hw.filter(w => pw.has(w)).length / hw.length >= 0.5;
}
// noHint: não mostra nem toca a resposta entre uma tentativa e outra ("Diga em inglês" e avaliações).
// pt: a frase em português (para perceber quando a pessoa respondeu em português).
export function mountSpeak(el, { targets, maxTries = 2, passAt = 70, onDone, onSkip = null, model = null, hint = 'Toque no microfone e fale', noHint = false, pt = '' }) {
  let tries = 0, busy = false, handle = null, finished = false;
  el.innerHTML = `<div class="speak">
    <button class="mic" type="button" data-k="mic" aria-label="Falar">${icon('mic')}</button>
    <div class="mic-status" data-k="status">${esc(hint)}</div>
    <div class="live" data-k="live"></div>
    <div data-k="res" class="stack" style="align-items:center"></div>
    ${onSkip ? '<button class="link small" type="button" data-k="skip">Não posso falar agora</button>' : ''}
  </div>`;
  const q = k => el.querySelector(`[data-k="${k}"]`);
  const mic = q('mic');
  const status = t => { q('status').textContent = t; };
  const live = t => { q('live').textContent = t; };
  const res = h => { q('res').innerHTML = h; };
  const finish = r => { if (finished) return; finished = true; mic.disabled = true; onDone(r); };

  async function go() {
    if (finished) return;
    if (busy) { if (handle) handle.stop(); return; }
    busy = true;
    mic.classList.add('on');
    status('Abrindo o microfone…');
    live(''); res('');
    const nw = Math.max(...targets.map(x => words(x).length));
    handle = voice.listen({ onInterim: t => live(t), onLevel: lvl(mic), onReady: () => { if (busy && !finished) status('Ouvindo… pode falar. Toque de novo quando terminar.'); }, maxMs: Math.min(25000, Math.max(10000, 5000 + nw * 800)), expectWords: nw, onStatus: t => status(t) });
    const r = await handle.promise;
    handle = null; busy = false;
    mic.classList.remove('on', 'lvl');
    if (finished) return;
    if (r.ok) return evaluate(r.alts);
    if (r.error === 'wrong-lang' && r.engine !== 'ai') return status(voice.recognition ? 'Seu aparelho entendeu a fala em português. Em Configurações > Microfone, escolha o reconhecimento "No aparelho" e tente de novo.' : 'Seu aparelho entendeu a fala em português. A partir de agora o app usa o próprio reconhecimento em inglês: toque no microfone e fale de novo.');
    if (r.error === 'denied') return blocked();
    if (r.error === 'selfcheck' && r.rec) return selfCheck(r.rec);
    if (['wrong-lang', 'no-speech', 'aborted', 'switch', 'retry'].includes(r.error)) return status(voice.explain(r));
    return noMic();
  }
  function evaluate(alts) {
    tries++;
    let best = null;
    for (const t of targets) { const s = scoreSpeech(t, alts); if (!best || s.score > best.score) best = s; }
    live('');
    const heardP = best.heard ? `<p class="heard small"><span class="muted">Você disse:</span> “${esc(best.heard)}”</p>` : '';
    // Falou em português: avisa e deixa tentar de novo, sem contar como erro e sem entregar a resposta.
    if (pt && looksPortuguese(best.heard, pt, best.score)) {
      tries--;
      res(`<div class="pt-warn">${icon('alert', 'sm')} <b>Isso foi em português.</b> Diga a frase em inglês.</div>${heardP}`);
      return status('Toque no microfone e fale em inglês.');
    }
    const last = best.score >= passAt || tries >= maxTries;
    // Entre uma tentativa e outra, sem dica: não mostra a frase certa (só o que foi entendido).
    if (noHint && !last) {
      res(`${scorePill(best.score)}${heardP}`);
      return status('Não foi isso. Tente de novo (em inglês).');
    }
    // Mostra exatamente o que foi entendido, palavra por palavra, junto com a nota de cada palavra da frase.
    res(`${scoredWords(best.words)}${scorePill(best.score)}${best.heard ? `<p class="heard small" lang="en"><span class="muted">Você disse:</span> “${esc(best.heard)}”</p>` : ''}`);
    if (best.score >= passAt) { status(best.score >= 90 ? 'Pronúncia ótima.' : 'Boa! Deu para entender bem.'); return finish({ ok: true, score: best.score, words: best.words, heard: best.heard }); }
    if (tries >= maxTries) { status('Esta frase voltará nas próximas revisões.'); return finish({ ok: false, score: best.score, words: best.words, heard: best.heard }); }
    status('Quase lá. Ouça o modelo e repita.');
    say(targets[0], { rate: 0.85 });
  }
  function selfCheck(rec) {
    status('Ouça você e o modelo, e diga como foi:');
    res(`<div class="row wrap" style="justify-content:center"><button class="btn sm" type="button" data-k="me">${icon('play', 'sm')} Você</button>${sayBtn(model || targets[0], { sm: true })}</div>
      <div class="selfcheck"><button class="btn sm bad" data-v="0" type="button">Errei</button><button class="btn sm" data-v="1" type="button">Quase</button><button class="btn sm ok" data-v="2" type="button">Acertei</button></div>`);
    const audio = new Audio(rec.url);
    q('res').querySelector('[data-k="me"]').addEventListener('click', () => { audio.currentTime = 0; audio.play().catch(() => {}); });
    q('res').querySelectorAll('[data-v]').forEach(b => b.addEventListener('click', () => {
      const v = +b.dataset.v;
      finish({ ok: v >= 1, partial: v === 1, score: [40, 75, 100][v], self: true });
    }));
  }
  function blocked() {
    status('O microfone está bloqueado.');
    res(`<p class="small muted center">Para falar, libere o microfone nas permissões do navegador (ícone de cadeado ao lado do endereço) e recarregue a página.</p>
      <button class="btn sm" type="button" data-k="cont">Continuar sem falar</button>`);
    q('res').querySelector('[data-k="cont"]').addEventListener('click', () => (onSkip ? onSkip() : finish({ ok: true, skipped: true })));
  }
  function noMic() {
    status('Nenhum microfone foi encontrado. Ouça e repita em voz alta:');
    res(`<div class="row wrap" style="justify-content:center">${sayBtn(model || targets[0], { sm: true })}<button class="btn sm ok" type="button" data-k="did">Já repeti</button></div>`);
    q('res').querySelector('[data-k="did"]').addEventListener('click', () => finish({ ok: true, self: true, score: null }));
  }
  mic.addEventListener('click', go);
  if (onSkip) q('skip').addEventListener('click', () => { cancel(); onSkip(); });
  function cancel() { finished = true; if (handle) handle.stop(); }
  return { cancel, start: go };
}
