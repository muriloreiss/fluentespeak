// Testa as regras do banco em tempo real (tools/database.rules.json) no simulador local do Firebase.
// Uso: com os simuladores ligados (tests/online/emu.mjs ou firebase emulators:start em tests/emu):
//   node tests/online/rules.mjs
const DB = 'http://127.0.0.1:9000', NS = 'ns=fluente-2027-default-rtdb';
const AUTH = 'http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:';
let fails = 0, oks = 0;
const ok = (c, m) => { if (c) oks++; else { fails++; console.log('FAIL', m); } };

async function user(name) {
  const r = await fetch(`${AUTH}signUp?key=fake`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: `${name}${Date.now()}${Math.random().toString(36).slice(2, 6)}@teste.local`, password: 'teste123', returnSecureToken: true }) });
  const j = await r.json();
  return { uid: j.localId, tok: j.idToken, name };
}
async function req(u, method, path, body) {
  const r = await fetch(`${DB}/${path}.json?${NS}${u ? '&auth=' + u.tok : ''}`, { method, ...(body === undefined ? {} : { body: JSON.stringify(body), headers: { 'Content-Type': 'application/json' } }) });
  const txt = await r.text();
  return { s: r.status, j: txt ? JSON.parse(txt) : null };
}
const SV = { '.sv': 'timestamp' };

const [A, B, C, D] = await Promise.all(['ana', 'bia', 'caio', 'davi'].map(user));
const now = Date.now();

// lista de amigos no servidor (só o dono grava e lê)
ok((await req(A, 'PUT', `friends/${A.uid}`, { [B.uid]: true })).s === 200, 'grava a própria lista de amigos');
ok((await req(B, 'PUT', `friends/${B.uid}`, { [A.uid]: true })).s === 200, 'lista de amigos da Bia');
ok((await req(C, 'PUT', `friends/${A.uid}`, { [C.uid]: true })).s !== 200, 'não mexe na lista dos outros');
ok((await req(C, 'GET', `friends/${A.uid}`)).s !== 200, 'lista de amigos é privada');
ok((await req(C, 'PATCH', `friends/${C.uid}`, { 'x y': 'sim' })).s !== 200, 'lista com lixo recusada');

// presença e relógio
ok((await req(A, 'PUT', `presence/${A.uid}`, { t: SV, st: 'idle' })).s === 200, 'presença própria');
ok((await req(B, 'PUT', `presence/${A.uid}`, { t: SV })).s !== 200, 'presença de outro bloqueada');
ok((await req(B, 'GET', `presence/${A.uid}`)).s === 200, 'ler presença');
ok((await req(null, 'GET', `presence/${A.uid}`)).s !== 200, 'sem login não lê');
const ck = await req(A, 'PUT', `clock/${A.uid}`, SV);
ok(ck.s === 200 && typeof ck.j === 'number' && Math.abs(ck.j - Date.now()) < 5000, 'relógio devolve a hora do servidor: ' + JSON.stringify(ck.j));

// fila solo
const qa = { u: [A.uid], r: 1000, lv: 2, t: SV, n: 'Ana' };
ok((await req(A, 'PUT', `queue/solo/${A.uid}`, qa)).s === 200, 'entra na fila');
ok((await req(B, 'PUT', `queue/solo/${A.uid}`, { ...qa, u: [B.uid] })).s !== 200, 'não grava a fila de outro');
ok((await req(B, 'PUT', `queue/solo/${B.uid}`, { u: [B.uid], r: 1020, lv: 2, t: SV, n: 'Bia' })).s === 200, 'B entra na fila');
ok((await req(B, 'GET', 'queue/solo')).s === 200, 'lê a fila');
ok((await req(A, 'PUT', `queue/solo/${A.uid}`, { ...qa, x: 1 })).s !== 200, 'campo estranho na fila recusado');
const mid = 'm' + now.toString(36);
const match = { q: 'solo', rk: true, seed: 123, t0: SV, lv: 2, host: B.uid, opts: ['flash', 'rain', 'pairs', 'gap'], tm: { [A.uid]: 0, [B.uid]: 1 }, pl: { [A.uid]: { n: 'Ana', r: 1000 }, [B.uid]: { n: 'Bia', r: 1020 } } };
ok((await req(B, 'PATCH', '', { [`queue/solo/${A.uid}/m`]: mid, [`queue/solo/${B.uid}/m`]: mid, [`matches/${mid}`]: match })).s === 200, 'B cria a partida e marca as duas entradas');
ok((await req(C, 'PATCH', '', { [`queue/solo/${A.uid}/m`]: 'outra', [`matches/outra${now}`]: { ...match, pl: { [C.uid]: { n: 'Caio' } } } })).s !== 200, 'não rouba quem já foi pareado');
ok((await req(C, 'PUT', `queue/solo/${D.uid}/m`, 'x')).s !== 200, 'não marca entrada que não existe');
// partida
ok((await req(A, 'GET', `matches/${mid}`)).s === 200, 'jogador lê a partida');
ok((await req(C, 'GET', `matches/${mid}`)).s !== 200, 'quem não joga não lê');
ok((await req(A, 'PUT', `matches/${mid}/j/${A.uid}`, SV)).s === 200, 'entrou (j)');
ok((await req(A, 'PUT', `matches/${mid}/v/${A.uid}`, { g: 'flash', t: SV })).s === 200, 'voto próprio');
ok((await req(A, 'PUT', `matches/${mid}/v/${B.uid}`, { g: 'flash', t: SV })).s !== 200, 'não vota pelo outro');
ok((await req(A, 'PUT', `matches/${mid}/s/${A.uid}`, 37)).s === 200, 'placar próprio');
ok((await req(A, 'PUT', `matches/${mid}/s/${A.uid}`, 999999)).s !== 200, 'placar absurdo recusado');
ok((await req(A, 'PUT', `matches/${mid}/f/${A.uid}`, 40)).s === 200, 'placar final');
ok((await req(A, 'POST', `matches/${mid}/ch`, { u: A.uid, k: 'gg', t: SV })).s === 200, 'reação na partida');
ok((await req(A, 'POST', `matches/${mid}/ch`, { u: A.uid, k: 'Qualquer texto livre!', t: SV })).s !== 200, 'texto livre recusado');
ok((await req(A, 'POST', `matches/${mid}/ch`, { u: B.uid, k: 'gg', t: SV })).s !== 200, 'não fala pelo outro');
ok((await req(A, 'PUT', `matches/${mid}/seed`, 5)).s !== 200, 'não muda a semente depois');
// ranking: fase 1 (pré-desconta) e fase 2 (resultado)
const S = 's6';
ok((await req(A, 'PUT', `ratings/${S}/${A.uid}/solo`, { r: 990, rb: 1000, n: 1, w: 0, l: 1, last: mid, pend: true })).s === 200, 'ranking fase 1');
ok((await req(A, 'PUT', `ratings/${S}/${A.uid}/solo`, { r: 1030, rb: 1000, n: 1, w: 1, l: 0, last: mid, pend: false })).s !== 200, 'resultado antes de 30 s recusado');
ok((await req(A, 'PUT', `ratings/${S}/${A.uid}/solo`, { r: 990, rb: 990, n: 2, w: 0, l: 2, last: mid, pend: true })).s !== 200, 'mesma partida duas vezes recusada');
ok((await req(C, 'PUT', `ratings/${S}/${C.uid}/solo`, { r: 990, rb: 1000, n: 1, w: 0, l: 1, last: mid, pend: true })).s !== 200, 'quem não jogou não pontua');
ok((await req(B, 'PUT', `ratings/${S}/${B.uid}/solo`, { r: 1200, rb: 1020, n: 1, w: 0, l: 1, last: mid, pend: true })).s !== 200, 'fase 1 não pode subir a nota');
// partida antiga (t0 no passado) para testar a fase 2
const old = 'o' + now.toString(36);
ok((await req(C, 'PUT', `matches/${old}`, { ...match, host: C.uid, t0: now - 40000, pl: { [C.uid]: { n: 'Caio', r: 1000 }, [D.uid]: { n: 'Davi', r: 1000 } }, tm: { [C.uid]: 0, [D.uid]: 1 } })).s === 200, 'partida antiga criada');
ok((await req(C, 'PUT', `ratings/${S}/${C.uid}/solo`, { r: 985, rb: 1000, n: 1, w: 0, l: 1, last: old, pend: true })).s === 200, 'fase 1 (C)');
ok((await req(C, 'PUT', `ratings/${S}/${C.uid}/solo`, { r: 1090, rb: 1000, n: 1, w: 1, l: 0, last: old, pend: false })).s !== 200, 'resultado acima de +60 recusado');
ok((await req(C, 'PUT', `ratings/${S}/${C.uid}/solo`, { r: 1020, rb: 1000, n: 1, w: 1, l: 0, last: old, pend: false })).s === 200, 'resultado aceito');
ok((await req(D, 'GET', `ratings/${S}`, undefined)).s === 200, 'ranking é público para quem tem conta');
const top = await req(D, 'GET', `ratings/${S}?orderBy=${encodeURIComponent('"solo/r"')}&limitToLast=10`.replace('?', '&').replace(/^/, ''));
ok(top.s === 200 || top.s === 400, 'consulta ordenada');
// troféus: fase 1 só desconta (até 40), fase 2 até ±40, não some, não inventa, herança de metade
const rd = (o) => ({ r: 985, rb: 1000, n: 1, w: 0, l: 1, pend: true, ...o });
ok((await req(B, 'PUT', `ratings/${S}/${B.uid}/solo`, rd({ rb: 1020, r: 1010, t: 10, tb: 0, last: mid }))).s !== 200, 'fase 1 não pode ganhar troféus');
ok((await req(B, 'PUT', `ratings/${S}/${B.uid}/solo`, rd({ rb: 1020, r: 1010, t: 480, tb: 500, last: mid }))).s !== 200, 'não começa com troféus inventados');
ok((await req(B, 'PUT', `ratings/${S}/${B.uid}/solo`, rd({ rb: 1020, r: 1010, t: 0, tb: 0, last: mid }))).s === 200, 'fase 1 com troféus');
ok((await req(D, 'PUT', `ratings/${S}/${D.uid}/solo`, rd({ t: 0, tb: 0, last: old }))).s === 200, 'fase 1 (D) com troféus');
ok((await req(D, 'PUT', `ratings/${S}/${D.uid}/solo`, { ...rd({ t: 45, tb: 0, last: old }), r: 1015, w: 1, l: 0, pend: false })).s !== 200, 'vitória acima de +40 troféus recusada');
ok((await req(D, 'PUT', `ratings/${S}/${D.uid}/solo`, { ...rd({ t: 30, tb: 5, last: old }), r: 1015, w: 1, l: 0, pend: false })).s !== 200, 'não muda o "antes" no resultado');
ok((await req(D, 'PUT', `ratings/${S}/${D.uid}/solo`, { ...rd({ t: 30, tb: 0, last: old }), r: 1015, w: 1, l: 0, pend: false })).s === 200, 'vitória +30 troféus aceita');
const old2 = 'p' + now.toString(36);
ok((await req(C, 'PUT', `matches/${old2}`, { ...match, host: C.uid, t0: now - 40000, pl: { [C.uid]: { n: 'Caio', r: 1000, tr: 0 }, [D.uid]: { n: 'Davi', r: 1000, tr: 30 } }, tm: { [C.uid]: 0, [D.uid]: 1 } })).s === 200, 'partida com troféus dos jogadores');
const d2 = { r: 1005, rb: 1015, n: 2, w: 1, l: 1, last: old2, pend: true };
ok((await req(D, 'PUT', `ratings/${S}/${D.uid}/solo`, d2)).s !== 200, 'versão sem troféus não apaga os troféus');
ok((await req(D, 'PUT', `ratings/${S}/${D.uid}/solo`, { ...d2, t: 0, tb: 0 })).s !== 200, 'não zera o "antes"');
ok((await req(D, 'PUT', `ratings/${S}/${D.uid}/solo`, { ...d2, t: 10, tb: 30 })).s === 200, 'segunda partida desconta a partir dos troféus atuais');
// temporada nova: troféus e patente recomeçam do zero (não herda nada da anterior)
ok((await req(C, 'PUT', `ratings/s4/${C.uid}/solo`, rd({ t: 0, tb: 0, last: old }))).s === 200, 'temporada s4 fase 1');
ok((await req(C, 'PUT', `ratings/s4/${C.uid}/solo`, { ...rd({ t: 30, tb: 0, last: old }), r: 1015, w: 1, l: 0, pend: false })).s === 200, 'temporada s4 com 30 troféus');
ok((await req(C, 'PUT', `ratings/s9/${C.uid}/solo`, rd({ t: 0, tb: 15, ps: 's4', last: old }))).s !== 200, 'temporada nova não herda troféus');
ok((await req(C, 'PUT', `ratings/s9/${C.uid}/solo`, rd({ t: 15, tb: 15, last: old }))).s !== 200, 'temporada nova não começa com troféus');
ok((await req(C, 'PUT', `ratings/s9/${C.uid}/solo`, rd({ t: 0, tb: 0, last: old }))).s === 200, 'temporada nova começa do zero');
ok((await req(A, 'PUT', `queue/solo/${A.uid}`, { ...qa, tr: 120 })).s === 200, 'troféus na fila');
ok((await req(A, 'PUT', `queue/solo/${A.uid}`, { ...qa, tr: -5 })).s !== 200, 'troféus negativos na fila recusados');
await req(A, 'DELETE', `queue/solo/${A.uid}`); // não deixa ninguém parado na fila do simulador
const topT = await fetch(`${DB}/ratings/${S}.json?${NS}&auth=${D.tok}&orderBy=${encodeURIComponent('"solo/t"')}&limitToLast=10`);
ok(topT.status === 200, 'ranking ordenado por troféus (índice)');
// convite (amistoso)
const inv = 'i' + now.toString(36);
ok((await req(A, 'PUT', `matches/${inv}`, { q: 'casual', rk: false, seed: 9, t0: SV, host: A.uid, opts: ['flash', 'rain'], inv: { [B.uid]: true }, tm: { [A.uid]: 0 }, pl: { [A.uid]: { n: 'Ana' } } })).s === 200, 'cria amistoso com convite');
ok((await req(B, 'GET', `matches/${inv}`)).s === 200, 'convidado lê');
ok((await req(B, 'PUT', `matches/${inv}/pl/${B.uid}`, { n: 'Bia' })).s === 200, 'convidado entra');
ok((await req(C, 'PUT', `matches/${inv}/pl/${C.uid}`, { n: 'Caio' })).s !== 200, 'sem convite não entra');
ok((await req(A, 'PUT', `matches/b${inv}`, { q: 'bots2', rk: false, seed: 9, t0: SV, host: A.uid, opts: ['flash', 'rain'], inv: { [B.uid]: true }, tm: { [A.uid]: 0, [B.uid]: 0 }, pl: { [A.uid]: { n: 'Ana' } }, bots: { b1: { n: 'Robô Byte', tm: 1, k: 1, d: 'd' }, b2: { n: 'Robô Pixel', tm: 1, k: 2, d: 'd' } } })).s === 200, 'amigos x robôs com dificuldade escolhida');
// chat de mensagens prontas
const cid = [A.uid, B.uid].sort().join('_');
ok((await req(A, 'POST', `chats/${cid}/m`, { u: A.uid, k: 'play', t: SV })).s === 200, 'mensagem pronta');
ok((await req(A, 'POST', `chats/${cid}/m`, { u: A.uid, k: 'play_g', a: 'rain', t: SV })).s === 200, 'mensagem com jogo');
ok((await req(A, 'POST', `chats/${cid}/m`, { u: A.uid, k: 'oi tudo bem', t: SV })).s !== 200, 'texto livre no chat recusado');
ok((await req(C, 'GET', `chats/${cid}`)).s !== 200, 'outro não lê a conversa');
ok((await req(C, 'POST', `chats/${cid}/m`, { u: C.uid, k: 'hi', t: SV })).s !== 200, 'outro não escreve na conversa');
ok((await req(B, 'GET', `chats/${cid}/m`)).s === 200, 'B lê a conversa');
ok((await req(A, 'PUT', `inbox/${B.uid}/${A.uid}`, { k: 'play', t: SV })).s === 200, 'avisa na caixa do amigo');
ok((await req(C, 'GET', `inbox/${B.uid}`)).s !== 200, 'caixa dos outros é privada');
ok((await req(B, 'DELETE', `inbox/${B.uid}/${A.uid}`)).s === 200, 'dono apaga o aviso');

// novidades (feed) e reações
const fp = await req(A, 'POST', `feed/${A.uid}`, { k: 'lesson', a: 'a1m01l1', t: SV });
ok(fp.s === 200 && fp.j && fp.j.name, 'publica novidade');
const fid = fp.j && fp.j.name;
ok((await req(A, 'POST', `feed/${A.uid}`, { k: 'lesson', a: 'Texto Livre <b>!', t: SV })).s !== 200, 'novidade com texto livre recusada');
ok((await req(B, 'POST', `feed/${A.uid}`, { k: 'level', n: 5, t: SV })).s !== 200, 'não publica no feed dos outros');
ok((await req(B, 'GET', `feed/${A.uid}`)).s === 200, 'amigo lê as novidades');
ok((await req(null, 'GET', `feed/${A.uid}`)).s !== 200, 'sem conta não lê');
ok((await req(B, 'PUT', `feed/${A.uid}/${fid}/r/${B.uid}`, 'fire')).s === 200, 'reage');
ok((await req(B, 'PUT', `feed/${A.uid}/${fid}/r/${B.uid}`, 'xingamento')).s !== 200, 'reação inválida recusada');
ok((await req(B, 'PUT', `feed/${A.uid}/${fid}/r/${C.uid}`, 'fire')).s !== 200, 'não reage pelo outro');
ok((await req(B, 'PUT', `feed/${A.uid}/naoexiste/r/${B.uid}`, 'fire')).s !== 200, 'não reage a novidade que não existe');
ok((await req(B, 'DELETE', `feed/${A.uid}/${fid}/r/${B.uid}`)).s === 200, 'tira a reação');
const q = await (async () => { const r = await fetch(`http://127.0.0.1:9000/feed/${A.uid}.json?ns=fluente-2027-default-rtdb&auth=${B.tok}&orderBy=${encodeURIComponent('"t"')}&limitToLast=5`); return { s: r.status }; })();
ok(q.s === 200, 'consulta ordenada do feed: ' + q.s);
// XP de cada dia (dupla de estudo)
ok((await req(A, 'PUT', `days/${A.uid}/20438`, 55)).s === 200, 'grava XP do dia');
ok((await req(A, 'PUT', `days/${A.uid}/abc`, 55)).s !== 200, 'dia inválido recusado');
ok((await req(B, 'PUT', `days/${A.uid}/20438`, 999)).s !== 200, 'não grava o dia dos outros');
ok((await req(B, 'GET', `days/${A.uid}`)).s === 200, 'amigo lê os dias');
// desafio com qualquer jogo
const ch = 'h' + now.toString(36);
const chal = { a: A.uid, b: B.uid, g: 'rain', seed: 7, lv: 1, sa: 120, t: SV, na: 'Ana' };
ok((await req(B, 'PUT', `chal/${ch}x`, chal)).s !== 200, 'não cria desafio em nome do outro');
ok((await req(A, 'PUT', `chal/${ch}`, { ...chal, b: A.uid })).s !== 200, 'não desafia a si mesmo');
ok((await req(A, 'PUT', `chal/${ch}`, chal)).s === 200, 'cria desafio');
ok((await req(C, 'GET', `chal/${ch}`)).s !== 200, 'outro não vê o desafio');
ok((await req(B, 'GET', `chal/${ch}`)).s === 200, 'desafiado vê');
ok((await req(A, 'PATCH', `chal/${ch}`, { sb: 0, tb: SV })).s !== 200, 'quem desafiou não grava o placar do outro');
ok((await req(B, 'PATCH', `chal/${ch}`, { sa: 0 })).s !== 200, 'desafiado não muda o placar de quem desafiou');
ok((await req(B, 'PATCH', `chal/${ch}`, { sb: 130, tb: SV })).s === 200, 'desafiado grava o placar');
ok((await req(B, 'PATCH', `chal/${ch}`, { sb: 999, tb: SV })).s !== 200, 'placar só uma vez');
ok((await req(A, 'POST', `chats/${cid}/m`, { u: A.uid, k: 'chal', a: ch, t: SV })).s === 200, 'desafio vai na conversa');

// quem NÃO é amigo não vê nem manda nada
ok((await req(C, 'PUT', `presence/${C.uid}`, { t: SV })).s === 200, 'Caio marca presença');
ok((await req(C, 'GET', `presence/${A.uid}`)).s !== 200, 'estranho não vê se você está online');
ok((await req(C, 'GET', `feed/${A.uid}`)).s !== 200, 'estranho não lê suas novidades');
ok((await req(C, 'GET', `days/${A.uid}`)).s !== 200, 'estranho não vê seu XP do dia');
const fp2 = await req(A, 'POST', `feed/${A.uid}`, { k: 'goal', t: SV });
ok((await req(C, 'PUT', `feed/${A.uid}/${fp2.j && fp2.j.name}/r/${C.uid}`, 'fire')).s !== 200, 'estranho não reage');
ok((await req(C, 'PUT', `inbox/${A.uid}/${C.uid}`, { k: 'play', t: SV })).s !== 200, 'estranho não manda aviso');
const cid2 = [A.uid, C.uid].sort().join('_');
ok((await req(C, 'POST', `chats/${cid2}/m`, { u: C.uid, k: 'hi', t: SV })).s !== 200, 'estranho não puxa conversa');
ok((await req(C, 'PUT', `chal/z${now.toString(36)}`, { a: C.uid, b: A.uid, g: 'rain', seed: 1, lv: 0, sa: 5, t: SV })).s !== 200, 'estranho não desafia');
ok((await req(B, 'GET', `presence/${A.uid}`)).s === 200, 'amiga vê a presença');

console.log(`${oks} ok, ${fails} falhas`);
process.exit(fails ? 1 : 0);
