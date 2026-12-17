// Nomes com xingamento ou ofensa ("vc é idiota", "fdp", "f*ck"...): não dá para escolher e, se
// alguém usar um (app antigo, outro aparelho), os outros veem "Jogador" no lugar.
// O robô dos avisos (tools/push/send.mjs) usa este mesmo arquivo.

// Letras trocadas por números/símbolos (1d10t4 → idiota).
const LEET = { 0: 'o', 1: 'i', 3: 'e', 4: 'a', 5: 's', 7: 't', '@': 'a', $: 's', '!': 'i' };
const fold = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[013457@$!]/g, c => LEET[c]);
// Letras repetidas viram uma só (idiooota → idiota).
const squeeze = w => w.replace(/([a-z])\1+/g, '$1');

// Palavra inteira (depois de juntar letras repetidas).
const WHOLE = new Set(('cu cus cuz fdp vsf vtnc tnc pqp krl pora poha puta puto putas putos putinha putinho viado viados bicha bichas '
  + 'corno cornos lixo buro bura burros buras trouxa piranha vadia vadias sexo nazi nazista nazistas otaria otario '
  + 'carai caraio dick dicks fag fags slut sluts dumb kys fck fuk cock cocks pusy wtf stfu').split(' '));
// Pedaço de palavra (pega também variações: idiota, idiotinha, idiot).
const PART = ['idiot', 'imbecil', 'retard', 'otari', 'babac', 'caralh', 'arombad', 'desgracad', 'vagabund', 'bucet', 'bocet',
  'piroc', 'cuzao', 'cusao', 'porn', 'prostitut', 'putari', 'daputa', 'estupid', 'cretin', 'hitler', 'fuck', 'shit', 'bitch', 'ashol',
  'cunt', 'fagot', 'whore', 'bastard', 'stupid', 'merdinh', 'filhodaput'];
const PATTERNS = [/^merd(a|as|ao|oso|osa)?$/, /fod(a|as|e|er|id|ase|endo)/, /^fod[ao]?$/];
// Sem juntar letras: "kkk" (sigla de ódio; risada costuma ter mais "k") e nigg(er|a).
const RAW = [/^kkk$/, /nigg/, /^ass$/, /^asses$/];

// Palavras do texto; letras soltas em sequência viram uma palavra ("i d i o t a" → idiota).
function wordsOf(s) {
  const parts = fold(s).split(/[^a-z]+/).filter(Boolean), out = [];
  let run = '';
  for (const p of parts) {
    if (p.length === 1) { run += p; continue; }
    if (run) { out.push(run); run = ''; }
    out.push(p);
  }
  if (run) out.push(run);
  return out;
}

export function badName(s) {
  const ws = wordsOf(s);
  for (const raw of ws) {
    if (RAW.some(r => r.test(raw))) return true;
    const w = squeeze(raw);
    if (WHOLE.has(w) || PART.some(p => w.includes(p)) || PATTERNS.some(r => r.test(w))) return true;
  }
  // O nome todo junto (pega "filho da puta", "vai se f...").
  const all = squeeze(ws.join(''));
  return ['filhodaput', 'vaisefod', 'vtnc', 'tomanocu', 'vaitomarnocu', 'sonofabitch', 'killyourself'].some(p => all.includes(squeeze(p)));
}
export const safeName = (s, fallback = 'Jogador') => (badName(s) ? fallback : String(s || '').trim() || fallback);
