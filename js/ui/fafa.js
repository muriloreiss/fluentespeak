// Fafá, a arara-azul do Fluente Speak (desenho aprovado: marca/fafa.svg), com expressões e animações.
// fafa({ mood, size, cap, branch, cls }) → SVG.
// mood: 'happy' (padrão) · 'party' (comemorando, asa pra cima) · 'wow' (surpresa) · 'think' (pensando)
//       · 'sad' (triste) · 'wave' (acenando) · 'sleep' (dormindo)
let n = 0;

const EYES = {
  open: (p = [0, 0]) => `
    <path d="M207 146 Q232 112 257 146 Q232 130 207 146Z" fill="#D3DFFF"/>
    <path d="M296 140 Q316 112 336 140 Q316 126 296 140Z" fill="#D3DFFF"/>
    <g class="fafa-pupils" style="transform:translate(${p[0]}px,${p[1]}px)">
      <circle cx="241" cy="158" r="16" fill="#1B1F3B"/><circle cx="322" cy="152" r="13" fill="#1B1F3B"/>
      <circle cx="242" cy="159" r="10" fill="#0B0D1C"/><circle cx="323" cy="153" r="8" fill="#0B0D1C"/>
      <circle cx="247" cy="151" r="6" fill="#fff"/><circle cx="327" cy="146" r="5" fill="#fff"/>
      <circle cx="236" cy="166" r="2.8" fill="#fff"/><circle cx="318" cy="159" r="2.2" fill="#fff"/>
    </g>`,
  wow: () => `
    <circle cx="234" cy="154" r="9" fill="#0B0D1C"/><circle cx="317" cy="148" r="7.5" fill="#0B0D1C"/>
    <circle cx="237" cy="150" r="3.5" fill="#fff"/><circle cx="320" cy="145" r="3" fill="#fff"/>`,
  closed: () => `
    <path d="M212 160 Q232 136 252 160" stroke="#1B1F3B" stroke-width="7" fill="none" stroke-linecap="round"/>
    <path d="M300 154 Q316 134 332 154" stroke="#1B1F3B" stroke-width="6" fill="none" stroke-linecap="round"/>`,
  sleep: () => `
    <path d="M212 156 Q232 170 252 156" stroke="#1B1F3B" stroke-width="6" fill="none" stroke-linecap="round"/>
    <path d="M300 150 Q316 162 332 150" stroke="#1B1F3B" stroke-width="5" fill="none" stroke-linecap="round"/>`,
  sad: () => `
    <g><circle cx="236" cy="166" r="14" fill="#1B1F3B"/><circle cx="318" cy="160" r="11" fill="#1B1F3B"/>
    <circle cx="240" cy="162" r="4.5" fill="#fff"/><circle cx="321" cy="157" r="3.8" fill="#fff"/></g>
    <path d="M204 150 Q232 150 260 136 L260 116 L204 116Z" fill="#2F5BE0"/>
    <path d="M293 132 Q318 146 340 148 L340 110 L293 110Z" fill="#2F5BE0"/>
    <path d="M206 150 Q232 150 258 138" stroke="#1A3699" stroke-width="4" fill="none" stroke-linecap="round"/>
    <path d="M295 134 Q318 146 338 147" stroke="#1A3699" stroke-width="4" fill="none" stroke-linecap="round"/>`
};
const BROWS = {
  happy: '<path d="M206 106 q26 -13 50 -2 M298 102 q20 -9 40 2" stroke="#1A3699" stroke-width="6.5" fill="none" stroke-linecap="round"/>',
  up: '<path d="M206 98 q26 -16 50 -4 M298 94 q20 -12 40 0" stroke="#1A3699" stroke-width="6.5" fill="none" stroke-linecap="round"/>',
  sad: '<path d="M208 104 q22 -2 48 -14 M298 96 q22 6 40 12" stroke="#1A3699" stroke-width="6.5" fill="none" stroke-linecap="round"/>',
  think: '<path d="M206 104 q26 -6 50 -4 M298 94 q20 -14 40 -2" stroke="#1A3699" stroke-width="6.5" fill="none" stroke-linecap="round"/>'
};
const UPPER = id => `<path d="M262 184 C270 166 300 160 330 168 C360 176 378 200 376 232 C374 256 362 272 350 282 C352 262 346 246 332 238 C312 226 284 224 266 212 C258 204 258 192 262 184Z" fill="url(#bk${id})"/>
  <path d="M278 178 C298 170 330 172 352 186" stroke="#9497AC" stroke-width="6" fill="none" stroke-linecap="round" opacity=".8"/>
  <path d="M366 214 C370 236 364 256 352 272" stroke="#3A3D50" stroke-width="3" fill="none" stroke-linecap="round" opacity=".8"/>
  <ellipse cx="286" cy="190" rx="4.5" ry="3" fill="#15161F"/>`;
const BEAK = {
  smile: id => `<path d="M268 214 C290 236 320 246 342 250 C338 272 316 290 292 286 C274 280 262 250 268 214Z" fill="#2A2C3A"/>
    <path d="M280 250 C292 266 312 272 330 262 C322 280 304 286 290 280 C282 274 279 262 280 250Z" fill="#F07A8E"/>
    <path d="M292 266 Q306 270 318 266" stroke="#D85E74" stroke-width="2.5" fill="none" stroke-linecap="round"/>
    <path d="M266 214 C266 238 274 258 288 274 C282 254 278 238 277 222Z" fill="#FFC928"/>${UPPER(id)}`,
  big: id => `<path d="M266 212 C288 240 324 254 348 256 C346 290 318 312 290 306 C268 298 258 258 266 212Z" fill="#2A2C3A"/>
    <path d="M278 256 C292 280 318 288 340 274 C330 298 306 306 288 298 C280 290 276 272 278 256Z" fill="#F07A8E"/>
    <path d="M264 212 C264 244 274 270 290 290 C282 262 278 240 277 222Z" fill="#FFC928"/>${UPPER(id)}`,
  closed: id => `<path d="M268 214 C286 232 312 240 334 238 C326 252 302 256 288 250 C276 244 266 230 268 214Z" fill="#2A2C3A"/>
    <path d="M266 214 C267 230 274 242 284 250 C280 238 278 228 277 222Z" fill="#FFC928"/>${UPPER(id)}`,
  o: id => `<path d="M270 214 C286 236 306 250 330 256 C330 284 310 300 292 296 C274 290 266 254 270 214Z" fill="#2A2C3A"/>
    <ellipse cx="302" cy="270" rx="12" ry="14" fill="#14151E"/>
    <path d="M266 214 C266 238 274 258 288 274 C282 254 278 238 277 222Z" fill="#FFC928"/>${UPPER(id)}`
};
const WING = `<path d="M206 252 C164 292 164 372 194 420 C204 434 220 438 228 428 C240 398 246 338 240 282 C236 258 224 246 206 252Z" fill="#2348C0"/>
  <path d="M206 252 C186 270 178 300 181 330 Q194 320 205 333 Q215 318 229 326 Q238 302 239 282 C236 258 224 246 206 252Z" fill="#3560DC"/>
  <path d="M190 300 Q200 292 210 300 M210 296 Q220 288 230 296" stroke="#2A52CC" stroke-width="3.5" fill="none" stroke-linecap="round"/>
  <path d="M200 346 C196 378 200 404 210 424 M216 340 C214 372 216 400 222 428 M231 336 C232 366 232 394 230 422" stroke="#1A3699" stroke-width="4" fill="none" stroke-linecap="round" opacity=".75"/>`;
const SPARK = '<g fill="#FFC928" class="fafa-spark"><path d="M420 200 l8 18 18 8 -18 8 -8 18 -8 -18 -18 -8 18 -8Z"/><path d="M440 130 l5 11 11 5 -11 5 -5 11 -5 -11 -11 -5 11 -5Z"/><path d="M106 250 l6 13 13 6 -13 6 -6 13 -6 -13 -13 -6 13 -6Z"/></g>';
const CAP = `<g transform="rotate(-10 262 80)">
  <path d="M196 104 C228 122 296 122 328 104 L328 80 C296 96 228 96 196 80Z" fill="#1F2230"/>
  <path d="M196 104 C228 122 296 122 328 104 L328 98 C296 114 228 114 196 98Z" fill="#14161F"/>
  <path d="M262 38 L366 72 L262 106 L158 72Z" fill="#2E3245"/>
  <path d="M262 38 L366 72 L354 76 L262 48 L170 76 L158 72Z" fill="#4A4F68"/>
  <g class="fafa-tassel"><path d="M262 72 C300 74 340 76 358 78 L360 128" stroke="#FFC928" stroke-width="6" fill="none" stroke-linecap="round"/>
  <path d="M350 126 L370 126 L376 160 L344 160Z" fill="#FFC928"/>
  <path d="M352 134 L350 158 M360 134 L360 158 M368 134 L370 158" stroke="#E0A800" stroke-width="2" fill="none"/>
  <rect x="348" y="122" width="24" height="9" rx="4" fill="#E0A800"/></g>
  <circle cx="262" cy="72" r="8" fill="#FFC928"/><circle cx="260" cy="70" r="3" fill="#FFE07A"/></g>`;
const BRANCH = id => `<rect x="100" y="426" width="320" height="24" rx="12" fill="url(#br${id})"/>
  <path d="M150 433 q10 -4 20 0 M340 436 q12 -4 24 0" stroke="#6A421E" stroke-width="3" fill="none" stroke-linecap="round"/>
  <path d="M384 432 Q406 404 436 412 Q416 440 384 432Z" fill="#3FA34D"/>
  <path d="M386 432 Q410 420 430 414" stroke="#2E8A3C" stroke-width="2.5" fill="none"/>
  <path d="M118 430 Q100 408 108 388 Q126 406 118 430Z" fill="#4DB85B"/>
  <ellipse cx="270" cy="432" rx="44" ry="5" fill="#3B2410" opacity=".3"/>`;
const FEET = `<g fill="#3A3D4C"><rect x="246" y="412" width="14" height="32" rx="7"/><rect x="262" y="412" width="14" height="32" rx="7"/><rect x="282" y="412" width="14" height="32" rx="7"/><rect x="298" y="412" width="14" height="32" rx="7"/></g>
  <g fill="#5A5E70"><rect x="249" y="416" width="5" height="12" rx="2.5"/><rect x="265" y="416" width="5" height="12" rx="2.5"/><rect x="285" y="416" width="5" height="12" rx="2.5"/><rect x="301" y="416" width="5" height="12" rx="2.5"/></g>`;

const MOODS = {
  happy: { eyes: 'open', brow: 'happy', beak: 'smile' },
  wave: { eyes: 'open', brow: 'up', beak: 'smile', wing: 'up' },
  party: { eyes: 'closed', brow: 'up', beak: 'big', wing: 'up', spark: true },
  wow: { eyes: 'wow', brow: 'up', beak: 'o', spark: true },
  think: { eyes: 'open', p: [-6, -7], brow: 'think', beak: 'closed', bubble: '?' },
  sad: { eyes: 'sad', brow: 'sad', beak: 'closed', tear: true },
  sleep: { eyes: 'sleep', brow: 'happy', beak: 'closed', bubble: 'z' }
};

export function fafa({ mood = 'happy', size = 120, cap = true, branch = false, cls = '', label = 'Fafá, a arara do Fluente Speak' } = {}) {
  const o = MOODS[mood] || MOODS.happy;
  const id = ++n;
  const eyeRing = o.eyes === 'closed' || o.eyes === 'sleep'
    ? '<ellipse cx="232" cy="152" rx="33" ry="37" fill="#FFC928"/><ellipse cx="316" cy="146" rx="28" ry="34" fill="#FFC928"/><ellipse cx="232" cy="153" rx="26" ry="30" fill="#F7F9FF"/><ellipse cx="316" cy="147" rx="21" ry="27" fill="#F7F9FF"/>'
    : '<ellipse cx="232" cy="152" rx="33" ry="37" fill="#FFC928"/><ellipse cx="316" cy="146" rx="28" ry="34" fill="#FFC928"/><path d="M206 170 Q232 196 258 170 Q252 190 232 192 Q212 190 206 170Z" fill="#F0B000" opacity=".6"/><ellipse cx="232" cy="153" rx="26" ry="30" fill="#fff"/><ellipse cx="316" cy="147" rx="21" ry="27" fill="#fff"/>';
  const vb = branch ? '96 24 368 476' : '96 24 368 440';
  const wing = o.wing === 'up' ? `<g class="fafa-wave" style="transform-origin:212px 262px">${`<g transform="rotate(150 212 262)">${WING}</g>`}</g>` : WING;
  const bubble = o.bubble ? `<g class="fafa-bubble"><circle cx="420" cy="96" r="30" fill="#fff"/><circle cx="388" cy="132" r="8" fill="#fff"/><text x="420" y="108" text-anchor="middle" font-size="36" font-weight="800" fill="#2F5BE0" font-family="system-ui,sans-serif">${o.bubble === 'z' ? 'z' : '?'}</text></g>` : '';
  const tear = o.tear ? '<path class="fafa-tear" d="M222 190 q-8 14 0 20 q8 -6 0 -20Z" fill="#7EC8FF"/>' : '';
  return `<svg class="fafa fafa-${mood} ${cls}" viewBox="${vb}" width="${size}" height="${Math.round(size * (branch ? 476 : 440) / 368)}" role="img" aria-label="${label}" xmlns="http://www.w3.org/2000/svg">
<defs>
<linearGradient id="bk${id}" x1="0" y1="0" x2=".5" y2="1"><stop offset="0" stop-color="#5A5D70"/><stop offset="1" stop-color="#1C1E2C"/></linearGradient>
<linearGradient id="hd${id}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#3C6AF0"/><stop offset=".6" stop-color="#2F5BE0"/><stop offset="1" stop-color="#2650D2"/></linearGradient>
${branch ? `<linearGradient id="br${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#A06A38"/><stop offset=".5" stop-color="#8B5A2B"/><stop offset="1" stop-color="#6A421E"/></linearGradient>` : ''}
<clipPath id="hc${id}"><circle cx="262" cy="172" r="95"/></clipPath>
<clipPath id="bc${id}"><path d="M190 230 C148 282 150 372 200 410 C240 440 300 430 330 390 C360 345 350 270 320 235Z"/></clipPath>
</defs>
<g class="fafa-body">
<path d="M198 398 C176 438 154 462 128 480 Q122 492 136 492 C170 472 210 446 230 410Z" fill="#1A3699"/>
<path d="M214 404 C202 444 186 470 168 488 Q170 498 182 494 C212 470 230 444 242 412Z" fill="#1E3FAE"/>
<path d="M230 408 C226 446 220 470 212 488 Q214 498 226 494 C240 470 250 444 254 414Z" fill="#2348C0"/>
<path d="M190 230 C148 282 150 372 200 410 C240 440 300 430 330 390 C360 345 350 270 320 235Z" fill="#2F5BE0"/>
<g clip-path="url(#bc${id})">
<ellipse cx="270" cy="256" rx="78" ry="22" fill="#2449C6"/>
<path d="M262 262 C306 266 340 306 334 356 C328 400 292 424 252 420 C282 384 288 312 262 262Z" fill="#4573F0"/>
<path d="M276 300 q12 10 24 0 M286 330 q12 10 24 0 M280 362 q12 10 24 0 M300 314 q10 8 20 0 M304 346 q10 8 20 0" stroke="#3765E6" stroke-width="4.5" fill="none" stroke-linecap="round"/>
<path d="M340 270 C356 320 352 370 322 404 C338 360 342 316 332 272Z" fill="#6A92FA" opacity=".7"/>
</g>
${wing}
${branch ? BRANCH(id) : ''}
${FEET}
<g class="fafa-head">
<path d="M186 120 C156 108 140 86 142 62 C160 80 176 90 196 96Z" fill="#2348C0"/>
<path d="M196 104 C176 84 170 60 180 42 C190 64 202 76 216 84Z" fill="#2F5BE0"/>
<circle cx="262" cy="172" r="95" fill="url(#hd${id})"/>
<g clip-path="url(#hc${id})">
<path d="M160 160 C170 240 230 280 300 276 C250 300 150 290 150 200Z" fill="#2449C6"/>
<ellipse cx="292" cy="190" rx="74" ry="58" fill="#3A66E6"/>
<ellipse cx="212" cy="112" rx="40" ry="20" transform="rotate(-30 212 112)" fill="#6A92FA" opacity=".55"/>
</g>
${eyeRing}
<g class="fafa-eyes">${EYES[o.eyes](o.p)}</g>
${o.eyes === 'open' ? '<g class="fafa-lids"><ellipse cx="232" cy="153" rx="27" ry="31" fill="#2F5BE0"/><ellipse cx="316" cy="147" rx="22" ry="28" fill="#2F5BE0"/></g>' : ''}
${BROWS[o.brow] || BROWS.happy}
${BEAK[o.beak](id)}
${tear}
${cap ? CAP : ''}
</g>
</g>
${o.spark ? SPARK : ''}
${bubble}
</svg>`;
}
