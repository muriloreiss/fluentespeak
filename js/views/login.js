// Entrar, criar conta e recuperar a senha por e-mail.
import { app } from '../state.js';
import { signIn, signUp, sendReset } from '../cloud.js';
import { esc } from '../core/util.js';
import { icon, glyph, noEmoji } from '../ui/icons.js';
import { afterLogin } from '../app.js';

export const meta = { full: true };

export function render(el) {
  let mode = 'in', email = '', busy = false;
  const head = {
    in: ['Entrar', 'Entre para continuar de onde parou, em qualquer aparelho.'],
    up: ['Criar conta', 'Grátis. Seu progresso fica salvo na sua conta.'],
    reset: ['Esqueci minha senha', 'Digite seu e-mail. Vamos enviar um link para você criar uma senha nova.']
  };
  const draw = (msg = '', kind = 'bad') => {
    const [t, sub] = head[mode];
    el.innerHTML = `<div class="onb"><div class="grow stack">
      <div class="center stack" style="align-items:center"><div class="boot-logo" style="width:72px;height:72px;border-radius:20px"><img src="icons/fafa.svg" alt=""></div><h1>${t}</h1><p class="muted">${sub}</p></div>
      ${mode !== 'reset' ? `<div class="seg" style="align-self:center"><button type="button" data-mode="in" class="${mode === 'in' ? 'on' : ''}">Entrar</button><button type="button" data-mode="up" class="${mode === 'up' ? 'on' : ''}">Criar conta</button></div>` : ''}
      <form class="stack" novalidate>
        <div class="field"><label for="em">E-mail</label><input class="input" id="em" type="email" autocomplete="email" inputmode="email" autocapitalize="off" spellcheck="false" required value="${esc(email)}" placeholder="voce@email.com"></div>
        ${mode !== 'reset' ? `<div class="field"><label for="pw">Senha</label><div class="row"><input class="input grow" id="pw" type="password" autocomplete="${mode === 'up' ? 'new-password' : 'current-password'}" required minlength="6" placeholder="${mode === 'up' ? 'Pelo menos 6 caracteres' : 'Sua senha'}"><button class="btn ghost" type="button" data-eye aria-label="Mostrar senha">${icon('eye', 'sm')}</button></div></div>` : ''}
        ${msg ? `<p class="small ${kind === 'ok' ? 'ok-text' : 'bad-text'}" role="alert" id="msg">${esc(msg)}</p>` : ''}
        <button class="btn primary lg block" type="submit"${busy ? ' disabled' : ''}>${busy ? 'Aguarde…' : mode === 'in' ? 'Entrar' : mode === 'up' ? 'Criar conta' : 'Enviar e-mail'}</button>
      </form>
      ${mode === 'in' ? '<button class="btn ghost block" type="button" data-mode="reset">Esqueci minha senha</button>' : ''}
      ${mode === 'reset' ? '<button class="btn ghost block" type="button" data-mode="in">Voltar para entrar</button>' : ''}
    </div></div>`;
    const em = el.querySelector('#em');
    em.addEventListener('input', () => { email = em.value; });
    if (!busy) setTimeout(() => (email ? el.querySelector('#pw') || em : em).focus(), 50);
  };
  el.addEventListener('click', e => {
    const m = e.target.closest('[data-mode]');
    if (m && !busy) { mode = m.dataset.mode; return draw(); }
    const eye = e.target.closest('[data-eye]');
    if (eye) { const pw = el.querySelector('#pw'); pw.type = pw.type === 'password' ? 'text' : 'password'; eye.setAttribute('aria-label', pw.type === 'password' ? 'Mostrar senha' : 'Esconder senha'); eye.setAttribute('aria-pressed', String(pw.type === 'text')); }
  });
  el.addEventListener('submit', async e => {
    e.preventDefault();
    if (busy) return;
    email = el.querySelector('#em').value.trim();
    const pwEl = el.querySelector('#pw');
    const pw = pwEl ? pwEl.value : '';
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return draw('Digite um e-mail válido.');
    if (mode !== 'reset' && pw.length < 6) return draw(mode === 'up' ? 'A senha precisa ter pelo menos 6 caracteres.' : 'Digite a sua senha.');
    busy = true; draw();
    try {
      if (mode === 'reset') {
        await sendReset(email);
        busy = false; mode = 'in';
        return draw(`Pronto! Enviamos para ${email} um link para criar uma senha nova. Veja também a caixa de spam.`, 'ok');
      }
      if (mode === 'up') await signUp(email, pw); else await signIn(email, pw);
      await afterLogin(mode === 'up');
    } catch (err) {
      busy = false;
      // Sem cadastro: leva para "Criar conta" com o e-mail já preenchido.
      if (err.code === 'EMAIL_NOT_FOUND' || err.code === 'USER_NOT_FOUND') { mode = 'up'; return draw('Não existe cadastro com este e-mail. Crie sua conta: escolha uma senha e toque em "Criar conta".'); }
      // Já tem cadastro: leva para "Entrar".
      if (err.code === 'EMAIL_EXISTS') { mode = 'in'; return draw('Você já tem cadastro com este e-mail. Digite sua senha para entrar.'); }
      draw(err.message || 'Algo deu errado. Tente de novo.');
    }
  });
  draw(app.authMsg || '');
  app.authMsg = '';
}
