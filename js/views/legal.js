// Política de privacidade e termos de uso dentro do app (o texto vem das páginas públicas
// privacidade.html e termos.html, que também são o link usado nas lojas).
import { icon } from '../ui/icons.js';

const PAGES = { privacidade: 'privacidade.html', termos: 'termos.html' };

export async function render(el, [which] = []) {
  const file = PAGES[which] || PAGES.privacidade;
  el.innerHTML = `<a class="back" href="#/settings">${icon('left', 'sm')} Configurações</a><div class="card legal" id="lg"><p class="muted small">Carregando…</p></div>`;
  try {
    const r = await fetch(file);
    if (!r.ok) throw new Error('nf');
    const doc = new DOMParser().parseFromString(await r.text(), 'text/html');
    const main = doc.querySelector('main');
    main.querySelectorAll('script, style').forEach(x => x.remove());
    main.querySelectorAll('a[href]').forEach(a => {
      const h = a.getAttribute('href');
      if (h === 'privacidade.html') a.setAttribute('href', '#/legal/privacidade');
      else if (h === 'termos.html') a.setAttribute('href', '#/legal/termos');
      else { a.target = '_blank'; a.rel = 'noopener'; }
    });
    el.querySelector('#lg').innerHTML = main.innerHTML;
  } catch {
    el.querySelector('#lg').innerHTML = `<p class="small muted">Não foi possível abrir agora. Veja em <a class="link" href="${file}" target="_blank" rel="noopener">${file}</a>.</p>`;
  }
}
