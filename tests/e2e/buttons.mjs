// Varredura de botões: abre cada tela, toca em cada elemento clicável (um por vez, a partir da
// tela recém-aberta) e aponta os que dão erro ou não fazem nada visível.
// Uso: node tests/e2e/buttons.mjs <pasta-com-node_modules-do-playwright> [rota ...]
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const DEV = process.argv[2];
const ONLY = process.argv.slice(3);
const { chromium } = await import(pathToFileURL(path.join(DEV, 'node_modules', 'playwright', 'index.mjs')).href);
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.mp3': 'audio/mpeg', '.wasm': 'application/wasm', '.onnx': 'application/octet-stream', '.txt': 'text/plain', '.webmanifest': 'application/manifest+json' };
const server = http.createServer((req, res) => {
  let p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  if (p === '/') p = '/index.html';
  if (p === '/js/config.js') { res.writeHead(200, { 'Content-Type': MIME['.js'] }); return res.end("export const FIREBASE = { apiKey: '', projectId: '' };"); }
  const f = path.join(ROOT, p);
  if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); return res.end('nf'); }
  res.writeHead(200, { 'Content-Type': MIME[path.extname(f)] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
  fs.createReadStream(f).pipe(res);
});
await new Promise(r => server.listen(5897, r));
const BASE = 'http://localhost:5897/';

// Marca qualquer efeito que não muda a tela: som, fala, download, cópia, compartilhar, abrir janela, escolher arquivo.
const SPY = `(() => {
  window.__fx = [];
  const mark = k => window.__fx.push(k);
  const sp = window.speechSynthesis && window.speechSynthesis.speak.bind(window.speechSynthesis);
  if (sp) window.speechSynthesis.speak = u => { mark('fala'); };
  HTMLMediaElement.prototype.play = function () { mark('som'); return Promise.resolve(); };
  const oc = HTMLAnchorElement.prototype.click; HTMLAnchorElement.prototype.click = function () { if (this.download) { mark('download'); return; } return oc.call(this); };
  window.open = () => { mark('janela'); return null; };
  try { navigator.clipboard.writeText = async () => mark('copia'); } catch {}
  navigator.share = async () => mark('compartilhar');
  const ic = HTMLInputElement.prototype.click; HTMLInputElement.prototype.click = function () { if (this.type === 'file') { mark('arquivo'); return; } return ic.call(this); };
  document.addEventListener('click', e => { const a = e.target.closest && e.target.closest('a[href]'); if (a && /^https?:/.test(a.getAttribute('href')) && !a.href.startsWith(location.origin)) { e.preventDefault(); mark('link externo'); } if (e.target.closest && e.target.closest('input[type=file], label input[type=file]')) mark('arquivo'); }, true);
  class FakeSR { start() { mark('microfone'); setTimeout(() => { this.onend && this.onend(); }, 50); } stop() {} abort() {} }
  window.SpeechRecognition = FakeSR; window.webkitSpeechRecognition = FakeSR;
})();`;
const DANGER = /reset|import|apagar|zerar|excluir|sair da conta|signout|logout|leave|remover|delete/i;
const ROUTES = ONLY.length ? ONLY : ['home', 'path', 'practice', 'progress', 'settings', 'friends', 'exam', 'talk', 'listen', 'read', 'write', 'games', 'yt', 'free', 'ai', 'pron', 'themes', 'progress/metas', 'progress/conquistas'];

const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, acceptDownloads: true });
await ctx.addInitScript(SPY);
await ctx.grantPermissions(['microphone', 'clipboard-read', 'clipboard-write'], { origin: BASE.slice(0, -1) });
const page = await ctx.newPage();
page.setDefaultTimeout(5000);
let errs = [];
page.on('pageerror', e => errs.push('erro: ' + e.message));
page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|youtube|net::/i.test(m.text())) errs.push('console: ' + m.text().slice(0, 160)); });
page.on('dialog', d => d.dismiss().catch(() => {}));

// Cria o perfil uma vez.
await page.goto(BASE);
await page.waitForSelector('.onb');
await page.click('[data-next]'); await page.fill('#nm', 'Teste'); await page.click('[data-next]');
await page.click('[data-goal="10"]'); await page.click('[data-next]'); await page.click('[data-int="music"]'); await page.click('[data-next]');
await page.click('[data-lv="zero"]');
await page.waitForSelector('.hero');
const saved = await page.evaluate(() => JSON.stringify(Object.fromEntries(Object.entries(localStorage))));

const SEL = '#view button, #view a[href], #view [role=button], #view [data-act], #view input[type=checkbox], #view select, #view .tile, #view .chip, header button, header a[href]';
async function open(route) {
  await page.goto('about:blank');
  await page.goto(BASE + '?nosw=1#/' + route);
  await page.evaluate(s => { const o = JSON.parse(s); localStorage.clear(); for (const [k, v] of Object.entries(o)) localStorage.setItem(k, v); }, saved);
  await page.reload();
  await page.waitForTimeout(900);
}
const snap = () => page.evaluate(() => {
  const v = document.getElementById('view');
  let h = 0; const t = (v ? v.innerHTML : '') + document.querySelectorAll('.modal-wrap, .toast, .sheet, dialog[open]').length;
  for (let i = 0; i < t.length; i++) h = (h * 31 + t.charCodeAt(i)) | 0;
  const checked = [...document.querySelectorAll('#view input')].map(i => i.checked + i.value).join();
  return { hash: location.hash, h, checked, fx: window.__fx.length, scroll: Math.round(scrollY), focus: document.activeElement && document.activeElement.tagName };
});
const report = [];
for (const route of ROUTES) {
  await open(route);
  const items = await page.evaluate(sel => [...document.querySelectorAll(sel)].filter(e => e.offsetParent && !e.disabled && !e.closest('[aria-hidden=true]'))
    .map((e, i) => ({ i, d: (e.getAttribute('aria-label') || e.textContent || e.value || e.getAttribute('href') || e.className).replace(/\s+/g, ' ').trim().slice(0, 50) + ` <${e.tagName.toLowerCase()}${e.dataset.act ? ' act=' + e.dataset.act : ''}>` })), SEL);
  const seen = new Set();
  for (const it of items) {
    if (seen.has(it.d)) continue; seen.add(it.d);
    if (DANGER.test(it.d)) continue;
    await open(route);
    errs = [];
    const before = await snap();
    const ok = await page.evaluate(({ sel, i }) => { const e = [...document.querySelectorAll(sel)].filter(e => e.offsetParent && !e.disabled && !e.closest('[aria-hidden=true]'))[i]; if (!e) return false; e.scrollIntoView({ block: 'center' }); return true; }, { sel: SEL, i: it.i });
    if (!ok) continue;
    try {
      const el = page.locator(SEL).filter({ visible: true }).nth(it.i);
      await el.click({ timeout: 2500 });
    } catch (e) { report.push(`${route} · ${it.d} · NÃO CLICÁVEL (${String(e.message).split('\n')[0].slice(0, 80)})`); continue; }
    await page.waitForTimeout(800);
    const after = await snap().catch(() => null);
    if (errs.length) report.push(`${route} · ${it.d} · ${errs.join(' / ').slice(0, 220)}`);
    else if (after && after.hash === before.hash && after.h === before.h && after.checked === before.checked && after.fx === before.fx && after.scroll === before.scroll && !/select|input/i.test(it.d))
      report.push(`${route} · ${it.d} · SEM EFEITO VISÍVEL`);
  }
  console.log(`${route}: ${items.length} elementos`);
}
console.log('\n' + (report.length ? report.join('\n') : 'nenhum problema'));
await browser.close();
server.close();
