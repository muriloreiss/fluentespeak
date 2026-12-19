// Configurações: perfil, tema, som e voz, microfone, backup e restauração, instalação e dados.
import { app, save, today, replaceState, adoptState, freshMissions } from '../state.js';
import { C, userItems } from '../content.js';
import { makeBackup, readBackup, toCode, fromCode, defaultState } from '../core/store.js';
import { esc, fmtDay, nf as nfmt } from '../core/util.js';
import { icon, glyph, noEmoji, emoName } from '../ui/icons.js';
import { toast, modal, confirmBox, downloadText } from '../ui/dom.js';
import { mountSpeak } from '../ui/widgets.js';
import { availableAccents, say, hasTTS } from '../media/tts.js';
import { voice } from '../media/voice.js';
import { localSupported, localReady, loadWhisper } from '../media/whisper.js';
import { applySettings, refreshTop, logout, cloudPush, sync, go } from '../app.js';
import { cloudEnabled, cloudUser, sendReset, deleteAccount, isAdmin } from '../cloud.js';
const APP_VERSION = (document.querySelector('meta[name="app-version"]') || {}).content || '2026.12';
import { GOALS, INTERESTS } from './onboarding.js';
import { avatar } from '../ui/panels.js';
import { badName } from '../core/names.js';
import { calendarFile, googleCalUrl, enableNotify, notifySupport, showTestNotice, NOTIFY_HELP, writeReminderMeta } from '../reminder.js';

// Foto de perfil: recorte quadrado no centro, 320×320 px, JPEG (fica leve para salvar na conta).
async function photoData(file) {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => rej(new Error('img')); i.src = url; });
    const w = img.naturalWidth, h = img.naturalHeight, side = Math.min(w, h);
    if (!side) throw new Error('img');
    const c = document.createElement('canvas');
    c.width = c.height = 320;
    const g = c.getContext('2d');
    g.imageSmoothingQuality = 'high';
    g.drawImage(img, (w - side) / 2, (h - side) / 2, side, side, 0, 0, 320, 320);
    return c.toDataURL('image/jpeg', 0.86);
  } finally { URL.revokeObjectURL(url); }
}

const isIOS = () => /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const isStandalone = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;

export function render(el, [sec] = []) {
  const s = app.s, st = s.settings;
  const accents = availableAccents();
  const seg = (name, cur, opts) => `<div class="seg" data-seg="${name}">${opts.map(([v, l]) => `<button type="button" data-v="${v}" class="${String(cur) === String(v) ? 'on' : ''}">${l}</button>`).join('')}</div>`;
  // Nome de cada chave para leitores de tela (o texto visível fica fora do botão).
  const SWL = { notify: 'Avisos do app', sound: 'Efeitos sonoros', autoplay: 'Tocar o áudio automaticamente', mic: 'Exercícios de fala', calm: 'Menos movimento', contrast: 'Alto contraste', spaced: 'Letras mais espaçadas', noAudio: 'Não consigo ouvir' };
  const sw = (name, on) => `<label class="switch"><input type="checkbox" data-sw="${name}"${SWL[name] ? ` aria-label="${SWL[name]}"` : ''}${on ? ' checked' : ''}><span></span></label>`;
  const micOn = (s.ui.micOffUntil || 0) < Date.now();
  const micStatus = voice.denied ? 'Bloqueado pelo navegador' : voice.recognition ? 'Reconhecimento de voz disponível' : voice.canRecord ? 'Modo gravação (sem reconhecimento neste navegador)' : 'Nenhum microfone disponível';
  const installHelp = isStandalone() ? '<p class="small">O app já está instalado neste aparelho.</p>'
    : isIOS() ? '<p class="small">No iPhone/iPad: abra no <b>Safari</b>, toque em <b>Compartilhar</b> (quadrado com seta) e escolha <b>Adicionar à Tela de Início</b>.</p>'
      : `<p class="small">No Android ou no computador, use o menu do navegador (⋮) e escolha <b>Instalar app</b> ou <b>Adicionar à tela inicial</b>.</p>${app.installPrompt ? '<button class="btn sm primary" type="button" data-act="install">Instalar agora</button>' : ''}`;
  const user = cloudUser();
  const syncTxt = () => sync.state === 'fail' ? 'Não consegui salvar na nuvem agora (sem internet?). Tento de novo sozinho.'
    : sync.last ? `Progresso salvo na nuvem às ${new Date(sync.last).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}.` : 'O progresso é salvo na sua conta automaticamente.';
  const G = title => `<h2 class="set-group-title">${title}</h2>`;
  el.innerHTML = `<a class="back" href="#/me">${icon('left', 'sm')} Perfil</a><div class="page-head"><h1>Configurações</h1><p>${user ? 'Seu progresso fica salvo na sua conta.' : 'Tudo fica salvo só neste aparelho.'}</p></div>
  <div class="set-cols">
    ${G('Você')}
    <section class="card stack" id="set-perfil"><h3>Perfil</h3>
      <div class="photo-row"><span id="avp">${avatar(s.profile, 'xl')}</span><div class="stack" style="gap:8px;align-items:flex-start">
        <label class="btn sm primary" style="position:relative">${icon('upload', 'sm')} ${s.profile.photo ? 'Trocar foto' : 'Escolher foto'}<input type="file" accept="image/*" data-act="photo" aria-label="Escolher foto de perfil" style="position:absolute;inset:0;opacity:0;cursor:pointer"></label>
        ${s.profile.photo ? '<button class="btn sm ghost" type="button" data-act="rmphoto">Remover foto</button>' : ''}
        <span class="tiny muted">Da galeria, da câmera ou de uma pasta do computador.</span></div></div>
      <div class="field"><label for="nm">Nome</label><input class="input" id="nm" maxlength="30" value="${esc(s.profile.name)}" placeholder="Seu nome ou apelido"></div>
    </section>
    ${user ? `<section class="card stack" id="set-conta"><h3>Conta</h3>
      <div class="kv"><span>E-mail</span><b class="small" style="word-break:break-all">${esc(user.email)}</b></div>
      <p class="small muted" id="syncst">${syncTxt()}</p>
      <div class="row wrap">
        <button class="btn sm primary" type="button" data-act="syncnow">${icon('refresh', 'sm')} Salvar agora</button>
        <button class="btn sm" type="button" data-act="newpass">${icon('key', 'sm')} Trocar senha</button>
        <button class="btn sm" type="button" data-act="logout">Sair da conta</button>
      </div>
      <button class="btn sm ghost danger-text" type="button" data-act="delaccount" style="align-self:flex-start">${icon('trash', 'sm')} Excluir minha conta</button>
      <div id="adm-link" hidden></div>
    </section>` : cloudEnabled() ? `<section class="card stack" id="set-conta"><h3>Conta</h3><p class="small muted">Entre ou crie uma conta grátis para salvar o progresso na nuvem, usar em vários aparelhos, conversar com a IA, competir com amigos e receber o lembrete no horário.</p><a class="btn sm primary" href="#/login" style="align-self:flex-start">${icon('user', 'sm')} Entrar ou criar conta</a></section>` : ''}
    ${G('Estudo')}
    <section class="card stack" id="set-meta"><h3>Meta diária e interesses</h3>
      <div class="field"><label>Meta diária</label>${seg('goal', s.profile.goal, GOALS.map(([m]) => [m, m + ' min']))}</div>
      <div class="field"><label>Interesses</label><div class="chips">${INTERESTS.map(([k, e, tt]) => `<button type="button" class="chip ${s.profile.interests.includes(k) ? 'on' : ''}" data-int="${k}">${icon(emoName(e), 'sm')} ${tt}</button>`).join('')}</div></div>
      <div class="kv" style="border:0;padding-bottom:0"><span>Ponto de partida nas lições<div class="tiny muted">${esc(s.profile.placed ? 'a partir do ' + s.profile.placed : 'do início (A1)')}</div></span><a class="btn sm" href="#/placement">Teste de nivelamento</a></div>
    </section>
    <section class="card stack" id="set-lembrete"><h3>Lembrete diário</h3>
      <div class="kv" style="border:0;padding-bottom:0"><span>Horário do lembrete</span><input class="input" type="time" id="rtime" value="${esc(st.remind)}" style="width:auto;min-height:40px;font-size:16px"></div>
      <div class="kv" style="border:0"><span>Avisos do app<div class="tiny muted">Avisa se você ainda não estudou no dia. Funciona melhor com o app instalado.</div></span>${sw('notify', st.notify && notifySupport() === 'ok' && Notification.permission === 'granted')}</div>${st.notify ? `<p class="tiny muted" style="margin:0 0 4px">${cloudUser() ? `Ligado: o aviso chega às ${esc(st.remind)} mesmo com o app fechado, nos dias em que você ainda não estudou.` : 'Para o aviso chegar no horário com o app fechado, entre na sua conta.'}</p><button class="btn ghost sm" type="button" data-act="testnotify" style="align-self:flex-start">Enviar aviso de teste</button>` : ''}
      <p class="small muted">Outra opção: um alarme diário no calendário do celular ou do computador.</p>
      <div class="row wrap"><button class="btn sm" type="button" data-act="ics">${icon('calendar', 'sm')} Adicionar ao calendário</button><button class="btn sm" type="button" data-act="gcal">${icon('calendar', 'sm')} Google Agenda</button></div>
    </section>
    ${G('Som, voz e aparência')}
    <section class="card" id="set-som"><h3>Som e voz</h3>
      <div class="kv"><span>Efeitos sonoros</span>${sw('sound', st.sound)}</div>
      <div class="kv"><span>Tocar o áudio automaticamente</span>${sw('autoplay', st.autoplay)}</div>
      <div class="kv"><span>Velocidade da voz</span>${seg('rate', st.rate, [[0.8, 'Lenta'], [1, 'Normal'], [1.2, 'Rápida']])}</div>
      <div class="kv"><span>Sotaque preferido</span>${accents.length ? `<select class="input" style="width:auto;min-height:40px;font-size:15px" data-sel="accent" aria-label="Sotaque preferido">${accents.map(x => `<option value="${x.id}"${x.id === st.accent ? ' selected' : ''}>${x.label}</option>`).join('')}</select>` : '<span class="small muted">Padrão do aparelho</span>'}</div>
      <div class="kv"><span class="small muted">${hasTTS() ? 'Ouça como fica:' : 'Este navegador não tem voz sintetizada.'}</span>${hasTTS() ? `<button class="btn sm" type="button" data-act="testvoice">${icon('vol', 'sm')} Testar voz</button>` : ''}</div>
    </section>
    <section class="card" id="set-microfone"><h3>Microfone</h3>
      <div class="kv"><span>Exercícios de fala</span>${sw('mic', micOn)}</div>
      <div class="kv"><span>Reconhecimento de voz</span><select class="input" style="width:auto;max-width:52vw;min-height:40px;font-size:15px" data-sel="stt" aria-label="Reconhecimento de voz"><option value="auto"${st.stt === 'auto' ? ' selected' : ''}>Automático (IA)</option><option value="web"${st.stt === 'web' ? ' selected' : ''}>Do navegador</option><option value="local"${st.stt === 'local' ? ' selected' : ''}>No aparelho (offline)</option></select></div>
      ${localSupported() ? `<div class="kv"><span class="small muted" id="lmst">${localReady() ? 'Reconhecimento offline pronto neste aparelho.' : 'Reconhecimento offline: baixa ~75 MB uma vez e depois funciona sem internet.'}</span>${localReady() ? '' : `<button class="btn sm" type="button" data-act="getlocal">${icon('download', 'sm')} Baixar</button>`}</div>` : ''}
      <div class="kv"><span class="small muted">${esc(micStatus)}</span><button class="btn sm" type="button" data-act="testmic">${icon('mic', 'sm')} Testar</button></div>
      <div id="mictest"></div>
    </section>
    <section class="card" id="set-acessibilidade"><h3>Acessibilidade</h3>
      <div class="field" style="margin:6px 0 10px"><label>Tamanho do texto</label>${seg('ts', st.textSize || 1, [[1, 'Normal'], [1.15, 'Grande'], [1.3, 'Enorme']])}</div>
      <div class="kv"><span>Menos movimento<div class="tiny muted">Sem animações nem efeitos que se mexem.</div></span>${sw('calm', st.calm)}</div>
      <div class="kv"><span>Alto contraste<div class="tiny muted">Textos e bordas mais fortes.</div></span>${sw('contrast', st.contrast)}</div>
      <div class="kv"><span>Letras mais espaçadas<div class="tiny muted">Ajuda na leitura (dislexia, vista cansada).</div></span>${sw('spaced', st.spaced)}</div>
      <div class="kv"><span>Não consigo ouvir<div class="tiny muted">As lições trocam os exercícios de escuta por leitura e escrita.</div></span>${sw('noAudio', st.noAudio)}</div>
      <div class="kv" style="border:0"><span>Não consigo falar<div class="tiny muted">Desligue “Exercícios de fala” em Microfone: as lições trocam a fala por outros exercícios.</div></span><a class="btn sm" href="#/settings/microfone">Ir</a></div>
    </section>
    <section class="card" id="set-aparencia"><h3>Aparência</h3><div class="kv" style="border:0"><span>Tema</span>${seg('theme', st.theme, [['system', 'Automático'], ['dark', 'Escuro'], ['light', 'Claro']])}</div></section>
    ${G('Dados')}
    <section class="card stack" id="set-backup"><h3>Backup e transferência</h3>
      <p class="small muted">Último backup: ${s.ui.lastBackup != null ? fmtDay(s.ui.lastBackup) : 'nunca'}. Para passar o progresso para outro aparelho sem conta, baixe ou compartilhe o arquivo de backup e abra em “Restaurar” no outro aparelho.</p>
      <div class="row wrap">
        <button class="btn sm primary" type="button" data-act="export">${icon('download', 'sm')} Baixar backup</button>
        ${navigator.canShare ? `<button class="btn sm" type="button" data-act="share">${icon('share', 'sm')} Compartilhar</button>` : ''}
        <label class="btn sm" style="position:relative">${icon('upload', 'sm')} Restaurar arquivo<input type="file" accept=".json,application/json" data-act="import" style="position:absolute;inset:0;opacity:0;cursor:pointer"></label>
      </div>
      <div class="row wrap">
        <button class="btn sm ghost" type="button" data-act="copycode">${icon('copy', 'sm')} Copiar como código</button>
        <button class="btn sm ghost" type="button" data-act="pastecode">${icon('key', 'sm')} Colar código</button>
      </div>
    </section>
    <section class="card" id="set-apagar"><h3>Apagar progresso</h3><p class="small muted" style="margin-bottom:10px">${user ? 'Apaga todo o progresso, neste aparelho e na sua conta (em todos os aparelhos).' : 'Apaga todo o progresso deste aparelho.'} Faça um backup antes.</p><button class="btn sm danger" type="button" data-act="reset">${icon('trash', 'sm')} Apagar todo o progresso</button></section>
    ${G('Sobre o app')}
    <section class="card" id="set-instalar"><h3>Instalar o app</h3>${installHelp}</section>
    <section class="card stack" id="set-sobre"><h3>Sobre</h3><p class="small muted">Fluente Speak ${C.course ? `· ${C.course.stats.lessons} lições e ${nfmt(C.course.stats.items)} frases nas lições` : ''}. ${cloudEnabled() ? 'Funciona offline e sem custo. O progresso fica no aparelho e, se você entrar, na sua conta.' : 'Funciona offline, sem login e sem custo. Seu progresso nunca sai do seu aparelho.'}</p>
      <div class="row wrap"><a class="btn sm ghost" href="#/legal/privacidade">${icon('shield', 'sm')} Privacidade</a><a class="btn sm ghost" href="#/legal/termos">${icon('book', 'sm')} Termos de uso</a></div>
      <p class="tiny muted">Versão ${esc(APP_VERSION)}</p></section>
  </div>`;

  // Veio da busca (#/settings/lembrete etc.): rola até a seção e destaca.
  const target = sec && el.querySelector('#set-' + String(sec).replace(/[^a-z]/g, ''));
  if (target) setTimeout(() => { target.scrollIntoView({ block: 'start', behavior: 'smooth' }); target.classList.add('flash'); }, 60);
  // Atalho do painel do administrador: só aparece para a conta de administrador.
  if (user) isAdmin().then(ok => {
    const b = el.querySelector('#adm-link');
    if (!ok || !b || !el.isConnected) return;
    b.hidden = false;
    b.innerHTML = `<a class="li click" href="#/admin" style="text-decoration:none;color:inherit"><span class="fn-ic">${icon('shield', 'sm')}</span><div class="grow"><b>Painel do administrador</b><div class="tiny muted">Alunos, uso do app e aviso para todos</div></div>${icon('right', 'sm')}</a>`;
  }).catch(() => {});
  const commit = () => { save(); applySettings(); refreshTop(); };
  el.querySelector('#nm').addEventListener('change', e => {
    const v = e.target.value.trim().slice(0, 30);
    if (badName(v)) { e.target.value = s.profile.name; toast('Esse nome tem palavra ofensiva. Escolha outro nome ou apelido.', { kind: 'bad', ms: 5000 }); return; }
    s.profile.name = v; save(); toast('Nome salvo.', { emoji: '✅' });
  });
  el.addEventListener('click', async e => {
    const t = e.target;
    const sb = t.closest('[data-seg] button');
    if (sb) {
      const name = sb.closest('[data-seg]').dataset.seg, v = sb.dataset.v;
      sb.parentElement.querySelectorAll('button').forEach(b => b.classList.toggle('on', b === sb));
      // Metas do dia refeitas com a meta nova. As já cumpridas hoje continuam cumpridas
      // (trocar a meta várias vezes não dá o XP das mesmas metas de novo).
      if (name === 'goal' && +v !== s.profile.goal) { s.profile.goal = +v; s.missions = { day: today(), list: freshMissions(today()) }; }
      if (name === 'theme') st.theme = v;
      if (name === 'rate') st.rate = +v;
      if (name === 'ts') st.textSize = +v;
      return commit();
    }
    const ib = t.closest('[data-int]');
    if (ib) { const k = ib.dataset.int; s.profile.interests = s.profile.interests.includes(k) ? s.profile.interests.filter(x => x !== k) : [...s.profile.interests, k]; ib.classList.toggle('on'); return save(); }
    const a = t.closest('[data-act]');
    if (!a || a.tagName === 'INPUT') return;
    const act = a.dataset.act;
    if (act === 'syncnow') {
      a.disabled = true; save(true);
      const ok = await cloudPush();
      a.disabled = false;
      el.querySelector('#syncst').textContent = syncTxt();
      toast(ok ? 'Progresso salvo na sua conta.' : 'Sem conexão no momento. Uma nova tentativa será feita automaticamente.', { emoji: ok ? '☁️' : '⚠️', kind: ok ? 'ok' : 'bad' });
    }
    if (act === 'newpass' && user) {
      try { await sendReset(user.email); toast(`Enviamos um link para ${user.email} criar uma senha nova.`, { emoji: '✉️', kind: 'ok', ms: 5000 }); }
      catch (err) { toast(err.message, { kind: 'bad' }); }
    }
    if (act === 'logout') {
      if (!(await confirmBox('Sair da conta?', 'Seu progresso fica salvo na conta e neste aparelho. Para continuar, é só entrar de novo com seu e-mail e senha.', 'Sair'))) return;
      a.disabled = true;
      if (!(await logout())) a.disabled = false;
    }
    if (act === 'delaccount' && user) {
      let pw = '';
      const ok = await modal({ title: 'Excluir sua conta?', body: `<p class="small">Isso apaga para sempre sua conta (${esc(user.email)}), o progresso salvo na nuvem, seu perfil no ranking e os avisos. Não dá para desfazer. O progresso continua só neste aparelho até você apagá-lo.</p><div class="field" style="margin-top:12px"><label for="delpw">Digite sua senha para confirmar</label><input class="input" id="delpw" type="password" autocomplete="current-password"></div>`,
        actions: [{ label: 'Cancelar', value: false }, { label: 'Excluir conta', kind: 'bad', value: true }], onMount: w => { const i = w.querySelector('#delpw'); i.addEventListener('input', e => { pw = e.target.value; }); setTimeout(() => i.focus(), 80); } });
      if (!ok) return;
      if (!pw) return toast('Digite sua senha para excluir a conta.', { kind: 'bad' });
      a.disabled = true;
      try { await deleteAccount(pw); s.social.on = false; app.store.setOwner(''); app.store.dropArchive(user.uid); save(); toast('Sua conta foi excluída.', { kind: 'ok', ms: 5000 }); refreshTop(); return go('#/settings'); }
      catch (err) { a.disabled = false; toast(err.message, { kind: 'bad', ms: 6000 }); }
      return;
    }
    if (act === 'rmphoto') { s.profile.photo = ''; s.profile.photoAt = Date.now(); save(true); refreshTop(); toast('Foto removida.'); return go('#/settings'); }
    if (act === 'ics') { calendarFile(st.remind); toast('Abra o arquivo baixado e toque em Adicionar para criar o lembrete.', { ms: 5000 }); return; }
    if (act === 'gcal') { window.open(googleCalUrl(st.remind), '_blank', 'noopener'); return; }
    if (act === 'testnotify') {
      const sup = notifySupport();
      if (sup !== 'ok' || Notification.permission !== 'granted') return toast(NOTIFY_HELP[sup !== 'ok' ? sup : 'dismissed'], { ms: 9000 });
      showTestNotice('Este é um aviso de teste do Fluente Speak.').then(ok => toast(ok ? 'Aviso enviado. Se não apareceu, confira se o modo Não perturbe está desligado.' : NOTIFY_HELP.error, { ms: 6000 })).catch(() => toast(NOTIFY_HELP.error, { ms: 6000 }));
      return;
    }
    if (act === 'testvoice') {
      say('Good morning! How are you?', { rate: st.rate, accent: st.accent });
      if (isIOS()) toast('Não ouviu? Desligue o modo silencioso do iPhone (chave na lateral) e aumente o volume.', { ms: 6000 });
    }
    if (act === 'testmic') {
      const box = el.querySelector('#mictest');
      box.innerHTML = '<div class="card tight" style="margin-top:10px"><p class="small center">Diga: <b>Hello, how are you?</b></p><div data-sp></div></div>';
      const sp = mountSpeak(box.querySelector('[data-sp]'), { targets: ['Hello, how are you?'], maxTries: 3, onDone: r => {
        // Pulou (microfone bloqueado) ou não há microfone: não dá para dizer que está funcionando.
        if (r.skipped) return toast('O microfone continua bloqueado. Libere nas permissões do navegador e teste de novo.', { emoji: '🔒' });
        if (r.self && r.score == null) return toast('Nenhum microfone foi encontrado neste aparelho.', { emoji: '🎤' });
        if (r.ok) toast(r.self ? 'Gravação funcionando!' : `Microfone funcionando! Nota: ${r.score}%`, { emoji: '🎤', kind: 'ok' });
        else if (r.score != null) toast(`O microfone ouviu você (nota ${r.score}%). Fale mais perto e devagar para melhorar.`, { emoji: '🎤' });
      } });
      sp.start();
    }
    if (act === 'install' && app.installPrompt) { app.installPrompt.prompt(); app.installPrompt = null; }
    if (act === 'getlocal') {
      const lab = el.querySelector('#lmst');
      a.disabled = true;
      try {
        await loadWhisper(p => { lab.textContent = `Baixando… ${Math.round(p * 100)}%`; });
        lab.textContent = 'Reconhecimento offline pronto neste aparelho.';
        a.remove();
        toast('Reconhecimento de voz offline pronto!', { emoji: '🎤', kind: 'ok' });
      } catch { lab.textContent = 'Não foi possível baixar agora. Verifique a internet e tente de novo.'; a.disabled = false; }
    }
    if (act === 'export') { downloadText(`fluente2027-backup-${new Date().toISOString().slice(0, 10)}.json`, makeBackup(s)); s.ui.lastBackup = today(); save(); toast('Backup baixado. Guarde o arquivo em um lugar seguro.', { emoji: '💾', kind: 'ok' }); }
    if (act === 'share') {
      try {
        const file = new File([makeBackup(s)], `fluente2027-backup-${new Date().toISOString().slice(0, 10)}.json`, { type: 'application/json' });
        if (navigator.canShare && navigator.canShare({ files: [file] })) { await navigator.share({ files: [file], title: 'Backup Fluente Speak' }); s.ui.lastBackup = today(); save(); }
        else toast('Este aparelho não compartilha arquivos. Use “Baixar backup”.', { kind: 'bad' });
      } catch (err) { if (!err || err.name !== 'AbortError') toast('Não foi possível compartilhar. Use “Baixar backup”.', { kind: 'bad' }); }
    }
    if (act === 'copycode') {
      const code = await toCode(s);
      try { await navigator.clipboard.writeText(code); toast('Código copiado! Cole no outro aparelho em “Colar código”.', { emoji: '📋', kind: 'ok', ms: 4500 }); s.ui.lastBackup = today(); save(); }
      catch { await modal({ title: 'Seu código de backup', body: `<p class="small">Copie todo o texto abaixo:</p><textarea class="input" readonly style="min-height:160px;font-size:12px">${esc(code)}</textarea>`, actions: [{ label: 'Fechar', kind: 'primary', value: true }] }); }
    }
    if (act === 'pastecode') {
      const code = await modal({ title: 'Colar código de backup', body: '<p class="small">Cole aqui o código copiado do outro aparelho.</p><textarea class="input" id="codein" style="min-height:140px;font-size:13px" placeholder="FL1:..."></textarea>', actions: [{ label: 'Cancelar', value: false }, { label: 'Restaurar', kind: 'primary', value: w => w.querySelector('#codein').value }] });
      if (code) restore(await fromCode(code));
    }
    if (act === 'reset') {
      const ok = await modal({ title: 'Apagar todo o progresso?', body: '<p>Isso não pode ser desfeito. Para confirmar, digite <b>APAGAR</b>:</p><input class="input" id="rz" autocomplete="off">', actions: [{ label: 'Cancelar', value: false }, { label: 'Apagar tudo', kind: 'bad', value: w => (w.querySelector('#rz').value.trim().toUpperCase() === 'APAGAR' ? true : (w.querySelector('#rz').style.borderColor = 'var(--bad)', undefined)) }] });
      if (ok) {
        // epoch novo: a conta e os outros aparelhos passam a valer a versão apagada (nada volta sozinho).
        const fresh = defaultState(); fresh.epoch = (s.epoch || 0) + 1;
        app.store.clear(); if (user) app.store.dropArchive(user.uid);
        replaceState(fresh); userItems(app.s); applySettings();
        if (user) await cloudPush();
        toast('Progresso apagado.', { emoji: '🗑️' }); location.hash = '#/onboarding';
      }
    }
  });
  el.addEventListener('change', async e => {
    const t = e.target;
    if (t.dataset.sw) {
      const k = t.dataset.sw;
      if (k === 'mic') s.ui.micOffUntil = t.checked ? 0 : Date.now() + 3650 * 86400000;
      else if (k === 'notify') {
        if (t.checked) {
          const res = await enableNotify();
          if (!res.ok) { t.checked = false; st.notify = false; commit(); return toast(NOTIFY_HELP[res.why] || NOTIFY_HELP.error, { ms: 9000 }); }
          st.notify = true; commit(); writeReminderMeta(); go('#/settings');
          return toast(res.push === 'ok' ? `Avisos ligados! Você vai ser avisado às ${st.remind} mesmo com o app fechado.` : res.push === 'nologin' ? 'Avisos ligados. Para o aviso chegar no horário com o app fechado, entre na sua conta (Configurações > Conta).' : 'Avisos ligados neste aparelho (o aviso no horário depende do navegador).', { ms: 7000 });
        }
        st.notify = t.checked;
        writeReminderMeta();
      }
      else st[k] = t.checked;
      return commit();
    }
    if (t.id === 'rtime' && /^\d\d:\d\d$/.test(t.value)) { st.remind = t.value; commit(); writeReminderMeta(); toast('Horário salvo. Para valer no celular, adicione de novo ao calendário.', { ms: 4500 }); return; }
    if (t.dataset.sel === 'accent') { st.accent = t.value; commit(); say('Nice to meet you!', { accent: st.accent, rate: st.rate }); }
    if (t.dataset.sel === 'stt') { st.stt = t.value; voice.resetLang(); commit(); toast(t.value === 'local' ? 'Será usado o reconhecimento no aparelho (funciona offline).' : t.value === 'web' ? 'Será usado o reconhecimento do navegador.' : 'A IA vai transcrever exatamente o que você falar em inglês. Sem internet, o app usa outro reconhecimento.', { emoji: '🎤' }); }
    if (t.dataset.act === 'photo') {
      const f = t.files && t.files[0];
      if (!f) return;
      try {
        s.profile.photo = await photoData(f);
        s.profile.photoAt = Date.now();
        save(true); refreshTop();
        toast('Foto de perfil atualizada.', { kind: 'ok' });
        go('#/settings');
      } catch { toast('Não foi possível abrir esta imagem. Escolha uma foto em JPG ou PNG.', { kind: 'bad', ms: 5000 }); }
      t.value = '';
      return;
    }
    if (t.dataset.act === 'import') {
      const f = t.files && t.files[0];
      if (!f) return;
      restore(readBackup(await f.text()));
      t.value = '';
    }
  });
  async function restore(r) {
    if (!r.ok) return toast(r.error, { kind: 'bad', ms: 5000 });
    const when = r.exported ? new Date(r.exported).toLocaleString('pt-BR') : 'data desconhecida';
    if (!(await confirmBox('Restaurar backup?', `O progresso do backup de ${when} será juntado ao seu progresso atual. Nada do que você já fez se perde.`, 'Restaurar'))) return;
    adoptState(r.state);
    userItems(app.s);
    applySettings();
    toast('Progresso restaurado!', { emoji: '✅', kind: 'ok' });
    location.hash = '#/home';
  }
}
