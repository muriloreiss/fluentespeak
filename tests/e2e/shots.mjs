// Fotografa as telas do app (celular e computador) para revisão visual.
// Uso: node tests/e2e/shots.mjs <pasta-com-node_modules-do-playwright> [mobile|desktop|both] [rota ...]
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const DEV = process.argv[2];
const MODE = process.argv[3] || 'both';
const ONLY = process.argv.slice(4);
const OUT = path.join(ROOT, 'tests', 'e2e', 'out', 'shots');
fs.mkdirSync(OUT, { recursive: true });
const { chromium } = await import(pathToFileURL(path.join(DEV, 'node_modules', 'playwright', 'index.mjs')).href);
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.mp3': 'audio/mpeg', '.wasm': 'application/wasm', '.txt': 'text/plain', '.webmanifest': 'application/manifest+json' };
const server = http.createServer((req, res) => {
  let p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  if (p === '/') p = '/index.html';
  if (p === '/js/config.js') { res.writeHead(200, { 'Content-Type': MIME['.js'] }); return res.end("export const FIREBASE = { apiKey: '', projectId: '' };"); }
  const f = path.join(ROOT, p);
  if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); return res.end('nf'); }
  res.writeHead(200, { 'Content-Type': MIME[path.extname(f)] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
  fs.createReadStream(f).pipe(res);
});
await new Promise(r => server.listen(5896, r));
const BASE = 'http://localhost:5896/';
const ROUTES = ONLY.length ? ONLY : ['home', 'path', 'practice', 'progress', 'settings', 'friends', 'exam', 'ai', 'talk', 'listen', 'read', 'write', 'games', 'yt', 'free', 'pron', 'themes'];

const browser = await chromium.launch();
for (const kind of MODE === 'both' ? ['mobile', 'desktop'] : [MODE]) {
  const ctx = await browser.newContext(kind === 'mobile' ? { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: process.env.SHOT_DPR ? +process.env.SHOT_DPR : 1, colorScheme: process.env.SHOT_SCHEME || 'dark' } : { viewport: { width: 1366, height: 820 }, colorScheme: process.env.SHOT_SCHEME || 'dark' });
  const page = await ctx.newPage();
  const errs = [];
  page.on('pageerror', e => errs.push(e.message));
  await page.goto(BASE + '?nosw=1');
  await page.waitForSelector('.onb');
  await page.screenshot({ path: path.join(OUT, `${kind}-onboarding.png`) });
  await page.click('[data-next]'); await page.fill('#nm', 'Ana'); await page.click('[data-next]');
  await page.click('[data-goal="10"]'); await page.click('[data-next]'); await page.click('[data-int="music"]'); await page.click('[data-next]');
  await page.click('[data-lv="zero"]');
  await page.waitForSelector('.hero');
  for (const r of ROUTES) {
    await page.evaluate(h => { location.hash = h; }, '#/' + r);
    await page.waitForTimeout(900);
    // Jogos: passa da tela de começo e da contagem para fotografar a partida em andamento.
    if (await page.locator('[data-go]').count()) { await page.click('[data-go]'); await page.waitForTimeout(3200); }
    await page.screenshot({ path: path.join(OUT, `${kind}-${r.replace(/\//g, '_')}.png`), fullPage: kind === 'mobile' && !process.env.SHOT_DPR });
  }
  console.log(kind, 'ok', errs.length ? 'ERROS: ' + errs.join(' | ') : '');
  await ctx.close();
}
await browser.close();
server.close();

