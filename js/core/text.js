// Texto: normalização, correção de respostas, tokenização e lematização (dicionário).

const CONTR = {
  "i'm": 'i am', "you're": 'you are', "we're": 'we are', "they're": 'they are', "he's": 'he is', "she's": 'she is', "it's": 'it is',
  "that's": 'that is', "what's": 'what is', "where's": 'where is', "who's": 'who is', "how's": 'how is', "there's": 'there is',
  "here's": 'here is', "when's": 'when is', "why's": 'why is', "let's": 'let us',
  "i've": 'i have', "you've": 'you have', "we've": 'we have', "they've": 'they have', "could've": 'could have',
  "would've": 'would have', "should've": 'should have', "might've": 'might have', "must've": 'must have',
  "i'll": 'i will', "you'll": 'you will', "he'll": 'he will', "she'll": 'she will', "it'll": 'it will', "we'll": 'we will',
  "they'll": 'they will', "that'll": 'that will', "there'll": 'there will',
  "i'd": 'i would', "you'd": 'you would', "he'd": 'he would', "she'd": 'she would', "we'd": 'we would', "they'd": 'they would', "it'd": 'it would',
  "isn't": 'is not', "aren't": 'are not', "wasn't": 'was not', "weren't": 'were not', "don't": 'do not', "doesn't": 'does not',
  "didn't": 'did not', "haven't": 'have not', "hasn't": 'has not', "hadn't": 'had not', "won't": 'will not', "wouldn't": 'would not',
  "can't": 'can not', cannot: 'can not', "couldn't": 'could not', "shouldn't": 'should not', "mustn't": 'must not',
  "needn't": 'need not', "mightn't": 'might not', "shan't": 'shall not', "ain't": 'is not',
  "y'all": 'you all', "o'clock": 'o clock', "ma'am": 'madam',
  gonna: 'going to', wanna: 'want to', gotta: 'got to', ok: 'okay'
};
// Formas digitadas sem apóstrofo (teclado de celular).
const NOAPO = {
  im: 'i am', youre: 'you are', theyre: 'they are', hes: 'he is', shes: 'she is', thats: 'that is', whats: 'what is',
  wheres: 'where is', whos: 'who is', theres: 'there is', ive: 'i have', youve: 'you have', weve: 'we have', theyve: 'they have',
  youll: 'you will', theyll: 'they will', isnt: 'is not', arent: 'are not', wasnt: 'was not', werent: 'were not', dont: 'do not',
  doesnt: 'does not', didnt: 'did not', havent: 'have not', hasnt: 'has not', hadnt: 'had not', wont: 'will not',
  wouldnt: 'would not', cant: 'can not', couldnt: 'could not', shouldnt: 'should not', mustnt: 'must not', oclock: 'o clock'
};
// Grafias britânicas / variantes aceitas como iguais.
const SPELL = {
  colour: 'color', colours: 'colors', favourite: 'favorite', favourites: 'favorites', neighbour: 'neighbor', neighbours: 'neighbors',
  honour: 'honor', humour: 'humor', labour: 'labor', behaviour: 'behavior', flavour: 'flavor', centre: 'center', theatre: 'theater',
  metre: 'meter', metres: 'meters', litre: 'liter', litres: 'liters', realise: 'realize', realised: 'realized', organise: 'organize',
  organised: 'organized', recognise: 'recognize', apologise: 'apologize', analyse: 'analyze', practise: 'practice',
  travelled: 'traveled', travelling: 'traveling', traveller: 'traveler', cancelled: 'canceled', grey: 'gray', programme: 'program',
  catalogue: 'catalog', dialog: 'dialogue', mum: 'mom', alright: 'all right', defence: 'defense', licence: 'license',
  jewellery: 'jewelry', cheque: 'check', tyre: 'tire', pyjamas: 'pajamas', judgement: 'judgment', ageing: 'aging',
  modelling: 'modeling', labelled: 'labeled', enrol: 'enroll', fulfil: 'fulfill', toward: 'towards', afterward: 'afterwards'
};
const ONES = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen',
  'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen'];
const TENS = ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'];
const ORD = ['zeroth', 'first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'eighth', 'ninth', 'tenth', 'eleventh',
  'twelfth', 'thirteenth', 'fourteenth', 'fifteenth', 'sixteenth', 'seventeenth', 'eighteenth', 'nineteenth'];
const TENS_ORD = ['', '', 'twentieth', 'thirtieth', 'fortieth', 'fiftieth', 'sixtieth', 'seventieth', 'eightieth', 'ninetieth'];

export function numWords(n) {
  if (n < 20) return ONES[n];
  if (n < 100) return TENS[Math.floor(n / 10)] + (n % 10 ? ' ' + ONES[n % 10] : '');
  if (n < 1000) return ONES[Math.floor(n / 100)] + ' hundred' + (n % 100 ? ' ' + numWords(n % 100) : '');
  if (n < 1e6) return numWords(Math.floor(n / 1000)) + ' thousand' + (n % 1000 ? ' ' + numWords(n % 1000) : '');
  return String(n);
}
function ordWords(n) {
  if (n < 20) return ORD[n];
  if (n < 100) return n % 10 ? TENS[Math.floor(n / 10)] + ' ' + ORD[n % 10] : TENS_ORD[Math.floor(n / 10)];
  return numWords(n);
}

// Normaliza para comparar: minúsculas, sem pontuação/acentos, contrações expandidas, números por extenso.
export function normalize(s) {
  const t = String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
    .replace(/[’‘`´]/g, "'").replace(/e-mail/g, 'email').replace(/(\d),(\d{3})/g, '$1$2')
    .replace(/[^a-z0-9'\s]/g, ' ');
  const out = [];
  for (let w of t.split(/\s+/)) {
    w = w.replace(/^'+|'+$/g, '');
    if (!w) continue;
    if (CONTR[w]) { out.push(...CONTR[w].split(' ')); continue; }
    if (/^\d+$/.test(w)) { out.push(...numWords(Math.min(+w, 999999)).split(' ')); continue; }
    const om = w.match(/^(\d+)(st|nd|rd|th)$/);
    if (om) { out.push(...ordWords(+om[1]).split(' ')); continue; }
    w = w.replace(/'/g, '');
    if (!w) continue;
    if (NOAPO[w]) { out.push(...NOAPO[w].split(' ')); continue; }
    out.push(SPELL[w] || w);
  }
  return out.join(' ');
}

// Distância de edição com transposição (Damerau restrita).
export function lev(a, b) {
  const m = a.length, n = b.length;
  if (!m) return n;
  if (!n) return m;
  const d = [];
  for (let i = 0; i <= m; i++) d[i] = [i];
  for (let j = 1; j <= n; j++) d[0][j] = j;
  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      const c = a[i - 1] === b[j - 1] ? 0 : 1;
      let v = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + c);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) v = Math.min(v, d[i - 2][j - 2] + 1);
      d[i][j] = v;
    }
  }
  return d[m][n];
}

const SUF = ['s', 'es', 'd', 'ed', 'ing', 'n', 'en', 'er', 'r', 'ly'];
// Diferença que é gramática (work/works, play/played), não digitação.
function gramDiff(a, b) { return SUF.some(s => a === b + s || b === a + s); }

function typoCompare(g, n, isWord) {
  const gw = g.split(' '), nw = n.split(' ');
  if (gw.length !== nw.length) return null;
  const fixes = [];
  for (let i = 0; i < nw.length; i++) {
    const a = gw[i], b = nw[i];
    if (a === b) continue;
    if (b.length < 4) return null;
    if (lev(a, b) > (b.length >= 8 ? 2 : 1)) return null;
    if (gramDiff(a, b)) return null;
    if (isWord && isWord(a)) return null;
    fixes.push([a, b]);
  }
  if (!fixes.length || fixes.length > Math.max(1, Math.floor(nw.length / 4))) return null;
  return fixes;
}

// Confere uma resposta digitada. accepted = [resposta principal, ...alternativas]
export function checkAnswer(given, accepted, { isWord = null, typos = true } = {}) {
  const g = normalize(given);
  if (!g) return { ok: false, empty: true, expected: accepted[0] };
  let typo = null;
  for (const a of accepted) {
    const n = normalize(a);
    if (n === g) return { ok: true, expected: a };
    if (typos && !typo) {
      const f = typoCompare(g, n, isWord);
      if (f) typo = { ok: true, typo: true, expected: a, fixes: f };
    }
  }
  return typo || { ok: false, expected: accepted[0] };
}
export const sameText = (a, b) => normalize(a) === normalize(b);

// Tokens para exibição: palavras (w:true) e separadores.
const TOK = /([\p{L}\p{N}]+(?:['’\-][\p{L}\p{N}]+)*)|([^\p{L}\p{N}]+)/gu;
export function tokens(s) {
  const out = [];
  const str = String(s ?? '');
  TOK.lastIndex = 0;
  let m;
  while ((m = TOK.exec(str))) out.push(m[1] ? { t: m[1], w: true } : { t: m[2], w: false });
  return out;
}
export const words = s => tokens(s).filter(x => x.w).map(x => x.t);

// Frase longa em partes com sentido, para aprender aos pedaços ("I have been living here | for two years").
// Quebra na pontuação e antes de palavras que começam um bloco novo; cada parte tem de 2 a 4 palavras.
const CHUNK_START = new Set(['and', 'but', 'or', 'because', 'so', 'when', 'while', 'if', 'that', 'which', 'who', 'where', 'to', 'in', 'on', 'at', 'for', 'with',
  'from', 'about', 'after', 'before', 'since', 'until', 'than', 'of', 'by', 'into', 'during', 'without', 'though', 'although', 'unless']);
export function chunks(s, min = 2, max = 5) {
  const out = [];
  let cur = [], cut = false;
  for (const tk of tokens(s)) {
    if (!tk.w) { if (/[,;:.!?—–()]/.test(tk.t)) cut = true; continue; }
    const starts = CHUNK_START.has(tk.t.toLowerCase());
    if (cur.length && (cut || cur.length >= max || (cur.length >= min && starts))) { out.push(cur); cur = []; }
    cur.push(tk.t); cut = false;
  }
  if (cur.length) out.push(cur);
  // Parte de uma palavra só fica junto da anterior (ou da seguinte, se for a primeira).
  for (let i = out.length - 1; i >= 0 && out.length > 1; i--) {
    if (out[i].length > 1) continue;
    if (i > 0) { out[i - 1].push(...out[i]); out.splice(i, 1); } else { out[1].unshift(...out[0]); out.splice(0, 1); }
  }
  return out.map(c => c.join(' '));
}

// Marca quais palavras da resposta certa o aluno acertou (para destacar o que faltou).
export function diffMark(given, expected) {
  const bag = new Map();
  for (const t of normalize(given).split(' ').filter(Boolean)) bag.set(t, (bag.get(t) || 0) + 1);
  return tokens(expected).map(tok => {
    if (!tok.w) return { t: tok.t, w: false };
    const parts = normalize(tok.t).split(' ').filter(Boolean);
    let ok = parts.length > 0;
    for (const p of parts) { const c = bag.get(p) || 0; if (c > 0) bag.set(p, c - 1); else ok = false; }
    return { t: tok.t, w: true, ok };
  });
}

function reEsc(s) { return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }
// Encontra o foco (palavra/expressão) dentro da frase, respeitando limites de palavra.
export function findFocus(en, focus) {
  if (!focus) return null;
  const re = new RegExp(`(^|[^\\p{L}\\p{N}'’])(${reEsc(focus).replace(/'/g, "['’]")})(?=$|[^\\p{L}\\p{N}'’])`, 'iu');
  const m = re.exec(en);
  if (!m) return null;
  const start = m.index + m[1].length;
  return { start, end: start + m[2].length, text: m[2] };
}

// ---------- Lematização para o dicionário ----------
const IRR = {
  am: 'be', is: 'be', are: 'be', was: 'be', were: 'be', been: 'be', being: 'be',
  has: 'have', had: 'have', having: 'have', does: 'do', did: 'do', done: 'do', doing: 'do', goes: 'go', went: 'go', gone: 'go', going: 'go',
  arose: 'arise', arisen: 'arise', awoke: 'awake', awoken: 'awake', bore: 'bear', borne: 'bear', beaten: 'beat', became: 'become',
  began: 'begin', begun: 'begin', bent: 'bend', bound: 'bind', bit: 'bite', bitten: 'bite', bled: 'bleed', blew: 'blow', blown: 'blow',
  broke: 'break', broken: 'break', bred: 'breed', brought: 'bring', built: 'build', burnt: 'burn', bought: 'buy', caught: 'catch',
  chose: 'choose', chosen: 'choose', clung: 'cling', came: 'come', crept: 'creep', dealt: 'deal', dug: 'dig', drew: 'draw', drawn: 'draw',
  dreamt: 'dream', drank: 'drink', drunk: 'drink', drove: 'drive', driven: 'drive', ate: 'eat', eaten: 'eat', fell: 'fall', fallen: 'fall',
  fed: 'feed', felt: 'feel', fought: 'fight', found: 'find', fled: 'flee', flew: 'fly', flown: 'fly', forbade: 'forbid', forbidden: 'forbid',
  forgot: 'forget', forgotten: 'forget', forgave: 'forgive', forgiven: 'forgive', froze: 'freeze', frozen: 'freeze', got: 'get',
  gotten: 'get', gave: 'give', given: 'give', grew: 'grow', grown: 'grow', hung: 'hang', heard: 'hear', hid: 'hide', hidden: 'hide',
  held: 'hold', kept: 'keep', knelt: 'kneel', knew: 'know', known: 'know', laid: 'lay', led: 'lead', leant: 'lean', leapt: 'leap',
  learnt: 'learn', lent: 'lend', lain: 'lie', lying: 'lie', lit: 'light', lost: 'lose', made: 'make', meant: 'mean', met: 'meet',
  paid: 'pay', proven: 'prove', rode: 'ride', ridden: 'ride', rang: 'ring', rung: 'ring', rose: 'rise', risen: 'rise', ran: 'run',
  said: 'say', saw: 'see', seen: 'see', sought: 'seek', sold: 'sell', sent: 'send', shook: 'shake', shaken: 'shake', shone: 'shine',
  shot: 'shoot', shown: 'show', shrank: 'shrink', shrunk: 'shrink', sang: 'sing', sung: 'sing', sank: 'sink', sunk: 'sink', sat: 'sit',
  slept: 'sleep', slid: 'slide', smelt: 'smell', spoke: 'speak', spoken: 'speak', sped: 'speed', spelt: 'spell', spent: 'spend',
  spilt: 'spill', spun: 'spin', spat: 'spit', sprang: 'spring', sprung: 'spring', stood: 'stand', stole: 'steal', stolen: 'steal',
  stuck: 'stick', stung: 'sting', stank: 'stink', struck: 'strike', strove: 'strive', swore: 'swear', sworn: 'swear', swept: 'sweep',
  swam: 'swim', swum: 'swim', swung: 'swing', took: 'take', taken: 'take', taught: 'teach', tore: 'tear', torn: 'tear', told: 'tell',
  thought: 'think', threw: 'throw', thrown: 'throw', understood: 'understand', woke: 'wake', woken: 'wake', wore: 'wear', worn: 'wear',
  wept: 'weep', won: 'win', wrote: 'write', written: 'write', withdrew: 'withdraw', withdrawn: 'withdraw', overcame: 'overcome',
  undertook: 'undertake', undertaken: 'undertake', misunderstood: 'misunderstand', mistook: 'mistake', mistaken: 'mistake',
  men: 'man', women: 'woman', children: 'child', feet: 'foot', teeth: 'tooth', mice: 'mouse', geese: 'goose', wives: 'wife',
  knives: 'knife', halves: 'half', wolves: 'wolf', shelves: 'shelf', thieves: 'thief', potatoes: 'potato', tomatoes: 'tomato',
  heroes: 'hero', analyses: 'analysis', crises: 'crisis', criteria: 'criterion', phenomena: 'phenomenon',
  better: 'good', best: 'good', worse: 'bad', worst: 'bad', further: 'far', furthest: 'far', farther: 'far', farthest: 'far'
};

export function lemmas(word) {
  const w = String(word).toLowerCase().replace(/’/g, "'");
  const out = [w];
  const add = x => { if (x && x.length > 1 && !out.includes(x)) out.push(x); };
  if (IRR[w]) add(IRR[w]);
  if (w.endsWith("'s")) add(w.slice(0, -2));
  if (w.endsWith("s'")) add(w.slice(0, -1));
  if (w.endsWith("n't")) add(w.slice(0, -3));
  const dbl = s => (s.length > 2 && s[s.length - 1] === s[s.length - 2] && !'aeiouslzf'.includes(s[s.length - 1])) ? s.slice(0, -1) : null;
  if (w.endsWith('ies') && w.length > 4) add(w.slice(0, -3) + 'y');
  if (w.endsWith('ves')) { add(w.slice(0, -3) + 'f'); add(w.slice(0, -3) + 'fe'); }
  if (w.endsWith('es')) add(w.slice(0, -2));
  if (w.endsWith('s') && !w.endsWith('ss')) add(w.slice(0, -1));
  if (w.endsWith('ied')) add(w.slice(0, -3) + 'y');
  if (w.endsWith('ed')) { const b = w.slice(0, -2); add(b); add(b + 'e'); add(dbl(b)); }
  if (w.endsWith('ing')) { const b = w.slice(0, -3); add(b); add(b + 'e'); add(dbl(b)); if (b.endsWith('y')) add(b.slice(0, -1) + 'ie'); }
  if (w.endsWith('ier')) add(w.slice(0, -3) + 'y');
  if (w.endsWith('iest')) add(w.slice(0, -4) + 'y');
  if (w.endsWith('er')) { const b = w.slice(0, -2); add(b); add(b + 'e'); add(dbl(b)); }
  if (w.endsWith('est')) { const b = w.slice(0, -3); add(b); add(b + 'e'); add(dbl(b)); }
  if (w.endsWith('ily')) add(w.slice(0, -3) + 'y');
  if (w.endsWith('ly')) { add(w.slice(0, -2)); if (w.endsWith('ally')) add(w.slice(0, -4)); }
  return out;
}
export function lookup(dict, word) {
  if (!dict) return null;
  for (const c of lemmas(word)) { const v = dict[c]; if (v) return { lemma: c, pt: v }; }
  return null;
}
// Expressão de várias palavras que contém a posição i (ex.: "give up", "a lot of").
export function lookupPhrase(dict, ws, i, maxLen = 4) {
  if (!dict) return null;
  for (let len = Math.min(maxLen, ws.length); len >= 2; len--) {
    for (let s = Math.max(0, i - len + 1); s <= i && s + len <= ws.length; s++) {
      const parts = ws.slice(s, s + len).map(x => x.toLowerCase().replace(/’/g, "'"));
      const keys = [parts.join(' ')];
      for (const l of lemmas(parts[0]).slice(1, 5)) keys.push([l, ...parts.slice(1)].join(' '));
      for (const k of keys) if (dict[k]) return { start: s, end: s + len - 1, key: k, pt: dict[k] };
    }
  }
  return null;
}
