// Certificado de nível: imagem com nome, nível, data e nota da prova, para salvar ou compartilhar.
// #/cert/<at> (at = hora da prova) · sem <at> = a última prova.
import { app } from '../state.js';
import { esc, fmtDay } from '../core/util.js';
import { LEVEL_NAMES } from '../core/stats.js';
import { icon } from '../ui/icons.js';
import { fafa } from '../ui/fafa.js';
import { toast } from '../ui/dom.js';

const fnv = t => { let h = 0x811c9dc5; for (let i = 0; i < t.length; i++) { h ^= t.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; } return h.toString(36).toUpperCase(); };
const xml = t => String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

export function certSVG(name, e) {
  const lvName = e.pre ? 'Iniciante' : LEVEL_NAMES[e.level] || '';
  const date = fmtDay(e.day, { day: 'numeric', month: 'long', year: 'numeric' });
  const code = 'FS-' + fnv(`${name}|${e.level}|${e.at}`).padStart(7, '0').slice(0, 7);
  const bird = fafa({ mood: 'party', size: 230 }).replace(/<g class="fafa-lids">[\s\S]*?<\/g>/, '').replace(/ class="[^"]*"/g, '').replace('<svg ', '<svg x="840" y="250" ');
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 850" width="1200" height="850">
<defs>
<linearGradient id="cbg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#1C2547"/><stop offset="1" stop-color="#0C1022"/></linearGradient>
<linearGradient id="cgold" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#F5B523"/><stop offset=".5" stop-color="#FFE38A"/><stop offset="1" stop-color="#F5B523"/></linearGradient>
</defs>
<rect width="1200" height="850" fill="url(#cbg)"/>
<rect x="30" y="30" width="1140" height="790" rx="28" fill="none" stroke="url(#cgold)" stroke-width="6"/>
<rect x="48" y="48" width="1104" height="754" rx="20" fill="none" stroke="#F5B523" stroke-opacity=".35" stroke-width="2"/>
<text x="100" y="150" font-family="system-ui, Segoe UI, Arial" font-size="30" font-weight="700" fill="#AEB9D6" letter-spacing="6">FLUENTE SPEAK</text>
<text x="100" y="230" font-family="Georgia, serif" font-size="64" font-weight="700" fill="#FFFFFF">Certificado de inglês</text>
<text x="100" y="310" font-family="system-ui, Segoe UI, Arial" font-size="28" fill="#AEB9D6">Certificamos que</text>
<text x="100" y="385" font-family="Georgia, serif" font-size="62" font-weight="700" fill="url(#cgold)">${xml(name)}</text>
<text x="100" y="450" font-family="system-ui, Segoe UI, Arial" font-size="28" fill="#AEB9D6">fez a prova de nível do Fluente Speak e alcançou o nível</text>
<rect x="100" y="490" width="190" height="130" rx="24" fill="#2F5BE0"/>
<text x="195" y="580" text-anchor="middle" font-family="system-ui, Segoe UI, Arial" font-size="72" font-weight="900" fill="#FFFFFF">${xml(e.level)}</text>
<text x="320" y="548" font-family="system-ui, Segoe UI, Arial" font-size="40" font-weight="800" fill="#FFFFFF">${xml(lvName)}</text>
<text x="320" y="596" font-family="system-ui, Segoe UI, Arial" font-size="26" fill="#AEB9D6">Quadro Europeu Comum (CEFR) · ${e.pct}% de acertos</text>
<line x1="100" y1="690" x2="520" y2="690" stroke="#3A4670" stroke-width="2"/>
<text x="100" y="730" font-family="system-ui, Segoe UI, Arial" font-size="24" fill="#AEB9D6">${xml(date)}</text>
<text x="100" y="770" font-family="system-ui, Segoe UI, Arial" font-size="20" fill="#6F7BA0">Código ${code}</text>
${bird}
</svg>`;
}

async function toPng(svg) {
  const img = new Image();
  const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }));
  try {
    await new Promise((ok, bad) => { img.onload = ok; img.onerror = bad; img.src = url; });
    const c = document.createElement('canvas');
    c.width = 1200; c.height = 850;
    c.getContext('2d').drawImage(img, 0, 0, 1200, 850);
    return await new Promise(r => c.toBlob(r, 'image/png'));
  } finally { URL.revokeObjectURL(url); }
}

export function render(el, [at]) {
  const s = app.s;
  const e = at ? s.exams.find(x => String(x.at) === String(at)) : s.exams[s.exams.length - 1];
  const name = String(s.profile.name || 'Estudante').trim() || 'Estudante';
  if (!e) {
    el.innerHTML = `<a class="back" href="#/progress/provas">${icon('left', 'sm')} Provas</a><div class="so-empty">${fafa({ mood: 'think', size: 110 })}<h2>Faça a prova de nível primeiro</h2><a class="btn primary" href="#/exam">${icon('grad', 'sm')} Fazer a prova</a></div>`;
    return;
  }
  const svg = certSVG(name, e);
  el.innerHTML = `<a class="back" href="#/progress/provas">${icon('left', 'sm')} Provas</a>
    <h1>Certificado</h1>
    <div class="cert-box">${svg.replace('<svg ', '<svg class="cert" ')}</div>
    <div class="stack" style="margin-top:14px">
      <button class="btn primary lg block" type="button" data-share>${icon('share', 'sm')} Compartilhar</button>
      <button class="btn block" type="button" data-save>${icon('download', 'sm')} Salvar imagem</button>
    </div>`;
  const file = async () => new File([await toPng(svg)], `certificado-fluente-${e.level}.png`, { type: 'image/png' });
  el.addEventListener('click', async ev => {
    if (ev.target.closest('[data-save]')) {
      try {
        const f = await file();
        const a = document.createElement('a');
        a.href = URL.createObjectURL(f); a.download = f.name; document.body.appendChild(a); a.click(); a.remove();
        setTimeout(() => URL.revokeObjectURL(a.href), 4000);
        toast('Certificado salvo.', { kind: 'ok' });
      } catch { toast('Não deu para gerar a imagem agora.', { kind: 'bad' }); }
    }
    if (ev.target.closest('[data-share]')) {
      try {
        const f = await file();
        if (navigator.canShare && navigator.canShare({ files: [f] })) await navigator.share({ files: [f], title: 'Meu certificado de inglês', text: `Alcancei o nível ${e.level} no Fluente Speak!` });
        else { const a = document.createElement('a'); a.href = URL.createObjectURL(f); a.download = f.name; document.body.appendChild(a); a.click(); a.remove(); toast('Imagem salva: é só compartilhar.', { kind: 'ok' }); }
      } catch (err) { if (!err || err.name !== 'AbortError') toast('Não deu para compartilhar agora.', { kind: 'bad' }); }
    }
  });
}
