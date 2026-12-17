// "Frases gêmeas": a frase certa com UM erro típico (concordância, tempo verbal, preposição, artigo,
// erros comuns de quem fala português). Servem de alternativa errada quase igual à certa — só acerta
// quem estudou a regra, não dá para ir por eliminação — e para explicar o erro quando a pessoa
// escolhe ou escreve exatamente assim. Cada uma vem com o "porquê" em português.
import { normalize } from './text.js';

const PAST = { go: 'went', see: 'saw', eat: 'ate', come: 'came', have: 'had', do: 'did', make: 'made', take: 'took', get: 'got', buy: 'bought', write: 'wrote',
  know: 'knew', think: 'thought', say: 'said', tell: 'told', give: 'gave', find: 'found', leave: 'left', feel: 'felt', speak: 'spoke', drink: 'drank', sleep: 'slept',
  run: 'ran', meet: 'met', pay: 'paid', begin: 'began', bring: 'brought', sing: 'sang', swim: 'swam', drive: 'drove', ride: 'rode', wear: 'wore', break: 'broke',
  choose: 'chose', forget: 'forgot', lose: 'lost', sell: 'sold', send: 'sent', spend: 'spent', teach: 'taught', understand: 'understood', win: 'won', fly: 'flew',
  grow: 'grew', fall: 'fell', sit: 'sat', stand: 'stood', hear: 'heard', keep: 'kept', become: 'became', build: 'built' };
const REG = ['like', 'work', 'want', 'need', 'play', 'watch', 'study', 'live', 'love', 'call', 'walk', 'talk', 'help', 'start', 'finish', 'open', 'close', 'use', 'visit',
  'travel', 'cook', 'clean', 'wait', 'listen', 'look', 'stay', 'try', 'ask', 'answer', 'change', 'move', 'stop', 'learn', 'enjoy', 'miss', 'arrive', 'decide', 'order',
  'remember', 'return', 'share', 'show', 'turn', 'join', 'check', 'book', 'rent', 'fix', 'practice', 'plan', 'improve', 'explain'];
const ed = v => (/e$/.test(v) ? v + 'd' : /[^aeiou]y$/.test(v) ? v.slice(0, -1) + 'ied' : /^(stop|plan|shop)$/.test(v) ? v + v.slice(-1) + 'ed' : v + 'ed');
// (Sem verbos iguais no passado, como read e cost: "it cost" também seria uma frase certa.)
const S3 = ['like', 'work', 'live', 'want', 'need', 'go', 'watch', 'play', 'study', 'say', 'know', 'think', 'get', 'make', 'take', 'come', 'love', 'speak', 'eat',
  'drink', 'sleep', 'run', 'walk', 'use', 'feel', 'look', 'start', 'finish', 'wake', 'buy', 'pay', 'try', 'teach', 'leave', 'call', 'help', 'open', 'close', 'cook', 'drive',
  'write', 'listen', 'wait', 'travel', 'visit', 'remember', 'understand', 'seem', 'mean', 'enjoy', 'hate', 'prefer'];
const s3 = v => (/(ch|sh|ss|x|o)$/.test(v) ? v + 'es' : /[^aeiou]y$/.test(v) ? v.slice(0, -1) + 'ies' : v + 's');
const BASE_OF_S3 = Object.fromEntries(S3.map(v => [s3(v), v]));
const alt = list => list.map(x => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|');
const AUX = "didn't|did not|doesn't|does not|don't|do not|can't|cannot|can|will|won't|should|must|could|would|to";
const DAYS = 'Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday|weekends|the weekend|my birthday|Christmas Day';
const MONTHS = 'January|February|March|April|May|June|July|August|September|October|November|December';
const NUMW = 'two|three|four|five|six|seven|eight|nine|ten|\\d+|a few|many|several|a couple of';
const UNITS = 'years|months|days|weeks|hours|minutes|a year|a month|a week';
const COUNT = 'people|friends|things|times|books|countries|questions|days|years|students|cars|ideas|places|movies|games|problems|languages|cities|songs';
const MASS = 'time|money|water|work|coffee|food|information|traffic|noise|fun|homework|sugar|rain|luck';
const SHORT = 'bigger|smaller|taller|faster|cheaper|older|younger|easier|harder|happier|longer|shorter|warmer|colder|richer|nicer|busier|closer|later|earlier';
const BE_HAVE = { "i'm": 'I have', 'i am': 'I have', "you're": 'you have', 'you are': 'you have', "he's": 'he has', 'he is': 'he has', "she's": 'she has', 'she is': 'she has',
  "we're": 'we have', 'we are': 'we have', "they're": 'they have', 'they are': 'they have' };
const SUBJ_TXT = 'he, she e it';

// re: onde aplicar (só a 1ª ocorrência); to: como fica errado; why: explicação; skip: não aplicar se a frase tiver isto.
const RULES = [
  { re: /\b(he|she|it) is\b/i, to: m => `${m[1]} are`, why: `Com ${SUBJ_TXT}, o verbo to be é "is": she is.` },
  { re: /\b(you|we|they) are\b/i, to: m => `${m[1]} is`, why: 'Com you, we e they, o verbo to be é "are": they are.' },
  { re: /\bI am\b/, to: () => 'I is', why: 'Com I, o verbo to be é "am": I am.' },
  { re: /\b(he|she|it) has\b/i, to: m => `${m[1]} have`, why: `Com ${SUBJ_TXT}, "have" vira "has": she has.` },
  { re: /\b(I|you|we|they) have\b/i, to: m => `${m[1]} has`, why: '"Has" é só para he, she e it. Com I, you, we e they é "have".' },
  { re: /\b(he|she|it) (doesn't|does not)\b/i, to: m => `${m[1]} ${/n't/.test(m[2]) ? "don't" : 'do not'}`, why: `Com ${SUBJ_TXT}, a negação é "doesn't": she doesn't.` },
  { re: /\b(I|you|we|they) (don't|do not)\b/i, to: m => `${m[1]} ${/n't/.test(m[2]) ? "doesn't" : 'does not'}`, why: 'Com I, you, we e they, a negação é "don\'t": they don\'t.' },
  { re: /\b(he|she|it|I) was\b/i, to: m => `${m[1]} were`, why: 'No passado, I, he, she e it usam "was"; "were" é para you, we e they.', skip: /\b(if|wish|as if|as though)\b/i },
  { re: /\b(you|we|they) were\b/i, to: m => `${m[1]} was`, why: 'No passado, you, we e they usam "were".' },
  { re: new RegExp(`\\b(he|she|it) (${alt(Object.keys(BASE_OF_S3))})\\b`, 'i'), to: m => `${m[1]} ${BASE_OF_S3[m[2].toLowerCase()]}`, why: `No presente, com ${SUBJ_TXT} o verbo leva -s: she works, he likes.` },
  { re: new RegExp(`\\b(${AUX}) (${alt(Object.keys(PAST))})\\b`, 'i'), to: m => `${m[1]} ${PAST[m[2].toLowerCase()]}`, why: 'Depois de did, does, do, can, will, to… o verbo fica na forma básica: didn\'t go, can see, to buy.' },
  { re: new RegExp(`\\b(${AUX}) (${alt(REG)})\\b`, 'i'), to: m => `${m[1]} ${ed(m[2].toLowerCase())}`, why: 'Depois de did, does, do, can, will, to… o verbo fica na forma básica, sem -ed: didn\'t like, to watch.' },
  { re: new RegExp(`\\bon (${DAYS})\\b`), to: m => `in ${m[1]}`, why: 'Dias e datas usam "on": on Monday, on my birthday.' },
  { re: new RegExp(`\\bin (${MONTHS}|\\d{4}|the morning|the afternoon|the evening|summer|winter|spring)\\b`), to: m => `on ${m[1]}`, why: 'Meses, anos, estações e partes do dia usam "in": in July, in 2020, in the morning.' },
  { re: /\bat night\b/, to: () => 'in night', why: 'À noite é "at night".' },
  { re: /\bat (\d{1,2}(?::\d{2})?(?: ?[ap]\.?m\.?)?|noon|midnight|\w+ o'clock)/, to: m => `in ${m[1]}`, why: 'Horas usam "at": at 7 o\'clock, at noon.' },
  { re: new RegExp(`\\bfor (${NUMW}) (${UNITS})\\b`), to: m => `since ${m[1]} ${m[2]}`, why: '"For" + quanto tempo (for two years); "since" + desde quando (since 2019).' },
  { re: new RegExp(`\\bsince (\\d{4}|yesterday|last \\w+|${DAYS}|${MONTHS}|I was \\w+)\\b`), to: m => `for ${m[1]}`, why: '"Since" + desde quando (since 2019); "for" + quanto tempo (for two years).' },
  { re: /\ban ([aeiouh][a-z]*)\b/i, to: m => `a ${m[1]}`, why: 'Antes de som de vogal usamos "an": an apple, an hour.' },
  { re: /\b([Aa]) ([bcdfgjklmnpqrstvwxyz][a-z]+)\b/, to: m => `${m[1]}n ${m[2]}`, why: 'Antes de som de consoante usamos "a": a book, a university.', skip: /\ba (one|once|u|eu)/i },
  { re: new RegExp(`\\bmany (${COUNT})\\b`, 'i'), to: m => `much ${m[1]}`, why: '"Many" é para o que dá para contar (many friends); "much" para o que não dá (much time).' },
  { re: new RegExp(`\\bmuch (${MASS})\\b`, 'i'), to: m => `many ${m[1]}`, why: '"Much" é para o que não dá para contar (much time, much money); "many" para o que dá (many friends).' },
  { re: new RegExp(`\\b(${SHORT}) than\\b`), to: m => `more ${m[1]} than`, why: 'Adjetivo curto já faz o comparativo com -er: bigger than (sem "more").' },
  { re: /\b(I'm|I am|you're|you are|he's|he is|she's|she is|we're|we are|they're|they are) (\w+) years old\b/i, to: m => `${BE_HAVE[m[1].toLowerCase()]} ${m[2]} years`, why: 'Idade em inglês usa o verbo to be: I am 25 years old (e não "I have 25 years").' },
  { re: /\b(depend|depends|depended|depending) on\b/i, to: m => `${m[1]} of`, why: '"Depender de" é "depend on" (e não "of").' },
  { re: /\bmarried to\b/i, to: () => 'married with', why: '"Casado com" é "married to".' },
  { re: /\bgood at\b/i, to: () => 'good in', why: '"Bom em" alguma coisa é "good at".' },
  { re: /\binterested in\b/i, to: () => 'interested on', why: '"Interessado em" é "interested in".' },
  { re: /\b(listen|listens|listened|listening) to\b/i, to: m => m[1], why: '"Listen" pede "to" antes do que se ouve: listen to music.' },
  { re: /\bexplain (it|this|that) to (me|him|her|us|them)\b/i, to: m => `explain ${m[2]} ${m[1]}`, why: '"Explain" não leva a pessoa logo depois: explain it to me.' },
  { re: /\b(arrive|arrives|arrived|arriving) (in|at)\b/i, to: m => `${m[1]} to`, why: 'Com "arrive" usamos in (cidade, país) ou at (lugar), nunca "to".' },
  { re: /\b(go|goes|went|going|come|comes|came|coming|get|got|getting) home\b/i, to: m => `${m[1]} to home`, why: 'Com "home" não usamos "to": go home, come home.' },
  { re: /\b(there) are\b/i, to: m => `${m[1]} is`, why: 'Com plural é "there are"; "there is" é para uma coisa só.' },
  { re: /\b(there) is (a|an|one)\b/i, to: m => `${m[1]} are ${m[2]}`, why: 'Com uma coisa só é "there is".' },
  { re: /\b(people) (are|were|have|like|want|need|say|think)\b/i, to: m => `${m[1]} ${{ are: 'is', were: 'was', have: 'has', like: 'likes', want: 'wants', need: 'needs', say: 'says', think: 'thinks' }[m[2].toLowerCase()]}`, why: '"People" é plural: people are, people like.' },
  { re: /\b(I|you|we|they) agree\b/i, to: m => `${m[1]} ${{ i: 'am', you: 'are', we: 'are', they: 'are' }[m[1].toLowerCase()]} agree`, why: 'Concordar é só "agree": I agree (sem "am").' },
  { re: /\b(do|does|did|doing) (my |your |his |her |our |their |the )?homework\b/i, to: m => `${{ do: 'make', does: 'makes', did: 'made', doing: 'making' }[m[1].toLowerCase()]} ${m[2] || ''}homework`, why: '"Fazer a lição de casa" é do homework.' },
  { re: /\b(make|makes|made|making) (a )?(mistake|mistakes)\b/i, to: m => `${{ make: 'do', makes: 'does', made: 'did', making: 'doing' }[m[1].toLowerCase()]} ${m[2] || ''}${m[3]}`, why: '"Cometer um erro" é make a mistake.' }
];

const keepCase = (src, out) => (/^[A-Z]/.test(src) && !/^I\b/.test(out) ? out.charAt(0).toUpperCase() + out.slice(1) : out);
// Mesma comparação das respostas (sem pontuação, "didnt" = "didn't" = "did not").
const norm = normalize;

// Frases gêmeas (erradas) de uma frase certa: [{ en, why }]. accepted = outras respostas certas.
export function twins(en, accepted = []) {
  const ok = new Set([en, ...accepted].map(norm));
  const out = [], seen = new Set();
  for (const r of RULES) {
    if (r.skip && r.skip.test(en)) continue;
    const m = en.match(r.re);
    if (!m) continue;
    const wrong = en.slice(0, m.index) + keepCase(m[0], r.to(m)) + en.slice(m.index + m[0].length);
    const k = norm(wrong);
    if (ok.has(k) || seen.has(k)) continue;
    seen.add(k);
    out.push({ en: wrong, why: r.why });
  }
  return out;
}
// A resposta da pessoa é exatamente um desses erros? Devolve a explicação (ou '').
export function whyWrong(given, en, accepted = []) {
  const g = norm(given);
  if (!g) return '';
  const t = twins(en, accepted).find(x => norm(x.en) === g);
  return t ? t.why : '';
}
