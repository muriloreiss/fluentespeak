// Corretor offline: erros típicos de brasileiros escrevendo em inglês.
// Cada regra: { re, msg, fix, tip? }  (tip = dica, não erro)
const NUM = '(?:\\d+|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety)(?:[- ](?:one|two|three|four|five|six|seven|eight|nine))?';
const DAYS = 'monday|tuesday|wednesday|thursday|friday|saturday|sunday';
const MONTHS = 'january|february|march|april|june|july|august|september|october|november|december';
const PROPER = `${DAYS}|${MONTHS}|english|portuguese|spanish|french|german|italian|japanese|chinese|brazil|brazilian|american|british|canadian|london|paris|america|england|canada|europe|african|asian`;
const SHORT_ADJ = 'easy|cheap|fast|big|small|tall|short|old|young|long|hot|cold|happy|nice|high|low|strong|late|early|busy|close|cool|large|new|rich|poor|safe|slow|smart|warm|weak|light|dark|clean|quick|hard|funny|pretty|ugly|heavy|lazy|crazy|angry|dirty|easy';
const VERB3 = 'like|want|need|work|live|go|have|do|play|study|watch|know|think|love|speak|eat|drink|make|take|say|get|come|see|look|feel|use|read|write|sleep|run|cook|teach|learn|try|buy|pay|call';

const RULES = [
  { re: new RegExp(`\\bi\\s+(?:have|has)\\s+${NUM}\\s+years\\b`, 'gi'), msg: 'Idade em inglês usa “be”, não “have”.', fix: "I'm 20 (years old)." },
  { re: /\bpeople\s+is\b/gi, msg: '“People” é plural: use “are”.', fix: 'People are…' },
  { re: /\b(?:he|she|it)\s+don'?t\b/gi, msg: 'Com he, she e it, a negativa é “doesn’t”.', fix: "She doesn't like…" },
  { re: /\bdepends?\s+of\b/gi, msg: 'Em inglês é “depend on”.', fix: 'It depends on…' },
  { re: /\bmarried\s+with\b/gi, msg: 'Em inglês é “married to”.', fix: "I'm married to…" },
  { re: /\bexplain\s+(?:me|him|her|us|them)\b/gi, msg: '“Explain” pede “to” antes da pessoa.', fix: 'Explain it to me.' },
  { re: /\bdiscuss(?:ed|ing)?\s+about\b/gi, msg: '“Discuss” não usa “about”.', fix: 'We discussed the plan.' },
  { re: /\b(?:informations|advices|furnitures|homeworks|knowledges|equipments|softwares|luggages|feedbacks|evidences)\b/gi, msg: 'Essa palavra não tem plural em inglês (é incontável).', fix: 'some information / some advice' },
  { re: /\bmore\s+better\b/gi, msg: '“Better” já é comparativo.', fix: 'better' },
  { re: new RegExp(`\\bmore\\s+(?:${SHORT_ADJ})\\b(?!\\s+(?:and|or)\\b)`, 'gi'), msg: 'Adjetivos curtos fazem comparativo com -er (easier, bigger…).', fix: 'easier / cheaper / bigger' },
  { re: new RegExp(`\\bsince\\s+${NUM}\\s+(?:years|months|weeks|days|hours)\\b`, 'gi'), msg: 'Para duração use “for” (e o present perfect).', fix: "I've lived here for three years." },
  { re: /(?:^|[.!?]\s+)is\s+(?:raining|snowing|important|necessary|possible|impossible|good|bad|very|hot|cold|late|easy|hard|difficult)\b/gi, msg: 'Toda frase precisa de sujeito: comece com “It”.', fix: "It's raining. / It's important…" },
  { re: /\b(?:i\s+am|i'm|im|you\s+are|we\s+are|they\s+are)\s+agree\b/gi, msg: '“Agree” já é verbo: não use “am/are”.', fix: 'I agree.' },
  { re: /\bhow\s+do\s+you\s+call\b/gi, msg: 'Em inglês se pergunta “What do you call…?”', fix: 'What do you call this?' },
  { re: /\blost\s+the\s+(?:bus|train|flight|plane|class)\b/gi, msg: 'Perder o ônibus/voo = “miss”.', fix: 'I missed the bus.' },
  { re: /\bassist(?:ed|ing|s)?\s+(?:a\s+|the\s+|to\s+)?(?:movie|film|tv|series|show|game|match|video)s?\b/gi, msg: 'Assistir = “watch”. “Assist” significa ajudar.', fix: 'watch a movie' },
  { re: /\bi\s+(?:have|has)\s+(?:hungry|thirsty|sleepy|fear|cold|hot)\b/gi, msg: 'Fome, sede, sono e frio usam “be”.', fix: "I'm hungry. / I'm afraid." },
  { re: /\b(?:do|did|does|doing)\s+a\s+party\b/gi, msg: 'Fazer festa = “have” ou “throw a party”.', fix: 'have a party' },
  { re: /\bsay\s+(?:me|him|her|us|them)\b/gi, msg: 'Com a pessoa logo depois, use “tell”.', fix: 'Tell me…' },
  { re: /\btell\s+to\s+(?:me|him|her|us|them)\b/gi, msg: '“Tell” não usa “to” antes da pessoa.', fix: 'Tell me the truth.' },
  { re: /\bgo(?:es|ing)?\s+to\s+home\b|\bwent\s+to\s+home\b/gi, msg: 'Com “home” não se usa “to”.', fix: 'go home' },
  { re: new RegExp(`\\bin\\s+(?:${DAYS})s?\\b`, 'gi'), msg: 'Dias da semana usam “on”.', fix: 'on Monday' },
  { re: /\bdid(?:n'?t|\s+not)?\s+(?:\w+\s+)?(?:went|saw|ate|had|made|took|came|got|gave|wrote|bought|thought|told|said|found|knew|left|met|paid|ran|sang|spoke|wore|won|drove|slept)\b/gi, msg: 'Depois de “did/didn’t”, o verbo volta à forma básica.', fix: 'Did you go? / I didn’t see.' },
  { re: /\b(?:can|must|should|will|would|could|might)\s+to\s+\w+/gi, msg: 'Depois de can, must, should, will… não vai “to”.', fix: 'I must study.' },
  { re: /\bmake\s+(?:a|one|the|some)\s+questions?\b/gi, msg: 'Fazer pergunta = “ask a question”.', fix: 'Can I ask a question?' },
  { re: /\bmake\s+(?:sport|sports|exercise|exercises)\b/gi, msg: 'Praticar esporte = “do sports”, “do exercise”.', fix: 'I do exercise every day.' },
  { re: /\benter\s+in(?:to)?\s+the\b/gi, msg: '“Enter” não precisa de “in”.', fix: 'enter the room' },
  { re: /\baccording\s+with\b/gi, msg: 'Em inglês é “according to”.', fix: 'according to the news' },
  { re: /\bit\s+(?:have|has)\s+(?:many|much|a\s+lot|some|no|lots)\b/gi, msg: 'Para “tem” no sentido de existir, use “there is / there are”.', fix: 'There are many people here.' },
  { re: /(?:^|[.!?]\s+)have\s+(?:many|much|a\s+lot|some|no|lots)\b/gi, msg: 'Para “tem” no sentido de existir, use “there is / there are”.', fix: 'There are many people here.' },
  { re: /\b(?:don'?t|doesn'?t|didn'?t|can'?t|won'?t)\s+(?:\w+\s+)?(?:nothing|nobody|nowhere)\b/gi, msg: 'Inglês não usa negação dupla: use anything, anybody, anywhere.', fix: "I don't know anything." },
  { re: /\b(?:i'm|i\s+am)\s+\d+\s+years\b(?!\s+old)/gi, msg: 'Diga “I’m 20 years old” ou só “I’m 20”.', fix: "I'm 20 years old." },
  { re: /\bthe\s+most\s+of\b/gi, msg: '“A maioria de” = “most of” (sem “the”).', fix: 'most of the people' },
  { re: /\bpretend(?:s|ed|ing)?\s+to\b/gi, msg: 'Atenção: “pretend” = fingir. Pretender = “intend” ou “plan”.', fix: 'I plan to travel.', tip: true },
  { re: /\bactually\b/gi, msg: 'Lembrete: “actually” = na verdade (não “atualmente”, que é “currently”).', fix: 'currently / these days', tip: true },
  { re: /\beveryday(?=\s*[.!?,]|\s*$)/gi, msg: 'Como advérbio (todo dia), escreva separado: “every day”.', fix: 'I study every day.' },
  { re: /(?:^|[.!?]\s+)the\s+(?:life|nature|money|love|happiness|time)\s+is\b/gi, msg: 'Em frases gerais, o inglês não usa “the”.', fix: 'Life is beautiful.', tip: true }
];

const capWords = new RegExp(`\\b(${PROPER})\\b`, 'g');
const A_OK = /^(uni|use|usu|uk|us|eu|euro|one|once|u-)/i;
const AN_OK = /^(hour|honest|honor|honour|heir)/i;

export function checkWriting(text) {
  const out = [];
  const t = String(text || '');
  for (const r of RULES) {
    r.re.lastIndex = 0;
    let m;
    while ((m = r.re.exec(t))) {
      out.push({ at: m.index, hit: m[0].replace(/^[.!?]\s+/, '').trim(), msg: r.msg, fix: r.fix, tip: !!r.tip });
      if (m[0].length === 0) r.re.lastIndex++;
    }
  }
  // 3ª pessoa sem -s (he work → he works), ignorando "does he work", "can she go", "let him go"...
  const toks = t.toLowerCase().match(/[a-z']+/g) || [];
  const AUX = new Set(['does', 'did', 'do', 'can', 'could', 'will', 'would', 'should', 'must', 'may', 'might', 'let', 'make', 'help', 'doesn\'t', 'didn\'t', 'to', 'won\'t', 'can\'t', 'shall', 'watch', 'see', 'hear', 'made', 'let\'s']);
  const V = new Set(VERB3.split('|'));
  for (let i = 0; i < toks.length - 1; i++) {
    if (['he', 'she', 'it'].includes(toks[i]) && V.has(toks[i + 1]) && !AUX.has(toks[i - 1] || '')) {
      out.push({ at: 0, hit: `${toks[i]} ${toks[i + 1]}`, msg: 'Com he, she e it, o verbo no presente ganha -s.', fix: `${toks[i]} ${toks[i + 1] === 'have' ? 'has' : toks[i + 1] === 'do' ? 'does' : toks[i + 1] === 'go' ? 'goes' : /(s|sh|ch|x)$/.test(toks[i + 1]) ? toks[i + 1] + 'es' : /[^aeiou]y$/.test(toks[i + 1]) ? toks[i + 1].slice(0, -1) + 'ies' : toks[i + 1] + 's'}` });
    }
  }
  // "i" minúsculo
  if (/(^|[^\w'])i([^\w']|$)/.test(t)) out.push({ at: 0, hit: 'i', msg: 'O pronome “I” (eu) é sempre maiúsculo.', fix: 'I' });
  // dias, meses, idiomas e nacionalidades com minúscula
  capWords.lastIndex = 0;
  const seen = new Set();
  let m;
  while ((m = capWords.exec(t))) { if (!seen.has(m[1])) { seen.add(m[1]); out.push({ at: m.index, hit: m[1], msg: 'Dias, meses, idiomas, países e nacionalidades começam com maiúscula.', fix: m[1][0].toUpperCase() + m[1].slice(1) }); } }
  // a / an
  const artRe = /\b(a|an)\s+([a-z][\w-]*)/gi;
  while ((m = artRe.exec(t))) {
    const art = m[1].toLowerCase(), w = m[2];
    if (m[1] === 'A' && m.index > 0 && /[A-Za-z]/.test(t[m.index - 1] || '')) continue;
    const v = /^[aeiou]/i.test(w);
    if (art === 'a' && v && !A_OK.test(w)) out.push({ at: m.index, hit: m[0], msg: 'Antes de som de vogal, use “an”.', fix: `an ${w}` });
    if (art === 'an' && !v && !AN_OK.test(w)) out.push({ at: m.index, hit: m[0], msg: 'Antes de som de consoante, use “a”.', fix: `a ${w}` });
  }
  const uniq = new Map();
  for (const o of out) { const k = o.hit.toLowerCase() + '|' + o.msg; if (!uniq.has(k)) uniq.set(k, o); }
  return [...uniq.values()].sort((a, b) => a.tip - b.tip);
}
export function wordCount(text) { return (String(text || '').match(/[A-Za-z0-9'’-]+/g) || []).length; }
export function usedPhrases(text, use) {
  const low = ' ' + String(text || '').toLowerCase().replace(/[’]/g, "'").replace(/\s+/g, ' ') + ' ';
  return use.map(u => {
    const k = u.toLowerCase().replace(/[’]/g, "'").replace(/[.…?!]+/g, '').trim();
    return k.length > 0 && low.includes(k);
  });
}
