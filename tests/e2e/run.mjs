// Teste de ponta a ponta com navegador automatizado (Chromium + WebKit).
// Uso: node tests/e2e/run.mjs <pasta-com-node_modules-do-playwright> [--quick]
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const DEV = process.argv[2] || process.env.FL_DEV;
const QUICK = process.argv.includes('--quick');
let SW_BUMP = '';
const { chromium, webkit } = await import(pathToFileURL(path.join(DEV, 'node_modules', 'playwright', 'index.mjs')).href);
const OUT = path.join(ROOT, 'tests', 'e2e', 'out');
fs.mkdirSync(OUT, { recursive: true });
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon', '.mp3': 'audio/mpeg', '.wasm': 'application/wasm', '.onnx': 'application/octet-stream', '.txt': 'text/plain' };
const server = http.createServer((req, res) => {
  let p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  if (p.startsWith('/__api/')) { res.writeHead(204); return res.end(); }
  if (p === '/') p = '/index.html';
  // Os testes gerais rodam sem login; o teste da conta usa um Firebase simulado.
  if (p === '/js/config.js') { res.writeHead(200, { 'Content-Type': MIME['.js'] }); return res.end("export const FIREBASE = { apiKey: '', projectId: '' };"); }
  // Teste de atualização: finge que saiu uma versão nova do app trocando a VERSION do service worker.
  if (p === '/sw.js' && SW_BUMP) { res.writeHead(200, { 'Content-Type': MIME['.js'], 'Cache-Control': 'no-cache' }); return res.end(fs.readFileSync(path.join(ROOT, 'sw.js'), 'utf8').replace(/VERSION = '[^']*'/, `VERSION = '${SW_BUMP}'`)); }
  const f = path.join(ROOT, p);
  if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); return res.end('nf'); }
  res.writeHead(200, { 'Content-Type': MIME[path.extname(f)] || 'application/octet-stream', 'Cache-Control': 'no-cache', 'Content-Length': fs.statSync(f).size });
  fs.createReadStream(f).pipe(res);
});
await new Promise(r => server.listen(5899, r));
const BASE = 'http://localhost:5899/';
const placement = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'placement.json'), 'utf8'));

// Reconhecedor de voz simulado (o navegador automatizado não reconhece fala de verdade).
// window.__fakeSR = { mode: 'ok' | 'network' | 'denied', text }
const FAKE_SR = `(() => {
  class FakeSR {
    constructor() { this.lang = 'en-US'; this.continuous = false; this.interimResults = false; this.maxAlternatives = 1; }
    start() {
      const cfg = window.__fakeSR || { mode: 'ok' };
      setTimeout(() => {
        if (cfg.mode === 'denied' || cfg.mode === 'network') { this.onerror && this.onerror({ error: cfg.mode === 'denied' ? 'not-allowed' : 'network' }); this.onend && this.onend(); return; }
        const r = window.__fluente && window.__fluente.run && window.__fluente.run();
        const text = cfg.text || (r && r.item && r.item.en) || (document.querySelector('#stage .sent, .card .big-en .sent') || {}).dataset?.en || 'hello';
        const res = [{ transcript: text, confidence: 0.93 }]; res.isFinal = true;
        this.onresult && this.onresult({ resultIndex: 0, results: [res] });
        this.onend && this.onend();
      }, 250);
    }
    stop() {} abort() {}
  }
  window.SpeechRecognition = FakeSR; window.webkitSpeechRecognition = FakeSR;
})();`;
const FAKE_NET = `(() => {
  const real = window.fetch.bind(window);
  const json = o => new Response(JSON.stringify(o), { status: 200, headers: { 'Content-Type': 'application/json' } });
  window.fetch = (u, o) => {
    const url = String(u && u.url || u);
    if (/lrclib\\.net\\/api\\/search/.test(url)) return Promise.resolve(json([{ id: 1, trackName: 'Test Song', artistName: 'Tester', duration: 212, instrumental: false, syncedLyrics: '[00:10.00] Hello, my friend\\n[00:15.50] I love this song\\n[00:21.00] See you tomorrow' }]));
    if (/youtube\\.com\\/oembed/.test(url)) return Promise.resolve(json({ title: 'Tester - Test Song (Official Video)', author_name: 'TesterVEVO' }));
    return real(u, o);
  };
})();`;
const results = [];
let fails = 0;
let diagPage = null;
async function step(name, fn) {
  const t = Date.now();
  try { await fn(); results.push(`ok   ${name} (${((Date.now() - t) / 1000).toFixed(1)}s)`); }
  catch (e) {
    fails++;
    let diag = '';
    if (diagPage) {
      try {
        await diagPage.screenshot({ path: path.join(OUT, `FAIL-${fails}.png`) });
        diag = ` || tela[${await diagPage.evaluate(() => location.hash)}]: ` + (await diagPage.evaluate(() => (document.getElementById('view') || document.body).innerText.replace(/\s+/g, ' ').slice(0, 220)));
      } catch { /* ok */ }
    }
    results.push(`FAIL ${name}: ${String(e && e.message || e).split('\n').slice(0, 2).join(' | ')}${diag}`);
  }
}
function watch(page, label) {
  const errs = [];
  page.on('console', m => { if (m.type() === 'error' && !/youtube|ytimg|googlevideo|doubleclick|ERR_INTERNET_DISCONNECTED|ERR_CONNECTION_REFUSED|rewinding of the data stream|Failed to load resource.*(youtube|google)/i.test(m.text())) errs.push(`${label}: ${m.text()}`); });
  page.on('pageerror', e => errs.push(`${label} pageerror: ${e.message}`));
  return errs;
}
const expect = (c, msg) => { if (!c) throw new Error(msg); };
async function noOverflow(page, where) {
  const o = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(o <= 1, `${where}: rolagem horizontal de ${o}px`);
}
async function go(page, hash) { await page.evaluate(h => { location.hash = h; }, hash); await page.waitForTimeout(250); }
async function state(page) { return page.evaluate(() => window.__fluente.app.s); }
// Joga uma partida até a tela de resultado, respondendo qualquer coisa (o objetivo é ver o jogo
// funcionar do começo ao fim sem travar, não ganhar).
async function playGame(page, id, n, maxMs = 150000, url = '') {
  await go(page, url || `#/game/${id}/${n}`);
  await page.waitForSelector('[data-go]');
  await page.click('[data-go]');
  await page.waitForFunction(() => !document.querySelector('.gm-ov'), null, { timeout: 6000 });
  const t = Date.now();
  while (!(await page.locator('.gm-end').count())) {
    if (Date.now() - t > maxMs) throw new Error(`o jogo ${id} (fase ${n}) não terminou`);
    if (id === 'pairs') {
      // Memória: tenta os pares em ordem até achar todos (ou o tempo acabar).
      const k = await page.locator('.mm-c').count();
      outer: for (let i = 0; i < k; i++) for (let j = i + 1; j < k; j++) {
        if (await page.locator('.gm-end').count()) break outer;
        const a = page.locator('.mm-c').nth(i), b = page.locator('.mm-c').nth(j);
        if ((await a.getAttribute('class')).includes('ok') || (await b.getAttribute('class')).includes('ok')) continue;
        await a.click(); await b.click(); await page.waitForTimeout(950);
      }
      continue;
    }
    if (id === 'speak') {
      const mic = page.locator('.fr-speak [data-k="mic"]:not([disabled])');
      if (await mic.count()) { await mic.click({ timeout: 2000 }).catch(() => {}); await page.waitForTimeout(700); }
      for (const sel of ['.fr-speak .selfcheck [data-v="2"]', '.fr-speak [data-k="cont"]', '.fr-speak [data-k="did"]']) { const b = page.locator(sel); if (await b.count()) await b.click({ timeout: 1000 }).catch(() => {}); }
      await page.waitForTimeout(200);
      continue;
    }
    if (id === 'spell' && await page.locator('.sp-in:not([disabled])').count()) {
      const len = await page.locator('.sp-s').count();
      await page.fill('.sp-in', 'q'.repeat(len)); await page.waitForTimeout(400); continue;
    }
    const b = page.locator('.ff-b, .rc-q .opt:not([disabled]), .sv .opt:not([disabled]), .er-o:not([disabled]), .rn-o:not([disabled]), .ce-sent button:not([disabled]), .ce-fb [data-n], .bd-bank .bd-t:not(.used):not([disabled])').first();
    if (await b.count()) await b.click({ timeout: 2000 }).catch(() => {});
    await page.waitForTimeout(160);
  }
}

async function onboard(page, test = false) {
  await page.goto(BASE);
  await page.waitForSelector('.onb');
  await page.click('[data-next]');
  await page.fill('#nm', 'Teste');
  await page.click('[data-next]');
  await page.click('[data-goal="10"]');
  await page.click('[data-next]');
  await page.click('[data-int="music"]');
  await page.click('[data-next]');
  await page.click(test ? '[data-lv="test"]' : '[data-lv="zero"]');
}

async function speakFlow(page) {
  const mic = page.locator('#rbody [data-k="mic"]');
  await mic.click();
  for (let i = 0; i < 10; i++) {
    await page.waitForTimeout(700);
    if (await page.locator('#rnext').count()) return;
    const sc = page.locator('#rbody .selfcheck [data-v="2"]');
    if (await sc.count()) { await sc.click(); return; }
    const cont = page.locator('#rbody [data-k="cont"]');
    if (await cont.count()) { await cont.click(); return; }
    const did = page.locator('#rbody [data-k="did"]');
    if (await did.count()) { await did.click(); return; }
    const st = (await page.locator('#rbody [data-k="status"]').textContent()) || '';
    if (/Ouvindo/.test(st)) { await mic.click(); continue; }
    if (await mic.isEnabled()) await mic.click();
  }
  throw new Error('fluxo de fala não terminou');
}

async function playRun(page, { speak = 'skip', max = 260 } = {}) {
  for (let n = 0; n < max; n++) {
    if (await page.locator('.result-hero').count()) return;
    if (await page.locator('.modal-wrap').count()) { await page.waitForTimeout(150); continue; }
    const next = page.locator('#rnext');
    if (await next.count()) { await next.click(); continue; }
    const sol = await page.evaluate(() => window.__fluente.solve && window.__fluente.solve());
    if (!sol) { await page.waitForTimeout(120); continue; }
    if (sol.cont) { await page.click('#rcont'); continue; }
    if (sol.opt != null && sol.opt >= 0) { await page.locator(`#rbody .opt[data-i="${sol.opt}"]`).click(); continue; }
    if (sol.tiles) { for (const k of sol.tiles) await page.locator(`#rbody .bank .wt[data-w="${k}"]`).click(); await page.click('#rcheck'); continue; }
    if (sol.text != null) { await page.fill('#rbody textarea', sol.text); await page.click('#rcheck'); continue; }
    if (sol.speak) {
      const skip = page.locator('#rbody [data-k="skip"]');
      if (speak === 'skip' && await skip.count()) await skip.click(); else await speakFlow(page);
      continue;
    }
    if (sol.match) {
      for (const l of await page.locator('#rbody .match [data-s="l"]').all()) {
        if (await l.evaluate(x => x.classList.contains('gone'))) continue;
        const p = await l.getAttribute('data-p');
        await l.click();
        await page.locator(`#rbody .match [data-s="r"][data-p="${p}"]`).click();
      }
      await page.waitForSelector('#rnext');
      continue;
    }
    throw new Error('exercício sem solução: ' + JSON.stringify(sol));
  }
  throw new Error('a lição não terminou');
}

async function suite(browserType, label, { mobile = false, theme = 'dark', full = true, args = [] } = {}) {
  const browser = await browserType.launch({ args });
  const ctxOpts = mobile ? { viewport: { width: 390, height: 844 }, isMobile: browserType !== chromium ? false : true, hasTouch: true, deviceScaleFactor: 2, colorScheme: theme, acceptDownloads: true, ...(browserType === webkit ? { userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1' } : {}) }
    : { viewport: { width: 1366, height: 820 }, colorScheme: theme, acceptDownloads: true };
  const ctx = await browser.newContext(ctxOpts);
  await ctx.addInitScript(FAKE_SR);
  // Base de letras e título do vídeo simulados dentro da página (o teste não depende da internet;
  // a interceptação de rede do Playwright não alcança essas chamadas no WebKit do Windows).
  await ctx.addInitScript(FAKE_NET);
  if (browserType === chromium) await ctx.grantPermissions(['microphone', 'clipboard-read', 'clipboard-write'], { origin: BASE.slice(0, -1) });
  const page = await ctx.newPage();
  await page.emulateMedia({ reducedMotion: 'reduce' });
  page.setDefaultTimeout(10000);
  diagPage = page;
  const errs = watch(page, label);
  const shot = async n => { if (!mobile || theme === 'light' || label.includes('webkit')) await page.screenshot({ path: path.join(OUT, `${label}-${n}.png`) }); };

  await step(`${label}: primeira abertura e boas-vindas`, async () => {
    await page.goto(BASE);
    await page.waitForSelector('.onb');
    const th = await page.evaluate(() => document.documentElement.dataset.theme);
    expect(th === theme, `tema inicial deveria seguir o aparelho (${theme}), veio ${th}`);
    await shot('01-welcome');
    await onboard(page);
    await page.waitForSelector('.hero');
    await noOverflow(page, 'início');
    await shot('02-home');
  });
  await step(`${label}: alternar tema e lembrar a escolha`, async () => {
    const before = await page.evaluate(() => document.documentElement.dataset.theme);
    const other = before === 'dark' ? 'light' : 'dark';
    await go(page, '#/settings');
    await page.click(`[data-seg="theme"] [data-v="${other}"]`);
    const after = await page.evaluate(() => document.documentElement.dataset.theme);
    expect(after === other, 'tema não mudou');
    await page.reload(); await page.waitForSelector('[data-seg="theme"]');
    expect(await page.evaluate(() => document.documentElement.dataset.theme) === after, 'tema não ficou salvo');
    await page.click('[data-seg="theme"] [data-v="system"]');
    expect(await page.evaluate(() => document.documentElement.dataset.theme) === before, 'tema automático não voltou');
    // Fogo e estrela (na tela Início) abrem os painéis de sequência e de nível
    await go(page, '#/home'); await page.waitForSelector('.hero');
    await page.click('#hstats [data-act="streak"]');
    await page.waitForSelector('.modal .sk-hero');
    await page.click('.modal [data-mi="0"]');
    await page.waitForSelector('.modal-wrap', { state: 'detached' });
    await page.click('#hstats [data-act="level"]');
    await page.waitForSelector('.modal .lv-hero');
    await page.click('.modal [data-mi="1"]');
    await page.waitForSelector('.modal-wrap', { state: 'detached' });
    await go(page, '#/settings'); await page.waitForSelector('[data-seg="theme"]');
    // Foto de perfil
    await page.setInputFiles('input[data-act="photo"]', { name: 'foto.png', mimeType: 'image/png', buffer: fs.readFileSync(path.join(ROOT, 'icons', 'icon-192.png')) });
    await page.waitForFunction(() => /^data:image\/jpeg/.test(window.__fluente.app.s.profile.photo));
    await go(page, '#/home');
    await page.waitForSelector('.greet .avatar img');
    await go(page, '#/progress/metas');
    await page.waitForSelector('#goals .goal-day');
    await go(page, '#/home');
    await page.waitForSelector('.hero');
  });
  await step(`${label}: sessão do dia completa`, async () => {
    await page.click('.hero [data-act="session"]');
    await page.waitForSelector('.run');
    await shot('03-run');
    await playRun(page);
    await shot('04-summary');
    const s = await state(page);
    expect(Object.keys(s.cards).length >= 5, 'frases não foram aprendidas');
    expect(s.xp.total > 50, 'XP não somou');
    expect(s.streak.count === 1, 'ofensiva deveria ser 1');
    await page.click('[data-home]');
    await page.waitForSelector('.hero');
  });
  if (!full) { await finishSuite(); return; }
  await step(`${label}: trilha e próxima lição`, async () => {
    await go(page, '#/path');
    await page.waitForSelector('.node');
    await noOverflow(page, 'trilha');
    await shot('05-path');
    await page.locator('.node.open .node-btn').first().click();
    await page.click('.modal [data-mi="1"]');
    await page.waitForSelector('.run');
    await playRun(page);
    await page.click('[data-home]');
    await page.waitForSelector('.hero');
  });
  await step(`${label}: lição interrompida e retomada`, async () => {
    await go(page, '#/path');
    await page.locator('.node.open .node-btn').first().click();
    await page.click('.modal [data-mi="1"]');
    await page.waitForSelector('.run');
    for (let k = 0; k < 3; k++) { const s = await page.evaluate(() => window.__fluente.solve()); if (s && s.cont) await page.click('#rcont'); }
    const i0 = await page.evaluate(() => window.__fluente.app.s.active.i);
    await page.reload();
    await page.waitForSelector('#rbody .ex-label, #rbody .ex-q, #rbody h2');
    expect(await page.evaluate(() => window.__fluente.run().i) === i0, 'ao recarregar não voltou ao mesmo exercício');
    await go(page, '#/home');
    await page.waitForSelector('.hero');
    await page.click('[data-act="resume"]');
    await page.waitForSelector('#rbody .ex-label, #rbody .ex-q, #rbody h2');
    const i1 = await page.evaluate(() => window.__fluente.run().i);
    expect(i1 === i0, `retomou no exercício ${i1}, esperado ${i0}`);
    await page.click('[data-quit]');
    await page.click('.modal [data-mi="1"]');
    await page.waitForSelector('.hero');
  });
  await step(`${label}: chefão do módulo`, async () => {
    await page.evaluate(() => { const s = window.__fluente.app.s; for (let i = 1; i <= 6; i++) s.progress.lessons['a1m01l' + i] = { n: 8, done: 1 }; s.active = null; });
    await go(page, '#/path');
    await page.locator('.node.boss.open .node-btn').first().click();
    await page.click('.modal [data-mi="1"]');
    await page.waitForSelector('.boss-bar');
    await shot('06-boss');
    await playRun(page, { speak: 'flow' });
    const s = await state(page);
    expect(s.progress.bosses.a1m01, 'chefão não foi registrado como vencido');
    await page.click('[data-home]');
    await page.waitForSelector('.hero');
  });
  await step(`${label}: revisão livre e treinos`, async () => {
    await go(page, '#/practice/vocabulario');
    await noOverflow(page, 'praticar');
    await page.click('[data-act="review"]');
    await page.waitForSelector('.run');
    await playRun(page);
    await page.click('[data-home]');
    await go(page, '#/practice/pronuncia');
    const canMic = await page.evaluate(() => ('webkitSpeechRecognition' in window) || !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia && typeof MediaRecorder !== 'undefined'));
    await page.click('[data-act="speak"]');
    if (!canMic) { await page.waitForSelector('.toast.bad'); return; }
    await page.waitForSelector('.run');
    await playRun(page, { speak: 'flow' });
    const s1 = await state(page);
    expect(s1.stats.speakOk >= 5, 'falas certas não foram contadas');
    await page.click('[data-home]');
    if (browserType === chromium) {
      // Reconhecimento falha (sem internet): o app troca para gravar e se autoavaliar.
      // (o reconhecimento no aparelho tem teste próprio com voz real; aqui o microfone falso só toca um bipe)
      await page.evaluate(() => { window.__fakeSR = { mode: 'network' }; window.__fluente.app.s.settings.stt = 'web'; });
      await page.evaluate(async () => (await import('/js/media/voice.js')).voice.setEngine('web'));
      await go(page, '#/practice/pronuncia');
      await page.click('[data-act="speak"]');
      await page.waitForSelector('.run');
      await playRun(page, { speak: 'flow' });
      await page.click('[data-home]');
      await page.evaluate(() => { window.__fakeSR = { mode: 'ok' }; window.__fluente.app.s.settings.stt = 'auto'; });
      await page.evaluate(async () => (await import('/js/media/voice.js')).voice.setEngine('auto'));
    }
  });
  await step(`${label}: conversa por voz até o fim`, async () => {
    await go(page, '#/talk');
    await page.click('a[href="#/talk/cafe"]');
    await page.waitForSelector('.bubble.npc');
    await shot('07-talk');
    for (let k = 0; k < 12 && !(await page.locator('[data-again]').count()); k++) { await page.locator('.sugg .opt').first().click(); await page.waitForTimeout(800); }
    expect(await page.locator('[data-again]').count(), 'conversa não terminou');
    await page.click('[data-add]');
    await page.fill('[data-txt]', '').catch(() => {});
  });
  await step(`${label}: progresso das áreas (níveis e próximo recomendado)`, async () => {
    for (const r of ['read', 'listen', 'talk', 'write']) {
      await go(page, '#/' + r);
      await page.waitForSelector('.ap .ap-bar');
      const tabs = await page.locator('.ap-tab').count();
      expect(tabs === 6, `${r}: deveria ter 6 níveis, tem ${tabs}`);
      expect(await page.locator('.ap-list .li').count() >= 8, `${r}: poucos itens no nível`);
      await page.locator('.ap-tab').nth(4).click();
      expect(/C1/.test(await page.locator('.ap-tab.on').innerText()), `${r}: a aba de nível não troca`);
      expect(await page.locator('a.ap-next').count() === 1, `${r}: sem próximo recomendado`);
    }
    await noOverflow(page, 'progresso');
  });
  await step(`${label}: leitura com tradução ao toque`, async () => {
    await go(page, '#/read/r-a1-01');
    await page.waitForSelector('.reader');
    await page.locator('.reader .w').nth(3).click();
    await page.waitForSelector('.pop');
    await page.click('[data-pt]');
    expect(await page.locator('.tr:not(.hidden)').count() > 0, 'tradução não apareceu');
    for (let k = 0; k < 3; k++) { await page.locator('#qs .opt').first().click(); await page.waitForTimeout(1000); }
    await page.waitForSelector('#qs .center');
    await shot('08-read');
  });
  await step(`${label}: escuta (compreensão e velocidade)`, async () => {
    await go(page, '#/listen');
    await go(page, '#/listen/c/l-a1-01');
    for (let k = 0; k < 2; k++) { await page.locator('#qs .opt').first().click(); await page.waitForTimeout(1000); }
    await page.waitForSelector('#qs .center');
    await go(page, '#/listen/speed');
    await page.waitForSelector('.opt');
    await page.locator('.opt').first().click();
  });
  await step(`${label}: escrita com corretor`, async () => {
    await go(page, '#/write/w-a1-01');
    await page.fill('#txt', 'Hi! i have 20 years. He work in a bank. My name is Ana.');
    // Tocar numa expressão sugerida coloca ela no texto
    if (await page.locator('#use [data-u]').count()) {
      const ph = (await page.locator('#use [data-u]').first().textContent()).replace(/\.\.\.|…/g, '').trim();
      await page.locator('#use [data-u]').first().click();
      expect((await page.inputValue('#txt')).includes(ph), 'tocar na expressão não colocou ela no texto');
    }
    await page.click('#chk');
    const txt = await page.locator('#out').textContent();
    expect(/Idade/.test(txt) && /-s/.test(txt), 'corretor não achou os erros');
    await page.click('[data-self="2"]');
    await page.waitForSelector('text=Texto salvo');
  });
  await step(`${label}: jogos`, async () => {
    await go(page, '#/games');
    await page.waitForSelector('.gh-card');
    expect(await page.locator('.gh-card').count() === 11, 'a lista não mostra os 11 jogos');
    await noOverflow(page, 'jogos');
    await shot('09-games');
    await go(page, '#/games/rain');
    await page.waitForSelector('.lm-grid');
    await noOverflow(page, 'fases');
    // Uma partida inteira (Sobrevivência acaba rápido errando) e a tela de resultado.
    await playGame(page, 'survival', 1);
    await page.waitForSelector('.gm-end .gm-final');
    await shot('09-game-end');
    await page.click('.gm-end a.btn.ghost');
    await page.waitForSelector('.gh-card');
  });
  await step(`${label}: vocabulário por tema`, async () => {
    await go(page, '#/themes');
    await page.waitForSelector('[data-pack]');
    await noOverflow(page, 'temas');
    await page.locator('[data-pack]').first().click();
    await page.waitForSelector('.run');
    await playRun(page);
    expect(Object.keys((await state(page)).cards).some(k => k.startsWith('pk:')), 'frases do pacote não foram aprendidas');
    await page.click('[data-home]');
    await page.waitForSelector('.hero');
  });
  await step(`${label}: modo YouTube`, async () => {
    await go(page, '#/yt/new');
    await page.fill('#u', 'https://www.youtube.com/watch?v=dQw4w9WgXcQ');
    await page.fill('#t', 'Teste');
    await page.fill('#en', 'Hello, my friend\nI love this song\n[Chorus]\nSee you tomorrow');
    await page.fill('#pt', 'Olá, meu amigo\nEu amo esta música\nAté amanhã');
    await page.click('#save');
    await page.waitForSelector('.steps');
    await page.waitForSelector('#body .card');
    // A letra colada é sincronizada sozinha com a base de letras.
    await page.waitForFunction(() => { const p = window.__fluente.app.s.yt[0]; return p && p.lines[0].t === 10 && p.lines[2].t === 21 && p.sync === 'auto'; }, null, { timeout: 8000 });
    await page.locator('.steps a').nth(1).click();
    await page.waitForSelector('[data-auto]');
    await page.click('details summary');
    for (let k = 0; k < 3; k++) await page.click('[data-mark]');
    await page.locator('.steps a').nth(3).click();
    await page.waitForSelector('.lpt');
    await page.locator('.steps a').nth(4).click();
    for (let k = 0; k < 3; k++) await page.click('[data-nextl]');
    await page.click('[data-addrev]');
    const s = await state(page);
    expect(s.yt.length === 1 && s.yt[0].lines.length === 3 && s.yt[0].lines[1].t != null, 'projeto do YouTube incorreto');
    expect(Object.keys(s.cards).some(k => k.startsWith('yt:')), 'linhas não foram para a revisão');
    // Sem colar a letra: o app busca a letra sincronizada sozinho.
    await go(page, '#/yt/new');
    await page.fill('#u', 'https://youtu.be/dQw4w9WgXcQ');
    await page.click('#save');
    await page.waitForFunction(() => window.__fluente.app.s.yt.length === 2, null, { timeout: 8000 });
    const p2 = (await state(page)).yt[1];
    expect(p2.lines.length === 3 && p2.lines[2].t === 21 && p2.sync === 'auto' && /Test Song/.test(p2.title), 'letra automática incorreta: ' + JSON.stringify(p2).slice(0, 200));
  });
  await step(`${label}: mãos livres`, async () => {
    await go(page, '#/free');
    await page.click('[data-start]');
    await page.waitForSelector('[data-stop], #hfa', { timeout: 60000 });
    await page.locator('[data-stop], [data-again]').first().click();
  });
  await step(`${label}: parceiro IA`, async () => {
    await go(page, '#/practice/conversa');
    await page.waitForSelector('a[href="#/ai"]');
    await go(page, '#/ai');
    // Sem conta: usa o Ollama do PC (se estiver instalado) ou mostra como instalar.
    await page.waitForSelector('[data-retry], #msg', { timeout: 15000 });
    if (await page.locator('[data-retry]').count()) await page.click('[data-retry]');
    await page.waitForSelector('[data-retry], #msg');
  });
  await step(`${label}: pronúncia, shadowing e diário`, async () => {
    await go(page, '#/pron/u/th0');
    await page.waitForSelector('#stage');
    for (let k = 0; k < 40 && !(await page.locator('[data-again]').count()); k++) {
      const o = page.locator('#stage .opt:not([disabled])').first();
      if (await o.count()) { await o.click(); await page.waitForTimeout(850); continue; }
      const sk = page.locator('#stage [data-skip]');
      if (await sk.count()) await sk.click();
      await page.waitForTimeout(100);
    }
    expect(await page.locator('[data-again]').count(), 'unidade de pronúncia não terminou');
    await go(page, '#/pron/shadow');
    await page.click('[data-next]');
    await page.click('[data-prev]');
    if (browserType === chromium) {
      await page.click('[data-rec]'); await page.waitForTimeout(1200); await page.click('[data-rec]');
      await page.waitForSelector('[data-me]');
      await go(page, '#/pron/diary');
      await page.click('[data-rec]'); await page.waitForTimeout(1500); await page.click('[data-rec]');
      await page.waitForSelector('[data-del]');
    }
  });
  await step(`${label}: progresso e ajustes`, async () => {
    await go(page, '#/progress');
    await page.waitForSelector('.heat');
    await page.waitForSelector('#voc .big-num');
    await noOverflow(page, 'progresso');
    await shot('10-progress');
    await go(page, '#/settings');
    await noOverflow(page, 'ajustes');
    await shot('11-settings');
    const [dl] = await Promise.all([page.waitForEvent('download'), page.click('[data-act="export"]')]);
    const file = path.join(OUT, `${label}-backup.json`);
    await dl.saveAs(file);
    const data = JSON.parse(fs.readFileSync(file, 'utf8'));
    expect(data.app === 'fluente2027' && data.state.cards, 'backup inválido');
    const bad = path.join(OUT, 'corrompido.json');
    fs.writeFileSync(bad, '{"app":"fluente2027","state":');
    await page.setInputFiles('[data-act="import"]', bad);
    await page.waitForSelector('.toast.bad');
    await page.evaluate(() => { window.__fluente.app.s.xp.total = 1; });
    await page.setInputFiles('[data-act="import"]', file);
    await page.click('.modal [data-mi="1"]');
    await page.waitForSelector('.hero');
    expect((await state(page)).xp.total === data.state.xp.total, 'restauração não trouxe o XP');
  });
  await step(`${label}: abas tipo rede social, Aprender (Trilha e Praticar), Jogar, Amigos e Perfil`, async () => {
    await go(page, '#/home');
    await page.waitForSelector('.hero');
    expect(await page.locator('#home-st .story').count() >= 4, 'Início sem as bolinhas de atalho');
    expect(await page.locator('.hero .fafa').count() === 1, 'Início sem a Fafá');
    // As 5 abas, com o Jogar no meio
    const tabs = await page.$$eval('#tabs a', as => as.map(a => a.textContent.trim() + '=' + a.getAttribute('href')));
    expect(tabs.join(' ') === 'Início=#/home Aprender=#/path Jogar=#/play Amigos=#/social Perfil=#/me', 'abas erradas: ' + tabs.join(' '));
    expect(await page.locator('#tabs a.big[href="#/play"]').count() === 1, 'Jogar não é o botão do meio');
    // Cada aba abre e fica destacada (e as telas internas destacam a aba certa)
    for (const [h, tab] of [['#/path', '#/path'], ['#/practice', '#/path'], ['#/play', '#/play'], ['#/games', '#/play'], ['#/social', '#/social'], ['#/friends', '#/social'], ['#/me', '#/me'], ['#/progress', '#/me'], ['#/settings', '#/me'], ['#/listen', '#/path'], ['#/home', '#/home']]) {
      await go(page, h);
      await page.waitForTimeout(150);
      const on = await page.getAttribute('#tabs a.on', 'href');
      expect(on === tab, `${h} destaca a aba ${on}, não ${tab}`);
      expect(!(await page.locator('text=Algo deu errado nesta tela').count()), 'tela com erro: ' + h);
    }
    // Sem textos de tutorial embaixo dos títulos
    for (const h of ['#/path', '#/practice', '#/listen', '#/read', '#/talk']) {
      await go(page, h);
      await page.waitForTimeout(150);
      expect(!(await page.locator('.page-head p:visible').count()), h + ' ainda mostra texto explicativo no título');
    }
    // Jogar: modos online, contra robô e minijogos
    await go(page, '#/play');
    await page.waitForSelector('.pl-modes');
    await noOverflow(page, 'jogar');
    expect(await page.locator('.pl-mode').count() === 4, 'Jogar sem os 4 modos');
    expect(await page.locator('.pl-g').count() === 11, 'Jogar sem os 11 minijogos');
    // Perfil: grade com tudo o que é "sobre você"
    await go(page, '#/me');
    await page.waitForSelector('.me-head');
    await noOverflow(page, 'perfil');
    const me = await page.$$eval('.me-grid a', as => as.map(a => a.getAttribute('href')));
    for (const h of ['#/words', '#/progress', '#/progress/metas', '#/progress/provas', '#/progress/conquistas', '#/play/rank', '#/social', '#/settings/backup']) expect(me.includes(h), 'Perfil sem link para ' + h);
    expect(await page.locator('.me-top a[href="#/settings"]').count() === 1, 'Perfil sem a engrenagem das configurações');
    for (const h of ['#/progress', '#/settings']) {
      await go(page, h);
      await page.waitForTimeout(150);
      expect(await page.getAttribute('#view a.back', 'href') === '#/me', h + ' sem "voltar" para o Perfil');
    }
    // Praticar: todos os treinos numa tela, em cartões por habilidade
    await go(page, '#/path');
    await page.click('.learn-seg a[href="#/practice"]');
    await page.waitForSelector('.tr-sec');
    const secs = await page.$$eval('.tr-sec', ss => ss.map(s => s.dataset.area));
    expect(secs.length === 6, 'deveriam ser 6 habilidades: ' + secs.join(' '));
    await noOverflow(page, 'praticar');
    expect(!(await page.locator('#tr-q').count()), 'Praticar ainda tem a busca');
    expect(!(await page.locator('.tr-tile .tr-d').count()), 'cartões com descrição longa');
    const hrefs = await page.$$eval('.tr-sec a.tr-tile', as => as.map(a => [a.getAttribute('href'), a.closest('.tr-sec').dataset.area]));
    expect(hrefs.length >= 10, 'poucos treinos: ' + hrefs.length);
    for (const [h, ar] of hrefs) {
      await go(page, h);
      await page.waitForTimeout(150);
      expect(!(await page.locator('text=Algo deu errado nesta tela').count()), 'tela com erro: ' + h);
      // O "voltar" leva de volta para Treinar, na área certa
      const back = await page.locator('#view a.back').first().getAttribute('href').catch(() => null);
      if (back && back.startsWith('#/practice')) expect(back === '#/practice/' + ar, `voltar de ${h} vai para ${back}, não para a área ${ar}`);
    }
    // Abrir direto numa área rola até ela
    await go(page, '#/practice/vocabulario');
    await page.waitForSelector('#tr-vocabulario');
    await page.waitForTimeout(400);
    // (é a última área: a página pode não ter como rolar até o topo, mas ela tem que estar na tela)
    const [top, vh] = await page.evaluate(() => [document.querySelector('#tr-vocabulario').getBoundingClientRect().top, innerHeight]);
    expect(top >= 0 && top < vh - 200, `a área pedida não ficou à vista: ${top} de ${vh}`);
    expect(await page.locator('.area-tabs .chip.on').count() === 1, 'área pedida sem destaque');
    // Cada número do Progresso abre um detalhe
    await go(page, '#/progress');
    await page.waitForSelector('[data-det="time"]');
    for (const k of ['xp', 'time', 'acc', 'streak', 'lessons', 'bosses', 'speak']) {
      await page.click(`[data-det="${k}"]`);
      await page.waitForSelector('.modal-wrap.in', { timeout: 4000 }).catch(() => { throw new Error('o número "' + k + '" não abriu detalhe'); });
      await noOverflow(page, 'detalhe ' + k);
      await page.keyboard.press('Escape');
      await page.waitForFunction(() => !document.querySelector('.modal-wrap'));
    }
    expect(await page.locator('#view a.skill').count() === 6, 'habilidades não são clicáveis');
    // Frases aprendidas → lista com origem, áudio, filtros e busca
    await page.click('[data-det="phrases"]');
    await page.waitForSelector('.wd-row');
    await noOverflow(page, 'minhas frases');
    const nCards = Object.keys((await state(page)).cards).length;
    expect(await page.locator('.wd-row').count() === nCards, `Minhas frases mostra ${await page.locator('.wd-row').count()} de ${nCards}`);
    expect(await page.locator('.wd-gh').count() >= 1, 'frases sem o lugar onde foram aprendidas');
    const first = (await page.locator('.wd-row b').first().textContent()).trim();
    await page.fill('#wd-q', first.split(' ').slice(0, 2).join(' '));
    expect(await page.locator('.wd-row:visible').count() >= 1, 'busca de frase não achou');
    await page.fill('#wd-q', 'zzzzqq');
    expect(await page.locator('#wd-none:visible').count() === 1, 'busca de frase sem aviso de vazio');
    await page.fill('#wd-q', '');
    await page.click('.wd-f[data-f="weak"]');
    await page.click('.wd-f[data-f="all"]');
    // Tocar numa frase fala a frase (nunca o código interno dela)
    await page.evaluate(() => { window.__spoken = []; const sp = window.speechSynthesis; if (sp) { const o = sp.speak.bind(sp); sp.speak = u => { window.__spoken.push(u.text); o(u); }; } });
    await page.locator('.wd-row').first().click();
    await page.waitForTimeout(700);
    const spoken = await page.evaluate(() => window.__spoken);
    expect(!spoken.some(x => /^[a-z]+:[\w-]+\.[0-9a-f]+$/i.test(String(x).trim())), 'Minhas frases leu o código da frase: ' + spoken.join(' | '));
    await go(page, '#/home');
    await page.waitForSelector('.hero');
  });
  await step(`${label}: prova de nível, metas da semana e lembrete`, async () => {
    await go(page, '#/exam');
    await page.click('[data-go]');
    const firstLv = (await page.locator('.run-top .chip').textContent()).trim();
    expect(firstLv === 'A1' || firstLv === 'A2', `primeira prova começou no ${firstLv} (devia começar no A1/A2)`);
    for (let i = 0; i < 40 && !(await page.locator('.lv-badge').count()); i++) {
      await page.locator('.opts .opt').first().click();
      await page.waitForTimeout(320);
    }
    await page.waitForSelector('.lv-badge');
    const s = await state(page);
    expect(s.exams.length === 1 && /^[ABC][12]$/.test(s.exams[0].level), 'prova não registrada');
    await go(page, '#/progress/provas');
    await page.waitForSelector('#exams .lv-badge');
    await noOverflow(page, 'progresso com provas');
    await page.click('[data-tab="metas"]');
    await page.waitForSelector('#chal .row');
    await noOverflow(page, 'progresso com metas');
    await go(page, '#/settings');
    expect(/BEGIN:VCALENDAR[\s\S]*RRULE:FREQ=DAILY[\s\S]*BEGIN:VALARM/.test(await page.evaluate(async () => (await import('/js/reminder.js')).icsText('07:30'))), 'arquivo de calendário inválido');
    const [ics] = await Promise.all([page.waitForEvent('download'), page.click('[data-act="ics"]')]);
    expect(/\.ics$/.test(ics.suggestedFilename()), 'lembrete não baixou');
    await page.evaluate(() => {
      window.__shown = [];
      const rec = (t, o) => { window.__shown.push(o && o.body); return Promise.resolve(); };
      if (window.ServiceWorkerRegistration) ServiceWorkerRegistration.prototype.showNotification = rec;
      let perm = 'default';
      const N = function (t, o) { rec(t, o); };
      N.requestPermission = async () => (perm = 'granted');
      Object.defineProperty(N, 'permission', { get: () => perm });
      window.Notification = N;
    });
    await go(page, '#/settings');
    if (await page.locator('[data-sw="notify"]').count()) {
      const ios = await page.evaluate(() => /iPhone|iPad/.test(navigator.userAgent) && !matchMedia('(display-mode: standalone)').matches);
      await page.locator('[data-sw="notify"]').click({ force: true });
      if (ios) await page.waitForSelector('text=só funcionam com o app instalado', { timeout: 6000 });
      else {
        await page.waitForSelector('[data-act="testnotify"]', { timeout: 6000 });
        // Ligar os avisos não manda notificação de "tutorial" (a tela já confirma)
        expect((await page.evaluate(() => window.__shown.length)) === 0, 'ligar os avisos mandou uma notificação desnecessária');
        await page.click('[data-act="testnotify"]');
        await page.waitForTimeout(600);
        expect((await page.evaluate(() => window.__shown.length)) === 1, 'botão de aviso de teste não funcionou');
      }
    }
    await go(page, '#/friends');
    await page.waitForSelector('text=Entre na sua conta');
    await go(page, '#/home');
    await page.waitForSelector('.hero');
  });
  await step(`${label}: sem internet (offline)`, async () => {
    if (browserType !== chromium) return;
    await page.reload(); await page.waitForSelector('.hero');
    await page.waitForTimeout(1500);
    await ctx.setOffline(true);
    await page.reload();
    await page.waitForSelector('.hero');
    await go(page, '#/read/r-a1-02');
    await page.waitForSelector('.reader');
    await go(page, '#/practice');
    await ctx.setOffline(false);
  });
  await step(`${label}: muitos dias sem abrir`, async () => {
    await go(page, '#/home');
    await page.evaluate(() => { const s = window.__fluente.app.s; for (const id in s.cards) { s.cards[id][0] -= 40; s.cards[id][5] -= 40; } s.streak.lastDay -= 40; s.stats.lastSeen -= 40; s.active = null; window.__fluente.app.store.save(s); });
    await page.reload(); await page.waitForSelector('.hero');
    expect((await page.locator('#hstats .stat.fire').textContent()).trim() === '0', 'ofensiva deveria zerar');
    await page.click('.hero .btn[data-act]');
    await page.waitForSelector('.run');
    await playRun(page);
    await page.click('[data-home]');
    await page.waitForSelector('.hero');
    expect((await state(page)).stats.comeback, 'conquista de retorno não marcada');
  });
  await step(`${label}: estado corrompido não trava o app`, async () => {
    // Corrompe o armazenamento numa página do mesmo site sem o app rodando.
    await page.waitForLoadState('networkidle');
    await page.goto(BASE + 'manifest.webmanifest');
    await page.evaluate(() => localStorage.setItem('fluente2027.state', '{quebrado'));
    await page.goto(BASE);
    await page.waitForSelector('.hero');
    await page.waitForSelector('.toast');
    await page.waitForLoadState('networkidle');
    await page.goto(BASE + 'manifest.webmanifest');
    await page.evaluate(() => { localStorage.setItem('fluente2027.state', 'x'); localStorage.setItem('fluente2027.bak', 'y'); });
    await page.goto(BASE);
    await page.waitForSelector('.onb');
  });
  await finishSuite();
  async function finishSuite() {
    await step(`${label}: nenhum erro no console`, async () => { expect(!errs.length, errs.slice(0, 5).join(' || ')); });
    await browser.close();
  }
}

async function micDenied() {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  await ctx.addInitScript(FAKE_SR + ';window.__fakeSR={mode:"denied"};');
  const page = await ctx.newPage();
  page.setDefaultTimeout(10000);
  diagPage = page;
  const errs = watch(page, 'mic-negado');
  await step('microfone negado: alternativa funciona', async () => {
    await onboard(page);
    await page.waitForSelector('.hero');
    await page.evaluate(() => { const s = window.__fluente.app.s; s.cards['a1m01l1.' + 'x'] = [0, 1, 5, 1, 0, 0]; });
    await go(page, '#/practice/pronuncia');
    await page.click('[data-act="speak"]');
    await page.waitForSelector('.run');
    for (let k = 0; k < 6; k++) {
      const cont = page.locator('#rbody [data-k="cont"]');
      if (await cont.count()) { await cont.click(); break; }
      await page.locator('#rbody [data-k="mic"]').click();
      await page.waitForTimeout(1200);
    }
    await page.waitForSelector('#rbody .opt, #rbody .bank, #rbody textarea');
    expect(!errs.length, errs.join(' || '));
  });
  await browser.close();
}

// Jogos: cada um dos 10 jogos do começo ao fim, na fase 1 e na última, mais o desafio do dia.
async function gamesTest() {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  await ctx.addInitScript(FAKE_SR);
  const page = await ctx.newPage();
  page.setDefaultTimeout(15000);
  diagPage = page;
  const errs = watch(page, 'jogos');
  const ids = ['rain', 'flash', 'pairs', 'gap', 'build', 'dictation', 'errors', 'ear', 'spell', 'speak', 'survival'];
  await step('jogos: preparar', async () => { await onboard(page); await page.waitForSelector('.hero'); });
  for (const id of ids) {
    await step(`jogos: ${id} fase 1 até o fim`, async () => {
      await playGame(page, id, 1);
      const txt = await page.locator('.gm-end').innerText();
      expect(/XP/.test(txt), 'resultado sem XP: ' + txt.slice(0, 80));
      await noOverflow(page, `jogo ${id}`);
      if (['rain', 'pairs', 'gap', 'build'].includes(id)) await page.screenshot({ path: path.join(OUT, `jogo-${id}-fim.png`) });
    });
  }
  await step('jogos: estrela libera a próxima fase e não dá para pular fases', async () => {
    await page.evaluate(() => { const s = window.__fluente.app.s; s.stats.gameStars = { 'build:1': 2 }; });
    await go(page, '#/games/build');
    await page.waitForSelector('.lm-grid');
    expect(await page.locator('.lm-n.lock').count() === 10, 'deveria ter 10 fases bloqueadas');
    await go(page, '#/game/build/9');
    await page.waitForSelector('.gm-sub');
    expect(/Fase 2\b/.test(await page.locator('.gm-sub').innerText()), 'pulou para uma fase bloqueada');
  });
  await step('jogos: última fase (mais difícil) funciona', async () => {
    await page.evaluate(() => { const s = window.__fluente.app.s; const g = {}; for (const id of ['rain', 'build', 'gap', 'pairs', 'spell']) for (let n = 1; n <= 11; n++) g[`${id}:${n}`] = 1; s.stats.gameStars = g; });
    for (const id of ['rain', 'build', 'gap', 'pairs', 'spell']) {
      await go(page, `#/game/${id}/12`);
      await page.waitForSelector('[data-go]');
      expect(/Fase 12\b/.test(await page.locator('.gm-sub').innerText()), `${id}: não abriu a fase 12`);
      await playGame(page, id, 12);
    }
  });
  await step('jogos: desafio do dia dá o bônus uma vez', async () => {
    await page.evaluate(() => { const s = window.__fluente.app.s; s.stats.gameDays = {}; });
    await go(page, '#/games');
    await page.waitForSelector('.gh-daily');
    const xp0 = (await state(page)).xp.total;
    const dg = await page.evaluate(async () => { const m = await import('./js/games/list.js'); return m.daily(window.__fluente.app.s, window.__fluente.app.today).g.id; });
    await playGame(page, dg, 0, 150000, '#/game/daily');
    const s = await state(page);
    const got = Object.keys(s.stats.gameDays).length;
    const txt = await page.locator('.gm-end').innerText();
    if (got) expect(/desafio do dia/.test(txt) && s.xp.total - xp0 >= 30, 'o bônus do desafio do dia não veio');
    await go(page, '#/games');
    await page.waitForSelector('.gh-daily');
    if (got) expect(await page.locator('.gh-daily.done').count() === 1, 'o desafio feito não aparece como feito');
    await page.screenshot({ path: path.join(OUT, 'jogos-lista.png') });
    expect(!errs.length, errs.join(' || '));
  });
  await browser.close();
}

// Atualização do app: no meio de uma lição só aparece o botão Atualizar; ao abrir o app de novo,
// a versão nova que ficou esperando entra sozinha (antes ficava presa até fechar o app de vez).
async function updateTest() {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const page = await ctx.newPage();
  page.setDefaultTimeout(15000);
  diagPage = page;
  const errs = watch(page, 'atualizacao');
  const cores = () => page.evaluate(async () => (await caches.keys()).filter(k => k.startsWith('fluente-core-')));
  const swInfo = () => page.evaluate(async () => { const r = await navigator.serviceWorker.getRegistration(); return { ctl: !!navigator.serviceWorker.controller, waiting: !!(r && r.waiting), installing: !!(r && r.installing) }; });
  const until = async (fn, what, ms = 15000) => { const t = Date.now(); for (;;) { try { if (await fn()) return; } catch { /* página recarregando */ } if (Date.now() - t > ms) { let st = ''; try { st = JSON.stringify({ sw: await swInfo(), cores: await cores(), full: await page.evaluate(() => document.body.className) }); } catch { /* ok */ } throw new Error('esperou demais: ' + what + ' ' + st); } await page.waitForTimeout(250); } };
  await step('versão nova do app: botão na lição e troca sozinha ao abrir de novo', async () => {
    SW_BUMP = '';
    await onboard(page);
    await page.waitForSelector('.hero');
    await until(async () => (await swInfo()).ctl && (await cores()).length === 1, 'service worker instalar');
    await go(page, '#/practice/pronuncia');
    await page.click('[data-act="speak"]');
    await page.waitForSelector('.run');
    expect(await page.evaluate(() => document.body.classList.contains('full')), 'a lição não está em tela cheia');
    SW_BUMP = 'upd' + Date.now().toString(36);
    await page.evaluate(async () => { const r = await navigator.serviceWorker.getRegistration(); await r.update(); });
    await until(async () => (await swInfo()).waiting, 'versão nova ficar esperando');
    await page.getByText('Nova versão do app disponível').waitFor();
    await page.waitForTimeout(1000);
    expect(await page.locator('.run').count() === 1, 'a lição foi interrompida pela atualização');
    expect((await cores()).length === 2, 'a versão nova entrou no meio da lição');
    // Fecha e abre o app de novo: a versão que estava esperando entra sem pedir nada.
    await page.goto(BASE);
    await until(async () => { const i = await swInfo(), c = await cores(); return i.ctl && !i.waiting && c.length === 1; }, 'versão nova entrar sozinha', 30000);
    await page.waitForSelector('.hero');
    const after = await cores();
    expect(after[0] === 'fluente-core-' + SW_BUMP, 'a versão nova não entrou: ' + after.join(','));
    expect(!errs.length, errs.join(' || '));
  });
  SW_BUMP = '';
  await browser.close();
}

// Reconhecimento no aparelho: o navegador "ouve" um áudio real (voz do Windows) e o Whisper transcreve.
async function whisperTest() {
  const wav = path.join(DEV, 'test-speech.wav');
  if (!fs.existsSync(wav)) { results.push('skip whisper: áudio de teste ausente'); return; }
  const browser = await chromium.launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', `--use-file-for-fake-audio-capture=${wav}`] });
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  await ctx.addInitScript(FAKE_SR + ';window.__fakeSR={mode:"network"};');
  await ctx.grantPermissions(['microphone'], { origin: BASE.slice(0, -1) });
  const page = await ctx.newPage();
  page.setDefaultTimeout(15000);
  diagPage = page;
  const errs = watch(page, 'whisper');
  await step('reconhecimento no aparelho (Whisper) entende a fala', async () => {
    await onboard(page);
    await page.waitForSelector('.hero');
    await go(page, '#/practice/pronuncia');
    await page.click('[data-act="speak"]');
    await page.waitForSelector('.run');
    const mic = page.locator('#rbody [data-k="mic"]');
    await mic.click();
    await page.waitForFunction(() => /aparelho/.test(document.querySelector('#rbody [data-k="status"]').textContent));
    await mic.click();
    // O áudio de teste repete a frase sem parar: grava tempo suficiente para pegar uma frase inteira.
    await page.waitForTimeout(6500);
    await mic.click();
    // Áudio: "Hello! I am from Brazil." (voz sintética). O nome do país varia na voz do Windows
    // ("Ifran Brazil", "Ifrangbrasio"), então confere o começo da frase, que sai sempre igual.
    await page.waitForFunction(() => /Você disse/.test(document.querySelector('#rbody').innerText) || !!document.querySelector('#rnext'), null, { timeout: 180000 });
    const txt = await page.locator('#rbody').innerText();
    expect(/hello\W+i am\b/i.test(txt), 'o Whisper não reconheceu "Hello, I am": ' + txt.replace(/\s+/g, ' ').slice(0, 160));
    expect(!errs.length, errs.join(' || '));
  });
  await browser.close();
}

// Voz pela IA: o microfone falso toca uma fala real; o app grava em WAV, manda para a IA e mostra
// exatamente o que ela transcreveu. Fala em português é recusada com aviso.
async function aiSpeechTest() {
  const wav = path.join(DEV, 'test-speech.wav');
  if (!fs.existsSync(wav)) { results.push('skip voz-ia: áudio de teste ausente'); return; }
  const browser = await chromium.launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', `--use-file-for-fake-audio-capture=${wav}`] });
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, serviceWorkers: 'block' });
  await ctx.grantPermissions(['microphone'], { origin: BASE.slice(0, -1) });
  // O reconhecimento do navegador não pode ser usado quando a IA está disponível.
  await ctx.addInitScript(FAKE_SR + ';window.__fakeSR={mode:"network"};');
  await ctx.addInitScript(() => { localStorage.setItem('fluente2027.auth', JSON.stringify({ uid: 'u1', email: 'voz@teste.com', idToken: 'tok-u1', refreshToken: 'r', exp: Date.now() + 3600e3 })); });
  await ctx.route('**/js/config.js', r => r.fulfill({ contentType: 'text/javascript', body: "export const FIREBASE = { apiKey: 'k', projectId: 'p', appId: 'app1' }; export const APP_CHECK = { provider: 'v3', siteKey: 'sk' };" }));
  await ctx.route(/google\.com\/recaptcha\/api\.js/, r => r.fulfill({ contentType: 'text/javascript', body: "window.grecaptcha = { ready: cb => cb(), execute: async () => 'rc-token' };" }));
  const calls = [], reply = { v: null };
  await ctx.route(/googleapis\.com/, async route => {
    const req = route.request(), u = new URL(req.url());
    const json = (status, body) => route.fulfill({ status, contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*', 'Access-Control-Allow-Methods': '*' }, body: JSON.stringify(body) });
    if (req.method() === 'OPTIONS') return json(200, {});
    if (u.pathname.endsWith(':exchangeRecaptchaV3Token')) return json(200, { token: 'ac-1', ttl: '3600s' });
    if (u.pathname.endsWith(':generateContent')) {
      const body = JSON.parse(req.postData() || '{}');
      const part = ((body.contents || []).slice(-1)[0] || { parts: [] }).parts.find(p => p.inlineData);
      const bytes = part ? Buffer.from(part.inlineData.data, 'base64') : Buffer.alloc(0);
      calls.push({ mime: part && part.inlineData.mimeType, riff: bytes.subarray(0, 4).toString(), rate: bytes.length > 28 ? bytes.readUInt32LE(24) : 0, bytes: bytes.length, sys: ((body.systemInstruction || {}).parts || [{}])[0].text || '', temp: (body.generationConfig || {}).temperature });
      return json(200, { candidates: [{ content: { role: 'model', parts: [{ text: JSON.stringify(reply.v) }] }, finishReason: 'STOP' }] });
    }
    if (u.pathname.endsWith('documents:runQuery')) return json(200, [{ readTime: '2026-12-10T10:00:00Z' }]);
    if (u.pathname.endsWith('documents:batchGet')) return json(200, []);
    if (req.method() === 'GET') return json(200, { fields: {}, updateTime: '2026-12-10T10:00:00Z' });
    return json(200, { updateTime: '2026-12-10T10:00:01Z' });
  });
  const page = await ctx.newPage();
  page.setDefaultTimeout(15000);
  diagPage = page;
  const errs = watch(page, 'voz-ia');
  await step('voz pela IA: mostra exatamente o que foi dito e recusa português', async () => {
    await page.goto(BASE);
    await onboard(page);
    await page.waitForSelector('.hero');
    await go(page, '#/practice/pronuncia');
    await page.click('[data-act="speak"]');
    await page.waitForSelector('.run');
    const mic = page.locator('#rbody [data-k="mic"]');
    const listening = () => page.evaluate(() => /Ouvindo/.test(document.querySelector('#rbody [data-k="status"]').textContent));
    reply.v = { english: true, text: 'i goed to brazil last year' };
    await mic.click();
    await page.waitForSelector('#rbody .mic.on.lvl');
    await page.waitForTimeout(2500);
    if (await listening()) await mic.click();
    await page.waitForSelector('#rbody .heard');
    const heard = await page.locator('#rbody .heard').innerText();
    expect(/i goed to brazil last year/.test(heard), 'não mostrou exatamente o que a IA ouviu: ' + heard);
    const c = calls[0] || {};
    expect(calls.length >= 1 && c.mime === 'audio/wav' && c.riff === 'RIFF' && c.rate === 16000 && c.bytes > 30000 && c.temp === 0 && /word for word/i.test(c.sys), 'áudio enviado à IA está errado: ' + JSON.stringify({ ...c, sys: c.sys.slice(0, 40) }));
    // Fala em português: avisa e não dá nota.
    if (await mic.isEnabled()) {
      reply.v = { english: false, text: '' };
      await mic.click();
      await page.waitForSelector('#rbody .mic.on.lvl');
      await page.waitForTimeout(1500);
      if (await listening()) await mic.click();
      await page.waitForFunction(() => /Não reconheci inglês/.test(document.querySelector('#rbody [data-k="status"]').textContent));
    }
    expect(!errs.length, errs.join(' || '));
  });
  await browser.close();
}

async function placementTest() {
  const browser = await chromium.launch();
  const page = await (await browser.newContext({ viewport: { width: 1280, height: 800 } })).newPage();
  page.setDefaultTimeout(10000);
  diagPage = page;
  const errs = watch(page, 'nivelamento');
  await step('teste de nivelamento até o C2', async () => {
    await onboard(page, true);
    await page.click('[data-go]');
    for (let k = 0; k < 18; k++) {
      if (await page.locator('[data-home]').count()) break;
      const raw = (await page.locator('.ex-q').textContent()).trim();
      const lv = (await page.locator('.run-top .chip').textContent()).trim();
      const audio = await page.locator('.listen-hero [data-say]').count() ? await page.locator('.listen-hero [data-say]').getAttribute('data-say') : null;
      const norm = x => x.replace(/\s+/g, ' ').trim();
      const q = raw;
      const item = placement[lv].find(x => (audio ? x.audio === audio : !x.audio) && (norm(x.p) === norm(raw) || norm(x.p.replace('___', '?')) === norm(raw)));
      expect(item, 'pergunta não encontrada: ' + q);
      const right = item.o[item.a];
      await page.locator('.opt', { hasText: right }).filter({ hasText: new RegExp('^\\d?' + right.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '$') }).first().click();
      await page.waitForTimeout(80);
    }
    await page.waitForSelector('[data-home]');
    expect((await page.locator('.level-badge').textContent()).trim() === 'C2', 'deveria classificar como C2');
    await page.click('[data-home]');
    await go(page, '#/path');
    expect(await page.locator('text=liberado pelo teste').count() > 0, 'módulos não foram liberados');
    expect(!errs.length, errs.join(' || '));
  });
  await step('refazer o nivelamento e ir mal não tranca o que já foi liberado', async () => {
    await go(page, '#/placement');
    expect((await page.locator('[data-skip]').textContent()).includes('Agora não'), 'quem já fez o teste não deveria ver "começar do zero"');
    await page.click('[data-go]');
    for (let k = 0; k < 18 && !(await page.locator('[data-home]').count()); k++) { await page.click('[data-o="-1"]'); await page.waitForTimeout(60); }
    await page.waitForSelector('[data-home]');
    expect(/continua liberado/.test(await page.locator('.onb').textContent()), 'deveria avisar que o conteúdo continua liberado');
    expect(await page.evaluate(() => window.__fluente.app.s.profile.placed) === 'C2', 'o nível liberado caiu depois de refazer o teste');
    await page.click('[data-home]');
    await go(page, '#/placement');
    await page.click('[data-skip]');
    expect(await page.evaluate(() => window.__fluente.app.s.profile.placed) === 'C2', '"Agora não" apagou o nível liberado');
    expect(!errs.length, errs.join(' || '));
  });
  await browser.close();
}

// Conta na nuvem com um Firebase simulado (cadastro, senha errada, esqueci a senha, sincronizar, sair).
async function cloudTest() {
  const browser = await chromium.launch();
  const users = {}, docs = {}, times = {}, resets = [];
  let n = 0, tick = 0, failPush = false;
  const fake = async route => {
    const req = route.request(), u = new URL(req.url());
    const json = (status, body) => route.fulfill({ status, contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*', 'Access-Control-Allow-Methods': '*' }, body: JSON.stringify(body) });
    if (req.method() === 'OPTIONS') return json(200, {});
    const body = req.postData() ? (() => { try { return JSON.parse(req.postData()); } catch { return {}; } })() : {};
    const ok = us => json(200, { localId: us.uid, email: us.email, idToken: 'tok-' + us.uid, refreshToken: 'ref-' + us.uid, expiresIn: '3600' });
    if (u.pathname.endsWith('accounts:signUp')) {
      if (users[body.email]) return json(400, { error: { message: 'EMAIL_EXISTS' } });
      users[body.email] = { uid: 'u' + (++n), email: body.email, pw: body.password };
      return ok(users[body.email]);
    }
    if (u.pathname.endsWith('accounts:signInWithPassword')) {
      const us = users[body.email];
      if (!us) return json(400, { error: { message: 'EMAIL_NOT_FOUND' } });
      if (us.pw !== body.password) return json(400, { error: { message: 'INVALID_PASSWORD' } });
      return ok(us);
    }
    if (u.pathname.endsWith('accounts:delete')) {
      const us = Object.values(users).find(x => 'tok-' + x.uid === body.idToken);
      if (!us) return json(400, { error: { message: 'INVALID_ID_TOKEN' } });
      delete users[us.email]; deleted.push(us.uid); return json(200, {});
    }
    if (u.pathname.endsWith('accounts:sendOobCode')) {
      if (!users[body.email]) return json(400, { error: { message: 'EMAIL_NOT_FOUND' } });
      resets.push(body); return json(200, { email: body.email });
    }
    // Painel do administrador: listar alunos (só admin), saber se é admin, aviso para todos.
    const who = (req.headers().authorization || '').replace('Bearer tok-', '');
    if (/documents\/users$/.test(u.pathname)) {
      if (!admins.has(who)) return json(403, { error: { status: 'PERMISSION_DENIED' } });
      return json(200, { documents: Object.keys(docs).map(id => ({ name: 'projects/p/databases/(default)/documents/users/' + id, fields: docs[id], createTime: '2026-12-01T10:00:00Z', updateTime: times[id] })) });
    }
    if (/documents\/push$/.test(u.pathname)) {
      if (!admins.has(who)) return json(403, { error: { status: 'PERMISSION_DENIED' } });
      return json(200, { documents: [{ name: 'projects/p/databases/(default)/documents/push/u1', fields: { rem: { booleanValue: true }, fr: { booleanValue: true } } }] });
    }
    const am = u.pathname.match(/documents\/admins\/(\w+)$/);
    if (am) return am[1] === who && admins.has(who) ? json(200, { name: 'admins/' + who, fields: { on: { booleanValue: true } } }) : json(am[1] === who ? 404 : 403, { error: { status: 'NOT_FOUND' } });
    if (/documents\/config\/notice$/.test(u.pathname)) {
      if (req.method() === 'GET') return notice.v ? json(200, { fields: notice.v }) : json(404, { error: { status: 'NOT_FOUND' } });
      if (!admins.has(who)) return json(403, { error: { status: 'PERMISSION_DENIED' } });
      if (req.method() === 'DELETE') { notice.v = null; return json(200, {}); }
      notice.v = body.fields; return json(200, { fields: body.fields });
    }
    const m = u.pathname.match(/documents\/users\/(\w+)$/);
    if (m) {
      if (req.headers().authorization !== 'Bearer tok-' + m[1]) return json(403, { error: { status: 'PERMISSION_DENIED' } });
      if (req.method() === 'PATCH') {
        if (failPush) return json(503, { error: { code: 503, status: 'UNAVAILABLE', message: 'offline' } });
        // Pré-condições como no Firestore: só grava se a nuvem ainda estiver na versão que o aparelho leu.
        const ut = u.searchParams.get('currentDocument.updateTime'), ex = u.searchParams.get('currentDocument.exists');
        if (ex === 'false' && docs[m[1]]) return json(409, { error: { code: 409, status: 'ALREADY_EXISTS', message: 'Document already exists' } });
        if (ut && ut !== times[m[1]]) return json(400, { error: { code: 400, status: 'FAILED_PRECONDITION', message: 'the stored version does not match the required base version' } });
        docs[m[1]] = body.fields; times[m[1]] = '2026-12-10T10:00:00.' + String(++tick).padStart(6, '0') + 'Z';
        return json(200, { fields: body.fields, updateTime: times[m[1]] });
      }
      if (req.method() === 'DELETE') { delete docs[m[1]]; delete times[m[1]]; return json(200, {}); }
      return docs[m[1]] ? json(200, { fields: docs[m[1]], updateTime: times[m[1]] }) : json(404, { error: { status: 'NOT_FOUND' } });
    }
    // Perfis públicos e códigos de amigo
    const auth = req.headers().authorization || '';
    if (u.pathname.endsWith('documents:batchGet') && denyNew.on && (body.documents || []).some(n => NEWCOLS.some(c => n.includes('/documents/' + c + '/')))) return json(403, { error: { status: 'PERMISSION_DENIED' } });
    if (u.pathname.endsWith('documents:batchGet')) {
      const me = auth.replace('Bearer tok-', ''), get = k => k === 'config/notice' ? notice.v : k.startsWith('admins/') ? (k === 'admins/' + me && admins.has(me) ? { on: { booleanValue: true } } : null) : pub[k];
      return json(200, (body.documents || []).map(name => { const k = name.split('/documents/')[1], v = get(k); return v ? { found: { name, fields: v } } : { missing: name }; }));
    }
    // Consultas: convites recebidos ou enviados (só os meus) e busca de pessoas pelo nome (no máximo 20).
    if (u.pathname.endsWith('documents:runQuery')) {
      const me = auth.replace('Bearer tok-', ''), q = body.structuredQuery || {}, col = q.from && q.from[0] && q.from[0].collectionId, f = (q.where && q.where.fieldFilter) || {};
      const fp = f.field && f.field.fieldPath, val = f.value && f.value.stringValue;
      const mineOnly = { invites: ['to', 'from'], duels: ['a', 'b'], alerts: ['to'] }[col];
      if (denyNew.on && NEWCOLS.includes(col)) return json(403, { error: { status: 'PERMISSION_DENIED' } });
      if (!auth.startsWith('Bearer tok-') || (mineOnly && (!mineOnly.includes(fp) || val !== me || f.op !== 'EQUAL')) || (col === 'people' && !(q.limit <= 20)) || (col === 'league' && !(q.limit <= 30)) || !['invites', 'people', 'duels', 'alerts', 'league'].includes(col)) return json(403, { error: { status: 'PERMISSION_DENIED' } });
      const hit = Object.entries(pub).filter(([k, v]) => k.startsWith(col + '/') && (f.op === 'EQUAL' ? (v[fp] || {}).stringValue === val : (((v[fp] || {}).arrayValue || {}).values || []).some(x => x.stringValue === val))).slice(0, q.limit || 50);
      queries.push(mineOnly ? `${col}:${fp}` : col);
      return json(200, hit.length ? hit.map(([k, v]) => ({ document: { name: 'projects/p/databases/(default)/documents/' + k, fields: v }, readTime: '2026-12-10T10:00:00Z' })) : [{ readTime: '2026-12-10T10:00:00Z' }]);
    }
    const pm = u.pathname.match(/documents\/((profiles|codes|people|invites|duels|alerts|league)\/[\w-]+)$/);
    if (pm) {
      if (!auth.startsWith('Bearer tok-')) return json(403, { error: { status: 'PERMISSION_DENIED' } });
      const k = pm[1], me = auth.slice(11), deny = () => json(403, { error: { status: 'PERMISSION_DENIED' } });
      if (denyNew.on && NEWCOLS.includes(k.split('/')[0])) return deny();
      if (req.method() === 'PATCH') {
        if (u.searchParams.get('currentDocument.exists') === 'false' && pub[k]) return json(409, { error: { status: 'ALREADY_EXISTS' } });
        if ((k.startsWith('profiles/') || k.startsWith('people/')) && k.split('/')[1] !== me) return deny();
        if (k.startsWith('invites/')) {
          // Mesmas regras do Firestore: quem envia é o dono, o id é <para>_<de> e "code" exige o código verdadeiro.
          const v = Object.fromEntries(Object.entries(body.fields || {}).map(([a, b]) => [a, b.stringValue ?? b.integerValue]));
          if (v.from !== me || k !== `invites/${v.to}_${me}` || v.to === me || !['req', 'ok', 'rm', 'code'].includes(v.kind)) return deny();
          if (v.kind === 'code' && !((pub['codes/' + v.code] || {}).uid && pub['codes/' + v.code].uid.stringValue === v.to)) return deny();
        }
        const S = x => x && (x.stringValue ?? x.integerValue);
        if (k.startsWith('league/')) return deny();
        if (k.startsWith('alerts/')) { const v = body.fields || {}; if (S(v.from) !== me || k !== `alerts/${S(v.to)}_${me}_${S(v.kind)}`) return deny(); }
        if (k.startsWith('duels/')) {
          const v = body.fields || {}, old = pub[k];
          if (!old) { if (S(v.a) !== me || !k.startsWith(`duels/${me}_${S(v.b)}_`) || S(v.sb) !== '-1') return deny(); }
          else if (S(old.b) !== me || S(old.sb) !== '-1' || u.searchParams.getAll('updateMask.fieldPaths').some(x => !['sb', 'cb', 'bt'].includes(x))) return deny();
        }
        // updateMask: altera só os campos citados (como o Firestore).
        const mask = u.searchParams.getAll('updateMask.fieldPaths');
        pub[k] = mask.length ? { ...(pub[k] || {}), ...body.fields } : body.fields;
        for (const x of mask) if (!(body.fields || {})[x]) delete pub[k][x];
        return json(200, { fields: pub[k] });
      }
      if (req.method() === 'DELETE') {
        if (k.startsWith('invites/') || k.startsWith('alerts/')) { const v = pub[k]; if (!v || (v.to.stringValue !== me && v.from.stringValue !== me)) return deny(); }
        if (k.startsWith('duels/')) { const v = pub[k]; if (!v || (v.a.stringValue !== me && v.b.stringValue !== me)) return deny(); }
        delete pub[k]; return json(200, {});
      }
      return pub[k] ? json(200, { name: k, fields: pub[k] }) : json(404, { error: { status: 'NOT_FOUND' } });
    }
    // IA (Gemini pelo Firebase AI Logic)
    if (u.hostname.startsWith('content-firebaseappcheck') && u.pathname.endsWith('/apps/app1:exchangeRecaptchaV3Token')) {
      if (body.recaptchaV3Token !== 'rc-token') return json(400, { error: { status: 'INVALID_ARGUMENT' } });
      return json(200, { token: 'ac-1', ttl: '3600s' });
    }
    if (u.hostname.startsWith('firebasevertexai') && u.pathname.endsWith(':generateContent')) {
      if (req.headers()['x-firebase-appcheck'] !== 'ac-1') return json(401, { error: { code: 401, status: 'UNAUTHENTICATED', message: 'Firebase App Check token is invalid.' } });
      aiCalls.push(body);
      if (aiFail.n > 0) { aiFail.n--; return json(503, { error: { status: 'UNAVAILABLE' } }); }
      const props = (body.generationConfig && body.generationConfig.responseSchema && body.generationConfig.responseSchema.properties) || {};
      const last = ((body.contents || []).slice(-1)[0] || { parts: [{ text: '' }] }).parts[0].text;
      let out;
      if (props.reply) out = /I has/.test(last) ? { reply: 'Nice! What is your dog called?', reply_pt: 'Legal! Como se chama seu cachorro?', has_mistake: true, wrong: last, right: 'I have a dog.', why_pt: 'Com "I" usamos "have".', hint: 'My dog is called Max.', hint_pt: 'Meu cachorro se chama Max.' } : { reply: 'Hi! How was your day?', reply_pt: 'Oi! Como foi seu dia?', has_mistake: false, wrong: '', right: '', why_pt: '', hint: 'It was great, thanks!', hint_pt: 'Foi ótimo, obrigado!' };
      else if (props.paragraphs && /HARDTEXT/.test(last) && !/previous attempt/.test(last)) out = { title: 'The Gastronomic Palimpsest', title_pt: 'O palimpsesto', paragraphs: ['Welcome back, gastronomes and curious minds. Today, we are dissecting something far more profound than mere sustenance.', 'Food is not merely fuel; it is a gastronomic palimpsest, a layered archive of human history, migration, and identity.'], questions: [{ q: 'What is food?', options: ['A layered archive of human history and identity', 'Fuel', 'Water', 'Nothing'], answer: 0 }, { q: 'Who is welcomed?', options: ['Gastronomes and other very curious minds', 'Kids', 'Cats', 'Dogs'], answer: 0 }], vocab: [{ en: 'food', pt: 'comida' }] };
      else if (props.paragraphs && /HARDTEXT/.test(last)) out = { title: 'Food and Memory', title_pt: 'Comida e memória', paragraphs: ['I love food from many countries. My grandmother made bread every Sunday.', 'The kitchen smelled very good. We ate the bread with butter and coffee.'], questions: [{ q: 'Who made bread?', options: ['The grandmother', 'The mother', 'The father', 'A friend'], answer: 0 }], vocab: [{ en: 'bread', pt: 'pão' }] };      else if (props.paragraphs) out = { title: 'A Day at the Beach', title_pt: 'Um dia na praia', paragraphs: ['We went to the beach on Sunday.', 'The water was warm and blue.'], questions: [{ q: 'When did they go?', options: ['On Sunday', 'On Monday', 'On Friday', 'Never'], answer: 0 }, { q: 'How was the water?', options: ['Warm', 'Cold', 'Dirty', 'Green'], answer: 0 }], vocab: [{ en: 'beach', pt: 'praia' }] };
      else out = { corrected: 'I have a dog.', notes_pt: ['Use "have" com "I".'] };
      return json(200, { candidates: [{ content: { role: 'model', parts: [{ text: JSON.stringify(out) }] }, finishReason: 'STOP' }] });
    }
    if (/documents\/(push|config)\//.test(u.pathname)) return req.method() === 'GET' ? json(404, { error: { status: 'NOT_FOUND' } }) : json(200, {});
    return json(404, {});
  };
  const pub = {}, aiCalls = [], deleted = [], aiFail = { n: 0 }, admins = new Set(), notice = { v: null }, queries = [];
  // denyNew.on: simula o servidor antes de publicar as regras de desafios, avisos e ligas.
  const denyNew = { on: false }, NEWCOLS = ['duels', 'alerts', 'league'];
  const open = async () => {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, serviceWorkers: 'block' });
    await ctx.route('**/js/config.js', r => r.fulfill({ contentType: 'text/javascript', body: "export const FIREBASE = { apiKey: 'k', projectId: 'p', appId: 'app1' }; export const APP_CHECK = { provider: 'v3', siteKey: 'sk' };" }));
    // reCAPTCHA falso: devolve sempre o mesmo token (o App Check de verdade troca esse token no Firebase).
    await ctx.route(/google\.com\/recaptcha\/api\.js/, r => r.fulfill({ contentType: 'text/javascript', body: "window.grecaptcha = { ready: cb => cb(), execute: async (k, o) => k === 'sk' && o.action ? 'rc-token' : 'bad' };" }));
    await ctx.route(/googleapis\.com/, fake);
    const page = await ctx.newPage();
    page.setDefaultTimeout(10000);
    diagPage = page;
    return page;
  };
  const a = await open(), errsA = watch(a, 'conta-A');
  await step('conta: login aparece, senha errada avisa, cadastro e nivelamento', async () => {
    await a.goto(BASE);
    await a.waitForSelector('#em');
    await a.click('form [type=submit]');
    expect(/e-mail válido/.test(await a.locator('.bad-text').textContent()), 'e-mail vazio deveria avisar');
    await a.fill('#em', 'ana@teste.com'); await a.click('form [type=submit]');
    expect(/sua senha/.test(await a.locator('.bad-text').textContent()), 'senha vazia deveria avisar');
    await a.fill('#pw', 'qualquer1'); await a.click('form [type=submit]');
    await a.waitForSelector('text=Não existe cadastro');
    expect((await a.locator('form [type=submit]').textContent()).trim() === 'Criar conta', 'deveria ir para Criar conta');
    expect(await a.inputValue('#em') === 'ana@teste.com', 'e-mail deveria continuar preenchido');
    expect(!Object.keys(users).length, 'não pode criar conta pela opção Entrar');
    errsA.length = 0; // os 400 de login recusado são esperados
    await a.fill('#pw', '123'); await a.click('form [type=submit]');
    expect(/6 caracteres/.test(await a.locator('.bad-text').textContent()), 'senha curta deveria avisar');
    await a.fill('#pw', 'segredo1'); await a.click('form [type=submit]');
    await a.waitForSelector('.onb [data-next]');
    await a.click('[data-next]'); await a.fill('#nm', 'Ana'); await a.click('[data-next]');
    await a.click('[data-goal="10"]'); await a.click('[data-next]'); await a.click('[data-next]'); await a.click('[data-lv="zero"]');
    await a.waitForSelector('.hero');
    expect(docs.u1 && docs.u1.data, 'conta nova deveria receber o progresso');
  });
  await step('conta: salvar agora envia o progresso', async () => {
    await a.evaluate(() => { window.__fluente.app.s.xp.total = 777; });
    await go(a, '#/settings');
    await a.click('[data-act="syncnow"]');
    await a.waitForFunction(() => /salvo na nuvem/.test(document.getElementById('syncst').textContent));
    expect(JSON.parse(docs.u1.data.stringValue).xp.total === 777, 'XP não chegou na nuvem');
    expect(!errsA.length, errsA.join(' || '));
  });
  await step('conta: conversa com IA, correção e texto sob medida', async () => {
    await go(a, '#/practice/conversa');
    await a.click('a[href="#/ai/talk"]');
    await a.setViewportSize({ width: 390, height: 844 });
    await a.waitForSelector('[data-sc="travel"]');
    await a.screenshot({ path: path.join(OUT, 'ai-setup.png'), fullPage: true });
    await a.click('[data-sc="travel"]');
    await a.click('[data-start]');
    await a.waitForSelector('.chat-b.ai:not(.typing)');
    expect(/Viagem/.test(await a.locator('.chat-head').textContent()), 'cabeçalho da conversa sem o tema');
    await a.click('[data-hint]');
    await a.waitForSelector('.chat-hint');
    await a.fill('#msg', 'I has a dog');
    await a.click('[data-send]');
    await a.waitForSelector('.chat-fix');
    expect(/I have a dog/.test(await a.locator('.chat-fix').textContent()), 'correção não apareceu');
    await a.click('[data-hint]');
    await a.waitForTimeout(300);
    await a.screenshot({ path: path.join(OUT, 'ai-chat.png') });
    await a.setViewportSize({ width: 1280, height: 800 });
    // Sair da tela e voltar não perde a conversa
    await go(a, '#/home');
    await go(a, '#/ai/talk');
    await a.waitForSelector('.chat-fix');
    expect(await a.locator('.chat-b.me').count() === 1, 'conversa não foi mantida ao voltar');
    // Erro da IA aparece na conversa com "Tentar de novo"
    aiFail.n = 1;
    await a.fill('#msg', 'It is called Rex');
    await a.click('[data-send]');
    await a.waitForSelector('.chat-err [data-retry]');
    await a.click('[data-retry]');
    await a.waitForFunction(() => document.querySelectorAll('.chat-b.ai:not(.typing)').length === 3);
    // o 503 foi provocado de propósito pelo teste
    for (let i = errsA.length - 1; i >= 0; i--) if (/status of 503/.test(errsA[i])) errsA.splice(i, 1);
    await a.click('[data-end]');
    await a.waitForSelector('text=Conversa concluída');
    await go(a, '#/ai/fix');
    await a.fill('#fx', 'I has a dog');
    await a.click('[data-fix]');
    await a.waitForSelector('#fxout .card');
    await go(a, '#/ai/text');
    await a.click('[data-gen]');
    await a.waitForSelector('#atx p');
    for (const q of await a.locator('[data-q]').all()) await q.locator('.opt[data-o="0"]').click();
    const s = await state(a);
    expect(s.stats.reads >= 1, 'leitura sob medida não contou');
    // Áudio com IA: "Surpreenda-me" sorteia um tema e já cria
    await go(a, '#/ai/audio');
    let n0 = aiCalls.length;
    await a.click('[data-surprise]');
    await a.waitForSelector('#tout [data-q]');
    expect((await a.inputValue('#tp')).length > 3, 'Surpreenda-me não escolheu tema');
    expect(aiCalls.length === n0 + 1, 'Surpreenda-me não criou o áudio');
    // Texto difícil demais para o nível escolhido: a IA é chamada de novo e fica o texto mais simples
    await a.selectOption('[data-lvsel]', 'A2');
    await a.fill('#tp', 'HARDTEXT comida');
    n0 = aiCalls.length;
    await a.click('[data-gen]');
    await a.waitForFunction(() => /Food and Memory/.test(document.querySelector('#tout h2') ? document.querySelector('#tout h2').textContent : ''), null, { timeout: 15000 });
    expect(aiCalls.length === n0 + 2, 'texto difícil deveria ser refeito uma vez: ' + (aiCalls.length - n0));
    // Ouvir vira "Parar" enquanto fala; tocar de novo para
    await a.evaluate(() => { window.speechSynthesis.speak = () => {}; });
    const ouvir = a.locator('#tout [data-say]').first();
    await ouvir.click();
    await a.waitForFunction(() => /Parar/.test(document.querySelector('#tout [data-say]').textContent));
    await ouvir.click();
    await a.waitForFunction(() => /Ouvir/.test(document.querySelector('#tout [data-say]').textContent));
    await a.screenshot({ path: path.join(OUT, 'ai-audio.png') });
    expect(aiCalls.length >= 3 && aiCalls.every(c => c.contents && c.contents.length), 'chamadas de IA incorretas');
    expect(!errsA.length, errsA.join(' || '));
  });
  await step('conta: ranking de amigos por código', async () => {
    await go(a, '#/home');
    await a.click('#tabs a[href="#/social"]');
    await a.waitForFunction(() => location.hash === '#/social' && document.querySelector('#tabs a.on[href="#/social"]'));
    await a.click('.so-empty a[href="#/friends"]');
    await a.waitForFunction(() => location.hash === '#/friends' && document.querySelector('#tabs a.on[href="#/social"]'));
    await a.click('[data-join]');
    await a.waitForSelector('.code-big');
    const code = (await a.locator('.code-big').textContent()).trim();
    expect(/^[A-Z2-9]{6}$/.test(code) && pub['codes/' + code], 'código de amigo não criado');
    expect(await a.locator('.fr-pane[data-pane="add"]:not([hidden])').count() === 1, 'sem amigos, a tela deveria abrir em Adicionar');
    await a.click('[data-qr]');
    await a.waitForSelector('.modal .qr-box svg.qr path');
    expect((await a.locator('.modal .qr-box svg.qr path').getAttribute('d')).length > 500, 'QR code vazio');
    await a.locator('.modal-wrap button', { hasText: 'Fechar' }).click();
    await a.waitForFunction(() => !document.querySelector('.modal-wrap'));
    const mine = pub['profiles/u1'];
    expect(mine && mine.name.stringValue === 'Ana', 'perfil público não publicado');
    pub['codes/BIA222'] = { uid: { stringValue: 'u9' } };
    pub['profiles/u9'] = { name: { stringValue: 'Bia' }, photo: { stringValue: '' }, level: { integerValue: '3' }, streak: { integerValue: '5' }, week: mine.week, weekXP: { integerValue: '99999' } };
    // Pelo código: mostra quem é a pessoa antes de adicionar.
    await a.fill('#fcode', 'bia222');
    await a.click('[data-add]');
    await a.waitForSelector('#found [data-addcode="BIA222"]');
    expect(/Bia/.test(await a.locator('#found').textContent()), 'a busca pelo código não mostrou a Bia');
    await a.click('#found [data-addcode="BIA222"]');
    await a.waitForFunction(() => document.querySelectorAll('.rank .li').length === 2 && !document.querySelector('.fr-pane[data-pane="rank"]').hidden);
    expect(/Bia/.test(await a.locator('.rank .li').first().textContent()), 'amiga com mais XP deveria liderar');
    expect(/2º/.test(await a.locator('.lg-pos').textContent()) && /passar Bia/.test(await a.locator('.lg-txt').textContent()), 'o destaque do ranking não mostra a posição e quanto falta');
    expect((await state(a)).social.friends.includes('u9'), 'amigo não salvo');
    // A outra pessoa fica sabendo: convite "code" com o código verdadeiro dela.
    const inv = pub['invites/u9_u1'];
    expect(inv && inv.kind.stringValue === 'code' && inv.code.stringValue === 'BIA222' && inv.from.stringValue === 'u1', 'Bia não foi avisada da amizade');
    expect(!errsA.length, errsA.join(' || '));
  });
  await step('conta: amizade dos dois lados (primo pelo código, pedidos, busca pelo nome)', async () => {
    const code = (await a.locator('.code-big').textContent()).trim();
    const wk = pub['profiles/u1'].week, S = v => ({ stringValue: v }), I = v => ({ integerValue: String(v) });
    const prof = (name, xp) => ({ name: S(name), photo: S(''), level: I(2), streak: I(1), week: wk, weekXP: I(xp) });
    // 1) O primo adicionou a Ana pelo código dela: ao abrir o app, ele aparece sozinho na lista da Ana.
    pub['profiles/u8'] = prof('Primo Léo', 40);
    pub['invites/u1_u8'] = { from: S('u8'), to: S('u1'), kind: S('code'), code: S(code), at: I(Date.now()) };
    await go(a, '#/home');
    await a.evaluate(() => import('./js/views/friends.js').then(m => m.checkInvites({ force: true })));
    await a.waitForSelector('text=Primo Léo adicionou você');
    expect((await state(a)).social.friends.includes('u8'), 'primo não entrou na lista da Ana');
    expect(!pub['invites/u1_u8'], 'convite do primo não foi apagado depois de usado');
    await go(a, '#/friends');
    await a.waitForFunction(() => document.querySelectorAll('.rank .li').length === 3);
    // 2) Pedido recebido de alguém da busca: aparece com Aceitar/Recusar e um ponto no botão Amigos.
    pub['profiles/u6'] = prof('Davi Souza', 10);
    pub['invites/u1_u6'] = { from: S('u6'), to: S('u1'), kind: S('req'), code: S(''), at: I(Date.now()) };
    pub['profiles/u5'] = prof('Eva', 5);
    pub['invites/u1_u5'] = { from: S('u5'), to: S('u1'), kind: S('req'), code: S(''), at: I(Date.now()) };
    await go(a, '#/home');
    await go(a, '#/friends');
    await a.waitForSelector('#reqs [data-acc="u6"]');
    expect(await a.locator('#tabs a[href="#/social"] .tab-n').count() === 1, 'sem aviso de pedido na aba Amigos');
    await a.click('#reqs [data-acc="u6"]');
    await a.waitForFunction(() => document.querySelectorAll('.rank .li').length === 4);
    expect(pub['invites/u6_u1'] && pub['invites/u6_u1'].kind.stringValue === 'ok' && !pub['invites/u1_u6'], 'aceitar não avisou o Davi');
    await a.click('#reqs [data-dec="u5"]');
    await a.waitForFunction(() => !document.querySelector('#reqs [data-dec]'));
    expect(!pub['invites/u1_u5'] && !(await state(a)).social.friends.includes('u5'), 'recusar não funcionou');
    expect(!(await a.locator('#tabs a[href="#/social"] .tab-n').count()), 'aviso de pedido não sumiu');
    // 3) Busca pelo nome: acha, pede amizade; o pedido fica em "Pedidos enviados" até a resposta.
    const person = (uid, name, lv) => { pub['people/' + uid] = { name: S(name), photo: S(''), level: I(lv), find: { arrayValue: { values: name.toLowerCase().split(' ').flatMap(w => [...Array(w.length - 1)].map((_, i) => w.slice(0, i + 2))).map(S) } } }; };
    person('u7', 'Carlos Lima', 4); pub['profiles/u7'] = prof('Carlos Lima', 70);
    person('u4', 'Carla Dias', 2);
    person('u3', 'Caio Melo', 1);
    await a.click('.fr-tabs [data-tab="add"]');
    await a.fill('#fcode', 'carlos');
    await a.click('[data-add]');
    await a.waitForSelector('#found [data-req="u7"]');
    expect(queries.includes('people'), 'a busca não consultou as pessoas');
    await a.click('#found [data-req="u7"]');
    await a.waitForSelector('#found >> text=Pedido enviado');
    expect(pub['invites/u7_u1'] && pub['invites/u7_u1'].kind.stringValue === 'req' && (await state(a)).social.sent.u7, 'pedido não enviado');
    await a.click('.fr-tabs [data-tab="list"]');
    await a.waitForSelector('#flist [data-cancel="u7"]');
    expect(/Aguardando resposta/.test(await a.locator('#flist').textContent()), 'pedido enviado não aparece como pendente');
    // 4) Cancelar um pedido: some da lista e do servidor; se a pessoa aceitar depois, a amizade não fica pela metade.
    await a.click('.fr-tabs [data-tab="add"]');
    await a.fill('#fcode', 'carla');
    await a.click('[data-add]');
    await a.waitForSelector('#found [data-req="u4"]');
    await a.click('#found [data-req="u4"]');
    await a.waitForFunction(() => /Pedido enviado/.test(document.querySelector('#found').textContent) && !document.querySelector('#found [data-req="u4"]'));
    expect(pub['invites/u4_u1'], 'pedido para a Carla não enviado');
    await a.click('.fr-tabs [data-tab="list"]');
    await a.click('#flist [data-cancel="u4"]');
    await a.waitForFunction(() => !document.querySelector('#flist [data-cancel="u4"]'));
    for (let i = 0; i < 50 && pub['invites/u4_u1']; i++) await a.waitForTimeout(100);
    let st = await state(a);
    expect(!pub['invites/u4_u1'] && !st.social.sent.u4 && st.social.rm.u4 > 0, 'cancelar o pedido não funcionou');
    pub['invites/u1_u4'] = { from: S('u4'), to: S('u1'), kind: S('ok'), code: S(''), at: I(Date.now()) };
    await a.evaluate(() => import('./js/views/friends.js').then(m => m.checkInvites({ force: true })));
    st = await state(a);
    expect(pub['invites/u4_u1'] && pub['invites/u4_u1'].kind.stringValue === 'rm' && !st.social.friends.includes('u4') && !pub['invites/u1_u4'], 'aceite depois do cancelamento deixou amizade pela metade');
    // 5) Pedido recusado (a pessoa apagou) sai de "enviados"; pedido aceito vira amizade.
    await a.click('.fr-tabs [data-tab="add"]');
    await a.fill('#fcode', 'caio');
    await a.click('[data-add]');
    await a.waitForSelector('#found [data-req="u3"]');
    await a.click('#found [data-req="u3"]');
    await a.waitForSelector('#found >> text=Pedido enviado');
    delete pub['invites/u3_u1'];
    delete pub['invites/u7_u1'];
    pub['invites/u1_u7'] = { from: S('u7'), to: S('u1'), kind: S('ok'), code: S(''), at: I(Date.now()) };
    await go(a, '#/home');
    await go(a, '#/friends');
    await a.waitForFunction(() => document.querySelectorAll('.rank .li').length === 5);
    await a.waitForFunction(() => document.querySelector('#flist .fr-sec'));
    st = await state(a);
    expect(!st.social.sent.u7 && st.social.friends.includes('u7'), 'pedido aceito continuou como pendente');
    expect(!st.social.sent.u3 && !(await a.locator('#flist [data-cancel]').count()), 'pedido recusado continuou como pendente');
    expect(queries.includes('invites:from'), 'não conferiu os pedidos enviados');
    // A Ana aparece na busca dos outros (cartão com o nome em pedaços).
    const card = pub['people/u1'];
    expect(card && card.name.stringValue === 'Ana' && card.find.arrayValue.values.some(v => v.stringValue === 'an'), 'Ana não aparece na busca');
    // 6) Perfil do amigo pelo ranking.
    await a.click('.fr-tabs [data-tab="rank"]');
    await a.screenshot({ path: path.join(OUT, 'amigos.png'), fullPage: true });
    await a.click('.rank [data-who="u6"]');
    await a.waitForSelector('.modal .pf');
    expect(/Davi Souza/.test(await a.locator('.modal .pf').textContent()) && /no ranking/.test(await a.locator('.modal .pf').textContent()), 'perfil do amigo incompleto');
    await a.locator('.modal-wrap button', { hasText: 'Fechar' }).click();
    await a.waitForFunction(() => !document.querySelector('.modal-wrap'));
    // 7) Remover (botão visível na lista de amigos) desfaz dos dois lados.
    await a.click('.fr-tabs [data-tab="list"]');
    expect(await a.locator('#flist [data-rm]').count() === 4, 'cada amigo deveria ter o botão Remover');
    await a.screenshot({ path: path.join(OUT, 'amigos-lista.png'), fullPage: true });
    await a.click('#flist [data-rm="u9"]');
    await a.locator('.modal-wrap button', { hasText: 'Remover' }).click();
    await a.waitForFunction(() => document.querySelectorAll('.rank .li').length === 4 && !document.querySelector('#flist [data-rm="u9"]'));
    expect(pub['invites/u9_u1'].kind.stringValue === 'rm', 'Bia não foi avisada da remoção');
    // Fotos da tela no celular (claro e escuro), para conferir o visual.
    const vp = a.viewportSize();
    await a.setViewportSize({ width: 390, height: 844 });
    pub['invites/u1_u5'] = { from: S('u5'), to: S('u1'), kind: S('req'), code: S(''), at: I(Date.now() - 3 * 3600e3) };
    await a.evaluate(() => import('./js/views/friends.js').then(m => m.checkInvites({ force: true })));
    await go(a, '#/home');
    await go(a, '#/friends');
    await a.waitForSelector('#reqs [data-acc="u5"]');
    for (const th of ['light', 'dark']) {
      await a.evaluate(t => document.documentElement.setAttribute('data-theme', t), th);
      for (const t of ['rank', 'list', 'add']) {
        await a.click(`.fr-tabs [data-tab="${t}"]`);
        await a.waitForTimeout(900);
        await a.screenshot({ path: path.join(OUT, `amigos-${th}-${t}.png`), fullPage: true });
      }
    }
    expect(!(await a.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1)), 'tela de amigos passa da largura do celular');
    await a.click('.fr-tabs [data-tab="rank"]');
    await a.click('.rank [data-who="u6"]');
    await a.waitForTimeout(500);
    await a.screenshot({ path: path.join(OUT, 'amigos-perfil.png') });
    await a.locator('.modal-wrap button', { hasText: 'Fechar' }).click();
    await a.waitForFunction(() => !document.querySelector('.modal-wrap'));
    await a.click('[data-prefs]');
    await a.waitForTimeout(500);
    await a.screenshot({ path: path.join(OUT, 'amigos-privacidade.png') });
    await a.locator('.modal-wrap button', { hasText: 'Pronto' }).click();
    await a.waitForFunction(() => !document.querySelector('.modal-wrap'));
    await a.click('#reqs [data-dec="u5"]');
    await a.waitForFunction(() => !document.querySelector('#reqs [data-dec]'));
    await a.setViewportSize(vp);
    expect(!errsA.length, errsA.join(' || '));
  });
  await step('conta: antes das regras novas no servidor, desafios e ligas avisam sem dar erro', async () => {
    denyNew.on = true;
    await go(a, '#/home');
    await go(a, '#/friends');
    await a.click('.fr-tabs [data-tab="list"]');
    await a.waitForSelector('#flist [data-rm]');
    expect(!(await a.locator('#flist .fr-duel').count()), 'botão de desafio apareceu sem o servidor aceitar desafios');
    await a.click('.fr-tabs [data-tab="rank"]');
    await a.click('.rk-switch [data-mode="league"]');
    await a.click('[data-lgjoin]');
    await a.waitForSelector('text=As ligas estão quase prontas');
    await go(a, '#/duel/new/u6');
    await a.click('[data-go]');
    await a.waitForSelector('text=Os desafios estão quase prontos');
    denyNew.on = false;
    for (let i = errsA.length - 1; i >= 0; i--) if (/status of 403/.test(errsA[i])) errsA.splice(i, 1);
    await a.evaluate(() => import('./js/state.js').then(m => { m.app.s.social.league = false; m.save(true); }));
    expect(!errsA.length, errsA.join(' || '));
  });
  await step('conta: desafio entre amigos (desafiar, responder e ver o resultado)', async () => {
    const S = v => ({ stringValue: v }), I = v => ({ integerValue: String(v) });
    const answerAll = async () => {
      for (let i = 1; i <= 5; i++) {
        await a.waitForSelector(`.duel-dots i:nth-child(${i}).on`);
        await a.click('.opt[data-o="0"]:not(:disabled)');
      }
    };
    // 1) Ana desafia o Davi: joga primeiro e o desafio vai para o servidor com a pontuação dela.
    await go(a, '#/friends');
    await a.click('.fr-tabs [data-tab="list"]');
    await a.click('#flist .fr-duel[href="#/duel/new/u6"]');
    await a.waitForSelector('.duel-band [data-band]');
    await a.click('[data-go]');
    await answerAll();
    await a.waitForSelector('text=Desafio enviado');
    const id1 = Object.keys(pub).find(k => k.startsWith('duels/u1_u6_'));
    expect(id1 && pub[id1].sb.integerValue === '-1' && +pub[id1].sa.integerValue >= 0 && JSON.parse(pub[id1].q.stringValue).length === 5, 'desafio não foi gravado');
    expect(pub['alerts/u6_u1_duel'], 'Davi não recebeu o aviso do desafio');
    const q1 = pub[id1].q;
    // 2) Davi responde (simulado): o resultado aparece para a Ana e o desafio sai do servidor.
    pub[id1] = { ...pub[id1], sb: I(400), cb: I(4), bt: I(Date.now()) };
    await go(a, '#/home');
    await go(a, '#/friends');
    const href1 = `#/duel/${id1.slice(6)}`;
    await a.waitForSelector(`#duels a[href="${href1}"]`);
    expect(/ganhou de você|Você ganhou|Empate/.test(await a.locator('#duels').textContent()), 'resultado do desafio não aparece');
    await a.click(`#duels a[href="${href1}"]`);
    await a.waitForSelector('.duel-vs');
    for (let i = 0; i < 30 && pub[id1]; i++) await a.waitForTimeout(100);
    expect(!pub[id1] && Object.keys((await state(a)).social.duels).length === 1, 'resultado visto não foi guardado/limpo');
    // 3) Carlos desafiou a Ana: ela joga as mesmas perguntas e o resultado volta para ele.
    const id2 = `duels/u7_u1_${Date.now().toString(36)}`, href2 = `#/duel/${id2.slice(6)}`;
    pub[id2] = { a: S('u7'), b: S('u1'), q: q1, lv: S('A'), sa: I(320), ca: I(3), at: I(Date.now()), sb: I(-1), cb: I(-1), bt: I(0) };
    await go(a, '#/home');
    await go(a, '#/friends');
    await a.waitForSelector('#duels >> text=desafiou você');
    expect(await a.locator('#tabs a[href="#/social"] .tab-n').count() === 1, 'sem aviso de desafio na aba Amigos');
    await a.screenshot({ path: path.join(OUT, 'desafio-card.png') });
    await a.click(`#duels a[href="${href2}"]`);
    await a.waitForSelector('text=Faça mais de');
    await a.click('[data-go]');
    await answerAll();
    await a.waitForFunction(() => document.querySelector('.duel-vs') && /ganhou|empate/i.test(document.querySelector('.onb h1').textContent));
    await a.screenshot({ path: path.join(OUT, 'desafio-resultado.png') });
    expect(+pub[id2].sb.integerValue >= 0 && pub['alerts/u7_u1_duelr'], 'resposta do desafio não foi enviada');
    expect(Object.keys((await state(a)).social.duels).length === 2, 'resultado do desafio não foi guardado');
    expect(!errsA.length, errsA.join(' || '));
  });
  await step('conta: liga da semana (entrar, grupo, zonas de subida e descida)', async () => {
    const S = v => ({ stringValue: v }), I = v => ({ integerValue: String(v) });
    await go(a, '#/friends');
    await a.click('.fr-tabs [data-tab="rank"]');
    await a.click('.rk-switch [data-mode="league"]');
    await a.waitForSelector('[data-lgjoin]');
    await a.click('[data-lgjoin]');
    for (let i = 0; i < 40 && !(pub['profiles/u1'].lg && pub['profiles/u1'].lg.integerValue === '1'); i++) await a.waitForTimeout(100);
    expect(pub['profiles/u1'].lg && pub['profiles/u1'].lg.integerValue === '1', 'entrar na liga não foi publicado');
    await a.waitForSelector('.lg-wait');
    const cur = pub['profiles/u1'].week.stringValue, prev = 'w' + (+cur.slice(1) - 7), G = cur + '-1-0';
    expect(pub['profiles/u1'].pweek && pub['profiles/u1'].pweek.stringValue === prev, 'perfil sem o XP da semana anterior');
    pub['league/u1'] = { tier: I(1), grp: S(G), week: S(cur), lastWeek: S(prev), lastPos: I(2), lastN: I(12), lastMove: S('up'), lastTier: I(0) };
    for (let i = 0; i < 6; i++) {
      pub[`league/L${i}`] = { tier: I(1), grp: S(G), week: S(cur) };
      pub[`profiles/L${i}`] = { name: S('Pessoa ' + (i + 1)), photo: S(''), level: I(3), streak: I(1), week: S(cur), weekXP: I(900 - i * 150), lg: I(1) };
    }
    const vp = a.viewportSize();
    await a.setViewportSize({ width: 390, height: 844 });
    await go(a, '#/home');
    await go(a, '#/friends');
    await a.waitForFunction(() => document.querySelectorAll('.lg-rank .li').length === 7);
    expect(await a.locator('.lg-cut.up').count() === 1 && await a.locator('.lg-cut.down').count() === 1, 'zonas da liga não aparecem');
    expect(/subiu para a Liga Prata/.test(await a.locator('#league').textContent()), 'resultado da semana passada não aparece');
    expect(queries.includes('league'), 'não consultou o grupo da liga');
    await a.waitForTimeout(700);
    await a.screenshot({ path: path.join(OUT, 'liga.png'), fullPage: true });
    await a.click('.rk-switch [data-mode="friends"]');
    await a.setViewportSize(vp);
    expect(!errsA.length, errsA.join(' || '));
  });
  await step('conta: painel do administrador só abre para o admin', async () => {
    await go(a, '#/admin');
    await a.waitForSelector('text=Acesso restrito');
    await go(a, '#/settings');
    await a.waitForTimeout(500);
    expect(!(await a.locator('#adm-link a').count()), 'atalho do painel apareceu para quem não é admin');
    admins.add('u1');
    await a.reload();
    await go(a, '#/settings');
    await a.click('#adm-link a');
    await a.waitForSelector('.stat-card');
    expect(/Contas\s*1/.test(await a.locator('.stat-card').first().textContent()), 'total de contas errado');
    expect(await a.locator('.adm-col').count() === 28, 'gráficos dos 14 dias (estudo e cadastros) não apareceram');
    expect(await a.locator('text=Funil').count() > 0 && await a.locator('text=Em risco de desistir').count() > 0, 'funil e alunos em risco não apareceram');
    expect(await a.locator('text=Com avisos no celular').count() > 0, 'contagem de avisos no celular não apareceu');
    await a.setViewportSize({ width: 1280, height: 1000 });
    await a.screenshot({ path: path.join(OUT, 'admin-geral.png') });
    await a.click('[data-tab="alunos"]');
    await a.waitForSelector('.adm-user');
    expect(/Ana/.test(await a.locator('.adm-user').first().textContent()), 'aluna não aparece na lista');
    await a.locator('.adm-user').first().click();
    await a.waitForSelector('.modal-wrap >> text=Lições concluídas');
    expect(await a.locator('.modal-wrap .adm-heat i').count() === 30, 'mapa dos 30 dias não apareceu');
    expect(await a.locator('.modal-wrap >> text=Acertos').count() > 0, 'desempenho do aluno não apareceu');
    await a.waitForTimeout(500);
    await a.screenshot({ path: path.join(OUT, 'admin-aluno.png') });
    await a.locator('.modal-wrap button', { hasText: 'Fechar' }).click();
    await a.waitForSelector('.modal-wrap', { state: 'detached' });
    await a.click('[data-fseg="sumido"]');
    await a.waitForSelector('text=Ninguém encontrado com esse filtro');
    await a.click('[data-fseg="all"]');
    await a.waitForSelector('.adm-user');
    await a.click('[data-tab="acesso"]');
    await a.waitForSelector('text=Só a sua conta abre este painel');
    await a.click('[data-tab="erros"]');
    await a.waitForSelector('text=Erros que aconteceram');
    await a.click('[data-tab="alunos"]');
    await a.waitForSelector('.adm-user');
    await a.fill('#adm-q', 'zzzz');
    await a.waitForSelector('text=Ninguém encontrado');
    await a.fill('#adm-q', 'ana');
    await a.waitForSelector('.adm-user');
    const [dl] = await Promise.all([a.waitForEvent('download'), a.click('[data-csv]')]);
    expect(/^alunos-fluente-speak-.*\.csv$/.test(dl.suggestedFilename()), 'planilha com nome errado');
    await a.click('[data-tab="aviso"]');
    await a.waitForSelector('#adm-msg');
    await a.fill('#adm-msg', 'Novidade: painel novo!');
    await a.click('[data-pub]');
    await a.locator('.modal-wrap button', { hasText: 'Publicar' }).click();
    await a.waitForSelector('[data-unpub]');
    expect(notice.v && notice.v.text.stringValue === 'Novidade: painel novo!', 'aviso não foi gravado na nuvem');
    await go(a, '#/home');
    await a.waitForSelector('.notice.news >> text=Novidade: painel novo!');
    await a.click('.notice.news [data-dismiss]');
    await a.waitForTimeout(400);
    expect(Object.keys((await state(a)).ui.dismissed).some(k => k.startsWith('aviso-')), 'fechar o aviso não ficou salvo');
    await go(a, '#/admin/aviso');
    await a.click('[data-unpub]');
    await a.locator('.modal-wrap button', { hasText: 'Tirar do ar' }).click();
    await a.waitForSelector('text=Nenhum aviso no ar');
    expect(!notice.v, 'aviso não saiu do ar');
    await a.setViewportSize({ width: 1280, height: 800 });
    expect(!errsA.length, errsA.join(' || '));
  });
  const b = await open(), errsB = watch(b, 'conta-B');
  await step('conta: senha errada, cadastro repetido e esqueci a senha sem cadastro', async () => {
    await b.goto(BASE);
    await b.fill('#em', 'ana@teste.com'); await b.fill('#pw', 'errada1'); await b.click('form [type=submit]');
    await b.waitForSelector('text=Senha incorreta');
    await b.click('[data-mode="up"]');
    await b.fill('#em', 'ana@teste.com'); await b.fill('#pw', 'outra123'); await b.click('form [type=submit]');
    await b.waitForSelector('text=já tem cadastro');
    expect((await b.locator('form [type=submit]').textContent()).trim() === 'Entrar', 'deveria voltar para Entrar');
    await b.click('[data-mode="reset"]');
    await b.fill('#em', 'ninguem@teste.com'); await b.click('form [type=submit]');
    await b.waitForSelector('text=Não existe cadastro');
    expect(!resets.length, 'não deveria enviar e-mail para quem não tem cadastro');
    errsB.length = 0;
  });
  await step('conta: esqueci minha senha envia o e-mail', async () => {
    await b.click('[data-mode="in"]');
    await b.click('[data-mode="reset"]');
    await b.fill('#em', 'ana@teste.com'); await b.click('form [type=submit]');
    await b.waitForSelector('.ok-text');
    expect(resets.length === 1 && resets[0].requestType === 'PASSWORD_RESET' && resets[0].email === 'ana@teste.com', 'pedido de nova senha não enviado');
  });
  await step('conta: outro aparelho entra e recebe o progresso; sair limpa o aparelho', async () => {
    await b.fill('#em', 'ana@teste.com'); await b.fill('#pw', 'segredo1'); await b.click('form [type=submit]');
    await b.waitForSelector('.hero');
    const s = await state(b);
    // >= 777: o aparelho A ainda ganhou XP (IA, amigos) e salvou de novo ao recarregar no passo do painel.
    expect(s.xp.total >= 777 && s.xp.total === JSON.parse(docs.u1.data.stringValue).xp.total && s.profile.name === 'Ana', `progresso da conta não veio (XP ${s.xp.total})`);
    await go(b, '#/settings');
    await b.click('[data-act="logout"]');
    await b.locator('.modal-wrap button', { hasText: 'Sair' }).click();
    await b.waitForSelector('#em');
    const left = await b.evaluate(() => localStorage.getItem('fluente2027.state'));
    expect(!left, 'progresso ficou no aparelho depois de sair');
    expect(!errsB.length, errsB.join(' || '));
  });
  const c = await open(), errsC = watch(c, 'conta-C');
  const cloudOf = uid => JSON.parse(docs[uid].data.stringValue);
  await step('conta: entrar num aparelho que já tinha estudo junta tudo (nada some)', async () => {
    await c.goto(BASE); await c.waitForSelector('#em');
    // Progresso feito antes de entrar na conta (como no app antigo, sem login)
    await c.evaluate(() => { window.__fluente.app.frozen = true; const s = JSON.parse(JSON.stringify(window.__fluente.app.s)); const d = s.daily.day; s.profile.onboarded = true; s.profile.name = 'Ana'; s.xp = { total: 500, days: { [d - 1]: 500 } }; s.progress.lessons = { a1m01l1: { n: 8, done: d - 1 } }; s.updated = 1; localStorage.setItem('fluente2027.state', JSON.stringify(s)); });
    await c.reload(); await c.waitForSelector('#em');
    await c.fill('#em', 'ana@teste.com'); await c.fill('#pw', 'segredo1'); await c.click('form [type=submit]');
    await c.waitForSelector('.hero');
    const s = await state(c);
    expect(s.progress.lessons.a1m01l1 && s.xp.total >= 777, `progresso do aparelho sumiu ao entrar (XP ${s.xp.total})`);
    expect(cloudOf('u1').progress.lessons.a1m01l1, 'progresso do aparelho não foi para a conta');
    expect(await c.evaluate(() => localStorage.getItem('fluente2027.owner')) === 'u1', 'dono do progresso não foi marcado');
    expect(!errsC.length, errsC.join(' || '));
  });
  await step('conta: progresso que a versão antiga deixou guardado volta sozinho', async () => {
    await c.evaluate(() => { const s = JSON.parse(JSON.stringify(window.__fluente.app.s)); const d = s.daily.day; s.progress.lessons = { a1m01l2: { n: 6, done: d - 2 } }; s.xp = { total: 50, days: { [d - 2]: 50 } }; s.updated = 2; localStorage.setItem('fluente2027.prerestore', JSON.stringify(s)); localStorage.removeItem('fluente2027.owner'); });
    await c.reload(); await c.waitForSelector('.hero');
    await c.waitForSelector('text=Recuperamos o progresso');
    const s = await state(c);
    expect(s.progress.lessons.a1m01l2 && s.progress.lessons.a1m01l1, 'progresso guardado não voltou');
    expect(!(await c.evaluate(() => localStorage.getItem('fluente2027.prerestore'))), 'cópia guardada deveria ser juntada uma vez só');
    expect(cloudOf('u1').progress.lessons.a1m01l2, 'progresso recuperado não foi para a conta');
    expect(!errsC.length, errsC.join(' || '));
  });
  await step('conta: aparelho desatualizado não sobrescreve a nuvem', async () => {
    // Outro aparelho grava uma lição na nuvem; este, sem saber, tenta salvar a cópia dele.
    const other = cloudOf('u1'); other.progress.lessons.b1m01l1 = { n: 3, done: 0 }; other.updated = Date.now() + 1000;
    docs.u1 = { ...docs.u1, data: { stringValue: JSON.stringify(other) } }; times.u1 = '2026-12-10T11:00:00.000001Z';
    await c.evaluate(() => { window.__fluente.app.s.progress.lessons.a1m03l1 = { n: 2, done: 0 }; });
    await go(c, '#/settings'); await c.click('[data-act="syncnow"]');
    for (let i = 0; i < 50 && !cloudOf('u1').progress.lessons.a1m03l1; i++) await c.waitForTimeout(100);
    const cl = cloudOf('u1');
    expect(cl.progress.lessons.b1m01l1 && cl.progress.lessons.a1m03l1, 'um aparelho apagou o que o outro salvou na nuvem');
    expect((await state(c)).progress.lessons.b1m01l1, 'a lição do outro aparelho não chegou aqui');
    errsC.length = 0; // o 400 da versão desatualizada é esperado
  });
  await step('conta: sair sem internet e entrar de novo não perde nada', async () => {
    await c.evaluate(() => { window.__fluente.app.s.progress.lessons.a1m02l1 = { n: 4, done: 0 }; });
    failPush = true;
    await c.click('[data-act="logout"]');
    await c.locator('.modal-wrap button', { hasText: 'Sair' }).click();
    await c.waitForSelector('#em');
    failPush = false;
    expect(await c.evaluate(() => !!localStorage.getItem('fluente2027.acct.u1') && !localStorage.getItem('fluente2027.state')), 'cópia da conta não ficou guardada ao sair');
    expect(!cloudOf('u1').progress.lessons.a1m02l1, 'teste inválido: a nuvem já tinha a lição');
    await c.fill('#em', 'ana@teste.com'); await c.fill('#pw', 'segredo1'); await c.click('form [type=submit]');
    await c.waitForSelector('.hero');
    expect((await state(c)).progress.lessons.a1m02l1, 'lição feita antes de sair sumiu');
    expect(cloudOf('u1').progress.lessons.a1m02l1, 'lição não chegou na conta depois de entrar');
    expect(!(await c.evaluate(() => localStorage.getItem('fluente2027.acct.u1'))), 'cópia deveria ser apagada depois de juntar');
    errsC.length = 0; // o 503 simulado é esperado
  });
  const e1 = await open(), e2 = await open();
  await step('conta: apagar todo o progresso vale na conta e nos outros aparelhos', async () => {
    await e1.goto(BASE); await e1.waitForSelector('#em');
    await e1.click('[data-mode="up"]'); await e1.fill('#em', 'caio@teste.com'); await e1.fill('#pw', 'segredo2'); await e1.click('form [type=submit]');
    await e1.waitForSelector('.onb [data-next]');
    await e1.click('[data-next]'); await e1.fill('#nm', 'Caio'); await e1.click('[data-next]');
    await e1.click('[data-goal="10"]'); await e1.click('[data-next]'); await e1.click('[data-next]'); await e1.click('[data-lv="zero"]');
    await e1.waitForSelector('.hero');
    await e1.evaluate(() => { window.__fluente.app.s.xp.total = 300; });
    await go(e1, '#/settings'); await e1.click('[data-act="syncnow"]');
    await e1.waitForFunction(() => /salvo na nuvem/.test(document.getElementById('syncst').textContent));
    const uid = users['caio@teste.com'].uid;
    await e2.goto(BASE); await e2.waitForSelector('#em');
    await e2.fill('#em', 'caio@teste.com'); await e2.fill('#pw', 'segredo2'); await e2.click('form [type=submit]');
    await e2.waitForSelector('.hero');
    expect((await state(e2)).xp.total === 300, 'o segundo aparelho não recebeu o progresso');
    await e1.click('[data-act="reset"]'); await e1.fill('#rz', 'APAGAR');
    await e1.locator('.modal-wrap button', { hasText: 'Apagar tudo' }).click();
    await e1.waitForSelector('.onb');
    const cl = cloudOf(uid);
    expect(cl.epoch === 1 && cl.xp.total === 0, 'a conta não foi apagada');
    await e2.reload(); await e2.waitForSelector('.onb');
    const s2 = await state(e2);
    expect(s2.xp.total === 0 && s2.epoch === 1, 'o outro aparelho trouxe de volta o progresso apagado');
    expect(cloudOf(uid).xp.total === 0, 'o progresso apagado voltou para a conta');
  });
  await step('conta: privacidade, termos e excluir a conta', async () => {
    await go(a, '#/settings');
    await a.click('a[href="#/legal/privacidade"]');
    await a.waitForSelector('.legal h1');
    expect(/Excluir a conta/.test(await a.locator('.legal').textContent()), 'política sem instrução de exclusão');
    await go(a, '#/legal/termos');
    await a.waitForSelector('text=Termos de uso');
    await go(a, '#/settings');
    await a.click('[data-act="delaccount"]');
    await a.fill('#delpw', 'segredo1');
    await a.locator('.modal-wrap button', { hasText: 'Excluir conta' }).click();
    await a.waitForFunction(() => !localStorage.getItem('fluente2027.auth'));
    expect(deleted.includes('u1') && !users['ana@teste.com'], 'cadastro não foi excluído');
    expect(!docs.u1 && !pub['profiles/u1'], 'dados na nuvem não foram apagados');
    expect(!errsA.length, errsA.join(' || '));
  });
  await browser.close();
}

const t0 = Date.now();
const chromeArgs = ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', '--autoplay-policy=no-user-gesture-required'];
const ONLY = process.argv.includes('--webkit') || process.argv.includes('--whisper') || process.argv.includes('--cloud') || process.argv.includes('--voz') || process.argv.includes('--update') || process.argv.includes('--games');
if (process.argv.includes('--update') || !ONLY) await updateTest();
if (process.argv.includes('--games') || (!ONLY && !QUICK)) await gamesTest();
if (process.argv.includes('--cloud')) await cloudTest();
if (process.argv.includes('--cloud') || process.argv.includes('--voz')) await aiSpeechTest();
if (process.argv.includes('--webkit')) await suite(webkit, 'iphone-webkit', { mobile: true, theme: 'light' });
if (process.argv.includes('--whisper')) await whisperTest();
if (!ONLY) await suite(chromium, 'pc-escuro', { theme: 'dark', args: chromeArgs });
if (!QUICK && !ONLY) {
  await whisperTest();
  await suite(chromium, 'celular-claro', { mobile: true, theme: 'light', args: chromeArgs });
  await placementTest();
  await cloudTest();
  await aiSpeechTest();
  await micDenied();
  await (async () => {
    const browser = await chromium.launch({ args: chromeArgs });
    const page = await (await browser.newContext({ viewport: { width: 844, height: 390 }, isMobile: true, hasTouch: true })).newPage();
    const errs = watch(page, 'paisagem');
    await step('celular deitado (paisagem)', async () => {
      await onboard(page); await page.waitForSelector('.hero'); await noOverflow(page, 'início paisagem');
      await page.click('.hero [data-act="session"]'); await page.waitForSelector('.run'); await noOverflow(page, 'lição paisagem');
      await page.screenshot({ path: path.join(OUT, 'paisagem-run.png') });
      expect(!errs.length, errs.join(' || '));
    });
    await browser.close();
  })();
  await suite(webkit, 'iphone-webkit', { mobile: true, theme: 'light' });
}
server.close();
console.log(results.join('\n'));
console.log(`\n${fails ? `❌ ${fails} falha(s)` : '✅ tudo certo'} em ${((Date.now() - t0) / 1000).toFixed(0)}s`);
process.exit(fails ? 1 : 0);
