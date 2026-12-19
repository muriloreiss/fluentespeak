// Testes da lógica central: node --test tests/unit
import test from 'node:test';
import assert from 'node:assert/strict';
import { schedule, retrievability, interval, initS, isValidCard } from '../../js/core/fsrs.js';
import { normalize, checkAnswer, lemmas, lookup, lookupPhrase, findFocus, words, diffMark, tokens } from '../../js/core/text.js';
import { scoreSpeech, matchScore, bestOption, phoneKey } from '../../js/core/scoring.js';
import { levelInfo, xpForLevel, creditDay, streakNow, dailyMissions, missionProgress, checkAchievements, ACH } from '../../js/core/gamify.js';
import { lessonQueue, planSession, dueList, pickType, reviewSpec, canDo } from '../../js/core/session.js';
import { defaultState, sanitize, createStore, makeBackup, readBackup, toCode, fromCode, mergeStates, isBlank, studyAmount } from '../../js/core/store.js';
import { coverage, cumCoverage, projection, skillLevel, pathHours, avgMinutes } from '../../js/core/stats.js';
import { checkWriting, usedPhrases, wordCount } from '../../js/core/writecheck.js';
import { dayNum, rng, shuffle, hash, esc, md } from '../../js/core/util.js';
import { parseLRC, alignTimes, cleanTitle, cleanAuthor } from '../../js/core/lyrics.js';
import { weekStart, weekId, weekXP, challenges, newCode, cleanCode } from '../../js/core/social.js';
import { looksPortuguese, joinParts } from '../../js/media/voice.js';

test('FSRS: item novo, revisões e lapsos', () => {
  const c0 = schedule(null, 3, 100);
  assert.equal(c0[0], 101, 'primeira revisão no dia seguinte');
  assert.ok(Math.abs(c0[1] - initS(3)) < 0.01);
  assert.ok(isValidCard(c0));
  const c1 = schedule(c0, 3, 101);
  assert.ok(c1[1] > c0[1], 'estabilidade cresce com acerto');
  assert.ok(c1[0] > 102, 'intervalo aumenta');
  const c2 = schedule(c1, 3, c1[0]);
  assert.ok(c2[0] - c1[0] > c1[0] - 101, 'intervalos crescem');
  const lapse = schedule(c2, 1, c2[0]);
  assert.equal(lapse[4], 1, 'lapso contado');
  assert.equal(lapse[0], c2[0] + 1, 'errou: volta amanhã');
  assert.ok(lapse[1] <= c2[1]);
  assert.deepEqual(schedule(lapse, 3, lapse[5]), lapse, 'mesmo dia não muda o cartão');
  assert.ok(Math.abs(retrievability(10, 10) - 0.9) < 0.001, 'R = 90% quando t = S');
  assert.equal(interval(10), 10);
  const hard = schedule(c0, 2, 101), easy = schedule(c0, 4, 101);
  assert.ok(hard[1] < c1[1] && easy[1] > c1[1], 'difícil < bom < fácil');
});

test('Texto: normalização e correção de respostas', () => {
  assert.equal(normalize("I'm fine, thanks!"), 'i am fine thanks');
  assert.equal(normalize('I am 20 years old.'), normalize("I'm twenty years old"));
  assert.equal(normalize('My favourite colour'), normalize('my favorite color'));
  assert.equal(normalize('Im hungry'), normalize("I'm hungry"));
  assert.equal(normalize('It’s OK'), normalize("it's okay"));
  assert.ok(checkAnswer("I'm Brazilian.", ["I'm Brazilian."]).ok);
  assert.ok(checkAnswer('i am brazilian', ["I'm Brazilian."]).ok);
  const typo = checkAnswer("I'm Brazillian", ["I'm Brazilian."]);
  assert.ok(typo.ok && typo.typo, 'erro de digitação aceito com aviso');
  assert.ok(!checkAnswer('He work in a bank', ['He works in a bank.']).ok, 'gramática não é digitação');
  assert.ok(!checkAnswer('I think so', ['I thank so.'], { isWord: w => ['think', 'thank'].includes(w) }).ok);
  assert.ok(!checkAnswer('than', ['then'], { isWord: w => ['than', 'then'].includes(w) }).ok, 'outra palavra real não é digitação');
  assert.ok(checkAnswer('Water please', ['Water, please.']).ok);
  assert.ok(checkAnswer('I am fine thank you', ["I'm fine, thanks.", "I'm fine, thank you."]).ok, 'alternativas');
  assert.ok(checkAnswer('', ['x']).empty);
  assert.ok(!checkAnswer('I am from Brazil', ['I am from Canada.']).ok);
});

test('Texto: tokens, foco, lematização e dicionário', () => {
  assert.deepEqual(words("Hi! I'm Ana."), ['Hi', "I'm", 'Ana']);
  assert.deepEqual(findFocus("Hello! I'm Ana.", "I'm"), { start: 7, end: 10, text: "I'm" });
  assert.equal(findFocus('My mother is a teacher.', 'a').start, 13, 'foco "a" como palavra inteira');
  assert.equal(findFocus('Hello', 'bye'), null);
  assert.ok(lemmas('running').includes('run'));
  assert.ok(lemmas('went').includes('go'));
  assert.ok(lemmas('studies').includes('study'));
  assert.ok(lemmas('stopped').includes('stop'));
  const dict = { go: 'ir', 'give up': 'desistir', run: 'correr', 'a lot of': 'muito' };
  assert.equal(lookup(dict, 'Went').pt, 'ir');
  assert.equal(lookupPhrase(dict, ['She', 'gave', 'up', 'today'], 2).key, 'give up');
  assert.equal(lookupPhrase(dict, ['a', 'lot', 'of', 'fun'], 1).pt, 'muito');
  const marks = diffMark('I am from Canada', 'I am from Brazil.');
  assert.equal(marks.filter(t => t.w && !t.ok).map(t => t.t).join(), 'Brazil');
  assert.equal(tokens('Hi, you!').length, 4);
});

test('Pronúncia: nota palavra por palavra', () => {
  const perfect = scoreSpeech("I'm from Brazil.", [{ text: 'I am from Brazil', conf: 0.9 }]);
  assert.ok(perfect.score >= 95, 'frase certa ≈ 100');
  const miss = scoreSpeech('I think it is Thursday.', [{ text: 'I sink it is Thursday', conf: 0.8 }]);
  assert.ok(miss.score < 95 && miss.score > 50);
  assert.ok(miss.words.find(w => w.w === 'think').s < 0.9, 'palavra errada marcada');
  const best = scoreSpeech('Hello there.', [{ text: 'yellow bear', conf: 0.5 }, { text: 'hello there', conf: 0.6 }]);
  assert.equal(best.heard, 'hello there', 'usa a melhor alternativa');
  assert.equal(phoneKey('their'), phoneKey('there'));
  assert.equal(phoneKey('write'), phoneKey('right'));
  assert.equal(scoreSpeech('Hi.', []).score, 0);
});

test('Conversas: entende respostas livres', () => {
  const opts = [{ en: 'A coffee, please.', k: ['coffee'] }, { en: 'Can I have a tea, please?', k: ['tea'] }];
  assert.equal(bestOption([{ text: 'I would like a coffee' }], opts).i, 0);
  assert.equal(bestOption([{ text: 'tea please' }], opts).i, 1);
  assert.equal(bestOption([{ text: 'what time is it' }], opts), null);
  assert.ok(matchScore('a coffee please', 'A coffee, please.') > 0.9);
});

test('Gamificação: níveis, ofensiva com escudos e missões', () => {
  assert.equal(levelInfo(0).level, 1);
  assert.equal(levelInfo(xpForLevel(5)).level, 5);
  assert.ok(levelInfo(150).pct > 0 && levelInfo(150).pct < 1);
  const st = { count: 0, best: 0, lastDay: null, freezes: 0 };
  assert.equal(creditDay(st, 10).count, 1);
  assert.equal(creditDay(st, 10), null, 'mesmo dia não conta duas vezes');
  creditDay(st, 11); assert.equal(st.count, 2);
  st.freezes = 1;
  const r = creditDay(st, 13);
  assert.equal(r.used, 1); assert.equal(st.count, 3, 'escudo salvou a ofensiva');
  assert.equal(streakNow(st, 20), 0, 'quebrou sem escudos');
  creditDay(st, 20); assert.equal(st.count, 1); assert.equal(st.best, 3);
  const m1 = dailyMissions(500, 10), m2 = dailyMissions(500, 10);
  assert.deepEqual(m1, m2, 'missões do dia são estáveis');
  assert.equal(new Set(m1.map(m => m.id)).size, 3);
  for (let d = 0; d < 200; d++) { const ids = dailyMissions(d, 15).map(m => m.id); assert.ok(!(ids.includes('xp') && ids.includes('session'))); }
  assert.equal(missionProgress({ id: 'xp', n: 50 }, { xp: 80 }), 50);
  // Metas sob medida: nada impossível e sem repetir as de ontem.
  for (let d = 0; d < 300; d++) {
    const ctx = { salt: d * 7, due: 0, mic: false, audio: false, friends: 0 };
    const ids = dailyMissions(d, 10, ctx).map(m => m.id);
    assert.equal(ids.length, 3);
    assert.ok(!ids.some(i => ['reviews', 'speak', 'listen', 'social'].includes(i)), 'meta impossível: ' + ids);
    const ys = dailyMissions(d + 1, 10, { ...ctx, prev: ids }).map(m => m.id);
    assert.ok(ys.every(i => !ids.includes(i)), 'repetiu a meta de ontem');
  }
  const rv = dailyMissions(7, 20, { due: 12 }).find(m => m.id === 'reviews');
  if (rv) assert.ok(rv.n <= 12, 'revisão pede mais do que há');
  assert.notDeepEqual([0, 1, 2, 3, 4].map(k => dailyMissions(40, 10, { salt: k }).map(m => m.id).join()), Array(5).fill(dailyMissions(40, 10, { salt: 0 }).map(m => m.id).join()), 'pessoas diferentes recebem metas diferentes');
  assert.equal(missionProgress({ id: 'mins', n: 10 }, { secs: 330 }), 5);
  const s = defaultState(); s.cards.a = [1, 1, 5, 1, 0, 0];
  const got = checkAchievements(s, 1);
  assert.ok(got.some(a => a.id === 'first'));
  assert.equal(checkAchievements(s, 1).length, 0, 'conquista não repete');
  assert.ok(ACH.length >= 30);
});

test('Sessão: fila da lição e proporção de revisão', () => {
  const items = {};
  const lesson = { id: 'L', g: { t: 'x' }, items: [] };
  for (let i = 0; i < 8; i++) { const it = { id: 'i' + i, en: 'I am happy today friend.', pt: 'x', f: 'happy', gap: true, nw: 5, mf: true }; items[it.id] = it; lesson.items.push(it); }
  items.i1.f = 'today'; items.i2.f = 'friend'; items.i3.f = 'am';
  const q = lessonQueue({ lesson, ids: Object.keys(items), items, o: { speak: true }, rand: rng(1) });
  assert.equal(q[0].t, 'grammar');
  assert.equal(q.filter(x => x.t === 'intro').length, 8);
  for (const id of Object.keys(items)) assert.ok(q.filter(x => x.id === id && x.t !== 'intro').length >= 2, 'cada frase praticada 2+ vezes');
  assert.ok(q.some(x => x.t === 'match'));
  const noSpeak = lessonQueue({ lesson, ids: Object.keys(items), items, o: { speak: false }, rand: rng(2) });
  assert.ok(!noSpeak.some(x => x.t === 'speak' || x.t === 'speak_pt'), 'sem fala quando microfone indisponível');
  assert.ok(canDo('gap', { gap: true, nw: 3 }, {}) && !canDo('gap', { gap: false }, {}));
  assert.equal(pickType(1, { gap: false, nw: 1 }, { audio: false }), 'read_pick');
  const cards = {};
  for (let i = 0; i < 60; i++) cards['c' + i] = [i < 40 ? 50 : 70, 5, 5, 2, 0, 40];
  const plan = planSession({ cards, today: 50, goalMin: 10, newAvailable: 8 });
  const revTime = plan.reviews.length * 12, newTime = plan.newCount * 40;
  assert.ok(revTime / (revTime + newTime) >= 0.55, 'mais da metade é revisão');
  assert.equal(plan.due, 40);
  const fresh = planSession({ cards: {}, today: 1, goalMin: 10, newAvailable: 8 });
  assert.equal(fresh.reviews.length, 0); assert.ok(fresh.newCount >= 3);
  const few = planSession({ cards: { a: [99, 5, 5, 2, 0, 40], b: [99, 3, 5, 2, 0, 40] }, today: 50, goalMin: 10, newAvailable: 8 });
  assert.equal(few.reviews.length, 2, 'revisão antecipada quando não há vencidos');
  const back = {};
  for (let i = 0; i < 200; i++) back['b' + i] = [10, 5, 5, 2, 0, 5];
  const bp = planSession({ cards: back, today: 100, goalMin: 10, newAvailable: 8 });
  assert.ok(bp.backlog && bp.newCount === 0, 'muitos dias fora: só recuperação');
  assert.deepEqual(dueList({ x: [5, 1, 5, 1, 0, 4], y: [3, 1, 5, 1, 0, 2], z: [9, 1, 5, 1, 0, 2] }, 6), ['y', 'x']);
  const rs = reviewSpec([1, 40, 5, 3, 0, 0], { id: 'q', gap: true, nw: 4 }, { speak: true }, rng(3));
  assert.equal(rs.lvl, 3, 'cartão forte recebe exercício de produção');
});

test('Armazenamento: validação, backup corrompido e código', async () => {
  assert.throws(() => sanitize(null));
  const bad = sanitize({ cards: { ok: [1, 2, 3, 4, 0, 1], bad: [1, 'x'], worse: 7 }, xp: { total: -5, days: { 3: 10, 4: 'x' } }, settings: { theme: 'neon' }, profile: { goal: 7 }, streak: { freezes: 9 }, active: { q: 'no' } });
  assert.deepEqual(Object.keys(bad.cards), ['ok']);
  assert.equal(bad.xp.total, 0); assert.deepEqual(bad.xp.days, { 3: 10 });
  assert.equal(bad.settings.theme, 'system'); assert.equal(bad.profile.goal, 10);
  assert.equal(bad.streak.freezes, 2); assert.equal(bad.active, null);
  const mem = new Map();
  const storage = { getItem: k => (mem.has(k) ? mem.get(k) : null), setItem: (k, v) => mem.set(k, v), removeItem: k => mem.delete(k) };
  const st = createStore(storage);
  assert.equal(st.load().from, null);
  const s = defaultState(); s.xp.total = 321; s.profile.name = 'Ana';
  st.save(s); st.snapshot();
  assert.equal(st.load().state.xp.total, 321);
  mem.set('fluente2027.state', '{quebrado');
  const rec = st.load();
  assert.equal(rec.from, 'backup'); assert.equal(rec.state.profile.name, 'Ana', 'recupera da cópia de segurança');
  const ok = readBackup(makeBackup(s));
  assert.ok(ok.ok); assert.equal(ok.state.xp.total, 321);
  assert.ok(!readBackup('{"app":"outro"}').ok);
  assert.ok(!readBackup('isso não é json').ok);
  assert.ok(!readBackup('').ok);
  const code = await toCode(s);
  assert.ok(code.startsWith('FL'));
  const back = await fromCode(code);
  assert.ok(back.ok); assert.equal(back.state.profile.name, 'Ana');
  assert.ok(!(await fromCode('FL1:@@@')).ok);
  assert.ok(!(await fromCode('abc')).ok);
});

test('Estatísticas: compreensão, habilidades e cronograma', () => {
  assert.ok(cumCoverage(1000) > 0.79 && cumCoverage(1000) < 0.81);
  assert.ok(coverage([1, 2, 3]) > coverage([1, 2]));
  assert.ok(coverage(Array.from({ length: 1000 }, (_, i) => i + 1)) > 0.79);
  assert.equal(skillLevel(0).label, 'A1');
  assert.equal(skillLevel(900).label, 'B1');
  assert.equal(skillLevel(99999).label, 'C2');
  const pr = projection({ studiedH: 0, pathH: 0, avgMin: 30, today: 1000 });
  assert.equal(pr.length, 6);
  assert.ok(pr[0].day < pr[5].day);
  assert.ok(projection({ studiedH: 0, pathH: pathHours({ A1: 1, A2: 1 }), avgMin: 30, today: 1 })[1].done);
  assert.equal(avgMinutes({}, 10, 15), 15);
  assert.equal(Math.round(avgMinutes({ 1: 600, 2: 600, 3: 600, 4: 600 }, 4, 15)), 10);
});

test('Corretor de escrita: erros típicos sem falsos positivos', () => {
  const t = c => checkWriting(c).filter(x => !x.tip).map(x => x.msg).join(' | ');
  assert.match(t('I have 20 years.'), /Idade/);
  assert.match(t('He work in a bank.'), /-s/);
  assert.match(t('It depends of you.'), /depend on/);
  assert.match(t('I need some informations.'), /plural/);
  assert.match(t('Is raining today.'), /sujeito/);
  assert.match(t('Did you went there?'), /forma básica/);
  assert.match(t('i like monday.'), /maiúsc/);
  assert.match(t('She is a engineer.'), /an/);
  assert.equal(t('Does he work here? He works in a bank. I am 20 years old. It is raining.'), '');
  assert.equal(t('An hour ago I saw a university and an apple.'), '');
  assert.deepEqual(usedPhrases("Hi! I'm Ana. See you", ["I'm", 'See you', 'years old']), [true, true, false]);
  assert.equal(wordCount("Hi, I'm Ana."), 3);
});

test('Utilitários', () => {
  assert.equal(esc('<b>"x"</b>'), '&lt;b&gt;&quot;x&quot;&lt;/b&gt;');
  assert.equal(md('**oi** <i>'), '<b>oi</b> &lt;i&gt;');
  assert.equal(hash('abc'), hash('abc'));
  assert.notEqual(hash('abc'), hash('abd'));
  const r = rng(42), a = shuffle([1, 2, 3, 4, 5], r);
  assert.equal(a.length, 5); assert.deepEqual([...a].sort(), [1, 2, 3, 4, 5]);
  const d = dayNum(Date.UTC(2026, 0, 2, 12));
  assert.ok(Number.isInteger(d));
});

test('Letra sincronizada: LRC, alinhamento e título do vídeo', () => {
  const lrc = parseLRC('[00:10.00] Hello, my friend\n[00:15.50][01:15.50] I love this song\n[00:20.00]\n[00:21.00] See you tomorrow');
  assert.deepEqual(lrc.map(x => x.t), [10, 15.5, 21, 75.5]);
  const al = alignTimes(['Hello my friend', 'A line only I pasted', 'I love this song', 'See you tomorrow', 'I love this song'], lrc);
  assert.deepEqual(al.t, [10, 12.8, 15.5, 21, 75.5]);
  assert.equal(al.ratio, 0.8);
  assert.equal(alignTimes(['Nothing in common here', 'At all'], lrc).ratio, 0);
  assert.equal(cleanTitle('Lana Del Rey - Pretty When You Cry (Official Video) | HD'), 'Lana Del Rey - Pretty When You Cry');
  assert.equal(cleanAuthor('LanaDelReyVEVO'), 'LanaDelRey');
});

test('Fala: detecção de transcrição em português e junção de trechos', () => {
  for (const s of ['Prédio é uma cri', 'Olá', 'eu não sei', 'você está bem']) assert.ok(looksPortuguese(s), s);
  for (const s of ['pretty when I cry', 'I would like a café latte', 'Nice to meet you', 'I need two tickets please']) assert.ok(!looksPortuguese(s), s);
  assert.equal(joinParts(['pretty when', 'pretty when I cry']), 'pretty when I cry');
  assert.equal(joinParts(['I need two', 'tickets please']), 'I need two tickets please');
  assert.equal(joinParts(['all the pretty stars', 'stars']), 'all the pretty stars');
});
test('Progresso de dois aparelhos é juntado sem perder nada', () => {
  const A = defaultState(1000), B = defaultState(1000);
  A.updated = 1000; B.updated = 2000;
  A.profile.onboarded = true; B.profile.name = 'Murilo'; B.settings.theme = 'light';
  A.cards = { a: [10, 1, 5, 1, 0, 8] };
  B.cards = { a: [12, 2, 5, 2, 0, 9], b: [11, 1, 5, 1, 0, 9] };
  A.xp = { total: 50, days: { 8: 50 } }; B.xp = { total: 30, days: { 9: 30 } };
  A.daily = { ...A.daily, day: 9, xp: 20, speak: 3, claimed: ['speak'] };
  B.daily = { ...B.daily, day: 9, reviews: 10, claimed: ['reviews'] };
  A.missions = { day: 9, list: [{ id: 'speak', n: 3 }, { id: 'reviews', n: 10 }, { id: 'games', n: 1 }] }; B.missions = A.missions;
  A.goals = { 8: { list: [{ id: 'xp', n: 40, p: 40 }], done: ['xp'], all: false }, 9: { list: [{ id: 'speak', n: 3, p: 3 }], done: ['speak'], all: false } };
  B.goals = { 9: { list: [{ id: 'speak', n: 3, p: 1 }], done: ['reviews'], all: false } };
  A.streak = { count: 4, best: 4, lastDay: 9, freezes: 1 }; B.streak = { count: 3, best: 6, lastDay: 8, freezes: 0 };
  A.achievements = { first: 8 }; B.achievements = { first: 9, lesson1: 9 };
  A.progress.lessons = { l1: { n: 8, done: 8 } }; B.progress.lessons = { l1: { n: 5, done: 0 }, l2: { n: 3, done: 0 } };
  A.yt = [{ id: 'v1', lines: [] }]; B.yt = [{ id: 'v2', lines: [] }];
  A.profile.photo = 'data:image/jpeg;base64,AAAA'; A.profile.photoAt = 500;
  const m = mergeStates(A, B);
  assert.equal(m.updated, 2000);
  assert.deepEqual(m.cards.a, [12, 2, 5, 2, 0, 9], 'fica a revisão mais recente');
  assert.ok(m.cards.b);
  assert.deepEqual(m.xp.days, { 8: 50, 9: 30 });
  assert.equal(m.xp.total, 80);
  assert.equal(m.daily.speak, 3); assert.equal(m.daily.reviews, 10);
  assert.deepEqual(m.daily.claimed.sort(), ['reviews', 'speak']);
  assert.deepEqual(m.goals[9].done.sort(), ['reviews', 'speak']);
  assert.equal(m.goals[9].list[0].p, 3);
  assert.ok(m.goals[8]);
  assert.equal(m.streak.count, 4); assert.equal(m.streak.best, 6);
  assert.equal(m.achievements.first, 8); assert.equal(m.achievements.lesson1, 9);
  assert.equal(m.progress.lessons.l1.done, 8); assert.equal(m.progress.lessons.l1.n, 8); assert.ok(m.progress.lessons.l2);
  assert.deepEqual(m.yt.map(p => p.id).sort(), ['v1', 'v2']);
  assert.equal(m.settings.theme, 'light', 'preferências: vale a mais recente');
  assert.equal(m.profile.name, 'Murilo'); assert.equal(m.profile.onboarded, true);
  assert.equal(m.profile.photo, 'data:image/jpeg;base64,AAAA', 'foto escolhida no outro aparelho não se perde');
  // Juntar de novo não muda nada (estável)
  const again = mergeStates(m, B);
  assert.deepEqual({ ...again, updated: 0 }, { ...m, updated: 0 });
  // Foto inválida é descartada
  assert.equal(sanitize({ ...A, profile: { ...A.profile, photo: 'javascript:alert(1)' } }).profile.photo, '');
});
test('Nível do teste de nivelamento: vale o mais alto entre os aparelhos (nada volta a trancar)', () => {
  const a = defaultState(1000); a.updated = 1000; a.profile.placed = 'B1';
  const b = defaultState(1000); b.updated = 5000; b.profile.placed = 'A2';
  assert.equal(mergeStates(a, b).profile.placed, 'B1');
  assert.equal(mergeStates(b, a).profile.placed, 'B1');
  const c = defaultState(1000); c.updated = 9000; c.profile.placed = null;
  assert.equal(mergeStates(a, c).profile.placed, 'B1');
  const d = defaultState(1000); d.updated = 9000; d.profile.placed = 'B2';
  assert.equal(mergeStates(a, d).profile.placed, 'B2');
});
test('Progresso nunca some: conta vazia, apagar de propósito e cópias no aparelho', () => {
  // Aparelho com estudo + conta criada vazia em outro lugar (o caso que apagava tudo ao entrar)
  const dev = defaultState(1000); dev.updated = 1000; dev.profile.onboarded = true;
  dev.xp = { total: 120, days: { 5: 120 } }; dev.progress.lessons = { a1m01l1: { n: 8, done: 5 } };
  const acct = defaultState(5000); acct.updated = 9000; acct.profile.onboarded = true; acct.profile.name = 'Murilo';
  const m = mergeStates(dev, acct);
  assert.equal(m.xp.total, 120); assert.ok(m.progress.lessons.a1m01l1); assert.equal(m.profile.name, 'Murilo');
  assert.ok(studyAmount(m) >= studyAmount(dev));
  assert.ok(isBlank(defaultState())); assert.ok(!isBlank(dev));
  // Apagar de propósito (epoch maior) vence a cópia antiga, nos dois sentidos
  const wiped = defaultState(9500); wiped.epoch = 1;
  assert.equal(mergeStates(dev, wiped).xp.total, 0); assert.equal(mergeStates(wiped, dev).epoch, 1);
  assert.equal(sanitize({ ...dev, epoch: -3.5 }).epoch, 0);
  // Dono, cópia da conta que saiu e cópia guardada antes de juntar
  const mem = new Map(), st = createStore({ getItem: k => (mem.has(k) ? mem.get(k) : null), setItem: (k, v) => mem.set(k, String(v)), removeItem: k => mem.delete(k) });
  assert.equal(st.owner(), ''); st.setOwner('u1'); assert.equal(st.owner(), 'u1'); st.setOwner(''); assert.equal(st.owner(), '');
  st.archive('u1', dev); assert.equal(st.readArchive('u1').xp.total, 120); assert.equal(st.readArchive('u2'), null);
  st.dropArchive('u1'); assert.equal(st.readArchive('u1'), null);
  st.save(dev); st.keepPreRestore(); assert.equal(st.preRestore().xp.total, 120); st.dropPreRestore(); assert.equal(st.preRestore(), null);
  st.archive('u3', dev); st.clear(); assert.ok(st.readArchive('u3'), 'sair não apaga a cópia da conta');
});
test('Amigos: semana, XP da semana, metas da semana e códigos', () => {
  // 20796 = qua, 9/12/2026 -> semana começa na segunda 20794
  assert.equal(weekStart(20796), 20794);
  assert.equal(weekStart(20794), 20794);
  assert.equal(weekStart(20800), 20794);
  assert.equal(weekStart(20801), 20801);
  assert.equal(weekId(20796), 'w20794');
  const s = defaultState();
  s.profile.goal = 10;
  s.xp.days = { 20793: 500, 20794: 30, 20795: 25, 20796: 10 };
  assert.equal(weekXP(s, 20796), 65);
  s.goals = { 20794: { list: [], done: [], all: true }, 20795: { list: [], done: [], all: true }, 20796: { list: [], done: [], all: true } };
  const ch = challenges(s, 20796);
  assert.deepEqual(ch.map(c => [c.id, c.p, c.n, c.done]), [['days', 2, 5, false], ['xp', 65, 450, false], ['perfect', 3, 3, true]]);
  s.social.claimed = { w20794: ['perfect'] };
  assert.equal(challenges(s, 20796)[2].claimed, true);
  const c = newCode(() => 0.5);
  assert.match(c, /^[A-Z2-9]{6}$/);
  assert.equal(cleanCode(' bia-222 '), 'BIA222');
  const m = mergeStates({ ...s, updated: 1, social: { code: 'ABCDE2', friends: ['u1'], on: true, claimed: { w1: ['xp'] } } }, { ...defaultState(), updated: 2, social: { code: '', friends: ['u2'], on: false, claimed: { w1: ['days'] } } });
  assert.equal(m.social.code, 'ABCDE2');
  assert.deepEqual(m.social.friends.sort(), ['u1', 'u2']);
  assert.deepEqual(m.social.claimed.w1.sort(), ['days', 'xp']);
});