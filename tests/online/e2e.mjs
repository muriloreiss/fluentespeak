// Teste de ponta a ponta do modo online com vários jogadores ao mesmo tempo, no simulador local
// do Firebase (contas, banco em tempo real e Firestore de mentira; nada vai para o servidor real).
// Uso: node tests/online/e2e.mjs <pasta-com-node_modules-do-playwright-e-firebase-tools>
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import net from 'node:net';
import { spawn } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const DEV = process.argv[2] || process.env.FL_DEV;
const SPEED = 4;
const { chromium, webkit } = await import(pathToFileURL(path.join(DEV, 'node_modules', 'playwright', 'index.mjs')).href);
// --webkit: o mesmo teste no motor do Safari (iPhone).
const ENGINE = process.argv.includes('--webkit') ? webkit : chromium;
const OUT = path.join(ROOT, 'tests', 'e2e', 'out', 'online');
fs.mkdirSync(OUT, { recursive: true });

// ---------- simulador do Firebase ----------
const open = port => new Promise(r => { const s = net.connect(port, '127.0.0.1'); s.on('connect', () => { s.destroy(); r(true); }); s.on('error', () => r(false)); });
let emu = null;
const EMU = path.join(ROOT, 'tests', 'emu');
fs.copyFileSync(path.join(ROOT, 'tools', 'database.rules.json'), path.join(EMU, 'database.rules.json'));
fs.copyFileSync(path.join(ROOT, 'tools', 'firestore.rules'), path.join(EMU, 'firestore.rules'));
if (!(await open(9000))) {
  emu = spawn(path.join(DEV, 'node_modules', '.bin', process.platform === 'win32' ? 'firebase.cmd' : 'firebase'), ['emulators:start', '--project', 'fluente-2027', '--only', 'auth,database,firestore'], { cwd: EMU, shell: true, stdio: 'ignore' });
  for (let i = 0; i < 90 && !((await open(9000)) && (await open(9099)) && (await open(8080))); i++) await new Promise(r => setTimeout(r, 1000));
} else {
  // Simulador já ligado: recarrega as regras atuais.
  await fetch('http://127.0.0.1:9000/.settings/rules.json?ns=fluente-2027-default-rtdb', { method: 'PUT', headers: { Authorization: 'Bearer owner' }, body: fs.readFileSync(path.join(ROOT, 'tools', 'database.rules.json'), 'utf8') });
}

// ---------- servidor do app ----------
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.mp3': 'audio/mpeg', '.webmanifest': 'application/manifest+json', '.txt': 'text/plain' };
const server = http.createServer((req, res) => {
  let p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  if (p.startsWith('/__api/')) { res.writeHead(204); return res.end(); }
  if (p === '/') p = '/index.html';
  if (p === '/js/config.js') { res.writeHead(200, { 'Content-Type': MIME['.js'] }); return res.end("export const FIREBASE = { apiKey: 'fake-key', projectId: 'fluente-2027', appId: '', emu: '127.0.0.1' };\nexport const APP_CHECK = {};"); }
  const f = path.join(ROOT, p);
  if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); return res.end('nf'); }
  res.writeHead(200, { 'Content-Type': MIME[path.extname(f)] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
  fs.createReadStream(f).pipe(res);
});
await new Promise(r => server.listen(5897, r));
const BASE = 'http://localhost:5897/?nosw=1';

const results = [];
let fails = 0;
async function step(name, fn) {
  const t = Date.now();
  try { await fn(); results.push(`ok   ${name} (${((Date.now() - t) / 1000).toFixed(1)}s)`); }
  catch (e) { fails++; results.push(`FAIL ${name}: ${String(e && e.message || e).split('\n')[0]}`); for (const p of players) { try { await p.page.screenshot({ path: path.join(OUT, `FAIL-${fails}-${p.name}.png`) }); } catch { /* ok */ } } }
}
const ok = (c, m) => { if (!c) throw new Error(m); };

async function account(name) {
  const r = await fetch('http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:signUp?key=fake-key', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: `${name.toLowerCase()}${Date.now()}@teste.local`, password: 'teste123', returnSecureToken: true }) });
  const j = await r.json();
  return { uid: j.localId, email: j.email, idToken: j.idToken, refreshToken: j.refreshToken, exp: Date.now() + 3500 * 1000 };
}
const browser = await ENGINE.launch();
const players = [];
async function player(name) {
  const acc = await account(name);
  // No WebKit, abas de contextos diferentes dividem o limite de conexões por servidor; cada jogador
  // ganha o próprio navegador (como celulares diferentes na vida real).
  const br = ENGINE === webkit ? await ENGINE.launch() : browser;
  const ctx = await br.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, colorScheme: 'dark' });
  await ctx.addInitScript(([a, speed]) => {
    if (!localStorage.getItem('fluente2027.auth')) localStorage.setItem('fluente2027.auth', JSON.stringify(a));
    window.__MP_FAST = speed;
  }, [acc, SPEED]);
  const page = await ctx.newPage();
  const errs = [];
  page.on('pageerror', e => errs.push(e.message));
  page.on('requestfailed', r => { const why = (r.failure() || {}).errorText || ''; if (!/favicon|\.mp3/.test(r.url()) && !/cancel|abort/i.test(why)) errs.push('pedido falhou: ' + r.method() + ' ' + r.url().replace(/auth=[^&]+/, 'auth=…').slice(0, 110) + ' ' + ((r.failure() || {}).errorText || '')); });
  page.on('console', m => { if (m.type() === 'error' && !/favicon|Failed to load resource|ERR_|net::/.test(m.text())) errs.push('console: ' + m.text().slice(0, 200)); });
  await page.goto(BASE);
  await page.waitForSelector('.onb', { timeout: 20000 });
  await page.click('[data-next]'); await page.fill('#nm', name); await page.click('[data-next]');
  await page.click('[data-goal="10"]'); await page.click('[data-next]'); await page.click('[data-int="music"]'); await page.click('[data-next]');
  await page.click('[data-lv="zero"]');
  await page.waitForSelector('.hero', { timeout: 20000 });
  const p = { name, page, ctx, uid: acc.uid, errs };
  players.push(p);
  return p;
}
const go = (p, h) => p.page.evaluate(x => { location.hash = x; }, h);
const hash = p => p.page.evaluate(() => location.hash);
async function waitHash(p, re, ms = 30000) { await p.page.waitForFunction(r => new RegExp(r).test(location.hash), re.source, { timeout: ms }); return hash(p); }
// Joga uma partida até o fim: vota no primeiro modo, toca em botões do jogo e espera o resultado.
async function playMatch(ps, { vote = 0 } = {}) {
  await Promise.all(ps.map(p => p.page.waitForSelector('.mp-opt', { timeout: 40000 })));
  for (const p of ps) await p.page.locator('.mp-opt').nth(vote).click();
  await Promise.all(ps.map(p => p.page.waitForSelector('.mp-live', { timeout: 30000 })));
  const stop = Date.now() + 75000 / SPEED + 10000;
  const tap = async p => {
    while (Date.now() < stop && !(await p.page.locator('.mp-end').count())) {
      try {
        const bs = p.page.locator('.gm-body button:visible, .gm-body [data-a]:visible');
        const n = await bs.count();
        if (n) await bs.nth(Math.floor(Math.random() * n)).click({ timeout: 500, force: true });
      } catch { /* a tela mudou */ }
      await p.page.waitForTimeout(250);
    }
  };
  await Promise.all(ps.map(tap));
  await Promise.all(ps.map(p => p.page.waitForSelector('.mp-end', { timeout: 60000 })));
  return Promise.all(ps.map(p => p.page.locator('.mp-end h1').innerText()));
}
const dbGet = async (p, pathx) => p.page.evaluate(async x => { const m = await import('/js/rt.js'); return m.rtGet(x); }, pathx);

let A, B, C, D;
await step('quatro jogadores entram (contas no simulador)', async () => {
  [A, B, C, D] = await Promise.all(['Ana', 'Bia', 'Caio', 'Davi'].map(player));
  ok(A.uid && B.uid && C.uid && D.uid, 'contas');
  const tabs = await A.page.locator('#tabs .tab span:last-child').allInnerTexts();
  ok(tabs.join('|') === 'Início|Aprender|Jogar|Amigos|Perfil', 'abas: ' + tabs.join('|'));
});

await step('contra robô (sem servidor): escolhe a dificuldade, votação, jogo, resultado', async () => {
  await go(A, '#/play/bot');
  await A.page.waitForSelector('.pl-lvb');
  ok(await A.page.locator('.pl-lvb').count() === 3, '3 dificuldades');
  ok(await A.page.locator('.pl-lvb.on.lv-m').count() === 1, 'médio marcado de começo');
  await A.page.click('.pl-lvb.lv-d');
  await A.page.waitForSelector('.mp-opt');
  ok(await waitHash(A, /^#\/match\/bot\/d$/, 5000), 'abriu no difícil');
  ok(await A.page.evaluate(() => localStorage.getItem('fluente2027.botlv')) === 'd', 'lembra a escolha');
  ok(/Robô difícil/.test(await A.page.locator('.mp-tag.bot').first().innerText()), 'robô identificado como robô difícil');
  const [title] = await playMatch([A]);
  ok(/Vitória|Derrota|Empate/.test(title), 'resultado: ' + title);
  ok(await A.page.locator('.mp-board li').count() === 2, 'placar com 2');
  await A.page.waitForTimeout(800);
  ok(await A.page.locator('.mp-wait').count() === 0, 'nenhum aviso de espera por cima do resultado');
});

await step('ranqueada solo: fila junta os dois, partida, troféus e patente sobe/desce', async () => {
  // Os dois começam em Prata III (310 troféus): quem perde cai para Bronze I, quem ganha fica em Prata III.
  const ssn = await A.page.evaluate(async () => (await import('/js/online/net.js')).season());
  for (const p of [A, B]) {
    const r = await fetch(`http://127.0.0.1:9000/ratings/${ssn}/${p.uid}/solo.json?ns=fluente-2027-default-rtdb`, { method: 'PUT', headers: { Authorization: 'Bearer owner' }, body: JSON.stringify({ r: 1000, rb: 1000, t: 310, tb: 310, n: 1, w: 1, l: 0, last: 'seed', pend: false, nm: 'Teste', best: 1000 }) });
    ok(r.ok, 'semente de troféus');
  }
  await go(A, '#/play'); await go(B, '#/play');
  await A.page.waitForSelector('.pl-mode.m1:not(.off)', { timeout: 15000 });
  await go(A, '#/play/solo');
  await A.page.waitForSelector('.radar');
  ok(await A.page.getAttribute('.pl-bot a', 'href') === '#/match/bot/m', 'robô da fila é sempre o médio (sem escolha)');
  await go(B, '#/play/solo');
  const [ha, hb] = await Promise.all([waitHash(A, /^#\/match\/m/, 40000), waitHash(B, /^#\/match\/m/, 40000)]);
  ok(ha === hb, `mesma partida: ${ha} ${hb}`);
  const titles = await playMatch([A, B]);
  ok(titles.every(t => /Vitória|Derrota|Empate/.test(t)), 'resultados: ' + titles.join(','));
  ok(titles.some(t => /Empate/.test(t)) ? titles.every(t => /Empate/.test(t)) : titles.some(t => /Vitória/.test(t)) && titles.some(t => /Derrota/.test(t)), 'um ganha e outro perde: ' + titles.join(','));
  await Promise.all([A, B].map(p => p.page.waitForSelector('.mp-rank', { timeout: 45000 })));
  const id = ha.split('/')[2];
  const season = await A.page.evaluate(async () => (await import('/js/online/net.js')).season());
  const ra = await dbGet(A, `ratings/${season}/${A.uid}/solo`), rb = await dbGet(B, `ratings/${season}/${B.uid}/solo`);
  ok(ra && rb && ra.last === id && rb.last === id && !ra.pend && !rb.pend, 'notas salvas: ' + JSON.stringify([ra, rb]));
  ok(ra.n === 2 && rb.n === 2, 'uma partida contada');
  ok(Number.isFinite(ra.t) && Number.isFinite(rb.t) && ra.tb === 310 && rb.tb === 310, 'troféus salvos: ' + JSON.stringify([ra.t, rb.t]));
  const txt = { A: await A.page.locator('.mp-rank').innerText(), B: await B.page.locator('.mp-rank').innerText() };
  ok(/Patente[\s\S]*Faltam \d+ troféus/i.test(txt.A), 'resultado mostra patente e troféus');
  if (titles.some(t => /Vitória/.test(t))) {
    const [win, lose, lt] = ra.t > rb.t ? [ra, rb, txt.B] : [rb, ra, txt.A];
    ok(win.t >= 335 && lose.t <= 295, 'ganhou e perdeu troféus: ' + JSON.stringify([win.t, lose.t]));
    ok(/Desceu de patente\. Era Prata III/.test(lt) && /Bronze I\b/.test(lt), 'quem perdeu desceu de patente: ' + lt);
  }
  if (process.env.FL_SHOTS) for (const [p, n] of [[A, 'a'], [B, 'b']]) await p.page.screenshot({ path: path.join(process.env.FL_SHOTS, `rk-end-${n}.png`) });
  await go(A, '#/play/rank');
  await A.page.waitForSelector('.rk-list li .rk-pos', { timeout: 15000 });
  ok(await A.page.locator('.rk-list li').count() >= 2, 'ranking com os dois');
  ok(await A.page.locator('.rk-list li .tro').count() >= 2 && await A.page.locator('.rk-ladder span').count() === 16, 'ranking mostra troféus e os níveis');
  // (O simulador guarda jogadores de testes anteriores: confere a ordem da lista toda.)
  const trs = (await A.page.locator('.rk-list li .tro').allInnerTexts()).map(x => +x.replace(/\D/g, ''));
  ok(trs.every((v, i) => !i || trs[i - 1] >= v) && trs.includes(Math.max(ra.t, rb.t)), 'ranking ordenado por troféus: ' + trs.slice(0, 8).join(' '));
  if (process.env.FL_SHOTS) { await A.page.screenshot({ path: path.join(process.env.FL_SHOTS, 'rk-list.png'), fullPage: true }); await go(A, '#/play'); await A.page.waitForSelector('.pl-rk .tro', { timeout: 15000 }); await A.page.screenshot({ path: path.join(process.env.FL_SHOTS, 'rk-hub.png') }); }
});

await step('temporada nova: troféus e patente recomeçam do zero, a passada fica guardada', async () => {
  const ssn = await C.page.evaluate(async () => (await import('/js/online/net.js')).season());
  const prev = 's' + (+ssn.slice(1) - 1);
  const r = await fetch(`http://127.0.0.1:9000/ratings/${prev}/${C.uid}/solo.json?ns=fluente-2027-default-rtdb`, { method: 'PUT', headers: { Authorization: 'Bearer owner' }, body: JSON.stringify({ r: 1300, rb: 1300, t: 800, tb: 780, n: 12, w: 8, l: 4, last: 'seed', pend: false, nm: 'Teste', best: 1300 }) });
  ok(r.ok, 'semente da temporada passada');
  const fresh = await C.page.evaluate(async () => (await import('/js/online/net.js')).rating('solo'));
  ok(fresh.fresh && fresh.t === 0 && !fresh.ps && fresh.r < 1300 && fresh.r > 1000, 'começa com 0 troféus (nota escondida só se aproxima do meio): ' + JSON.stringify(fresh));
  await go(C, '#/play');
  await C.page.waitForSelector('.pl-rk[data-q="solo"] .tro', { timeout: 15000 });
  ok(/Bronze III/.test(await C.page.locator('.pl-rk[data-q="solo"]').innerText()), 'patente voltou para Bronze III');
  await C.page.waitForSelector('.toast >> text=Temporada nova!', { timeout: 10000 });
  await go(C, '#/play/rank');
  await C.page.waitForSelector('.rk-past:not([hidden])', { timeout: 15000 });
  const past = await C.page.locator('.rk-past').innerText();
  ok(/Ouro III/.test(past) && /800/.test(past), 'temporada passada guardada: ' + past);
  if (process.env.FL_SHOTS) await C.page.screenshot({ path: path.join(process.env.FL_SHOTS, 'season-reset.png') });
  await C.page.waitForSelector('.toast >> text=Temporada nova!', { state: 'detached', timeout: 15000 });
  await go(C, '#/play');
  await C.page.waitForSelector('.pl-rk[data-q="solo"] .tro', { timeout: 15000 });
  await C.page.waitForTimeout(1500);
  ok(await C.page.locator('.toast >> text=Temporada nova!').count() === 0, 'aviso da temporada nova só uma vez');
});

await step('amigos: chat só com mensagens prontas, aviso chega na hora', async () => {
  for (const [p, f] of [[A, B], [B, A], [C, D], [D, C]]) {
    await p.page.evaluate(async u => { const s = window.__fluente.app.s; s.social.on = true; s.social.friends = [u]; await (await import('/js/online/net.js')).syncFriends(true); }, f.uid);
  }
  await go(A, `#/chat/${B.uid}`);
  await A.page.waitForSelector('.ch-chip');
  ok(!(await A.page.locator('.ch input, .ch textarea').count()), 'sem campo de texto livre');
  ok(!(await A.page.locator('.al-cta, #ch-al').count()), 'conversa: sem cartão "Ative os avisos"');
  // Avisos sem ligar nada: o 1º toque na conversa já pede a permissão do aparelho, uma vez só.
  await A.page.evaluate(() => {
    const N = window.Notification; localStorage.removeItem('fluente2027.alask'); window.__askN = 0;
    window.__permD = Object.getOwnPropertyDescriptor(N, 'permission'); window.__rp = N.requestPermission;
    Object.defineProperty(N, 'permission', { configurable: true, get: () => 'default' });
    N.requestPermission = () => { window.__askN++; return Promise.resolve('default'); };
  });
  try {
    await A.page.click('[data-cat="convite"]');
    await A.page.click('[data-cat="convite"]');
    ok(await A.page.evaluate(() => window.__askN) === 1, 'conversa: 1º toque pede a permissão sozinho (uma vez só)');
  } finally {
    await A.page.evaluate(() => { const N = window.Notification; if (window.__permD) Object.defineProperty(N, 'permission', window.__permD); else delete N.permission; N.requestPermission = window.__rp; });
  }
  await go(B, '#/home');
  await A.page.click('[data-cat="convite"]');
  await A.page.click('[data-send="play"]');
  await A.page.waitForSelector('.ch-b.me', { timeout: 10000 });
  await B.page.waitForSelector('#tabs .tab-n', { timeout: 15000 });
  await go(B, '#/social');
  await B.page.waitForSelector('.so-row.new', { timeout: 15000 });
  await go(B, `#/chat/${A.uid}`);
  await B.page.waitForSelector('.ch-b.them', { timeout: 10000 });
  ok(/Wanna play\?/.test(await B.page.locator('.ch-b.them').first().innerText()), 'mensagem chegou');
  await B.page.click('[data-cat="reacao"]');
  await B.page.click('[data-send="e_fire"]');
  await A.page.waitForSelector('.ch-b.them.emo', { timeout: 10000 });
  await B.page.click('[data-cat="convite"]');
  await B.page.click('[data-send="play_g"]');
  await B.page.waitForSelector('.modal [data-g="rain"]');
  await B.page.click('.modal [data-g="rain"]');
  await A.page.waitForFunction(() => /Chuva de palavras/.test(document.querySelector('.ch-list').innerText), null, { timeout: 10000 });
  // App aberto em segundo plano: a mensagem vira notificação do sistema na hora.
  await go(B, '#/home');
  await B.page.evaluate(() => {
    window.__shown = [];
    Object.defineProperty(document, 'visibilityState', { get: () => 'hidden', configurable: true });
    Object.defineProperty(Notification, 'permission', { get: () => 'granted', configurable: true });
    navigator.serviceWorker.getRegistration = () => Promise.resolve({ showNotification: (t, o) => { window.__shown.push({ t, ...o }); return Promise.resolve(); } });
  });
  try {
    const toastsBefore = await B.page.locator('.toast').count();
    await A.page.click('[data-cat="convite"]');
    await A.page.click('[data-send="play"]');
    await B.page.waitForFunction(() => window.__shown.length > 0, null, { timeout: 15000 });
    const sh = await B.page.evaluate(() => window.__shown[0]);
    ok(/Wanna play\?/.test(sh.body) && /#\/chat\//.test(sh.data.url), 'em segundo plano: notificação do sistema com a mensagem: ' + sh.body);
    ok(await B.page.locator('.toast').count() <= toastsBefore, 'em segundo plano: sem toast escondido');
  } finally {
    await B.page.evaluate(() => { delete document.visibilityState; delete Notification.permission; });
  }
});

// Toca em botões do jogo até aparecer o seletor (fim da rodada).
async function tapUntil(p, sel, ms) {
  const stop = Date.now() + ms;
  while (Date.now() < stop && !(await p.page.locator(sel).count())) {
    try {
      const bs = p.page.locator('.gm-body button:visible, .gm-body [data-a]:visible');
      const n = await bs.count();
      if (n) await bs.nth(Math.floor(Math.random() * n)).click({ timeout: 500, force: true });
    } catch { /* a tela mudou */ }
    await p.page.waitForTimeout(250);
  }
  await p.page.waitForSelector(sel, { timeout: 30000 });
}

await step('novidades dos amigos com reação (e o aviso chega)', async () => {
  await A.page.evaluate(async () => { const m = await import('/js/online/feed.js'); await m.postFeed('level', '', 7); });
  await go(A, '#/home');
  await go(B, '#/home'); await go(B, '#/social');
  await B.page.waitForSelector('.fd:not(.own) [data-react="fire"]', { timeout: 15000 });
  ok(/nível 7/.test(await B.page.locator('.fd:not(.own)').first().innerText()), 'novidade da Ana não apareceu');
  await B.page.click('.fd:not(.own) [data-react="fire"]');
  await B.page.waitForSelector('.fd:not(.own) [data-react="fire"].on', { timeout: 10000 });
  await A.page.locator('.toast', { hasText: 'reagiu' }).waitFor({ timeout: 15000 });
  await go(A, '#/social');
  await A.page.waitForSelector('.fd.own .fd-c', { timeout: 15000 });
});

await step('dupla de estudo e desafio com qualquer jogo (eu agora, amigo depois)', async () => {
  for (const p of [A, B]) await p.page.evaluate(async () => { const s = await import('/js/state.js'); s.addXP(30); const f = await import('/js/online/feed.js'); f.pushDayXP(true); });
  await A.page.waitForTimeout(1500);
  await go(A, `#/chat/${B.uid}`);
  await A.page.waitForSelector('#ch-duo:not([hidden]) .ch-ds', { timeout: 15000 });
  ok(/1\s*dia juntos/.test(await A.page.locator('.ch-ds').innerText()), 'sequência em dupla: ' + await A.page.locator('.ch-ds').innerText());
  await go(B, '#/home');
  await A.page.click('.ch-head [data-play]');
  await A.page.click('.modal [data-pm="chal"]');
  await A.page.waitForSelector('.modal [data-g="flash"]');
  await A.page.click('.modal [data-g="flash"]');
  await waitHash(A, /^#\/chal\/new\//, 10000);
  await A.page.click('[data-go]');
  await A.page.waitForSelector('.mp-live', { timeout: 15000 });
  await tapUntil(A, 'text=Desafio enviado', 75000 / SPEED + 20000);
  const tb = B.page.locator('.toast', { hasText: 'te desafiou' }).locator('.t-act');
  await tb.waitFor({ timeout: 15000 });
  await tb.click();
  await waitHash(B, /^#\/chal\/h/, 10000);
  await B.page.waitForSelector('.ch-target', { timeout: 15000 });
  await B.page.click('[data-go]');
  await B.page.waitForSelector('.mp-live', { timeout: 15000 });
  await tapUntil(B, '.mp-end h1', 75000 / SPEED + 20000);
  const tB = await B.page.locator('.mp-end h1').innerText();
  ok(/Vitória|Derrota|Empate/.test(tB), 'resultado do desafio: ' + tB);
  await A.page.locator('.toast', { hasText: 'respondeu seu desafio' }).locator('.t-act').click({ timeout: 15000 });
  await A.page.waitForSelector('.mp-end h1', { timeout: 15000 });
  const tA = await A.page.locator('.mp-end h1').innerText();
  ok((/Vitória/.test(tA) && /Derrota/.test(tB)) || (/Derrota/.test(tA) && /Vitória/.test(tB)) || (/Empate/.test(tA) && /Empate/.test(tB)), `resultados batem: ${tA} / ${tB}`);
});

await step('convite: sala com amigo, quem convidou começa, revanche', async () => {
  await go(A, `#/chat/${B.uid}`);
  await A.page.waitForSelector('.ch-head [data-play]');
  await go(B, '#/home');
  await A.page.click('.ch-head [data-play]');
  await A.page.click('.modal [data-pm="bots"]');
  await A.page.waitForSelector('.modal .pl-lvb.lv-f');
  ok(await A.page.locator('.modal .pl-lvb').count() === 3, 'juntos x robôs pergunta a dificuldade');
  await A.page.locator('.modal button', { hasText: 'Cancelar' }).click();
  await A.page.waitForSelector('.modal', { state: 'detached' });
  ok(/#\/chat\//.test(await A.page.evaluate(() => location.hash)), 'cancelar não cria sala');
  await A.page.click('.ch-head [data-play]');
  await A.page.click('.modal [data-pm="vs"]');
  const ha = await waitHash(A, /^#\/match\/c/, 15000);
  await A.page.waitForSelector('[data-tell]', { timeout: 10000 });
  ok(true, 'sala esperando o amigo: botão "Avisar no WhatsApp"');
  const tb = B.page.locator('.toast', { hasText: 'te chamou para jogar' }).locator('.t-act');
  await tb.waitFor({ timeout: 15000 });
  // O aviso para o celular (robô) leva a sala junto, para abrir direto nela.
  const al = await B.page.evaluate(async a => { const c = await import('/js/cloud.js'); return c.fsGet(`alerts/${c.myUid()}_${a}_inv`); }, A.uid);
  ok(al && al.x === 'm:' + ha.split('/')[2], 'aviso do convite guarda a sala: ' + JSON.stringify(al));
  await tb.click();
  const hb = await waitHash(B, /^#\/match\/c/, 15000);
  ok(ha === hb, 'mesma sala');
  await A.page.waitForSelector('[data-start]:not([disabled])', { timeout: 15000 });
  ok(await A.page.locator('[data-tell]').count() === 0, 'amigo entrou: some o "Avisar no WhatsApp"');
  // Quem já viu o convite na tela não recebe o mesmo aviso de novo no celular.
  await B.page.waitForFunction(async a => { const c = await import('/js/cloud.js'); return !(await c.fsGet(`alerts/${c.myUid()}_${a}_inv`).catch(() => null)); }, A.uid, { timeout: 15000, polling: 1000 });
  ok(true, 'aviso já visto foi apagado (o robô não repete)');
  await A.page.click('[data-start]');
  const t = await playMatch([A, B]);
  ok(t.every(x => /Vitória|Derrota|Empate/.test(x)), 'fim');
  await A.page.click('[data-rematch]');
  await B.page.waitForSelector('[data-accept]', { timeout: 15000 });
  await B.page.click('[data-accept]');
  const [r1, r2] = [await waitHash(A, /^#\/match\/c/, 10000), await waitHash(B, /^#\/match\/c/, 10000)];
  ok(r1 === r2 && r1 !== ha, 'revanche numa sala nova');
  await A.page.waitForSelector('[data-start]', { timeout: 15000 });
});

await step('dupla ranqueada: dupla formada contra 2 pessoas aleatórias', async () => {
  await go(A, '#/play/duo');
  await A.page.waitForSelector(`[data-pick="${B.uid}"]`, { timeout: 15000 });
  await go(B, '#/home');
  await A.page.click(`[data-pick="${B.uid}"]`);
  const td = B.page.locator('.toast', { hasText: 'dupla' }).locator('.t-act');
  await td.waitFor({ timeout: 15000 });
  await td.click();
  await waitHash(B, /^#\/play\/duo\//, 10000);
  await A.page.waitForSelector('[data-go]', { timeout: 15000 });
  await A.page.click('[data-go]');
  await go(C, '#/play/duo'); await go(D, '#/play/duo');
  await C.page.click('[data-random]'); await D.page.click('[data-random]');
  const hs = await Promise.all([A, B, C, D].map(p => waitHash(p, /^#\/match\/m/, 60000)));
  ok(new Set(hs).size === 1, 'os quatro na mesma partida: ' + hs.join(' '));
  const m = await dbGet(A, `matches/${hs[0].split('/')[2]}`);
  ok(Object.keys(m.pl).length === 4 && m.tm[A.uid] === m.tm[B.uid] && m.tm[C.uid] === m.tm[D.uid] && m.tm[A.uid] !== m.tm[C.uid], 'times certos');
  ok(m.pre[0] === true && m.pre[1] === false, 'dupla formada x aleatória');
  const t = await playMatch([A, B, C, D]);
  ok(t[0] === t[1] && t[2] === t[3], 'mesmo resultado no time: ' + t.join(','));
});

await step('tela que falhou ao baixar tenta de novo sozinha (sem tela de erro)', async () => {
  // Uma tela que esse jogador ainda não abriu (o navegador guarda módulo já carregado).
  const v = await A.page.evaluate(() => ['cert', 'exam', 'themes', 'pron', 'words', 'progress', 'search'].find(x => !performance.getEntriesByType('resource').some(e => e.name.includes(`/js/views/${x}.js`))));
  ok(v, 'tela ainda não aberta');
  let n = 0;
  await A.page.route(`**/js/views/${v}.js`, r => (n++ === 0 ? r.abort('aborted') : r.continue()));
  await go(A, `#/${v}`);
  await A.page.waitForFunction(() => document.querySelector('#view') && document.querySelector('#view').innerText.length > 40, null, { timeout: 10000 });
  await A.page.waitForTimeout(3500);
  await A.page.waitForSelector('#view', { timeout: 15000 });
  await A.page.unroute(`**/js/views/${v}.js`);
  const how = await A.page.evaluate(() => sessionStorage.getItem('fluente2027.reload') ? 'recarregou' : 'tentou de novo');
  console.log('  (tela ' + v + ': ' + how + ', pedidos ' + n + ')');
  ok(n >= 2, 'tentou de novo: ' + n);
  ok(await A.page.locator('#view', { hasText: 'Algo deu errado' }).count() === 0, 'sem tela de erro');
});
await step('sem erros nas páginas', async () => {
  const all = players.flatMap(p => p.errs.map(e => `${p.name}: ${e}`));
  ok(!all.length, all.slice(0, 5).join(' | '));
});

for (const p of players) await p.ctx.close();
await browser.close();
server.close();
if (emu) emu.kill();
console.log(results.join('\n'));
console.log(fails ? `\n❌ ${fails} falha(s)` : '\n✅ tudo certo no modo online');
process.exit(fails ? 1 : 0);
